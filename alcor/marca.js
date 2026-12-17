// Nombre y lema del local en privacidad, cocina y panel: se ponen en [data-nombre] y [data-lema]. Vacío = lo que trae la página.
(() => {
  const CLAVE = "alcor_datos", titulo = document.title;
  const sitios = [...document.querySelectorAll("[data-nombre], [data-lema]")].map(e => [e, "nombre" in e.dataset ? "nombre" : "lema", e.textContent]);
  function aplicar(d) {
    for (const [e, k, fabrica] of sitios) e.textContent = d[k] || fabrica;
    document.title = d.nombre ? titulo.replace("La Alcorería", () => d.nombre) : titulo;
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
