// Personalización (alcor_local/estilo): ÚNICO sitio que lee lo que se ajusta en el panel y lo aplica a clientes, panel, cocina y privacidad.
// Sin datos, o con el valor de fábrica, se queda lo que trae la página.
import { db, doc, onSnapshot } from "./fb.js?v=4";

const FUENTES = { clasica: 'Georgia, serif', moderna: 'system-ui, "Segoe UI", Roboto, sans-serif', elegante: '"Palatino Linotype", Palatino, "Book Antiqua", serif', redondeada: '"Trebuchet MS", "Segoe UI", sans-serif' };
const HEX = /^#[0-9a-fA-F]{6}$/;
const IMG = /^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/;
const luz = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const raiz = document.documentElement.style;
const poner = (k, v) => { if (v) raiz.setProperty(k, v); else raiz.removeProperty(k); };
const emblema = document.querySelector("header .emblema");

// Red de seguridad: si con los colores elegidos un texto o icono no se distingue de su fondo, se pinta claro u oscuro.
const rgba = s => { const m = (s.match(/[\d.]+/g) || []).map(Number); if (s.startsWith("color(srgb")) for (let i = 0; i < 3; i++) m[i] *= 255; return m; };
const lum = c => { const f = v => (v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function fondoDe(e) {
  for (; e; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.backgroundImage !== "none" || e.matches(".portada")) return null; // sobre foto: no se toca
    const c = rgba(s.backgroundColor);
    if (c.length === 3 || c[3] > 0.5) return c;
  }
  return [255, 255, 255];
}
let activo = false, pendiente = 0;
function legible() {
  pendiente = 0;
  document.querySelectorAll("[data-legible]").forEach(e => { e.style.removeProperty("color"); e.removeAttribute("data-legible"); });
  if (!activo || !document.body) return;
  const malos = [];
  for (const e of document.body.querySelectorAll("*")) {
    if (e.closest("#e-sec-colores, script, style") || e.ownerSVGElement || !e.getClientRects().length) continue;
    const esSvg = e.localName === "svg";
    if (!esSvg && ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
    const obj = esSvg ? e.parentElement : e, f = fondoDe(obj);
    if (f && contraste(rgba(getComputedStyle(obj).color), f) < 2.6) malos.push([obj, contraste([255, 255, 255], f) > contraste([52, 23, 15], f) ? "#ffffff" : "#34170f"]);
  }
  for (const [e, c] of malos) { e.style.setProperty("color", c, "important"); e.setAttribute("data-legible", ""); }
}
const revisar = () => { if (!pendiente) pendiente = setTimeout(legible, 60); };
new MutationObserver(() => { if (activo) revisar(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "open", "aria-pressed"] });

function aplicar(d) {
  const color = (k, base) => HEX.test(d[k] || "") && d[k].toLowerCase() !== base ? d[k] : "";
  poner("--titulo", FUENTES[d.fuente] && d.fuente !== "clasica" ? FUENTES[d.fuente] : "");
  poner("--cuerpo", FUENTES[d.fuenteTexto] && d.fuenteTexto !== "moderna" ? FUENTES[d.fuenteTexto] : "");
  const apoyo = color("cApoyo", "#f2b21b");
  poner("--almagra", color("cTitulos", "#a3231b"));
  poner("--desc", color("cDesc", "#7c6258"));
  poner("--precio", color("cPrecio", "#a3231b"));
  poner("--albero", apoyo);
  poner("--linea", apoyo ? `color-mix(in srgb, ${apoyo} 35%, #fff)` : "");
  poner("--linea-suave", apoyo ? `color-mix(in srgb, ${apoyo} 22%, #fff)` : "");
  const boton = color("cBoton", "#a3231b");
  poner("--boton", boton);
  poner("--boton-texto", boton ? (luz(boton) < 0.6 ? "#ffffff" : "#34170f") : "");
  const fondo = color("cFondo", "#fff7ea");
  poner("--cal", fondo);
  poner("--texto", fondo && luz(fondo) < 0.5 ? "#ffffff" : "");
  const tarjeta = color("cTarjeta", "#ffffff");
  poner("--tarjeta", tarjeta);
  poner("--texto-tarjeta", tarjeta && luz(tarjeta) < 0.5 ? "#ffffff" : "");
  poner("--suave-tarjeta", tarjeta && luz(tarjeta) < 0.5 ? "#d9cfc8" : "");
  const barra = color("cBarra", "#ffffff");
  poner("--barra", barra);
  poner("--barra-texto", barra ? (luz(barra) < 0.5 ? "#ffffff" : "#34170f") : "");
  poner("--barra-pie", barra);
  poner("--barra-pie-texto", barra ? (luz(barra) < 0.5 ? "#ffffff" : "#34170f") : "");

  activo = ["cBarra", "cFondo", "cBoton", "cTitulos", "cDesc", "cPrecio", "cApoyo", "cTarjeta"].some(k => raiz.length && HEX.test(d[k] || ""));
  revisar();

  const actual = document.querySelector("header .emblema");
  if (actual && typeof d.logo === "string" && IMG.test(d.logo)) {
    const n = Object.assign(document.createElement("img"), { src: d.logo, alt: "" });
    n.className = "emblema";
    n.style.objectFit = "contain";
    actual.replaceWith(n);
  } else if (actual && actual !== emblema) actual.replaceWith(emblema);
  const por = document.querySelector(".portada");
  if (por) por.style.backgroundImage = typeof d.portada === "string" && /^data:image\/(jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(d.portada) ? "url(" + d.portada + ")" : "";
}
onSnapshot(doc(db, "alcor_local", "estilo"), s => aplicar(s.data() || {}), () => {});
