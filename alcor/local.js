// Datos del local: la web los lee en vivo de Firestore. Si no hay nada guardado, se queda lo que trae la página.
(() => {

const $ = id => document.getElementById(id);
const CLAVE = "alcor_datos";
function aplicar(d) {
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
}
try { const c = JSON.parse(localStorage.getItem(CLAVE)); if (c) aplicar(c); } catch (e) {}
import("./fb.js?v=4").then(({ db, doc, onSnapshot }) => {
  onSnapshot(doc(db, "alcor_local", "datos"), s => {
    const d = s.data();
    if (!d) return;
    aplicar(d);
    try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch (e) {}
  }, () => {});
}, () => {});
})();
