// Tarjetas de pedidos, comunes a la cocina (nuevos y en cocina) y al panel (listos y cerrados de hoy).
// Cada página pinta solo las listas que tiene. Los precios se calculan aquí: el cliente no envía ninguno.
import { auth, db, cartaDoc, collection, doc, query, where, onSnapshot, runTransaction, serverTimestamp, mensajeError } from "./fb.js?v=4";

const $ = id => document.getElementById(id);
const el = (etiqueta, props = {}, ...hijos) => { const e = Object.assign(document.createElement(etiqueta), props); e.append(...hijos); return e; };
const eur = n => n.toFixed(2).replace(".", ",") + " €";
const hora = d => d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const fecha = t => t && t.toDate ? t.toDate() : new Date();
const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, "0")).join("-"); };
const enMinutos = n => new Date(Date.now() + n * 60000);
// Quién hace cada paso y a qué hora (las reglas exigen que sea la propia cuenta).
const firma = paso => ({ [paso + "Por"]: auth.currentUser.email, [paso + "En"]: serverTimestamp() });
const docsDe = q => q.docs.map(d => ({ ...d.data({ serverTimestamps: "estimate" }), id: d.id }));

export function tablero({ bloqueado = () => false, ajetreado = () => false, fuera, alPintar = () => {}, alLlegar = () => {}, alAnular = () => {}, alEntregar = () => {} }) {
let cambios = {}, activos = [], cerrados = [], paradas = [], rechazo = null, abierto = false;
const ocupados = new Set();
let diaHoy = "", pararHoy = null, conocidos = new Set();

// Precio y nombre de hoy. null si el id no existe o la cantidad no es válida.
function linea({ id, cant, sin }) {
  if (!Number.isInteger(cant) || cant < 1 || cant > 20) return null;
  const c = cambios[id] || {};
  let nombre, precio;
  if (Object.prototype.hasOwnProperty.call(PLATOS, id)) [, nombre, , precio] = PLATOS[id];
  else if (Object.prototype.hasOwnProperty.call(OFERTAS, id)) [, nombre, , precio] = OFERTAS[id];
  else return null;
  const quita = Array.isArray(sin) ? sin.filter(x => ingredientesDe(id).includes(x)) : [];
  return { id, cant, ...(quita.length ? { sin: quita } : {}), nombre: c.nombre || nombre, precio: typeof c.precio === "number" ? c.precio : precio };
}

// Cambia un pedido solo si sigue en el estado que se ve en pantalla (el cliente ha podido anularlo).
async function mover(p, datos, conSello) {
  if (ocupados.has(p.id)) return;
  ocupados.add(p.id);
  fuera("");
  pintar();
  try {
    await runTransaction(db, async t => {
      const ref = doc(db, "alcor_pedidos", p.id), d = (await t.get(ref)).data();
      if (!d || d.estado !== p.estado) throw { code: "cambiado" };
      t.set(ref, typeof datos === "function" ? datos(d) : datos, { merge: true });
      // El sello lleva el id del pedido: así no se puede sellar dos veces el mismo.
      if (conSello) t.set(doc(db, "alcor_tarjetas", d.uid, "sellos", p.id), { creado: serverTimestamp() });
    });
  } catch (e) {
    if (e && e.code === "cambiado") fuera("El pedido " + p.codigo + " ha cambiado mientras tanto.");
    else fuera(mensajeError(e));
  }
  ocupados.delete(p.id);
  pintar();
  if (conSello) alEntregar();
}

function tarjeta(p) {
  const boton = (texto, onclick, clase = "", apagado = false) => el("button", { type: "button", textContent: texto, className: clase, onclick, disabled: apagado || bloqueado() || ocupados.has(p.id) });
  const lineas = Array.isArray(p.itemsSnap) ? p.itemsSnap : (p.items || []).map(linea);
  const mal = !lineas.length || lineas.includes(null);
  const total = typeof p.totalReal === "number" ? p.totalReal : lineas.reduce((s, l) => s + (l ? l.precio * l.cant : 0), 0);
  const listoA = p.listoAprox ? fecha(p.listoAprox) : null;
  const tarde = p.estado === "preparando" && listoA && Date.now() > listoA;
  const botones = [];
  if (rechazo && rechazo.id === p.id) {
    const sel = el("select", { ariaLabel: "Motivo", onchange: e => { rechazo.motivo = e.target.value; } },
      ...["Algo se ha agotado", "Hay demasiado trabajo", "El local está cerrado", "No podemos atenderlo"].map(m => el("option", { textContent: m, selected: m === rechazo.motivo })));
    const si = boton("✓", () => { const motivo = rechazo.motivo; rechazo = null; mover(p, { estado: "cancelado", motivoCancel: motivo, ...firma("anulado") }); });
    const no = boton("✕", () => { rechazo = null; pintar(); });
    si.title = si.ariaLabel = "Confirmar";
    no.title = no.ariaLabel = "No anular";
    botones.push(sel, si, no);
  } else if (p.estado === "nuevo") {
    const extra = ajetreado() ? 15 : 0;
    [10, 15, 20, 30].forEach(n => botones.push(boton(n + extra + " min", () =>
      mover(p, { estado: "preparando", tiempoEst: n + extra, listoAprox: enMinutos(n + extra), totalReal: total, itemsSnap: lineas, ...firma("aceptado") }), "principal", mal)));
  } else if (p.estado === "preparando") {
    botones.push(boton("Listo", () => mover(p, { estado: "listo", ...firma("listo") }), "principal"),
      boton("+5 min", () => mover(p, d => ({ tiempoEst: (d.tiempoEst || 0) + 5, retraso: (d.retraso || 0) + 5, listoAprox: new Date(Math.max(fecha(d.listoAprox).getTime(), Date.now()) + 300000) }))));
  } else if (p.estado === "listo") {
    botones.push(boton("Entregado y cobrado", () => mover(p, { estado: "entregado", ...firma("entregado") }, true), "principal"));
  }
  if (["nuevo", "preparando", "listo"].includes(p.estado) && !(rechazo && rechazo.id === p.id))
    botones.push(boton(p.estado === "nuevo" ? "Rechazar" : "Anular", () => { rechazo = { id: p.id, motivo: "Algo se ha agotado" }; pintar(); }));
  const estado = { entregado: "Entregado", cancelado: "Anulado" + (p.motivoCancel ? ": " + p.motivoCancel : " por el cliente") }[p.estado];
  return el("article", { className: "pedido " + p.estado + (tarde ? " tarde" : "") },
    el("h3", { textContent: p.codigo }),
    el("p", { textContent: `${p.clienteNombre} · ${hora(fecha(p.creado))} · paga con ${p.pago}` + (p.dia !== hoy() ? " · del " + p.dia : "") }),
    el("ul", {}, ...lineas.map(l => el("li", { textContent: l ? `${l.cant} × ${l.nombre}` : "Plato o cantidad no válidos" },
      ...(l && l.sin ? [el("span", { className: "sin sin-ing", textContent: " SIN " + l.sin.join(", ") })] : [])))),
    ...(p.nota ? [el("p", { className: "nota-cliente", textContent: "Nota: " + p.nota })] : []),
    el("p", {}, el("b", { textContent: "Total " + eur(total) })),
    ...(p.estado === "preparando" && listoA ? [el("p", { textContent: (tarde ? "Con retraso. " : "") + "Previsto a las " + hora(listoA) })] : []),
    ...(estado ? [el("p", { className: "suave", textContent: estado })] : []),
    el("div", { className: "fila" + (rechazo && rechazo.id === p.id ? " motivo" : "") }, ...botones));
}

// Por orden de llegada: las tarjetas no cambian de sitio al actualizarse.
function pintar() {
  const porHora = (a, b) => fecha(a.creado) - fecha(b.creado);
  const listas = { nuevo: [], preparando: [], listo: [] };
  [...activos].sort(porHora).forEach(p => listas[p.estado] && listas[p.estado].push(p));
  listas.hoy = cerrados.filter(p => !listas[p.estado]).sort(porHora);
  for (const [n, l] of Object.entries(listas)) {
    if (!$("l-" + n)) continue;
    $("n-" + n).textContent = l.length;
    // Con pedidos, el botón del grupo se pinta de su color.
    document.querySelector(`[data-grupo=${n}]`).classList.toggle("hay", !!l.length);
    $("l-" + n).replaceChildren(...(l.length ? l.map(tarjeta) : [el("p", { className: "vacio", textContent: "Nada por ahora." })]));
  }
  alPintar(listas);
}

// Los cerrados de hoy; si la tablet pasa de un día a otro, se vuelve a escuchar.
function escucharHoy() {
  if (pararHoy) pararHoy();
  diaHoy = hoy();
  cerrados = [];
  let anulados = null;
  pararHoy = onSnapshot(query(collection(db, "alcor_pedidos"), where("dia", "==", diaHoy)), q => {
    cerrados = docsDe(q);
    const ahora = cerrados.filter(p => p.estado === "cancelado" && !p.motivoCancel).map(p => p.id);
    if (anulados && ahora.some(id => !anulados.has(id))) alAnular();
    anulados = new Set(ahora);
    pintar();
  }, e => fuera(mensajeError(e)));
}

function parar() {
  paradas.forEach(f => f());
  paradas = [];
  if (pararHoy) pararHoy();
  pararHoy = null;
  abierto = false;
  activos = []; cerrados = []; conocidos = new Set(); rechazo = null;
  pintar();
}

function empezar() {
  parar();
  abierto = true;
  const fallo = e => fuera(mensajeError(e));
  paradas = [
    onSnapshot(cartaDoc, d => { cambios = (d.data() || {}).platos || {}; sumarPlatos(cambios); pintar(); }, fallo),
    // Los pendientes se escuchan por estado (sin mirar la fecha) y los cerrados, solo los de hoy.
    onSnapshot(query(collection(db, "alcor_pedidos"), where("estado", "in", ["nuevo", "preparando", "listo"])), q => {
      activos = docsDe(q);
      const llegan = activos.filter(p => p.estado === "nuevo" && !conocidos.has(p.id));
      llegan.forEach(p => conocidos.add(p.id));
      if (llegan.length) alLlegar();
      pintar();
    }, fallo)
  ];
  escucharHoy();
}

// En la cocina cada botón enseña u oculta su grupo (el panel usa desplegables).
document.querySelectorAll("button[data-grupo]").forEach(b => {
  b.onclick = () => {
    const ver = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", ver);
    $("g-" + b.dataset.grupo).hidden = !ver;
  };
});
setInterval(() => { if (!abierto) return; if (diaHoy !== hoy()) escucharHoy(); if (!rechazo) pintar(); }, 30000);

return { empezar, parar, pintar, activos: () => activos };
}
