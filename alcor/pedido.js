// Comandas para recoger: carrito y envío del pedido.
// Al local viajan únicamente [{id, cant}]: nunca precios. El total que se ve aquí es orientativo.
import { auth, db, entrar, cocinaDoc, activoDoc, collection, doc, setDoc, writeBatch, onSnapshot, serverTimestamp, onAuthStateChanged } from "./fb.js?v=4";
import { tocar } from "./sonidos.js?v=1";

const MAX_CANT = 20, MAX_LINEAS = 20, CLAVE = "alcor_carrito";
const eur = n => n.toFixed(2).replace(".", ",") + " €";
const $ = id => document.getElementById(id);
const el = (etiqueta, props = {}, ...hijos) => { const e = Object.assign(document.createElement(etiqueta), props); e.append(...hijos); return e; };

// Datos al día de un plato o una oferta (con lo que haya cambiado el local), o null si ya no existe.
function dato(id) {
  if (Object.prototype.hasOwnProperty.call(PLATOS, id)) {
    const p = PLATOS[id];
    return { nombre: p[1], precio: p[3], agotado: !!p.agotado || quitado(id, window.CAMBIOS), alergenos: p[4] };
  }
  if (!Object.prototype.hasOwnProperty.call(OFERTAS, id)) return null;
  const [, titulo, , base, , platos] = OFERTAS[id], c = (window.CAMBIOS || {})[id] || {};
  return { nombre: c.nombre || titulo, precio: typeof c.precio === "number" ? c.precio : base,
    agotado: !!c.agotado || quitado(id, window.CAMBIOS) || platos.some(x => PLATOS[x].agotado),
    alergenos: [...new Set(platos.flatMap(x => PLATOS[x][4]))] };
}

let carrito = {};
try {
  for (const [id, n] of Object.entries(JSON.parse(localStorage.getItem(CLAVE)) || {}))
    if ((dato(id) || /^n-[a-z0-9]+$/.test(id)) && Number.isInteger(n) && n > 0) carrito[id] = Math.min(n, MAX_CANT);
} catch (e) { carrito = {}; }
// Lo que se quita de cada línea (vale para todas sus unidades).
let sin = {};
try {
  for (const [id, l] of Object.entries(JSON.parse(localStorage.getItem(CLAVE + "_sin")) || {}))
    if (carrito[id] && Array.isArray(l)) sin[id] = l.filter(x => ingredientesDe(id).includes(x));
} catch (e) { sin = {}; }
const abiertas = new Set();  // líneas con «Personalizar» desplegado
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(carrito)); localStorage.setItem(CLAVE + "_sin", JSON.stringify(sin)); } catch (e) {} };
const quitado = id => sin[id] && sin[id].length ? " (sin " + sin[id].join(", ") + ")" : "";
function personalizar(id) {
  const hay = ingredientesDe(id);
  if (!hay.length) return [];
  const boton = el("button", { type: "button", className: "personalizar", textContent: "Personalizar", ariaExpanded: abiertas.has(id), onclick: () => { if (!abiertas.delete(id)) abiertas.add(id); pintar(); } });
  const resumen = sin[id] && sin[id].length ? [el("small", { className: "quitado", textContent: "Sin " + sin[id].join(", ") })] : [];
  const lista = abiertas.has(id) ? [el("div", { className: "ingredientes" }, ...hay.map(x => el("label", {},
    el("input", { type: "checkbox", checked: !(sin[id] || []).includes(x), onchange: e => {
      sin[id] = e.target.checked ? (sin[id] || []).filter(y => y !== x) : [...(sin[id] || []), x];
      guardar();
      pintar();
    } }), " " + x)))] : [];
  return [...resumen, boton, ...lista];
}

let modo = "normal", usuario = null, enviando = false;
const lineas = () => Object.entries(carrito).filter(([id]) => dato(id));
const unidades = () => lineas().reduce((s, [, n]) => s + n, 0);
const total = () => lineas().reduce((s, [id, n]) => s + dato(id).precio * n, 0);

function cambiar(id, paso) {
  const n = Math.max(0, Math.min((carrito[id] || 0) + paso, MAX_CANT));
  if (n && !carrito[id] && lineas().length >= MAX_LINEAS) return;
  if (n) carrito[id] = n; else { delete carrito[id]; delete sin[id]; abiertas.delete(id); }
  guardar();
  pintar();
}

function selector(id) {
  const n = carrito[id] || 0, d = dato(id);
  const boton = (texto, etiqueta, paso, apagado) => el("button", { type: "button", textContent: texto, ariaLabel: etiqueta + " " + d.nombre, disabled: !!apagado, onclick: () => cambiar(id, paso) });
  if (!n) return d.agotado ? [] : [boton("Añadir", "Añadir", 1)];
  return [boton("−", "Quitar uno de", -1), el("b", { textContent: n }), boton("+", "Añadir uno de", 1, d.agotado || n >= MAX_CANT)];
}

// Pone o actualiza el selector de cada tarjeta sin volver a pintar las listas.
function tarjetas() {
  document.querySelectorAll("article[data-id]").forEach(a => {
    let s = a.querySelector(".cant");
    if (!s) {
      s = el("span", { className: "cant" });
      (a.querySelector("footer") || a.querySelector(".precio").parentNode).append(s);
    }
    s.replaceChildren(...selector(a.dataset.id));
  });
}

document.head.append(el("style", { textContent: `
  .cant { display:inline-flex; align-items:center; justify-content:center; gap:8px; }
  .cant button { border:0; border-radius:99px; background:var(--boton,var(--almagra)); color:var(--boton-texto,#fff); font-weight:800; min-width:34px; height:34px; padding:0 12px; }
  .cant button:disabled { opacity:.35; cursor:default; }
  .cant b { min-width:1.4em; text-align:center; }
  .plato footer { gap:8px; flex-wrap:wrap; }
  .oferta .cant { margin-top:6px; }
  @media (max-width:600px) { .oferta .cant { gap:3px; } .oferta .cant button { min-width:28px; height:30px; padding:0 8px; font-size:13px; } }
  #barra-pedido { position:fixed; left:14px; right:14px; bottom:12px; z-index:16; max-width:520px; margin:auto; border:0; border-radius:99px; background:var(--boton,var(--almagra)); color:var(--boton-texto,#fff); font-weight:900; padding:15px 20px; box-shadow:none; }
  body.con-pedido .flotantes { bottom:80px; }
  body.con-pedido .pie { padding-bottom:96px; }
  #pedido { width:min(480px,calc(100% - 20px)); max-height:calc(100% - 20px); border:0; border-radius:20px; padding:18px; background:var(--cal); color:var(--texto,var(--tinta)); }
  #pedido { overscroll-behavior:contain; } html:has(#pedido[open]), html:has(#pedido[open]) body { overflow:hidden; }
  #pedido::backdrop { background:rgba(20,8,4,.7); }
  #pedido h2 { font-size:26px; margin-bottom:8px; }
  .linea { display:grid; grid-template-columns:1fr auto; gap:2px 10px; align-items:center; padding:9px 0; border-bottom:1px solid var(--linea,#e8d8bd); }
  .linea small { grid-column:1; color:var(--suave); font-size:12px; }
  .linea .cant { grid-column:2; grid-row:1 / span 2; }
  .linea .quitado { grid-column:1 / -1; color:var(--almagra); font-weight:800; font-size:13px; }
  .personalizar { grid-column:1 / -1; justify-self:start; border:2px solid var(--almagra); background:none; color:var(--almagra); border-radius:99px; font-weight:800; font-size:13px; padding:4px 14px; margin-top:6px; }
  .ingredientes { grid-column:1 / -1; display:flex; flex-wrap:wrap; gap:8px; padding-top:8px; }
  .ingredientes label { color:var(--tinta); border:2px solid var(--linea,#e8d8bd); border-radius:99px; background:#fff; padding:5px 12px; font-size:14px; font-weight:700; }
  #p-aviso.alerta { display:flex; gap:10px; align-items:center; background:#fff3cf; border:3px solid var(--albero); border-radius:14px; padding:12px 14px; color:var(--tinta); font-size:16px; font-weight:800; }
  #p-aviso.alerta.grave { background:#fde8e6; border-color:var(--almagra); }
  #p-aviso.alerta::before { content:"!"; flex:none; width:28px; height:28px; border-radius:50%; background:var(--almagra); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:900; }
  #p-aviso.bien { display:block; background:#e6f3e8; border:3px solid var(--oliva); border-radius:14px; padding:12px 14px; color:var(--tinta); font-size:16px; font-weight:800; }
  #p-aviso:empty { display:none; }
  #pedido textarea { color:var(--tinta); width:100%; box-sizing:border-box; font:inherit; border:2px solid var(--linea,#e8d8bd); border-radius:12px; padding:8px 12px; background:#fff; resize:vertical; }
  #pedido fieldset { border:0; padding:0; margin:10px 0; display:flex; gap:16px; flex-wrap:wrap; }
  #pedido legend { font-weight:800; padding:0; }
  .pie-pedido { display:flex; gap:10px; margin-top:12px; }
  .pie-pedido .boton { flex:1; }
  .pie-pedido .boton:disabled { opacity:.45; cursor:default; transform:none; }
  .cerrar-pedido { border:2px solid currentColor; border-radius:99px; background:none; font-weight:800; padding:10px 18px; }
  #seguimiento { padding:18px 20px; scroll-margin-top:80px; }
  #seguimiento .caja { border:3px solid var(--albero); text-align:center; }
  #seguimiento.listo .caja { border-color:var(--oliva); }
  #seguimiento.cancelado .caja { border-color:var(--almagra); }
  #seguimiento .motivo-anulado { background:#fde8e6; border:3px solid var(--almagra); border-radius:14px; padding:12px; font-size:18px; font-weight:800; }
  #seguimiento h2 { font-size:24px; margin-bottom:4px; }
  #seguimiento .codigo { display:block; font-size:40px; }
  #cuenta-atras { font:900 34px ui-monospace,monospace; color:var(--almagra); }
  #cuenta-atras.tarde { font:800 18px var(--cuerpo,system-ui,sans-serif); }
  #seguimiento p { margin:6px 0; }
  #seguimiento .botones { display:flex; gap:10px; justify-content:center; flex-wrap:wrap; margin-top:10px; }
  #seguimiento .botones b { flex:1 1 100%; }
  #seguimiento .botones button { min-width:110px; }
  #seguimiento .sonido { margin-top:12px; font-size:14px; padding:8px 18px; }
` }));

// Seguimiento: alcor_activo apunta al último pedido de la cuenta y se escucha ese documento.
const HORAS12 = 12 * 3600 * 1000, VISTO = "alcor_visto";
const ABIERTOS = ["nuevo", "preparando", "listo"];
const TITULOS = { nuevo: "Pedido enviado", preparando: "En cocina", listo: "Listo: pasa por barra", entregado: "Pedido entregado", cancelado: "Pedido anulado" };
let pedido = null, confirmando = false, falloAnular = "", pararActivo = null, pararPedido = null;
const milis = t => t && t.toMillis ? t.toMillis() : Date.now();
const reciente = () => !!pedido && Date.now() - milis(pedido.creado) < HORAS12;
const enMarcha = () => reciente() && ABIERTOS.includes(pedido.estado);
const visto = () => { try { return localStorage.getItem(VISTO); } catch (e) { return null; } };

const seguimiento = el("section", { id: "seguimiento", hidden: true });
document.querySelector("header").after(seguimiento);

// Cuenta atrás hasta la hora que marca la cocina; se mueve sola, sin recargar.
const quedan = () => pedido && pedido.estado === "preparando" && pedido.listoAprox && pedido.listoAprox.toDate ? pedido.listoAprox.toDate() - Date.now() : null;
const reloj = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
function textoBarra() {
  const ms = quedan();
  return pedido.codigo + " · " + (ms === null ? TITULOS[pedido.estado] : ms > 0 ? "En cocina, faltan " + reloj(ms) : "Ya casi está");
}
function tic() {
  const ms = quedan();
  if (ms === null) return;
  const c = $("cuenta-atras");
  if (c) {
    c.classList.toggle("tarde", ms <= 0);
    c.textContent = ms > 0 ? reloj(ms) : "Ya casi está: la cocina va un poco más lenta.";
  }
  if (!unidades() && enMarcha()) barra.textContent = textoBarra();
}
setInterval(tic, 1000);

function pintarSeguimiento() {
  const p = pedido;
  seguimiento.hidden = !p || !TITULOS[p.estado] || !reciente() || (!ABIERTOS.includes(p.estado) && visto() === p.id);
  if (seguimiento.hidden) return;
  seguimiento.className = p.estado;
  const hora = p.listoAprox && p.listoAprox.toDate ? p.listoAprox.toDate().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "";
  const texto = { nuevo: "Esperando a que el local lo acepte.", preparando: hora ? "Estará listo hacia las " + hora + "." + (p.retraso ? " La cocina ha sumado " + p.retraso + " minutos." : "") : "Lo están preparando.",
    listo: "Di tu código al recogerlo.", entregado: "Que aproveche.", cancelado: p.motivoCancel || "" }[p.estado];
  const resumen = (p.items || []).map(i => i.cant + " × " + (dato(i.id) ? dato(i.id).nombre : i.id) + (i.sin && i.sin.length ? " (sin " + i.sin.join(", ") + ")" : "")).join(", ");
  const boton = (texto, clase, onclick) => el("button", { type: "button", className: clase, textContent: texto, onclick });
  const botones = !ABIERTOS.includes(p.estado)
    ? [boton("Cerrar", "cerrar-pedido", () => { try { localStorage.setItem(VISTO, p.id); } catch (e) {} seguimiento.hidden = true; })]
    : p.estado !== "nuevo" ? []
    : confirmando ? [el("b", { textContent: "¿Anular el pedido?" }), boton("✓ Sí", "cerrar-pedido", anular), boton("✕ No", "cerrar-pedido", () => { confirmando = false; pintar(); })]
    : [boton("Anular pedido", "cerrar-pedido", () => { confirmando = true; falloAnular = ""; pintar(); })];
  seguimiento.replaceChildren(el("div", { className: "caja", role: "status" },
    el("h2", { textContent: TITULOS[p.estado] }),
    el("b", { className: "codigo", textContent: p.codigo }),
    ...(quedan() === null ? [] : [el("p", { id: "cuenta-atras", ariaLive: "off" })]),
    el("p", { textContent: texto, className: p.estado === "cancelado" && texto ? "motivo-anulado" : "" }),
    el("p", { className: "nota", textContent: resumen + (typeof p.totalReal === "number" ? " · Total " + eur(p.totalReal) : "") }),
    el("p", { className: "nota", textContent: ABIERTOS.includes(p.estado) ? "Puedes cerrar esta página y volver para ver cómo va." : "" }),
    el("p", { className: "nota", textContent: falloAnular }),
    el("div", { className: "botones" }, ...botones),
    ...(ABIERTOS.includes(p.estado) ? [el("button", { type: "button", className: "cerrar-pedido sonido", textContent: conSonido ? "Sonido: sí" : "Sonido: no", ariaPressed: conSonido, onclick: () => {
      conSonido = !conSonido;
      try { localStorage.setItem("alcor_sonido", conSonido ? "1" : "0"); } catch (e) {}
      if (conSonido) { preparar(); setTimeout(() => sonar("enviado"), 100); }
      pintar();
    } })] : [])));
  tic();
}

let anulando = false;
async function anular() {
  if (anulando || !pedido) return;
  anulando = true;
  const id = pedido.id;
  confirmando = false;
  try { await setDoc(doc(db, "alcor_pedidos", id), { estado: "cancelado" }, { merge: true }); }
  catch (e) { falloAnular = "No se ha podido anular: puede que ya esté en cocina."; }
  anulando = false;
  pintar();
}

// Sonidos del cliente. El navegador solo deja sonar tras un toque: se prepara con el primero.
const leerSonido = () => { try { return localStorage.getItem("alcor_sonido") !== "0"; } catch (e) { return true; } };
let conSonido = leerSonido(), audio = null;
function preparar() {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== "running") audio.resume();
  } catch (e) {}
}
document.addEventListener("pointerdown", () => { if (conSonido) preparar(); });
function sonar(nombre) {
  if (!conSonido) return;
  tocar(audio, nombre, 60);
  if (nombre === "listo" && navigator.vibrate) navigator.vibrate([300, 150, 300]);
}
// Solo suena cuando algo cambia mientras se está mirando, no al abrir la página.
function avisarCambio(antes, ahora) {
  if (!antes || !ahora || antes.id !== ahora.id) return;
  if (antes.estado !== ahora.estado) sonar(ahora.estado);
  else if ((ahora.retraso || 0) > (antes.retraso || 0)) sonar("retraso");
}

function seguir(u) {
  if (pararActivo) pararActivo();
  if (pararPedido) pararPedido();
  pararActivo = pararPedido = pedido = null;
  confirmando = false; falloAnular = "";
  if (!u) return;
  pararActivo = onSnapshot(activoDoc(u.uid), a => {
    const id = (a.data() || {}).pedido;
    if (pararPedido) pararPedido();
    pararPedido = null;
    if (!id) { pedido = null; return pintar(); }
    pararPedido = onSnapshot(doc(db, "alcor_pedidos", id), d => {
      const antes = pedido;
      pedido = d.data() ? { ...d.data(), id } : null;
      avisarCambio(antes, pedido);
      pintar();
    }, () => { pedido = null; pintar(); });
  }, () => {});
}

const barra = el("button", { type: "button", id: "barra-pedido", hidden: true });
const dialogo = el("dialog", { id: "pedido" });
dialogo.innerHTML = `<h2>Tu pedido para recoger</h2>
  <p class="nota" id="p-aviso" role="status"></p>
  <div id="p-cuerpo">
    <div id="p-lineas"></div>
    <p><b>Total estimado: <span id="p-total"></span></b><br><span class="nota">El precio final lo confirma el local. Se paga al recoger.</span></p>
    <label for="p-nota"><b>Nota para cocina</b></label>
    <textarea id="p-nota" maxlength="160" rows="2" placeholder="Por ejemplo: sin huevo en el salmorejo"></textarea>
    <p class="nota">Si tienes una alergia o intolerancia, confírmala también en barra.</p>
    <fieldset><legend>Cómo pagarás</legend><label><input type="radio" name="p-pago" value="efectivo" checked> Efectivo</label><label><input type="radio" name="p-pago" value="tarjeta"> Tarjeta</label></fieldset>
    <p class="nota">Al enviar guardamos tu nombre de pila, el pedido y la nota; los ve el local.</p>
  </div>
  <p class="nota" id="p-error" role="alert"></p>
  <div class="pie-pedido"><button type="button" class="cerrar-pedido" id="p-cerrar">Cerrar</button><button type="button" class="boton" id="p-enviar"></button></div>`;
document.body.append(barra, dialogo);

function pintar() {
  tarjetas();
  const n = unidades();
  const marcha = enMarcha();
  barra.hidden = !n && !marcha;
  document.body.classList.toggle("con-pedido", !barra.hidden);
  barra.textContent = n ? `Ver pedido (${n}) · ${eur(total())}` : marcha ? textoBarra() : "";
  pintarSeguimiento();
  $("p-cuerpo").hidden = !n;
  $("p-enviar").hidden = !n;
  $("p-total").textContent = eur(total());
  const sinPedidos = modo === "pausado" || modo === "cerrado";
  const agotado = lineas().some(([id]) => dato(id).agotado);
  $("p-aviso").textContent = !n ? "Tu pedido está vacío."
    : marcha ? `Ya tienes un pedido en marcha (${pedido.codigo}). Recógelo o anúlalo antes de enviar otro.`
    : modo === "cerrado" ? "Ahora mismo estamos cerrados: no se admiten pedidos."
    : modo === "pausado" ? "Ahora mismo no se admiten pedidos. Prueba en un rato."
    : agotado ? "Hay algo agotado hoy: quítalo para poder enviar."
    : modo === "ajetreado" ? "Cocina muy ocupada: puede tardar unos 15 minutos más." : "";
  // El aviso tiene que verse: ámbar si hay demora, rojo si no se puede enviar, verde al confirmarse.
  const grave = !!n && (sinPedidos || marcha || agotado);
  $("p-aviso").className = grave ? "alerta grave" : n && modo === "ajetreado" ? "alerta" : "nota";
  $("p-lineas").replaceChildren(...lineas().map(([id, c]) => {
    const d = dato(id);
    return el("div", { className: "linea" },
      el("b", { textContent: d.nombre + " · " + eur(d.precio * c) }),
      el("small", { textContent: (d.agotado ? "Agotado hoy. " : "") + (d.alergenos.length ? "Contiene: " + d.alergenos.join(", ") : "Sin alérgenos declarados") }),
      el("span", { className: "cant" }, ...selector(id)),
      ...personalizar(id));
  }));
  $("p-enviar").disabled = enviando || agotado || marcha || sinPedidos;
  $("p-enviar").textContent = enviando ? "Enviando…" : usuario ? "Enviar pedido" : "Entrar con Google y enviar";
}

// Código de recogida: 32 letras y números sin los que se confunden (O, 0, I, 1).
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codigoNuevo = () => "R-" + Array.from(crypto.getRandomValues(new Uint8Array(3)), b => LETRAS[b % 32]).join("");
const hoy = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, "0")).join("-"); };

async function enviar() {
  if (enviando) return;
  $("p-error").textContent = "";
  enviando = true;
  pintar();
  try {
    const u = usuario || (await entrar()).user;
    // Mientras elegía la cuenta ha podido pausarse la cocina o agotarse algo: el aviso ya lo explica.
    if (!lineas().length || modo === "pausado" || modo === "cerrado" || lineas().some(([id]) => dato(id).agotado)) { enviando = false; return pintar(); }
    const codigo = codigoNuevo(), pedido = doc(collection(db, "alcor_pedidos")), lote = writeBatch(db);
    lote.set(pedido, {
      uid: u.uid, clienteNombre: (u.displayName || "").trim().split(/\s+/)[0].slice(0, 60) || "Cliente", codigo, dia: hoy(),
      items: lineas().map(([id, cant]) => sin[id] && sin[id].length ? { id, cant, sin: sin[id] } : { id, cant }), nota: $("p-nota").value.trim().slice(0, 160),
      pago: dialogo.querySelector("[name=p-pago]:checked").value, tipo: "recoger", estado: "nuevo",
      creado: serverTimestamp(), pagaCon: null, repartidorId: null
    });
    // Las reglas solo dejan un pedido en marcha por cuenta: este documento apunta al último.
    lote.set(activoDoc(u.uid), { pedido: pedido.id, actualizado: serverTimestamp() });
    await lote.commit();
    sonar("enviado");
    carrito = {};
    sin = {};
    abiertas.clear();
    guardar();
    $("p-nota").value = "";
    // Sin pantalla de confirmación: se cierra y se salta arriba, donde sale el pedido con su código.
    dialogo.close();
    scrollTo({ top: 0, behavior: "instant" });
  } catch (e) {
    const c = (e && e.code) || "";
    $("p-error").textContent = c === "permission-denied"
      ? "No se ha podido enviar. Si ya tienes un pedido en marcha, recógelo antes; si acabas de anular uno, espera un par de minutos."
      : c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request"
      ? "No has entrado con Google: el pedido no se ha enviado."
      : "No se ha podido enviar. Revisa la conexión e inténtalo de nuevo.";
  }
  enviando = false;
  pintar();
}

barra.onclick = () => { if (!unidades()) return seguimiento.scrollIntoView(); $("p-error").textContent = ""; pintar(); dialogo.showModal(); };
$("p-cerrar").onclick = () => dialogo.close();
$("p-enviar").onclick = enviar;

onSnapshot(cocinaDoc, d => { modo = (d.data() || {}).modo || "normal"; window.pintarEstado((d.data() || {}).modo); pintar(); }, () => {});
onAuthStateChanged(auth, u => { usuario = u; seguir(u); pintar(); });
const vigia = new MutationObserver(pintar);
["ofertas-lista", "carta-lista"].forEach(id => vigia.observe($(id), { childList: true }));
pintar();
