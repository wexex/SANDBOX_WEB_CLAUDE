// Personalización (alcor_local/estilo): ÚNICO sitio que lee lo que se ajusta en el panel y lo aplica a clientes, panel, cocina y privacidad.
// Sin datos, o con el valor de fábrica, se queda lo que trae la página.
(() => {

const FUENTES = { clasica: 'Georgia, serif', moderna: 'system-ui, "Segoe UI", Roboto, sans-serif', elegante: '"Palatino Linotype", Palatino, "Book Antiqua", serif', redondeada: '"Trebuchet MS", "Segoe UI", sans-serif' };
const HEX = /^#[0-9a-fA-F]{6}$/;
const IMG = /^data:image\/(webp|png|jpeg|gif);base64,[A-Za-z0-9+/=]+$/;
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
  const fondo = color("cFondo", "#fff7ea");
  poner("--cal", fondo);
  const tarjeta = color("cTarjeta", "#ffffff");
  poner("--tarjeta", tarjeta);
  const barra = color("cBarra", "#ffffff");
  poner("--barra", barra);
  poner("--barra-pie", barra);
  const texto = color("cTexto", "#34170f"), suave = color("cSuave", "#7c6258");
  poner("--texto", texto);
  poner("--texto-tarjeta", texto);
  poner("--suave", suave);
  poner("--suave-tarjeta", suave);
  poner("--barra-texto", color("cBarraTexto", "#34170f"));
  poner("--marca-nombre", color("cBarraTexto", "#34170f"));
  poner("--plato-nombre", color("cTitulos", "#a3231b"));
  poner("--boton-texto", color("cBotonTexto", "#34170f"));
  poner("--barra-pie-texto", color("cPieTexto", "#f0ddc4"));
  poner("--oliva", color("cWhats", "#2f6b3a"));
  poner("--desplegable", color("cDesplegable", "#ffffff"));

  const actual = document.querySelector("header .emblema");
  const hayLogo = typeof d.logo === "string" && IMG.test(d.logo);
  const esc = hayLogo && typeof d.logoZoom === "number" && d.logoZoom >= 75 && d.logoZoom <= 200
    ? (d.logoZoom < 100 ? d.logoZoom / 100 : 1 + (d.logoZoom - 100) * 0.45 / 100) : 1;
  poner("--logo-zoom", esc !== 1 ? esc.toFixed(3) : "");
  if (actual && hayLogo) {
    const n = Object.assign(document.createElement("img"), { src: d.logo, alt: "" });
    n.className = "emblema";
    n.style.objectFit = "contain";
    actual.replaceWith(n);
  } else if (actual && actual !== emblema) actual.replaceWith(emblema);
  const por = document.querySelector(".portada");
  if (por) por.style.backgroundImage = typeof d.portada === "string" && /^data:image\/(jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(d.portada) ? "url(" + d.portada + ")" : "";
}
// Se pinta al momento con la última copia guardada en el navegador; luego manda Firebase.
// Sin copia (primera visita) la página espera oculta a Firebase, 2,5 s como mucho.
const CLAVE = "alcor_estilo", html = document.documentElement;
const mostrar = () => html.style.removeProperty("visibility");
let copia = null;
try { copia = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
if (copia) aplicar(copia);
else { html.style.visibility = "hidden"; setTimeout(mostrar, 2500); }
let ultimo = JSON.stringify(copia);
import("./fb.js?v=4").then(({ db, doc, onSnapshot }) => {
  onSnapshot(doc(db, "alcor_local", "estilo"), s => {
    const d = s.data() || {}, t = JSON.stringify(d);
    if (t !== ultimo) { ultimo = t; aplicar(d); try { localStorage.setItem(CLAVE, t); } catch (e) { try { localStorage.removeItem(CLAVE); } catch (e2) {} } }
    mostrar();
  }, mostrar);
}, mostrar);
})();
