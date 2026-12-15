// Datos del local: la web los lee en vivo de Firestore. Si no hay nada guardado, se queda lo que trae la página.
import { db, doc, onSnapshot } from "./fb.js?v=4";

const $ = id => document.getElementById(id);
onSnapshot(doc(db, "alcor_local", "datos"), s => {
  const d = s.data();
  if (!d) return;
  if (d.nombre) {
    $("l-nombre").textContent = d.nombre;
    document.querySelector(".marca").setAttribute("aria-label", d.nombre + ", inicio");
    document.title = d.nombre + (d.lema ? " · " + d.lema : "");
    const pie = document.querySelector(".pie");
    if (pie) pie.firstChild.textContent = pie.firstChild.textContent.replace(/^[^·]*/, d.nombre + " ");
  }
  if (d.lema) $("l-lema").textContent = d.lema;
  if (d.dir) {
    $("l-dir").textContent = d.dir;
    window.ALCOR_MAPA = encodeURIComponent(d.dir);
  }
  if (d.horario) $("l-horario").textContent = d.horario;
  if (d.tel) {
    const n = d.tel.replace(/^\+/, "");
    const completo = n.length === 9 ? "34" + n : n;
    $("l-tel").href = "tel:+" + completo;
    $("l-wa").href = "https://wa.me/" + completo + "?text=Hola%2C%20quiero%20hacer%20una%20consulta.";
  }
}, () => {});

// Personalización (alcor_local/estilo): logo, portada, colores y letras. Sin datos, se queda lo de fábrica.
const FUENTES = { clasica: 'Georgia, serif', moderna: 'system-ui, "Segoe UI", Roboto, sans-serif', elegante: '"Palatino Linotype", Palatino, "Book Antiqua", serif', redondeada: '"Trebuchet MS", "Segoe UI", sans-serif' };
const HEX = /^#[0-9a-fA-F]{6}$/;
const luz = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const emblema = document.querySelector(".marca .emblema");
const raiz = document.documentElement.style;
const poner = (nombre, valor) => { if (valor) raiz.setProperty(nombre, valor); else raiz.removeProperty(nombre); };
onSnapshot(doc(db, "alcor_local", "estilo"), s => {
  const d = s.data() || {};
  poner("--titulo", FUENTES[d.fuente] && d.fuente !== "clasica" ? FUENTES[d.fuente] : "");
  poner("--cuerpo", FUENTES[d.fuenteTexto] && d.fuenteTexto !== "moderna" ? FUENTES[d.fuenteTexto] : "");
  poner("--almagra", HEX.test(d.cTitulos || "") ? d.cTitulos : "");
  poner("--albero", HEX.test(d.cApoyo || "") ? d.cApoyo : "");
  poner("--boton", HEX.test(d.cBoton || "") ? d.cBoton : "");
  poner("--cal", HEX.test(d.cFondo || "") && luz(d.cFondo) >= 0.6 ? d.cFondo : "");
  poner("--barra", HEX.test(d.cBarra || "") ? d.cBarra : "");
  poner("--barra-texto", HEX.test(d.cBarra || "") && luz(d.cBarra) < 0.5 ? "#ffffff" : "");
  const img = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
  const actual = document.querySelector(".marca .emblema");
  if (typeof d.logo === "string" && img.test(d.logo)) {
    const n = Object.assign(document.createElement("img"), { src: d.logo, alt: "" });
    n.className = "emblema";
    n.style.objectFit = "contain";
    actual.replaceWith(n);
  } else if (actual !== emblema) actual.replaceWith(emblema);
  const por = document.querySelector(".portada");
  if (por) por.style.backgroundImage = typeof d.portada === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.portada) ? "url(" + d.portada + ")" : "";
}, () => {});
