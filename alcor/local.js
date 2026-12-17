// Datos del local: la web los lee en vivo de Firestore. Si no hay nada guardado, se queda lo que trae la página.
(() => {

const $ = id => document.getElementById(id);
const CLAVE = "alcor_datos";
const marca = document.querySelector(".marca"), pie = document.querySelector(".pie");
// Lo que trae la página: a esto se vuelve si un campo se deja vacío.
const F = { titular: $("l-titular").textContent, frase: $("l-frase").textContent, nombre: $("l-nombre").textContent, lema: $("l-lema").textContent, dir: $("l-dir").textContent, horario: $("l-horario").textContent,
  tel: $("l-tel").getAttribute("href"), wa: $("l-wa").getAttribute("href"), aria: marca.getAttribute("aria-label"), titulo: document.title, pie: pie ? pie.firstChild.textContent : "" };
function aplicar(d) {
  $("l-nombre").textContent = d.nombre || F.nombre;
  marca.setAttribute("aria-label", d.nombre ? d.nombre + ", inicio" : F.aria);
  document.title = d.nombre ? d.nombre + (d.lema ? " · " + d.lema : "") : F.titulo;
  if (pie) pie.firstChild.textContent = d.nombre ? F.pie.replace(/^[^·]*/, d.nombre + " ") : F.pie;
  $("l-lema").textContent = d.lema || F.lema;
  $("l-titular").textContent = d.titular || F.titular;
  $("l-frase").textContent = d.frase || F.frase;
  $("l-dir").textContent = d.dir || F.dir;
  if (d.dir) window.ALCOR_MAPA = encodeURIComponent(d.dir); else delete window.ALCOR_MAPA;
  $("l-horario").textContent = d.horario || F.horario;
  const n = (d.tel || "").replace(/^\+/, ""), completo = n.length === 9 ? "34" + n : n;
  $("l-tel").setAttribute("href", n ? "tel:+" + completo : F.tel);
  $("l-wa").setAttribute("href", n ? "https://wa.me/" + completo + "?text=Hola%2C%20quiero%20hacer%20una%20consulta." : F.wa);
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
