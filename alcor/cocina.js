// Pantalla de cocina (solo la cuenta del local). Los precios se calculan aquí: el cliente no envía ninguno.
import { auth, db, entrar, seguirRol, signOut, onAuthStateChanged, cartaDoc, cocinaDoc, collection, doc, setDoc, query, where, onSnapshot, runTransaction, serverTimestamp, mensajeError } from "./fb.js?v=3";
import { tocar } from "./sonidos.js?v=1";

const $ = id => document.getElementById(id);
const el = (etiqueta, props = {}, ...hijos) => { const e = Object.assign(document.createElement(etiqueta), props); e.append(...hijos); return e; };
const eur = n => n.toFixed(2).replace(".", ",") + " €";
const hora = d => d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const fecha = t => t && t.toDate ? t.toDate() : new Date();
const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, "0")).join("-"); };
const fallo = e => { $("error").textContent = mensajeError(e); };

let cambios = {}, activos = [], cerrados = [], paradas = [], rechazo = null, modo = "normal";
const ocupados = new Set();
let diaHoy = "", pararHoy = null;
let rol = null, paraRol = () => {};
const EN_COCINA = ["admin", "subadmin", "cocina"];

// Los cerrados de hoy; si la tablet pasa de un día a otro, se vuelve a escuchar.
function escucharHoy() {
  if (pararHoy) pararHoy();
  diaHoy = hoy();
  cerrados = [];
  let anulados = null;
  pararHoy = onSnapshot(query(collection(db, "alcor_pedidos"), where("dia", "==", diaHoy)), q => {
    cerrados = docsDe(q);
    const ahora = cerrados.filter(p => p.estado === "cancelado" && !p.motivoCancel).map(p => p.id);
    if (anulados && ahora.some(id => !anulados.has(id))) sonar("anulado");
    anulados = new Set(ahora);
    pintar();
  }, fallo);
}
const docsDe = q => q.docs.map(d => ({ ...d.data({ serverTimestamps: "estimate" }), id: d.id }));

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
  $("error").textContent = "";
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
    if (e && e.code === "cambiado") $("error").textContent = "El pedido " + p.codigo + " ha cambiado mientras tanto.";
    else fallo(e);
  }
  ocupados.delete(p.id);
  pintar();
}

const enMinutos = n => new Date(Date.now() + n * 60000);

function tarjeta(p) {
  const boton = (texto, onclick, clase = "", apagado = false) => el("button", { type: "button", textContent: texto, className: clase, onclick, disabled: apagado || rol === "subadmin" || ocupados.has(p.id) });
  const lineas = Array.isArray(p.itemsSnap) ? p.itemsSnap : (p.items || []).map(linea);
  const mal = !lineas.length || lineas.includes(null);
  const total = typeof p.totalReal === "number" ? p.totalReal : lineas.reduce((s, l) => s + (l ? l.precio * l.cant : 0), 0);
  const listoA = p.listoAprox ? fecha(p.listoAprox) : null;
  const tarde = p.estado === "preparando" && listoA && Date.now() > listoA;
  const botones = [];
  if (rechazo && rechazo.id === p.id) {
    const sel = el("select", { ariaLabel: "Motivo", onchange: e => { rechazo.motivo = e.target.value; } },
      ...["Algo se ha agotado", "Hay demasiado trabajo", "El local está cerrado", "No podemos atenderlo"].map(m => el("option", { textContent: m, selected: m === rechazo.motivo })));
    const si = boton("✓", () => { const motivo = rechazo.motivo; rechazo = null; mover(p, { estado: "cancelado", motivoCancel: motivo }); });
    const no = boton("✕", () => { rechazo = null; pintar(); });
    si.title = si.ariaLabel = "Confirmar";
    no.title = no.ariaLabel = "No anular";
    botones.push(sel, si, no);
  } else if (p.estado === "nuevo") {
    const extra = modo === "ajetreado" ? 15 : 0;
    [10, 15, 20, 30].forEach(n => botones.push(boton(n + extra + " min", () =>
      mover(p, { estado: "preparando", tiempoEst: n + extra, listoAprox: enMinutos(n + extra), totalReal: total, itemsSnap: lineas }), "principal", mal)));
  } else if (p.estado === "preparando") {
    botones.push(boton("Listo", () => mover(p, { estado: "listo" }), "principal"),
      boton("+5 min", () => mover(p, d => ({ tiempoEst: (d.tiempoEst || 0) + 5, retraso: (d.retraso || 0) + 5, listoAprox: new Date(Math.max(fecha(d.listoAprox).getTime(), Date.now()) + 300000) }))));
  } else if (p.estado === "listo") {
    botones.push(boton("Entregado y cobrado", () => mover(p, { estado: "entregado" }, true), "principal"));
  }
  if (["nuevo", "preparando", "listo"].includes(p.estado) && !(rechazo && rechazo.id === p.id))
    botones.push(boton(p.estado === "nuevo" ? "Rechazar" : "Anular", () => { rechazo = { id: p.id, motivo: "Algo se ha agotado" }; pintar(); }));
  const estado = { entregado: "Entregado", cancelado: "Anulado" + (p.motivoCancel ? ": " + p.motivoCancel : " por el cliente") }[p.estado];
  return el("article", { className: "pedido " + p.estado + (tarde ? " tarde" : "") },
    el("h3", { textContent: p.codigo }),
    el("p", { textContent: `${p.clienteNombre} · ${hora(fecha(p.creado))} · paga con ${p.pago}` + (p.dia !== hoy() ? " · del " + p.dia : "") }),
    el("ul", {}, ...lineas.map(l => el("li", { textContent: l ? `${l.cant} × ${l.nombre}` : "Plato o cantidad no válidos" },
      ...(l && l.sin ? [el("span", { className: "sin", textContent: " SIN " + l.sin.join(", ") })] : [])))),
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
    $("n-" + n).textContent = l.length;
    if (n === "nuevo") document.querySelector("[data-grupo=nuevo]").classList.toggle("hay", !!l.length);
    $("l-" + n).replaceChildren(...(l.length ? l.map(tarjeta) : [el("p", { className: "vacio", textContent: "Nada por ahora." })]));
  }
  document.title = (listas.nuevo.length ? `(${listas.nuevo.length}) ` : "") + "Cocina · La Alcorería";
  // Con el local cerrado solo se reabre desde el panel.
  document.querySelectorAll("[data-modo]").forEach(b => {
    b.setAttribute("aria-pressed", b.dataset.modo === modo);
    b.disabled = modo === "cerrado" || rol === "subadmin";
  });
}

// Avisos: el navegador solo deja sonar después de un toque.
let audio = null, pantalla = null, conocidos = new Set();
const hayNuevos = () => activos.some(p => p.estado === "nuevo");
// El navegador recuerda si los avisos estaban puestos y a qué volumen.
const leer = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let avisos = leer("alcor_avisos") !== "0", volumen = Number(leer("alcor_volumen")) || 40;
const sonando = () => !!audio && audio.state === "running";

function sonar(nombre) { if (avisos) tocar(audio, nombre, volumen); }
const pitido = () => sonar("nuevo");
// Un aviso cuando un pedido en cocina pasa de su hora (una sola vez por pedido).
const retrasados = new Set();
function mirarRetrasos() {
  const tarde = activos.filter(p => p.estado === "preparando" && p.listoAprox && fecha(p.listoAprox) < Date.now() && !retrasados.has(p.id));
  tarde.forEach(p => retrasados.add(p.id));
  if (tarde.length) sonar("tarde");
}
async function despierta() {
  const aviso = $("aviso-pantalla");
  try { pantalla = await navigator.wakeLock.request("screen"); aviso.hidden = true; }
  catch (e) { aviso.textContent = "Este equipo no permite dejar la pantalla encendida: ajústalo en sus opciones."; aviso.hidden = false; }
}
function pintarAvisos() {
  const b = $("b-avisos");
  b.classList.toggle("principal", avisos);
  b.querySelector("span").textContent = avisos ? "Avisos activados" : "Avisos apagados";

  $("volumen").hidden = !avisos;
}
async function encender() {
  if (!audio) { audio = new (window.AudioContext || window.webkitAudioContext)(); audio.onstatechange = pintarAvisos; }
  despierta();
  try { await audio.resume(); } catch (e) {}
  pintarAvisos();
}
$("b-avisos").onclick = async () => {
  if (avisos && sonando()) {  // apagar
    avisos = false;
    if (pantalla) pantalla.release().catch(() => {});
  } else {
    avisos = true;
    await encender();
    pitido();
  }
  guardar("alcor_avisos", avisos ? "1" : "0");
  pintarAvisos();
};
$("volumen").value = volumen;
// La parte rellena de la barra se pinta con CSS: necesita saber por dónde va.
const relleno = () => $("volumen").style.setProperty("--v", (volumen - 10) / 90 * 100 + "%");
relleno();
$("volumen").oninput = e => { volumen = Number(e.target.value); guardar("alcor_volumen", volumen); relleno(); };
$("volumen").onchange = pitido;
// Tras recargar, el sonido necesita un toque en la pantalla (cualquiera).
document.addEventListener("pointerdown", e => { if (avisos && !sonando() && !e.target.closest("#b-avisos")) encender(); });
document.addEventListener("visibilitychange", () => { if (avisos && audio && document.visibilityState === "visible") encender(); });
pintarAvisos();
if (avisos) encender();
setInterval(() => { if (hayNuevos()) pitido(); else mirarRetrasos(); }, 15000);
setInterval(() => { if (pararHoy && diaHoy !== hoy()) escucharHoy(); if (!rechazo) pintar(); }, 30000);

document.querySelectorAll("[data-modo]").forEach(b => {
  // Pulsar el que está puesto lo quita: se vuelve a «Abierto».
  b.onclick = () => setDoc(cocinaDoc, { modo: modo === b.dataset.modo ? "normal" : b.dataset.modo, actualizado: serverTimestamp() }).catch(fallo);
});
// Cada botón enseña u oculta su grupo.
document.querySelectorAll("[data-grupo]").forEach(b => {
  b.onclick = () => {
    const ver = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", ver);
    $("g-" + b.dataset.grupo).hidden = !ver;
  };
});
$("b-entrar").onclick = () => (auth.currentUser && !rol ? signOut(auth).then(entrar) : entrar()).catch(fallo);

// Cuenta de Google en la cabecera, igual que en las demás páginas.
const G = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2 5-4.4 6.6v5.5h7.1C42.7 36.700 45 31.100 45 24.500z"/><path fill="#34A853" d="M24 46c5.9 0 10.900-2 14.500-5.400l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.800-12.200-9H4.500v5.700C8.100 41 15.500 46 24 46z"/><path fill="#FBBC05" d="M11.8 28.200a13.200 13.200 0 0 1 0-8.4v-5.700H4.500a22 22 0 0 0 0 19.800z"/><path fill="#EA4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300C34.900 4.200 29.900 2 24 2 15.500 2 8.100 7 4.500 14.100l7.300 5.700c1.700-5.200 6.500-9 12.200-9z"/></svg>';
const PERSONA = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.7-8 6v1h16v-1c0-3.3-3.6-6-8-6z"/></svg>';
const menu = abrir => { $("menu-cuenta").hidden = !abrir; $("b-cuenta").setAttribute("aria-expanded", abrir); };
const acceder = () => { menu(false); entrar().catch(fallo); };
$("b-cuenta").onclick = () => menu($("menu-cuenta").hidden);
document.addEventListener("click", e => { if (!e.target.closest(".menu-caja")) menu(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
$("m-entrar").onclick = $("m-cambiar").onclick = acceder;
$("m-salir").onclick = () => { menu(false); signOut(auth); };
function pintarCuenta(u) {
  const b = $("b-cuenta");
  b.classList.toggle("sin-sesion", !u);
  b.title = u ? "Sesión iniciada: " + u.email : "Sin sesión · pulsa para entrar";
  b.setAttribute("aria-label", u ? "Menú de la cuenta " + u.email : "Sin sesión: entrar con Google");
  b.innerHTML = u ? PERSONA : G;
  $("m-correo").textContent = u ? u.email : "No has entrado";
  $("m-entrar").hidden = !!u;
  $("m-cambiar").hidden = $("m-salir").hidden = !u;
  if (!u || !u.photoURL) return;
  const img = Object.assign(new Image(), { alt: "", referrerPolicy: "no-referrer" });
  img.onload = () => b.replaceChildren(img);
  img.src = u.photoURL;
}

onAuthStateChanged(auth, u => {
  pintarCuenta(u);
  paraRol();
  rol = null;
  $("fuera-texto").textContent = "Solo para el personal del local.";
  paraRol = seguirRol(u, r => abrir(u, r));
});
function abrir(u, nuevoRol) {
  rol = nuevoRol;
  paradas.forEach(f => f());
  paradas = [];
  if (pararHoy) pararHoy();
  pararHoy = null;
  activos = []; cerrados = []; conocidos = new Set(); rechazo = null;
  const dentro = EN_COCINA.includes(rol);
  $("fuera").hidden = dentro;
  $("dentro").hidden = $("barra").hidden = !dentro;
  $("b-panel").hidden = !(rol === "admin" || rol === "subadmin");
  $("fuera-texto").textContent = u && !dentro ? "Esta cuenta no tiene acceso a la cocina." : "Solo para el personal del local.";
  if (!dentro) return pintar();
  const pedidos = collection(db, "alcor_pedidos");
  paradas = [
    onSnapshot(cartaDoc, d => { cambios = (d.data() || {}).platos || {}; pintar(); }, fallo),
    onSnapshot(cocinaDoc, d => { modo = (d.data() || {}).modo || "normal"; pintar(); }, fallo),
    // Los pendientes se escuchan por estado (sin mirar la fecha) y los cerrados, solo los de hoy.
    onSnapshot(query(pedidos, where("estado", "in", ["nuevo", "preparando", "listo"])), q => {
      activos = docsDe(q);
      const llegan = activos.filter(p => p.estado === "nuevo" && !conocidos.has(p.id));
      llegan.forEach(p => conocidos.add(p.id));
      if (llegan.length) pitido();
      pintar();
    }, fallo)
  ];
  escucharHoy();
  pintar();
}
pintar();
