// Panel y cocina: los colores de Personalización (alcor_local/estilo). Sin datos o con el color de fábrica, cada pantalla se queda como está.
import { db, doc, onSnapshot } from "./fb.js?v=4";

const enCocina = !!document.getElementById("barra");
const css = document.createElement("style");
css.textContent = `
  body { color:var(--texto,var(--tinta)); }
  header { background:var(--barra,${enCocina ? "#fff" : "var(--tinta)"}); }
  header .marca { color:var(--barra-texto,${enCocina ? "var(--almagra)" : "#fff"}); }
  header .marca small, header .donde { color:var(--barra-texto,${enCocina ? "var(--tinta)" : "var(--albero)"}); }
  .caja, .pedido, button.grupo { background:var(--tarjeta,#fff); }
  .caja, .pedido { color:var(--texto-tarjeta,var(--tinta)); --suave:var(--suave-tarjeta,#7c6258); }
  input, select, textarea, .cifras div, #menu, #menu-cuenta, .paleta-col, .fuente-lista, .pedido button, .pedido .nota-cliente { color:var(--tinta); --suave:#7c6258; }
  .pedido.tarde { color:var(--tinta); --suave:#7c6258; }
  #barra button:where(:not([data-modo],.principal)) { color:var(--tinta); }
  button:where(:not(.claro,.icono,.grupo,.tec,.tec-no,.fuente-btn,.fuente-op,#b-abierto,#foto,.cuenta)):where(:not(#barra *, #menu *, #menu-cuenta *, .pedido *, .paleta-col *, .galeria *, [aria-pressed])) { background-color:var(--boton,${enCocina ? "#fff" : "var(--almagra)"}); }
  header a.ver-web, header a.ver-web:hover, #b-panel, #b-panel:hover, button.principal, #barra button.principal, .pedido button.principal { background:var(--boton,var(--albero)); color:var(--boton-texto,var(--tinta)); }
  #b-panel, #b-panel:hover, button.principal, #barra button.principal, .pedido button.principal { border-color:var(--boton,var(--albero)); }
`;
document.head.append(css);

const HEX = /^#[0-9a-fA-F]{6}$/;
const luz = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const raiz = document.documentElement.style;
const poner = (k, v) => { if (v) raiz.setProperty(k, v); else raiz.removeProperty(k); };
function aplicar(d) {
  const color = (k, base) => HEX.test(d[k] || "") && d[k].toLowerCase() !== base ? d[k] : "";
  const texto = c => c ? (luz(c) < 0.6 ? "#ffffff" : "#34170f") : "";
  poner("--almagra", color("cTitulos", "#a3231b"));
  poner("--albero", color("cApoyo", "#f2b21b"));
  const boton = color("cBoton", "#a3231b"), fondo = color("cFondo", "#fff7ea"), tarjeta = color("cTarjeta", "#ffffff"), barra = color("cBarra", "#ffffff");
  poner("--boton", boton);
  poner("--boton-texto", texto(boton));
  poner("--cal", fondo);
  poner("--texto", fondo && luz(fondo) < 0.5 ? "#ffffff" : "");
  poner("--tarjeta", tarjeta);
  poner("--texto-tarjeta", tarjeta && luz(tarjeta) < 0.5 ? "#ffffff" : "");
  poner("--suave-tarjeta", tarjeta && luz(tarjeta) < 0.5 ? "#d9cfc8" : "");
  poner("--barra", barra);
  poner("--barra-texto", texto(barra));
}
onSnapshot(doc(db, "alcor_local", "estilo"), s => aplicar(s.data() || {}), () => {});
