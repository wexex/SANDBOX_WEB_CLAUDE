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
