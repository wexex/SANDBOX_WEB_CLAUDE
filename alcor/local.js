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
  if (/^#[0-9a-fA-F]{6}$/.test(d.c1 || "")) document.documentElement.style.setProperty("--almagra", d.c1);
  if (/^#[0-9a-fA-F]{6}$/.test(d.c2 || "")) document.documentElement.style.setProperty("--albero", d.c2);
}, () => {});

// Logo y letra de los títulos (alcor_local/estilo). Sin datos, se queda lo de fábrica.
const FUENTES = { clasica: 'Georgia, serif', moderna: 'system-ui, "Segoe UI", Roboto, sans-serif', elegante: '"Palatino Linotype", Palatino, "Book Antiqua", serif', redondeada: '"Trebuchet MS", "Segoe UI", sans-serif' };
const emblema = document.querySelector(".marca .emblema");
onSnapshot(doc(db, "alcor_local", "estilo"), s => {
  const d = s.data() || {};
  document.documentElement.style.setProperty("--titulo", FUENTES[d.fuente] || FUENTES.clasica);
  const actual = document.querySelector(".marca .emblema");
  const bueno = typeof d.logo === "string" && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(d.logo);
  if (bueno) {
    const img = Object.assign(document.createElement("img"), { src: d.logo, alt: "" });
    img.className = "emblema";
    img.style.objectFit = "contain";
    actual.replaceWith(img);
  } else if (actual !== emblema) actual.replaceWith(emblema);
}, () => {});
