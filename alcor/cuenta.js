// Cuenta de cliente y cartón de sellos. Los sellos y canjes solo los escribe el negocio (lo imponen las reglas de Firestore).
import { SELLOS_POR_PREMIO, auth, db, entrar, esDueno, seguirRol, sub, delMes, cartaDoc, mes, premios, mensajeError, signOut, onAuthStateChanged, doc, setDoc, getDocs, onSnapshot, serverTimestamp } from "./fb.js?v=4";

const $ = id => document.getElementById(id);
const tarjeta = uid => doc(db, "alcor_tarjetas", uid);
const fallo = e => { $("cuenta-error").textContent = mensajeError(e); };

// Precios y platos agotados que marca el local.
onSnapshot(cartaDoc, d => window.aplicarCarta((d.data() || {}).platos || {}, (d.data() || {}).categorias), () => {});

const SVG_SELLO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.2 1.8"/><circle cx="12" cy="12" r="6.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8.8 12.2l2.2 2.2 4.4-4.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SVG_PREMIO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm-8 12h16M5 17a7 7 0 0 1 14 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 19.5h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function carton(sellos, canjes) {
  const libres = premios(sellos, canjes);
  const enCarton = sellos && sellos % SELLOS_POR_PREMIO === 0 && libres ? SELLOS_POR_PREMIO : sellos % SELLOS_POR_PREMIO;
  $("sellos").innerHTML = Array.from({ length: SELLOS_POR_PREMIO }, (_, i) => {
    if (i < enCarton) return `<span class="lleno" aria-label="Sello ${i + 1}">${SVG_SELLO}</span>`;
    if (i === SELLOS_POR_PREMIO - 1) return `<span class="premio" aria-label="Plato gratis">${SVG_PREMIO}</span>`;
    return `<span>${i + 1}</span>`;
  }).join("");
  const canjeado = sellos && sellos % SELLOS_POR_PREMIO === 0 && !libres && canjes;  // ya canjeó el plato de este mes
  $("sellos-texto").textContent = libres
    ? `¡Enhorabuena! Tienes ${libres} plato${libres > 1 ? "s" : ""} gratis. Enseña tu código al pedirlo. Válido hasta el último día de ${mes}; si no lo canjeas, se pierde.`
    : canjeado ? `Canjeaste tu plato gratis en ${mes}. Los sellos que sumes ahora empiezan de cero.`
    : `Llevas ${sellos} sello${sellos === 1 ? "" : "s"} en ${mes}. Te faltan ${SELLOS_POR_PREMIO - enCarton} para un plato gratis.`;
}
// Quien no ha iniciado sesión no tiene sellos: ve un cartón de muestra y la ventaja.
function muestra(esCliente) {
  $("titulo-carton").textContent = esCliente ? "Tu cartón de sellos" : "Ventajas de tener cuenta";
  $("ventaja").hidden = esCliente;
  $("sellos-texto").hidden = !esCliente;
  if (!esCliente) $("sellos").innerHTML = Array.from({ length: SELLOS_POR_PREMIO }, (_, i) => i === SELLOS_POR_PREMIO - 1 ? `<span class="premio" aria-label="Plato gratis">${SVG_PREMIO}</span>` : `<span>${i + 1}</span>`).join("");
}
muestra(false);

let paradas = [];
const parar = () => { paradas.forEach(f => f()); paradas = []; };

const acceder = () => { $("cuenta-error").textContent = ""; entrar().catch(e => { fallo(e); $("micarton").scrollIntoView(); }); };
$("b-entrar").onclick = acceder;

// Ventana de opciones del botón de la barra.
const menu = (abrir) => { $("menu-cuenta").hidden = !abrir; $("b-cuenta").setAttribute("aria-expanded", abrir); };
$("b-cuenta").onclick = e => { e.preventDefault(); menu($("menu-cuenta").hidden); };
document.addEventListener("click", e => { if (!e.target.closest("#b-cuenta")) menu(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
$("m-entrar").onclick = $("m-cambiar").onclick = acceder;
$("m-salir").onclick = () => signOut(auth);
function pintarMenu(u) {
  $("m-correo").textContent = u ? u.email : "No has entrado";
  $("m-entrar").hidden = !!u;
  $("m-carton").textContent = u ? "Mi cartón de sellos" : "Ventajas de tener cuenta";
  $("m-cambiar").hidden = $("m-salir").hidden = !u;
}
pintarMenu(null);
// Los botones de la barra según el rol de la cuenta.
let paraRol = () => {};
function pintarRol(rol) {
  const panel = rol === "admin" || rol === "subadmin";
  $("b-panel").hidden = $("ir-panel").hidden = !panel;
  $("b-cocina").hidden = rol !== "cocina";
}
// Marco redondo como el del panel: foto de la cuenta, o rojo y vacío sin sesión.
const ICONO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.7-8 6v1h16v-1c0-3.3-3.6-6-8-6z"/></svg>';
const GOOGLE = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2 5-4.4 6.6v5.5h7.1C42.7 36.700 45 31.100 45 24.500z"/><path fill="#34A853" d="M24 46c5.9 0 10.900-2 14.500-5.400l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.800-12.200-9H4.500v5.700C8.100 41 15.500 46 24 46z"/><path fill="#FBBC05" d="M11.8 28.200a13.200 13.200 0 0 1 0-8.4v-5.700H4.500a22 22 0 0 0 0 19.800z"/><path fill="#EA4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300C34.900 4.200 29.900 2 24 2 15.500 2 8.100 7 4.500 14.100l7.300 5.700c1.700-5.200 6.500-9 12.200-9z"/></svg>';
function pintarFoto(u) {
  const b = $("b-cuenta");
  b.classList.toggle("sin-sesion", !u);
  b.title = u ? "Sesión iniciada: " + u.email : "Sin sesión · pulsa para entrar";
  b.setAttribute("aria-label", u ? "Menú de la cuenta " + u.email : "Sin sesión: entrar con Google");
  b.innerHTML = u ? ICONO : GOOGLE;
  if (!u || !u.photoURL) return;
  const img = Object.assign(new Image(), { alt: "", referrerPolicy: "no-referrer" });
  img.onload = () => b.replaceChildren(img);
  img.src = u.photoURL;
}

onAuthStateChanged(auth, async u => {
  parar();
  $("sin-sesion").hidden = !!u;
  $("con-sesion").hidden = !u;
  paraRol();
  pintarRol(null);
  paraRol = seguirRol(u, pintarRol);
  $("correo").textContent = u ? "Cuenta: " + u.email : "";
  // El dueño también tiene cartón, para probarlo consigo mismo.
  $("datos-cliente").hidden = !u;
  muestra(!!u);
  $("cuenta-error").textContent = "";
  pintarFoto(u);
  pintarMenu(u);
  if (!u) return;
  carton(0, 0);
  const codigo = u.uid.slice(0, 6).toUpperCase();
  $("codigo").textContent = codigo;
  const ficha = { nombre: (u.displayName || "Cliente").split(" ")[0].slice(0, 60), codigo, actualizado: serverTimestamp() };
  try {
    // El correo sirve al local para distinguir a los clientes. Si las reglas aún no lo admiten, se guarda sin él.
    try { await setDoc(tarjeta(u.uid), { ...ficha, correo: u.email }); }
    catch (e) { if (e.code !== "permission-denied") throw e; await setDoc(tarjeta(u.uid), ficha); }
  } catch (e) { return fallo(e); }
  let s = 0, c = 0;
  paradas = [
    onSnapshot(delMes(u.uid, "sellos"), q => { s = q.size; carton(s, c); }, fallo),
    onSnapshot(delMes(u.uid, "canjes"), q => { c = q.size; carton(s, c); }, fallo)
  ];
});
