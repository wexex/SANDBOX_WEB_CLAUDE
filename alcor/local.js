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
  // Un color igual al de fábrica no se aplica: así cada elemento conserva su aspecto original.
  const color = (k, base) => HEX.test(d[k] || "") && d[k].toLowerCase() !== base ? d[k] : "";
  poner("--almagra", color("cTitulos", "#a3231b"));
  poner("--albero", color("cApoyo", "#f2b21b"));
  const boton = color("cBoton", "#a3231b");
  poner("--boton", boton);
  poner("--boton-texto", boton ? (luz(boton) < 0.6 ? "#ffffff" : "#34170f") : "");
  const fondo = color("cFondo", "#fff7ea");
  const tarjeta = color("cTarjeta", "#ffffff");
  poner("--tarjeta", tarjeta);
  poner("--texto-tarjeta", tarjeta && luz(tarjeta) < 0.5 ? "#ffffff" : "");
  poner("--suave-tarjeta", tarjeta && luz(tarjeta) < 0.5 ? "#d9cfc8" : "");
  poner("--cal", fondo);
  poner("--texto", fondo && luz(fondo) < 0.5 ? "#ffffff" : "");
  const barra = color("cBarra", "#ffffff");
  poner("--barra", barra);
  poner("--barra-texto", barra && luz(barra) < 0.5 ? "#ffffff" : "");
  poner("--barra-pie", barra);
  poner("--barra-pie-texto", barra ? (luz(barra) < 0.5 ? "#ffffff" : "#34170f") : "");
  const img = /^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/;
  const actual = document.querySelector(".marca .emblema");
  if (typeof d.logo === "string" && img.test(d.logo)) {
    const n = Object.assign(document.createElement("img"), { src: d.logo, alt: "" });
    n.className = "emblema";
    n.style.objectFit = "contain";
    actual.replaceWith(n);
  } else if (actual !== emblema) actual.replaceWith(emblema);
  const por = document.querySelector(".portada");
  if (por) por.style.backgroundImage = typeof d.portada === "string" && /^data:image\/(jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(d.portada) ? "url(" + d.portada + ")" : "";
}, () => {});
