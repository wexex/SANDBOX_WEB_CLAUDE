// Pantalla de cocina (solo la cuenta del local). Los precios se calculan aquí: el cliente no envía ninguno.
import { auth, db, entrar, seguirRol, signOut, onAuthStateChanged, cocinaDoc, setDoc, onSnapshot, serverTimestamp, mensajeError } from "./fb.js?v=4";
import { tocar } from "./sonidos.js?v=1";
import { tablero } from "./pedidos.js?v=2";

const $ = id => document.getElementById(id);
const fecha = t => t && t.toDate ? t.toDate() : new Date();
const fallo = e => { $("error").textContent = mensajeError(e); };

let paradas = [], modo = "normal", rol = null, paraRol = () => {};
const EN_COCINA = ["admin", "subadmin", "cocina"];
const comandas = tablero({
  bloqueado: () => rol === "subadmin",
  ajetreado: () => modo === "ajetreado",
  fuera: t => { $("error").textContent = t; },
  alPintar: listas => {
    document.title = (listas.nuevo.length ? `(${listas.nuevo.length}) ` : "") + "Cocina · La Alcorería";
    pintarEstados();
  },
  alLlegar: () => pitido(),
  alAnular: () => sonar("anulado")
});
// Con el local cerrado solo se reabre desde el panel.
function pintarEstados() {
  document.querySelectorAll("[data-modo]").forEach(b => {
    b.setAttribute("aria-pressed", b.dataset.modo === modo);
    b.disabled = modo === "cerrado" || rol === "subadmin";
  });
}

// Avisos: el navegador solo deja sonar después de un toque.
let audio = null, pantalla = null;
const hayNuevos = () => comandas.activos().some(p => p.estado === "nuevo");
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
  const tarde = comandas.activos().filter(p => p.estado === "preparando" && p.listoAprox && fecha(p.listoAprox) < Date.now() && !retrasados.has(p.id));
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

document.querySelectorAll("[data-modo]").forEach(b => {
  // Pulsar el que está puesto lo quita: se vuelve a «Abierto».
  b.onclick = () => setDoc(cocinaDoc, { modo: modo === b.dataset.modo ? "normal" : b.dataset.modo, actualizado: serverTimestamp() }).catch(fallo);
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
  const dentro = EN_COCINA.includes(rol);
  $("fuera").hidden = dentro;
  $("dentro").hidden = $("barra").hidden = !dentro;
  $("b-panel").hidden = !(rol === "admin" || rol === "subadmin");
  $("fuera-texto").textContent = u && !dentro ? "Esta cuenta no tiene acceso a la cocina." : "Solo para el personal del local.";
  if (!dentro) return comandas.parar();
  paradas = [onSnapshot(cocinaDoc, d => { modo = (d.data() || {}).modo || "normal"; pintarEstados(); comandas.pintar(); }, fallo)];
  comandas.empezar();
}
pintarEstados();
