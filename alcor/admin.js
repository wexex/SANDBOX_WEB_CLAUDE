// Panel del dueño. Lo que protege los datos son las reglas de Firestore, no esta página.
import { auth, db, entrar, esDueno, seguirRol, rolDoc, cocinaDoc, sub, delMes, cartaDoc, mes, premios, mensajeError, signOut, onAuthStateChanged, collection, doc, addDoc, setDoc, deleteDoc, getDocs, onSnapshot, serverTimestamp, query, orderBy, limit, where, registrar, NEGOCIO } from "./fb.js?v=4";
import { startAfter } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";
import { tablero } from "./pedidos.js?v=4";

const $ = id => document.getElementById(id);
const fallo = e => { $("aviso").textContent = mensajeError(e); };
const nodo = (etiqueta, texto, clase) => Object.assign(document.createElement(etiqueta), { textContent: texto || "", className: clase || "" });
let clientes = [], pararCarta = null, busqueda = "", orden = "sellos", reordenar = true, ordenIds = [];
let rol = null, paraRol = () => {}, pararEstado = null, roles = {}, asignar = "", modo = "normal";
// Listos y cerrados de hoy: se entrega y se cobra desde el panel.
const comandas = tablero({
  bloqueado: () => rol !== "admin",
  fuera: t => { $("aviso").textContent = t; },
  alEntregar: () => cargarClientes().catch(fallo)
});
// El interruptor enseña el estado del local: también si la cocina pone Ajetreado o Pausado.
const ESTADOS = { normal: "Abierto", ajetreado: "Ajetreado", pausado: "Pausado", cerrado: "Cerrado" };
function pintarEstado() {
  const sw = $("b-abierto"), texto = ESTADOS[modo] || ESTADOS.normal;
  sw.className = modo;
  sw.setAttribute("aria-checked", modo !== "cerrado");
  sw.querySelector("span").textContent = texto;
  sw.title = sw.ariaLabel = "Local " + texto.toLowerCase() + (modo === "cerrado" ? ": pulsa para abrir" : ": pulsa para cerrar");
}
const NOMBRES_ROL = { admin: "admin", subadmin: "subadmin", cocina: "cocina" };
// El subadmin lo ve todo, pero no toca nada.
function soloLectura() {
  if (rol !== "subadmin") return;
  document.querySelectorAll("#b-abierto, #roles button, #clientes button, #carta button, #carta input, #carta select, #nuevo-plato input, #nuevo-plato button, #nuevo-plato select, #guardar, #local input, #l-guardar, #estilo button, #estilo select, #estilo input").forEach(x => { x.disabled = true; });
}
const ORDENES = {
  nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
  sellos: (a, b) => b.sellos - a.sellos,
  gratis: (a, b) => b.libres - a.libres || b.sellos - a.sellos,
};
document.querySelectorAll(".ordenar button").forEach(b => b.onclick = () => { orden = b.dataset.orden; reordenar = true; pintarClientes(); });

async function cargarClientes() {
  const q = await getDocs(collection(db, "alcor_tarjetas"));
  // Sin las reglas nuevas publicadas no se pueden leer los roles: la lista sale igual.
  try { roles = Object.fromEntries((await getDocs(collection(db, "alcor_roles"))).docs.map(d => [d.id, d.data().rol])); }
  catch (e) { roles = {}; }
  clientes = await Promise.all(q.docs.map(async d => {
    const [s, c] = await Promise.all([getDocs(delMes(d.id, "sellos")), getDocs(delMes(d.id, "canjes"))]);
    return { uid: d.id, nombre: d.data().nombre, correo: d.data().correo || "", codigo: d.data().codigo, sellos: s.size, libres: premios(s.size, c.size) };
  }));
  pintarClientes();
}

// Iconos propios (en la web no van emojis).
const TICKET = "M2 5h20v4.500a2.500 2.500 0 0 0 0 5V19H2v-4.500a2.500 2.500 0 0 0 0-5z";
const ICONOS = {
  marcar: `<path d="${TICKET}"/><path d="M12 8.500v7M8.500 12h7"/>`,
  desmarcar: `<path d="${TICKET}"/><path d="M8.500 12h7"/>`,
  eliminar: '<path d="M6 6l12 12M18 6L6 18"/>',
  reiniciar: '<path d="M4 12a8 8 0 1 0 2.5-5.800"/><path d="M4 4v4.500h4.500"/>',
  confirmar: '<path d="M5 12.500l4.500 4.500L19 7.500"/>'
};
function botonIcono(icono, titulo) {
  const b = Object.assign(nodo("button", "", "icono " + icono), { type: "button", title: titulo });
  b.setAttribute("aria-label", titulo);
  b.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[icono]}</svg>`;
  return b;
}
// El primer botón solo enseña la confirmación a su lado; nada se borra hasta pulsarla.
function conConfirmacion(icono, titulo, accion) {
  const grupo = nodo("div", "", "grupo"), pedir = botonIcono(icono, titulo), si = botonIcono("confirmar", "Confirmar: " + titulo);
  // La confirmación sale al otro lado y con su hueco ya reservado: nada se mueve y nunca queda debajo del ratón.
  si.classList.add("oculto");
  pedir.onclick = () => {
    const abrir = si.classList.contains("oculto");
    document.querySelectorAll("#clientes .confirmar").forEach(x => x.classList.add("oculto"));
    si.classList.toggle("oculto", !abrir);
  };
  si.onclick = async () => {
    si.disabled = pedir.disabled = true;
    try { await accion(); await cargarClientes(); }
    catch (e) { fallo(e); si.disabled = pedir.disabled = false; }
  };
  grupo.append(si, pedir);
  return grupo;
}
async function vaciar(uid) {
  for (const coleccion of ["sellos", "canjes"])
    await Promise.all((await getDocs(sub(uid, coleccion))).docs.map(d => deleteDoc(d.ref)));
}

function pintarClientes() {
  $("n-clientes").textContent = $("n-lista").textContent = clientes.length;
  $("n-sellos").textContent = clientes.reduce((t, c) => t + c.sellos, 0);
  $("n-premios").textContent = clientes.reduce((t, c) => t + c.libres, 0);
  const q = busqueda;
  const lista = clientes.filter(c => (c.codigo + " " + c.nombre + " " + c.correo).toLowerCase().includes(q)).sort(ORDENES[orden]);
  // Al marcar un sello la lista NO se reordena: solo al pulsar un botón de orden o buscar
  if (reordenar) ordenIds = lista.map(c => c.uid);
  else lista.sort((a, b) => { const x = ordenIds.indexOf(a.uid), y = ordenIds.indexOf(b.uid); return (x < 0 ? 1e9 : x) - (y < 0 ? 1e9 : y); });
  reordenar = false;
  document.querySelectorAll(".ordenar button").forEach(b => b.classList.toggle("activo", b.dataset.orden === orden));
  // Los nombres los escribe el cliente: se insertan siempre como texto, nunca como HTML.
  $("clientes").replaceChildren(...lista.map(c => {
    const fila = nodo("div", "", "fila cliente"), datos = nodo("span", ""), nombre = nodo("b", c.nombre);
    const dueno = esDueno(auth.currentUser) && c.uid === auth.currentUser.uid;
    const suRol = dueno ? "admin" : NOMBRES_ROL[roles[c.uid]];
    if (suRol) nombre.append(nodo("em", suRol, "etiqueta"));
    // Con un rol elegido arriba, tocar la cuenta se lo pone (o se lo quita si ya lo tenía).
    if (asignar && !dueno && rol === "admin") {
      datos.style.cursor = "pointer";
      datos.tabIndex = 0;
      datos.setAttribute("role", "button");
      datos.onclick = async () => {
        $("aviso").textContent = "";
        try {
          if (roles[c.uid] === asignar) await deleteDoc(rolDoc(c.uid));
          else await setDoc(rolDoc(c.uid), { rol: asignar, actualizado: serverTimestamp() });
          await cargarClientes();
        } catch (e) { fallo(e); }
      };
      datos.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); datos.onclick(); } };
    }
    datos.append(nombre);
    datos.append(nodo("small", c.correo || "Correo: aparecerá cuando vuelva a entrar"));
    const resumen = nodo("small", "", "resumen");
    const marcador = (n, texto, clase) => { const s = nodo("span", "", "marcador " + clase); s.append(nodo("b", String(n)), texto); return s; };
    resumen.append(nodo("span", c.codigo, "clave"), marcador(c.sellos, c.sellos === 1 ? "sello" : "sellos", ""), marcador(c.libres, "gratis", c.libres ? "hay" : ""));
    resumen.title = `Sellos y platos gratis de ${mes}`;
    datos.append(resumen);
    const boton = (texto, coleccion, clase) => {
      const b = nodo("button", texto, clase);
      b.type = "button";
      b.onclick = async () => {
        b.disabled = true;
        try { await addDoc(sub(c.uid, coleccion), { creado: serverTimestamp() }); apuntar("canje", c); await cargarClientes(); }
        catch (e) { fallo(e); b.disabled = false; }
      };
      return b;
    };
    // «Canjear» va delante: al aparecer no mueve los demás botones de debajo del ratón.
    const marcar = botonIcono("marcar", `Marcar sello a ${c.nombre} (${c.codigo})`), desmarcar = botonIcono("desmarcar", `Desmarcar sello a ${c.nombre} (${c.codigo})`);
    const sellar = async accion => {
      marcar.disabled = desmarcar.disabled = true;
      try { await accion(); await cargarClientes(); }
      catch (e) { fallo(e); marcar.disabled = desmarcar.disabled = false; }
    };
    marcar.onclick = () => sellar(async () => { await addDoc(sub(c.uid, "sellos"), { creado: serverTimestamp() }); apuntar("sello", c); });
    desmarcar.onclick = () => sellar(async () => {
      // Quita el último sello puesto este mes.
      const hora = d => d.data().creado ? d.data().creado.toMillis() : Infinity;
      const ultimo = (await getDocs(delMes(c.uid, "sellos"))).docs.sort((a, b) => hora(b) - hora(a))[0];
      if (ultimo) { await deleteDoc(ultimo.ref); apuntar("quita-sello", c); }
    });
    desmarcar.disabled = !c.sellos;
    const grupo = nodo("div", "", "grupo");
    grupo.append(marcar, desmarcar);
    fila.append(datos);
    if (c.libres) grupo.append(boton("Canjear", "canjes", "claro"));  // detrás de «Desmarcar», en la misma línea de sellos
    const acciones = nodo("div", "", "acciones"), gestion = nodo("div", "", "gestion");
    gestion.append(
      conConfirmacion("reiniciar", `Reiniciar sellos y canjes de ${c.nombre} (${c.codigo})`, async () => { await vaciar(c.uid); apuntar("reinicio", c); }),
      conConfirmacion("eliminar", `Eliminar a ${c.nombre} (${c.codigo})`, async () => { await vaciar(c.uid); await deleteDoc(doc(db, "alcor_tarjetas", c.uid)); if (roles[c.uid]) await deleteDoc(rolDoc(c.uid)); apuntar("elimina", c); })
    );
    acciones.append(grupo, gestion);
    fila.append(acciones);
    return fila;
  }));
  if (!lista.length) $("clientes").append(nodo("p", clientes.length ? "Nadie coincide." : "Todavía no hay clientes con cartón."));
  soloLectura();
}

// Menús (ofertas) y platos, cada uno con su categoría.
const articulos = () => [
  ...Object.entries(OFERTAS).map(([id, [plato, nombre, desc, precio, antes]]) => ({ id, categoria: "Ofertas", nombre, desc, precio, antes, original: `img/${plato}.jpg` })),
  ...Object.entries(PLATOS).map(([id, p]) => ({ id, categoria: p[0], nombre: p[1], desc: p[2], precio: p[3], antes: 0, original: `img/${id}.jpg`, nuevo: !!p.nuevo }))
];
const MAX_FOTO = 40000, MAX_CARTA = 950000, MAX_SUBIDAS = 3; // Firestore admite 1 MB por documento

// Reduce la foto elegida hasta que quepa en la carta (no hace falta almacén de ficheros).
async function reducir(fichero) {
  const bmp = await createImageBitmap(fichero);
  for (let lado = 700; lado >= 250; lado -= 90) {
    const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
    const lienzo = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    const g = lienzo.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, lienzo.width, lienzo.height);
    g.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
    for (const calidad of [0.8, 0.65, 0.5]) {
      const url = lienzo.toDataURL("image/jpeg", calidad);
      if (url.length <= MAX_FOTO) return url;
    }
  }
  throw new Error("foto demasiado grande");
}

const sinGuardar = () => { $("guardado").textContent = "Hay cambios sin guardar."; };

function redondo(titulo, trazo) { // mismo estilo que los botones de subir y hacer foto
  const b = Object.assign(nodo("button", "", "claro camara"), { type: "button", title: titulo });
  b.setAttribute("aria-label", titulo);
  b.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${trazo}"/></svg>`;
  return b;
}

function filaDe(a, c) {
  const fila = nodo("div", "", "fila");
  fila.dataset.id = a.id;
  // «foto» es la que se ve en la web (vacía: la original); «otras», las subidas que se guardan sin mostrar.
  fila.foto = c.foto || "";
  fila.fotos = [fila.foto, ...(c.otras || [])].filter(Boolean);
  fila.sinOriginal = !!c.sinOriginal || !!a.nuevo; // sin foto de fábrica (quitada, o plato añadido por el local)
  fila.nuevo = !!a.nuevo;
  fila.borrado = !!c.borrado;
  fila.categoria = SECCIONES.includes(c.categoria) ? c.categoria : a.categoria;
  const galeria = nodo("div", "", "galeria");
  const elegir = nodo("input"), camara = nodo("input");
  for (const i of [elegir, camara]) Object.assign(i, { type: "file", accept: "image/*", hidden: true });
  camara.setAttribute("capture", "environment"); // en el móvil abre la cámara directamente
  const subir = Object.assign(nodo("button", "", "claro camara"), { type: "button", title: "Subir imagen" });
  subir.setAttribute("aria-label", "Subir imagen de " + a.nombre);
  subir.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const disparar = Object.assign(nodo("button", "", "claro camara"), { type: "button", title: "Hacer una foto" });
  disparar.setAttribute("aria-label", "Hacer una foto de " + a.nombre);
  disparar.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/></svg>';
  const recuperar = redondo("Recuperar la foto original", "M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5");
  const pintar = () => {
    subir.disabled = disparar.disabled = fila.fotos.length >= MAX_SUBIDAS;
    recuperar.hidden = !fila.sinOriginal || fila.nuevo;
    if (fila.sinOriginal && !fila.foto) fila.foto = fila.fotos[0] || ""; // se muestra la primera que quede
    galeria.replaceChildren(...[...(fila.sinOriginal ? [] : [""]), ...fila.fotos].map(url => {
      const n = url ? fila.fotos.indexOf(url) + 1 : 0;
      const b = Object.assign(nodo("button", "", url === fila.foto ? "foto elegida" : "foto"), { type: "button", title: url === fila.foto ? "Se está mostrando" : "Mostrar esta" });
      b.setAttribute("aria-label", (n ? "Foto " + n : "Foto original") + (url === fila.foto ? ", se está mostrando" : ""));
      b.setAttribute("aria-pressed", url === fila.foto);
      b.append(Object.assign(nodo("img"), { alt: "", src: url || a.original }), nodo("i", "★"));
      b.onclick = () => { fila.foto = url; pintar(); sinGuardar(); };
      const caja = nodo("span", "", "miniatura");
      caja.append(b);
      {
        const rotulo = n ? "Quitar foto " + n : "Quitar la foto original";
        const x = Object.assign(nodo("button", "", "quitar"), { type: "button", title: rotulo });
        x.setAttribute("aria-label", rotulo);
        x.innerHTML = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        // La X no borra: saca ✓ y ✕ encima de la propia foto.
        const boton = (clase, titulo, trazo, accion) => {
          const k = Object.assign(nodo("button", "", clase), { type: "button", title: titulo, onclick: accion });
          k.setAttribute("aria-label", titulo);
          k.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${trazo}"/></svg>`;
          return k;
        };
        const sobre = nodo("span", "", "sobre");
        sobre.append(boton("si", "Quitar", "M5 12.5l4.5 4.5L19 7.5", () => {
          if (url) fila.fotos = fila.fotos.filter(u => u !== url); else fila.sinOriginal = true;
          if (fila.foto === url) fila.foto = "";
          pintar(); sinGuardar();
        }), boton("no", "Cancelar", "M6 6l12 12M18 6L6 18", () => caja.classList.remove("pidiendo")));
        x.onclick = () => {
          galeria.querySelectorAll(".pidiendo").forEach(m => m.classList.remove("pidiendo"));
          caja.classList.add("pidiendo");
        };
        caja.append(x, sobre);
      }
      return caja;
    }));
  };
  const nueva = async input => {
    const f = input.files[0];
    input.value = "";
    if (!f) return;
    try {
      const url = await reducir(f);
      const usado = [...$("carta").querySelectorAll(".fila")].reduce((t, x) => t + x.fotos.join("").length, 0);
      if (usado + url.length > MAX_CARTA - 30000) { $("guardado").textContent = "No caben más fotos: quita alguna antes de añadir otra."; return; }
      fila.fotos.push(url); fila.foto = url; pintar(); sinGuardar();
    } catch (_) { $("guardado").textContent = "No se pudo leer esa imagen. Prueba con otra (JPG o PNG)."; }
  };
  subir.onclick = () => elegir.click();
  disparar.onclick = () => camara.click();
  elegir.onchange = () => nueva(elegir);
  camara.onchange = () => nueva(camara);
  recuperar.onclick = () => { fila.sinOriginal = false; pintar(); sinGuardar(); };
  const botones = nodo("div", "", "botones-foto");
  botones.append(subir, disparar, recuperar);
  const foto = nodo("div", "", "foto-col");
  foto.append(galeria, botones, elegir, camara);
  pintar();

  const campo = (rotulo, clase, valor, max) => {
    const e = nodo("label", "", "campo"), i = Object.assign(nodo("input", "", clase), { type: "text", value: valor, maxLength: max });
    e.append(nodo("small", rotulo), i);
    return e;
  };
  const textos = nodo("div", "", "textos");
  textos.append(campo("Título", "nombre", c.nombre || a.nombre, 60), campo("Descripción", "descripcion", c.descripcion || a.desc, 140));

  const precio = Object.assign(nodo("input", "", "precio"), { type: "number", min: "0", step: "0.01", value: typeof c.precio === "number" ? c.precio : a.precio });
  precio.setAttribute("aria-label", "Precio de " + a.nombre);
  const agotado = Object.assign(nodo("input"), { type: "checkbox", checked: !!c.agotado });
  const etiqueta = nodo("label", "", "agotado");
  etiqueta.append(agotado, "Agotado");
  // Precio anterior: si es mayor que el precio, la web lo muestra tachado.
  const antes = Object.assign(nodo("input", "", "antes"), { type: "number", min: "0", step: "0.01", placeholder: "Sin oferta", value: (typeof c.antes === "number" ? c.antes : a.antes) || "" });
  const cifra = (rotulo, input) => { const e = nodo("label", "", "cifra"); e.append(nodo("small", rotulo), input); return e; };
  const venta = nodo("div", "", "venta");
  venta.append(cifra("Antes (tachado) €", antes), cifra("Precio €", precio), etiqueta);

  // Barra de la fila: subir, bajar y, en los platos añadidos, quitar.
  const barra = nodo("div", "", "orden-col");
  const mover = (titulo, trazo, paso) => {
    const b = redondo(titulo, trazo);
    b.onclick = () => {
      const otra = paso < 0 ? fila.previousElementSibling : fila.nextElementSibling;
      if (!otra || !otra.classList.contains("fila")) return;
      if (paso < 0) otra.before(fila); else otra.after(fila);
      b.focus();
      sinGuardar();
    };
    return b;
  };
  const seccion = nodo("select", "", "seccion");
  seccion.setAttribute("aria-label", "Sección de " + (a.nombre || "este plato"));
  seccion.append(...SECCIONES.map(x => nodo("option", x)));
  seccion.value = fila.categoria;
  seccion.onchange = () => {
    const origen = fila.parentNode, destino = cajaDe(seccion.value);
    fila.categoria = seccion.value;
    destino.append(fila);
    destino.open = true;
    contar(origen);
    contar(destino);
    sinGuardar();
    seccion.focus();
    fila.scrollIntoView({ block: "nearest" });
  };
  barra.append(seccion, mover("Subir en la carta", "M12 19V5M6 11l6-6 6 6", -1), mover("Bajar en la carta", "M12 5v14M6 13l6 6 6-6", 1));
  if (a.nuevo) {
    const quitar = redondo("Quitar este plato", "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13");
    const si = redondo("Confirmar: quitar el plato", "M5 12.5l4.5 4.5L19 7.5"), no = redondo("No quitar", "M6 6l12 12M18 6L6 18");
    const pedir = ver => { quitar.hidden = ver; si.hidden = no.hidden = !ver; };
    quitar.onclick = () => pedir(true);
    no.onclick = () => pedir(false);
    si.onclick = () => { const caja = fila.parentNode; fila.remove(); contar(caja); sinGuardar(); };
    pedir(false);
    barra.append(quitar, si, no);
    const alergenos = nodo("fieldset", "", "alergenos-plato");
    alergenos.append(nodo("legend", "Alérgenos"), ...ALERGENOS.map(x => {
      const e = nodo("label"), i = Object.assign(nodo("input"), { type: "checkbox", value: x, checked: (c.alergenos || []).includes(x) });
      e.append(i, x);
      return e;
    }));
    textos.append(alergenos);
  } else {
    // Los de fábrica no se pierden: se quitan de la carta (la web no los enseña) y se pueden volver a poner.
    const quitar = redondo("Quitar de la carta", "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13");
    const volver = redondo("Volver a poner en la carta", "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3");
    const aviso = nodo("small", "Quitado de la carta");
    const pintarQuitado = () => { fila.classList.toggle("quitado", fila.borrado); quitar.hidden = fila.borrado; volver.hidden = aviso.hidden = !fila.borrado; };
    quitar.onclick = () => { fila.borrado = true; pintarQuitado(); sinGuardar(); };
    volver.onclick = () => { fila.borrado = false; pintarQuitado(); sinGuardar(); };
    pintarQuitado();
    barra.append(aviso, quitar, volver);
  }

  fila.append(barra, foto, textos, venta);
  return fila;
}

// Número de platos de una categoría y del total.
function contar(caja) {
  const n = caja.querySelectorAll(".fila").length;
  caja.querySelector("summary small").textContent = n === 1 ? "1 plato" : `${n} platos`;
  const borrar = caja.querySelector(".borrar-categoria");
  if (borrar) borrar.disabled = n > 0 || CATEGORIAS.length < 2 || rol === "subadmin";
  $("n-carta").textContent = $("carta").querySelectorAll(".fila").length;
}

const cajaDe = nombre => [...$("carta").querySelectorAll("details")].find(d => d.dataset.categoria === nombre);

// Las categorías mandan según los desplegables que hay en pantalla: se ponen al día los selectores.
function refrescarCategorias() {
  ponerCategorias([...$("carta").querySelectorAll("details")].map(d => d.dataset.categoria).filter(c => c !== "Ofertas"));
  for (const s of [$("np-categoria"), ...$("carta").querySelectorAll("select.seccion")]) {
    const fila = s.closest(".fila"), antes = fila ? fila.categoria : s.value;
    s.replaceChildren(...SECCIONES.map(x => nodo("option", x)));
    s.value = SECCIONES.includes(antes) ? antes : SECCIONES[0];
  }
  $("carta").querySelectorAll("details").forEach(contar);
}

// Aviso si el nombre no vale; «propia» es la categoría que se está renombrando.
function nombreMalo(nombre, propia) {
  const n = nombre.toLowerCase();
  if (!nombre) return "Escribe el nombre de la categoría.";
  if (n === "todo" || [...$("carta").querySelectorAll("details")].some(d => d !== propia && d.dataset.categoria.toLowerCase() === n)) return "Ese nombre ya está en uso.";
  return "";
}

function cajaCategoria(categoria, filas) {
  const caja = document.createElement("details");
  caja.dataset.categoria = categoria;
  const cabecera = document.createElement("summary");
  cabecera.append(nodo("h3", categoria), nodo("small", filas.length === 1 ? "1 plato" : `${filas.length} platos`));
  caja.append(cabecera);
  if (categoria !== "Ofertas") {
    const nombre = Object.assign(nodo("input"), { type: "text", value: categoria, maxLength: MAX_NOMBRE_CATEGORIA });
    nombre.setAttribute("aria-label", "Nombre de la categoría " + categoria);
    nombre.addEventListener("input", () => nombre.setCustomValidity(""));
    nombre.onchange = () => {
      const nuevo = nombre.value.trim(), mal = nombreMalo(nuevo, caja);
      if (mal) { nombre.setCustomValidity(mal); nombre.reportValidity(); nombre.value = caja.dataset.categoria; return; }
      caja.querySelectorAll(".fila").forEach(f => { f.categoria = nuevo; });
      caja.dataset.categoria = nombre.value = caja.querySelector("summary h3").textContent = nuevo;
      refrescarCategorias();
      sinGuardar();
    };
    const mover = (titulo, trazo, paso) => {
      const b = redondo(titulo, trazo);
      b.onclick = () => {
        const otra = paso < 0 ? caja.previousElementSibling : caja.nextElementSibling;
        if (!otra || otra.dataset.categoria === "Ofertas") return;
        if (paso < 0) otra.before(caja); else otra.after(caja);
        b.focus();
        refrescarCategorias();
        sinGuardar();
      };
      return b;
    };
    const borrar = redondo("Borrar categoría (solo si está vacía)", "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13");
    borrar.classList.add("borrar-categoria");
    borrar.disabled = filas.length > 0 || CATEGORIAS.length < 2;
    borrar.onclick = () => { caja.remove(); refrescarCategorias(); sinGuardar(); };
    const barra = nodo("div", "", "orden-col cat-barra");
    barra.append(nombre, mover("Subir la categoría", "M12 19V5M6 11l6-6 6 6", -1), mover("Bajar la categoría", "M12 5v14M6 13l6 6 6-6", 1), borrar);
    caja.append(barra);
  }
  caja.append(...filas);
  return caja;
}

$("nc-crear").onclick = () => {
  const campo = $("nc-nombre"), nombre = campo.value.trim();
  if (!$("carta").querySelector("details")) return;
  const mal = nombreMalo(nombre) || (CATEGORIAS.length >= MAX_CATEGORIAS ? `Como mucho ${MAX_CATEGORIAS} categorías.` : "");
  if (mal) { campo.setCustomValidity(mal); campo.reportValidity(); return; }
  const caja = cajaCategoria(nombre, []);
  caja.open = true;
  $("carta").append(caja);
  campo.value = "";
  refrescarCategorias();
  $("np-categoria").value = nombre;
  sinGuardar();
  caja.scrollIntoView({ block: "nearest" });
};
$("nc-nombre").oninput = () => $("nc-nombre").setCustomValidity("");

function pintarCarta(cambios, categorias) {
  ponerCategorias(categorias);
  sumarPlatos(cambios);
  // Todas las secciones salen, también vacías, para poder mover platos a ellas.
  const grupos = new Map(SECCIONES.map(s => [s, []]));
  const porId = new Map(articulos().map(a => [a.id, a]));
  for (const id of ordenar([...porId.keys()], cambios))
    grupos.get(seccionDe(id, cambios)).push(filaDe(porId.get(id), cambios[id] || {}));
  $("n-carta").textContent = articulos().length;
  // Un desplegable por categoría; al repintar se quedan abiertos los que lo estaban.
  const abiertos = new Set([...$("carta").querySelectorAll("details[open]")].map(d => d.dataset.categoria));
  $("carta").replaceChildren(...[...grupos].map(([categoria, filas]) => {
    const caja = cajaCategoria(categoria, filas);
    caja.open = abiertos.has(categoria);
    return caja;
  }));
  refrescarCategorias();
  $("carta").oninput = sinGuardar;
  soloLectura();
}

// Plato nuevo: una fila vacía al final de su categoría; se publica al pulsar «Guardar carta».
$("np-categoria").append(...SECCIONES.map(c => nodo("option", c)));  // se rehace al llegar la carta
$("np-anadir").onclick = () => {
  const categoria = $("np-categoria").value, caja = cajaDe(categoria);
  if (!caja) return;
  const fila = filaDe({ id: "n-" + Date.now().toString(36), categoria, nombre: "", desc: "", precio: "", antes: 0, original: "", nuevo: true }, { precio: "" });
  caja.append(fila);
  caja.open = true;
  contar(caja);
  soloLectura();
  sinGuardar();
  fila.querySelector(".nombre").focus();
  fila.scrollIntoView({ block: "nearest" });
};

$("guardar").onclick = async () => {
  const platos = {}, base = new Map(articulos().map(a => [a.id, a]));
  for (const fila of $("carta").querySelectorAll(".fila")) {
    const a = base.get(fila.dataset.id) || { id: fila.dataset.id, nombre: "este plato nuevo", desc: "", antes: 0 };
    // Si algo no vale, se abre su categoría y el aviso sale en la propia casilla.
    const fallaEn = (clase, texto) => {
      const i = fila.querySelector(clase);
      $("guardado").textContent = texto;
      fila.closest("details").open = true;
      i.setCustomValidity(texto);
      i.addEventListener("input", () => i.setCustomValidity(""), { once: true });
      i.reportValidity();
    };
    const precio = parseFloat(fila.querySelector(".precio").value);
    const nombre = fila.querySelector(".nombre").value.trim(), descripcion = fila.querySelector(".descripcion").value.trim();
    if (!(precio >= 0)) return fallaEn(".precio", `Revisa el precio de ${a.nombre}: está vacío o es negativo.`);
    if (!nombre) return fallaEn(".nombre", `Falta el título de ${a.nombre}.`);
    const antes = parseFloat(fila.querySelector(".antes").value) || 0;
    if (antes && antes <= precio) return fallaEn(".antes", `En ${nombre}, el precio tachado debe ser mayor que el precio (o déjalo vacío).`);
    const cambio = platos[a.id] = { precio, agotado: fila.querySelector(".agotado input").checked };
    // Solo se guarda lo que cambia respecto a la carta original.
    if (nombre !== a.nombre) cambio.nombre = nombre;
    if (descripcion && descripcion !== a.desc) cambio.descripcion = descripcion;
    if (antes !== a.antes) cambio.antes = antes;
    if (fila.foto) cambio.foto = fila.foto;
    const otras = fila.fotos.filter(u => u !== fila.foto);
    if (otras.length) cambio.otras = otras;
    if (fila.sinOriginal) cambio.sinOriginal = true;
    if (fila.borrado) cambio.borrado = true;
    cambio.orden = [...fila.parentNode.querySelectorAll(".fila")].indexOf(fila);
    if (fila.categoria !== a.categoria) cambio.categoria = fila.categoria;
    if (fila.nuevo) Object.assign(cambio, { nuevo: true, categoria: fila.categoria, nombre, descripcion, alergenos: [...fila.querySelectorAll(".alergenos-plato input:checked")].map(i => i.value) });
  }
  if (JSON.stringify(platos).length > MAX_CARTA) { $("guardado").textContent = "Hay demasiadas fotos subidas: vuelve alguna a la original."; return; }
  $("guardado").textContent = "Guardando…";
  try { await setDoc(cartaDoc, { platos, categorias: CATEGORIAS.slice(), actualizado: serverTimestamp() }); $("guardado").textContent = "Guardado."; }
  catch (e) { $("guardado").textContent = ""; fallo(e); }
};

const acceder = () => { $("aviso").textContent = ""; entrar().catch(fallo); };
const menu = abrir => { $("menu").hidden = !abrir; $("foto").setAttribute("aria-expanded", abrir); };
// Sin sesión, el círculo rojo abre Google; con sesión, abre el menú.
$("foto").onclick = () => auth.currentUser ? menu($("menu").hidden) : acceder();
document.addEventListener("click", e => { if (!e.target.closest(".cuenta")) menu(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
$("cambiar").onclick = () => { menu(false); acceder(); };
$("salir").onclick = () => { menu(false); signOut(auth); };

const GOOGLE = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2 5-4.4 6.6v5.5h7.1C42.7 36.700 45 31.100 45 24.500z"/><path fill="#34A853" d="M24 46c5.9 0 10.900-2 14.500-5.400l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.800-12.200-9H4.500v5.700C8.100 41 15.500 46 24 46z"/><path fill="#FBBC05" d="M11.8 28.200a13.200 13.200 0 0 1 0-8.4v-5.700H4.500a22 22 0 0 0 0 19.800z"/><path fill="#EA4335" d="M24 10.800c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300C34.900 4.200 29.900 2 24 2 15.500 2 8.100 7 4.500 14.100l7.300 5.700c1.700-5.200 6.500-9 12.200-9z"/></svg>';
function pintarFoto(u) {
  const b = $("foto");
  b.classList.toggle("sin-sesion", !u);
  b.title = u ? "Sesión iniciada: " + u.email : "Sin sesión · pulsa para entrar con Google";
  b.setAttribute("aria-label", u ? "Menú de la cuenta " + u.email : "Sin sesión: entrar con Google");
  const inicial = u ? u.email[0].toUpperCase() : "";
  if (u) b.textContent = inicial; else b.innerHTML = GOOGLE;
  if (u && u.photoURL) {
    const img = Object.assign(document.createElement("img"), { alt: "", referrerPolicy: "no-referrer" });
    img.onerror = () => { b.textContent = inicial; };
    img.src = u.photoURL;
    b.replaceChildren(img);
  }
  if (!u) menu(false);
}
// Roles: se elige uno y después se toca la cuenta.
document.querySelectorAll("#roles button").forEach(b => b.onclick = () => {
  asignar = asignar === b.dataset.rol ? "" : b.dataset.rol;
  document.querySelectorAll("#roles button").forEach(x => x.setAttribute("aria-pressed", x.dataset.rol === asignar));
  pintarClientes();
});
// Interruptor de abrir y cerrar el local.
$("b-abierto").onclick = () => setDoc(cocinaDoc, { modo: modo === "cerrado" ? "normal" : "cerrado", actualizado: serverTimestamp() }).catch(fallo);
// Registros: accesos de trabajadores y clientes, y la historia de cada pedido.
const apuntar = (tipo, c) => registrar({ tipo, cliente: String(c.nombre || "").slice(0, 60), codigo: String(c.codigo || "").slice(0, 10) });
let registro = "pedidos";
const cuando = t => t && t.toDate ? t.toDate().toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
const MOVIMIENTOS = { sello: "puso un sello a", "quita-sello": "quitó un sello a", canje: "canjeó un plato gratis de", reinicio: "reinició los sellos de", elimina: "eliminó a" };
const esTrabajador = r => r.correo === NEGOCIO || !!roles[r.uid];
const ultimos = (coleccion, n) => getDocs(query(collection(db, coleccion), orderBy("creado", "desc"), limit(n))).then(q => q.docs.map(d => ({ id: d.id, ...d.data() })));
function entradaReg(titulo, detalle, pasos) {
  const caja = nodo("div", "", "reg");
  caja.append(nodo("b", titulo), nodo("small", detalle));
  if (pasos) {
    const lista = nodo("ul", "", "pasos");
    lista.append(...pasos.map(p => nodo("li", p)));
    caja.append(lista);
  }
  return caja;
}
function historia(p) {
  const nombres = id => (OFERTAS[id] || PLATOS[id] || [])[1] || id;
  const lineas = Array.isArray(p.itemsSnap) ? p.itemsSnap : (p.items || []).map(l => ({ ...l, nombre: nombres(l.id) }));
  const platos = lineas.filter(Boolean).map(l => `${l.cant} × ${l.nombre}` + (l.sin && l.sin.length ? ` (sin ${l.sin.join(", ")})` : "")).join(", ");
  const paso = (texto, hora, quien) => texto + (hora ? " · " + cuando(hora) : "") + (quien ? " · " + quien : "");
  const pasos = [paso("Pedido", p.creado, p.clienteNombre)];
  if (p.aceptadoPor) pasos.push(paso("En cocina", p.aceptadoEn, p.aceptadoPor));
  if (p.listoPor) pasos.push(paso("Listo", p.listoEn, p.listoPor));
  if (p.estado === "entregado") pasos.push(paso(`Entregado y cobrado (${p.pago}${typeof p.totalReal === "number" ? ", " + p.totalReal.toFixed(2).replace(".", ",") + " €" : ""}) · sumó 1 sello`, p.entregadoEn, p.entregadoPor));
  if (p.estado === "cancelado") pasos.push(paso("Anulado" + (p.motivoCancel ? ": " + p.motivoCancel : " por el cliente"), p.anuladoEn, p.anuladoPor));
  const estado = { nuevo: "Nuevo", preparando: "En cocina", listo: "Listo", entregado: "Entregado", cancelado: "Anulado" }[p.estado] || p.estado;
  return entradaReg(`${p.codigo} · ${p.clienteNombre} · ${estado}`, platos + (p.nota ? " · Nota: " + p.nota : ""), pasos);
}
async function cargarRegistros() {
  const donde = registro, caja = $("l-registros");
  if (!$("registros").open) return;
  caja.replaceChildren(nodo("p", "Cargando…"));
  try {
    const apuntes = await ultimos("alcor_registros", 150);
    let filas;
    if (donde === "pedidos") {
      const pedidos = await ultimos("alcor_pedidos", 50);
      filas = [...pedidos.map(p => ({ t: p.creado, nodo: historia(p) })),
        ...apuntes.filter(r => MOVIMIENTOS[r.tipo]).map(r => ({ t: r.creado, nodo: entradaReg(`Sellos · ${r.correo} ${MOVIMIENTOS[r.tipo]} ${r.cliente} (${r.codigo})`, cuando(r.creado)) }))]
        .sort((a, b) => (b.t ? b.t.toMillis() : 0) - (a.t ? a.t.toMillis() : 0)).map(x => x.nodo);
    } else {
      filas = apuntes.filter(r => (r.tipo === "entrada" || r.tipo === "salida") && esTrabajador(r) === (donde === "trabajadores"))
        .map(r => entradaReg(`${r.nombre || r.correo} · ${r.tipo === "entrada" ? "Inició sesión" : "Cerró sesión"}`,
          cuando(r.creado) + " · " + r.correo + (donde === "trabajadores" ? " · " + (r.correo === NEGOCIO ? "admin" : roles[r.uid]) : "")));
    }
    if (donde !== registro) return;
    caja.replaceChildren(...(filas.length ? filas : [nodo("p", "Todavía no hay nada apuntado.")]));
  } catch (e) {
    caja.replaceChildren(nodo("p", mensajeError(e)));
  }
}
// Limpieza automática: el jefe, al abrir el panel (una vez al día), borra lo que ya no tiene sentido guardar.
// Accesos: 90 días. Movimientos de sellos y pedidos: 12 meses. Las reglas de Firestore ponen el mismo límite.
const DIAS_ACCESOS = 90, DIAS_RESTO = 365;
async function limpiarViejos() {
  const hoy = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem("alcor_limpieza") === hoy) return;
  const antes = d => new Date(Date.now() - d * 864e5);
  const largo = antes(DIAS_RESTO).getTime();
  const barrer = async (coleccion, corte, vale) => {
    let ultimo = null;
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      const q = await getDocs(query(collection(db, coleccion), where("creado", "<", corte), orderBy("creado"), ...(ultimo ? [startAfter(ultimo)] : []), limit(100)));
      await Promise.all(q.docs.filter(d => vale(d.data())).map(d => deleteDoc(d.ref)));
      if (q.docs.length < 100) break;
      ultimo = q.docs[q.docs.length - 1];
    }
  };
  try {
    await barrer("alcor_registros", antes(DIAS_ACCESOS), r => r.tipo === "entrada" || r.tipo === "salida" || (r.creado && r.creado.toMillis() < largo));
    await barrer("alcor_registros", antes(DIAS_RESTO), () => true);
    await barrer("alcor_pedidos", antes(DIAS_RESTO), () => true);
    localStorage.setItem("alcor_limpieza", hoy);
  } catch (e) { console.warn("Limpieza de registros:", e && e.code); }
}
// Copia de seguridad: descarga todos los registros y pedidos en un fichero, por si se quiere guardar antes de que se borren.
$("b-copia").onclick = () => { $("copia-aviso").hidden = !$("copia-aviso").hidden; };
$("copia-no").onclick = () => { $("copia-aviso").hidden = true; };
$("copia-si").onclick = async () => {
  const b = $("copia-si"); b.disabled = true;
  try {
    const hoy = new Date().toISOString().slice(0, 10);
    const todo = async c => (await getDocs(query(collection(db, c), orderBy("creado")))).docs.map(d => JSON.parse(JSON.stringify({ id: d.id, ...d.data() }, (k, v) => v && typeof v.toDate === "function" ? v.toDate().toISOString() : v)));
    const datos = { copia: hoy, registros: await todo("alcor_registros"), pedidos: await todo("alcor_pedidos") };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 1)], { type: "application/json" }));
    a.download = `copia-registros-${hoy}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { $("l-registros").replaceChildren(nodo("p", mensajeError(e))); }
  b.disabled = false;
  $("copia-aviso").hidden = true;
};
$("registros").ontoggle = cargarRegistros;
document.querySelectorAll("[data-reg]").forEach(b => b.onclick = () => {
  registro = b.dataset.reg;
  document.querySelectorAll("[data-reg]").forEach(x => { x.setAttribute("aria-pressed", x === b); x.classList.toggle("activo", x === b); });
  cargarRegistros();
});
// Se busca al pulsar «Buscar» o Enter; al vaciar la caja vuelven todos.
const buscar = () => { busqueda = $("codigo").value.trim().toLowerCase(); reordenar = true; pintarClientes(); };
$("buscador").onsubmit = e => { e.preventDefault(); buscar(); };
$("codigo").oninput = () => { if (!$("codigo").value.trim()) buscar(); };
$("recargar").onclick = () => cargarClientes().catch(fallo);

onAuthStateChanged(auth, u => {
  paraRol();
  paraRol = seguirRol(u, r => abrirPanel(u, r));
});
// Datos del local: lo que la web enseña al cliente (nombre, teléfono, dirección, horario y colores).
const localDoc = doc(db, "alcor_local", "datos");
const CAMPOS_LOCAL = { nombre: "l-nombre", lema: "l-lema", titular: "l-titular", frase: "l-frase", barra: "l-barra", tel: "l-tel", dir: "l-dir", horario: "l-horario" };
const BARRA_DEFECTO = "El Viso del Alcor";
let pararLocal = null;
// El texto de la barra del panel sale del campo «barra»; vacío = el de siempre.
const pintarBarra = t => { $("h-barra").textContent = t || BARRA_DEFECTO; try { localStorage.setItem("alcor_barra", t || ""); } catch (e) {} };
function pintarLocal(d) {
  for (const [k, id] of Object.entries(CAMPOS_LOCAL)) if (d[k]) $(id).value = d[k];
  pintarBarra(d.barra);
  $("n-local").textContent = Object.keys(CAMPOS_LOCAL).filter(k => d[k]).length;
}
$("l-guardar").onclick = async () => {
  const d = {};
  for (const [k, id] of Object.entries(CAMPOS_LOCAL)) d[k] = $(id).value.trim();
  d.tel = d.tel.replace(/[\s.-]/g, "");
  if (d.tel && !/^(\+34)?[0-9]{9}$/.test(d.tel)) { $("l-estado").textContent = "El teléfono debe tener 9 cifras."; return; }
  $("l-tel").value = d.tel;
  $("l-guardar").disabled = true;
  try {
    await setDoc(localDoc, { ...d, actualizado: serverTimestamp() });
    $("l-estado").textContent = "Guardado. Los clientes lo ven al momento.";
    pintarBarra(d.barra);
    $("n-local").textContent = Object.keys(CAMPOS_LOCAL).filter(k => d[k]).length;
  } catch (e) { $("l-estado").textContent = mensajeError(e); }
  $("l-guardar").disabled = false;
};
document.querySelectorAll("#local input").forEach(i => i.addEventListener("input", () => { $("l-estado").textContent = "Hay cambios sin guardar."; }));

// Personalización: logo, portada, colores y letras de la web (documento aparte, alcor_local/estilo).
const estiloDoc = doc(db, "alcor_local", "estilo");
const FUENTES = { clasica: 'Georgia, serif', moderna: 'system-ui, "Segoe UI", Roboto, sans-serif', elegante: '"Palatino Linotype", Palatino, "Book Antiqua", serif', redondeada: '"Trebuchet MS", "Segoe UI", sans-serif' };
const COLORES = { cBarra: "#ffffff", cFondo: "#fff7ea", cBoton: "#a3231b", cTitulos: "#a3231b", cDesc: "#7c6258", cPrecio: "#a3231b", cApoyo: "#f2b21b", cTarjeta: "#ffffff", cTexto: "#34170f", cSuave: "#7c6258", cBarraTexto: "#34170f", cBotonTexto: "#34170f", cPieTexto: "#f0ddc4", cWhats: "#2f6b3a", cDesplegable: "#ffffff" };
const MAX_LOGO = 150000, MAX_GIF = 60000, MAX_PORTADA = 160000;
let pararEstilo = null, logo = "", portada = "", logoBmp = null, logoModo = "orig", logoZoom = 100, logoGiro = 0;
const ZOOMS = [100, 125, 150, 175, 200, 75];
const NOMBRES_FUENTE = { clasica: "Clásica", moderna: "Moderna", elegante: "Elegante", redondeada: "Redondeada" };
const listasFuente = [];
for (const id of ["e-fuente", "e-fuenteTexto"]) {
  const sel = $(id);
  const ejemplo = id === "e-fuente" ? "La Alcorería" : "Así se verán los platos.";
  for (const [k, t] of Object.entries(NOMBRES_FUENTE)) sel.append(new Option(t, k));
  const wrap = document.createElement("div");
  wrap.className = "fuente-wrap";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fuente-btn";
  const lista = document.createElement("div");
  lista.className = "fuente-lista";
  lista.hidden = true;
  for (const [k, t] of Object.entries(NOMBRES_FUENTE)) {
    const op = document.createElement("button");
    op.type = "button";
    op.className = "fuente-op";
    op.dataset.valor = k;
    op.style.fontFamily = FUENTES[k];
    op.innerHTML = `<span>${t} · ${ejemplo}</span><small>Aa</small>`;
    op.onclick = () => {
      sel.value = k;
      lista.hidden = true;
      sel.dispatchEvent(new Event("input", { bubbles: true }));
    };
    lista.append(op);
  }
  btn.onclick = () => {
    const abrir = lista.hidden;
    listasFuente.forEach(x => { x.lista.hidden = true; });
    lista.hidden = !abrir;
  };
  wrap.append(btn, lista);
  sel.after(wrap);
  listasFuente.push({ sel, btn, lista, ejemplo });
}
document.addEventListener("click", ev => {
  if (!ev.target.closest(".fuente-wrap")) listasFuente.forEach(x => { x.lista.hidden = true; });
});
$("e-fuente").value = "clasica"; $("e-fuenteTexto").value = "moderna";
const luz = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const cambiado = () => { $("e-estado").textContent = "Hay cambios sin guardar."; };
function pintarEstilo() {
  $("e-vista").hidden = !logo;
  if (logo) $("e-vista").src = logo;
  $("e-quitar").hidden = !logo;
  $("e-ajustes").hidden = $("e-encuadre").hidden = !logoBmp;
  const tZoom = `Zoom ${logoZoom}%`, tGiro = logoGiro ? `Girar ${logoGiro}°` : "Girar";
  $("e-zoom").title = tZoom; $("e-zoom").setAttribute("aria-label", tZoom);
  $("e-girar").title = tGiro; $("e-girar").setAttribute("aria-label", tGiro);
  if ($("e-logo-muestra")) $("e-logo-muestra").style.fill = $("e-logo-color").value;
  document.querySelectorAll("#e-ajustes [data-modo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.modo === logoModo));
  $("e-portada-vista").hidden = !portada;
  if (portada) $("e-portada-vista").src = portada;
  $("e-portada-quitar").hidden = !portada;
  listasFuente.forEach(({ sel, btn, lista, ejemplo }) => {
    btn.textContent = (NOMBRES_FUENTE[sel.value] || sel.value) + " · " + ejemplo;
    btn.style.fontFamily = FUENTES[sel.value] || "";
    lista.querySelectorAll(".fuente-op").forEach(op => op.setAttribute("aria-pressed", op.dataset.valor === sel.value));
  });
  const nCol = Object.keys(COLORES).filter(k => $("e-" + k).value !== COLORES[k]).length;
  $("n-estilo").textContent = (logo ? 1 : 0) + (portada ? 1 : 0) + nCol + ($("e-fuente").value !== "clasica" ? 1 : 0) + ($("e-fuenteTexto").value !== "moderna" ? 1 : 0);
}
// Quita el fondo: borra desde los bordes lo parecido a la esquina (no toca lo de dentro del dibujo).
function quitarFondo(g, w, h) {
  const im = g.getImageData(0, 0, w, h), d = im.data;
  const r0 = d[0], g0 = d[1], b0 = d[2];
  if (d[3] < 10) return;
  const cerca = i => d[i + 3] > 0 && (d[i] - r0) ** 2 + (d[i + 1] - g0) ** 2 + (d[i + 2] - b0) ** 2 < 60 * 60;
  const visto = new Uint8Array(w * h), pila = [];
  const meter = (x, y) => { if (x >= 0 && y >= 0 && x < w && y < h && !visto[y * w + x] && cerca((y * w + x) * 4)) { visto[y * w + x] = 1; pila.push(x, y); } };
  for (let x = 0; x < w; x++) { meter(x, 0); meter(x, h - 1); }
  for (let y = 0; y < h; y++) { meter(0, y); meter(w - 1, y); }
  while (pila.length) { const y = pila.pop(), x = pila.pop(); d[(y * w + x) * 4 + 3] = 0; meter(x + 1, y); meter(x - 1, y); meter(x, y + 1); meter(x, y - 1); }
  g.putImageData(im, 0, 0);
}
// Caja que ocupa el dibujo, sin el margen transparente o del color de la esquina.
function cajaDibujo(g, w, h) {
  const d = g.getImageData(0, 0, w, h).data, liso = d[3] >= 10;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 24 || (liso && (d[i] - d[0]) ** 2 + (d[i + 1] - d[1]) ** 2 + (d[i + 2] - d[2]) ** 2 < 60 * 60)) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? [0, 0, w, h] : [x0, y0, x1 + 1, y1 + 1];
}
// Dibuja el logo en un cuadrado con fondo, giro y zoom, y lo reduce hasta que quepa.
function procesarLogo() {
  if (!logoBmp) return;
  const k = Math.min(1, 576 / Math.max(logoBmp.width, logoBmp.height));
  const w = Math.max(1, Math.round(logoBmp.width * k)), h = Math.max(1, Math.round(logoBmp.height * k));
  const base = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const gb = base.getContext("2d", { willReadFrequently: true });
  gb.drawImage(logoBmp, 0, 0, w, h);
  if (logoModo === "sin") quitarFondo(gb, w, h);
  const [x0, y0, x1, y1] = cajaDibujo(gb, w, h), largo = Math.max(w, h);
  // 200 % es lo máximo que cabe entero en el marco (92 %): nunca corta el dibujo.
  // En 100 % parte de un tamaño cómodo (~72 % del máximo) para que cada toque de Zoom se note en el marco.
  const tope = 0.92 * largo / Math.max(x1 - x0, y1 - y0), base100 = Math.min(1, tope * 0.72);
  const z = Math.max(0, logoZoom - 100) / 100, t = tope < 1 || base100 < 1 ? 1 : z;
  const escala = logoZoom < 100 ? base100 * logoZoom / 100 : base100 + (tope - base100) * z;
  // Empieza en 512 px (más nítido al ampliar) y baja hasta que el logo quepa en MAX_LOGO.
  for (const lado of [512, 448, 384, 320, 256, 192, 160, 128, 96, 64]) {
    const S = Math.min(lado, largo);
    const lienzo = Object.assign(document.createElement("canvas"), { width: S, height: S });
    const g = lienzo.getContext("2d");
    g.imageSmoothingQuality = "high";
    if (logoModo === "color") { g.fillStyle = $("e-logo-color").value; g.fillRect(0, 0, S, S); }
    g.translate(S / 2, S / 2);
    g.rotate(logoGiro * Math.PI / 180);
    g.scale(escala * S / largo, escala * S / largo);
    g.drawImage(base, -(w / 2 + ((x0 + x1 - w) / 2) * t), -(h / 2 + ((y0 + y1 - h) / 2) * t));
    for (const [tipo, q] of [["image/webp", 0.85], ["image/webp", 0.6], ["image/png", 1]]) {
      const url = lienzo.toDataURL(tipo, q);
      if (url.startsWith("data:" + tipo) && url.length <= MAX_LOGO) { logo = url; pintarEstilo(); return; }
    }
  }
  throw new Error("logo demasiado grande");
}
async function reducirPortada(fichero) {
  const bmp = await createImageBitmap(fichero);
  for (let ancho = 1200; ancho >= 600; ancho -= 150) {
    const k = Math.min(1, ancho / bmp.width);
    const lienzo = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    lienzo.getContext("2d").drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
    for (const q of [0.75, 0.6, 0.45]) { const url = lienzo.toDataURL("image/jpeg", q); if (url.length <= MAX_PORTADA) return url; }
  }
  throw new Error("portada demasiado grande");
}
function leerDataUrl(f) {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result || ""));
    r.onerror = mal;
    r.readAsDataURL(f);
  });
}
$("e-elegir").onclick = () => $("e-fichero").click();
$("e-fichero").onchange = async () => {
  const f = $("e-fichero").files[0];
  $("e-fichero").value = "";
  if (!f) return;
  try {
    if (f.type === "image/gif") {
      const url = await leerDataUrl(f);
      if (url.length > MAX_GIF) { $("e-estado").textContent = "El GIF animado pesa demasiado (máx. 44 KB)."; return; }
      logo = url; logoBmp = null; logoModo = "orig"; logoZoom = 100; logoGiro = 0; pintarEstilo(); cambiado(); return;
    }
    logoBmp = await createImageBitmap(f); logoModo = "orig"; logoZoom = 100; logoGiro = 0; procesarLogo(); cambiado();
  } catch { $("e-estado").textContent = "No he podido usar esa imagen. Prueba con otra (PNG, JPG, WebP, GIF…)."; }
};
document.querySelectorAll("#e-ajustes [data-modo]").forEach(b => { b.onclick = () => { logoModo = b.dataset.modo; try { procesarLogo(); } catch { $("e-estado").textContent = "El logo no cabe con ese ajuste."; } cambiado(); }; });
$("e-logo-color").oninput = () => { logoModo = "color"; try { procesarLogo(); } catch {} cambiado(); };
function encuadrar(cambio) {
  cambio();
  try { procesarLogo(); } catch { $("e-estado").textContent = "El logo no cabe con ese ajuste."; return; }
  cambiado();
}
$("e-zoom").onclick = () => encuadrar(() => { logoZoom = ZOOMS[(ZOOMS.indexOf(logoZoom) + 1) % ZOOMS.length]; });
$("e-girar").onclick = () => encuadrar(() => { logoGiro = (logoGiro + 90) % 360; });
$("e-quitar").onclick = () => { logo = ""; logoBmp = null; logoModo = "orig"; logoZoom = 100; logoGiro = 0; pintarEstilo(); $("e-estado").textContent = "Hay cambios sin guardar. Se usará el logo de siempre."; };
$("e-portada-elegir").onclick = () => $("e-portada-fichero").click();
$("e-portada-fichero").onchange = async () => {
  const f = $("e-portada-fichero").files[0];
  $("e-portada-fichero").value = "";
  if (!f) return;
  try {
    if (f.type === "image/gif") {
      const url = await leerDataUrl(f);
      if (url.length > MAX_PORTADA) { $("e-estado").textContent = "El GIF animado pesa demasiado (máx. 117 KB)."; return; }
      portada = url; pintarEstilo(); cambiado(); return;
    }
    portada = await reducirPortada(f); pintarEstilo(); cambiado();
  } catch { $("e-estado").textContent = "No he podido usar esa imagen. Prueba con otra."; }
};
$("e-portada-quitar").onclick = () => { portada = ""; pintarEstilo(); $("e-estado").textContent = "Hay cambios sin guardar. Se usará la portada de siempre."; };
const PALETA_COL = [
  "#ffffff", "#fff7ea", "#f5ebd9", "#e5e7eb", "#9ca3af", "#34170f", "#18181b",
  "#a3231b", "#d93829", "#7f1d1d", "#e06d1f", "#f2b21b", "#ca8a04", "#fde68a",
  "#4c6b3c", "#15803d", "#0f766e", "#1d4ed8", "#1e293b", "#6d28d9", "#be185d"
];
const paleta = document.createElement("div");
paleta.id = "e-paleta";
paleta.className = "paleta-col";
paleta.hidden = true;
const paletaGrid = document.createElement("div");
paletaGrid.className = "paleta-grid";
PALETA_COL.forEach(c => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "paleta-btn";
  b.style.setProperty("--c", c);
  b.title = c;
  b.dataset.color = c;
  b.onclick = () => {
    if (!paletaInp) return;
    paletaInp.value = c;
    paletaInp.dispatchEvent(new Event("input", { bubbles: true }));
    cerrarPaleta();
  };
  paletaGrid.append(b);
});
const paletaPie = document.createElement("div");
paletaPie.className = "paleta-pie";
const btnPers = document.createElement("button");
btnPers.type = "button";
btnPers.className = "claro";
btnPers.textContent = "Personalizado…";
paletaPie.append(btnPers);
const paletaPers = document.createElement("div");
paletaPers.className = "paleta-pers";
paletaPers.hidden = true;
const svBox = document.createElement("div");
svBox.className = "paleta-sv";
const svPunto = document.createElement("span");
svPunto.className = "paleta-punto";
svBox.append(svPunto);
const hueBox = document.createElement("div");
hueBox.className = "paleta-hue";
const huePunto = document.createElement("span");
huePunto.className = "paleta-punto";
huePunto.style.top = "50%";
hueBox.append(huePunto);
const hexFila = document.createElement("div");
hexFila.className = "paleta-hex";
const hexInp = document.createElement("input");
hexInp.type = "text"; hexInp.maxLength = 7; hexInp.setAttribute("aria-label", "Código de color");
const btnVolverPal = document.createElement("button");
btnVolverPal.type = "button"; btnVolverPal.className = "claro"; btnVolverPal.textContent = "Colores";
const btnListoPal = document.createElement("button");
btnListoPal.type = "button"; btnListoPal.textContent = "Listo";
hexFila.append(hexInp, btnVolverPal, btnListoPal);
paletaPers.append(svBox, hueBox, hexFila);
paleta.append(paletaGrid, paletaPie, paletaPers);
let paletaInp = null, hsv = { h: 0, s: 1, v: 1 };
function hexAHsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = 60 * (max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return { h, s: max ? d / max : 0, v: max };
}
function hsvAHex(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(Math.min(k, 4 - k, 1), 0))).toString(16).padStart(2, "0"); };
  return "#" + f(5) + f(3) + f(1);
}
function pintarPers(aplicar) {
  svBox.style.backgroundColor = `hsl(${Math.round(hsv.h)}, 100%, 50%)`;
  svPunto.style.left = (hsv.s * 100) + "%";
  svPunto.style.top = ((1 - hsv.v) * 100) + "%";
  huePunto.style.left = (hsv.h / 360 * 100) + "%";
  const c = hsvAHex(hsv.h, hsv.s, hsv.v);
  hexInp.value = c.toUpperCase();
  if (aplicar && paletaInp) {
    paletaInp.value = c;
    paletaInp.dispatchEvent(new Event("input", { bubbles: true }));
  }
}
function engancharArrastre(el, fn) {
  const mover = ev => {
    const r = el.getBoundingClientRect();
    fn(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)));
    pintarPers(true);
  };
  el.addEventListener("pointerdown", ev => {
    ev.preventDefault();
    if (el.setPointerCapture) try { el.setPointerCapture(ev.pointerId); } catch {}
    mover(ev);
  });
  el.addEventListener("pointermove", ev => { if (ev.buttons || ev.pointerType === "touch") mover(ev); });
}
engancharArrastre(svBox, (x, y) => { hsv.s = x; hsv.v = 1 - y; });
engancharArrastre(hueBox, x => { hsv.h = x * 360; });
hexInp.addEventListener("input", () => {
  if (/^#[0-9a-fA-F]{6}$/.test(hexInp.value)) {
    hsv = hexAHsv(hexInp.value);
    pintarPers(true);
  }
});
function modoPaleta(libre) {
  paletaGrid.hidden = libre;
  paletaPie.hidden = libre;
  paletaPers.hidden = !libre;
}
function cerrarPaleta() { paleta.hidden = true; paletaInp = null; }
btnPers.onclick = () => {
  if (!paletaInp) return;
  hsv = hexAHsv(paletaInp.value);
  modoPaleta(true);
  pintarPers(false);
};
btnVolverPal.onclick = () => {
  if (!paletaInp) return;
  const actual = paletaInp.value.toLowerCase();
  paletaGrid.querySelectorAll(".paleta-btn").forEach(b => b.setAttribute("aria-pressed", b.dataset.color === actual));
  modoPaleta(false);
};
btnListoPal.onclick = cerrarPaleta;
document.querySelectorAll(".colores-local input[type=color], #e-logo-color").forEach(inp => {
  inp.addEventListener("click", ev => {
    if (inp.disabled) return;
    ev.preventDefault();
    if (paletaInp === inp && !paleta.hidden) { cerrarPaleta(); return; }
    paletaInp = inp;
    const actual = inp.value.toLowerCase();
    paletaGrid.querySelectorAll(".paleta-btn").forEach(b => b.setAttribute("aria-pressed", b.dataset.color === actual));
    modoPaleta(false);
    (inp.closest("label") || inp.closest(".logo-col")?.parentElement || inp.closest(".logo-fila")).after(paleta);
    paleta.hidden = false;
  });
});
document.addEventListener("click", ev => { if (!paleta.hidden && !ev.target.closest(".colores-local label, #e-logo-color, .paleta-col")) cerrarPaleta(); });
document.querySelectorAll("details.colores-grupo").forEach(d => d.addEventListener("toggle", () => { if (!d.open && !paleta.hidden && d.contains(paleta)) cerrarPaleta(); }));
document.querySelectorAll("#estilo input[type=color], #estilo select").forEach(x => x.addEventListener("input", () => { pintarEstilo(); cambiado(); }));
$("e-guardar").onclick = async () => {
  const d = { logo, logoZoom, portada, fuente: $("e-fuente").value, fuenteTexto: $("e-fuenteTexto").value };
  for (const k in COLORES) d[k] = $("e-" + k).value;
  $("e-guardar").disabled = true;
  try {
    await setDoc(estiloDoc, { ...d, actualizado: serverTimestamp() });
    $("e-estado").textContent = "Guardado. Los clientes lo ven al momento.";
  } catch (e) { $("e-estado").textContent = mensajeError(e); }
  $("e-guardar").disabled = false;
};
async function leerEstilo(e) {
  logo = e.logo || ""; portada = e.portada || ""; logoModo = "orig"; logoZoom = ZOOMS.includes(e.logoZoom) ? e.logoZoom : 100; logoGiro = 0;
  logoBmp = logo && !logo.startsWith("data:image/gif") ? await fetch(logo).then(r => r.blob()).then(createImageBitmap).catch(() => null) : null;
  if (FUENTES[e.fuente]) $("e-fuente").value = e.fuente;
  if (FUENTES[e.fuenteTexto]) $("e-fuenteTexto").value = e.fuenteTexto;
  for (const k in COLORES) if (/^#[0-9a-fA-F]{6}$/.test(e[k] || "")) $("e-" + k).value = e[k];
  pintarEstilo();
}

function abrirPanel(u, nuevoRol) {
  rol = nuevoRol;
  const dueno = rol === "admin" || rol === "subadmin";
  if (pararEstado) { pararEstado(); pararEstado = null; }
  $("b-abierto").hidden = !dueno;
  if (!dueno) comandas.parar();
  $("puerta").hidden = dueno;
  $("panel").hidden = !dueno;
  pintarFoto(u);
  $("pista").hidden = !!u;
  $("aviso").textContent = "";
  $("correo").textContent = u ? u.email : "";
  $("quien").textContent = u && !dueno ? `Has entrado como ${u.email}, que no tiene acceso al panel.` : "Solo para la administración del local.";
  if (pararCarta) { pararCarta(); pararCarta = null; }
  if (pararLocal) { pararLocal(); pararLocal = null; }
  if (pararEstilo) { pararEstilo(); pararEstilo = null; }
  if (!dueno) { clientes = []; $("clientes").replaceChildren(); return; }
  $("guardar").disabled = false;
  document.querySelectorAll("#b-abierto, #roles button, #local input, #l-guardar, #estilo button, #estilo select, #estilo input").forEach(x => { x.disabled = false; });
  comandas.empezar();
  $("roles").hidden = rol !== "admin";
  cargarClientes().catch(fallo);
  if (rol === "admin") limpiarViejos();
  pararEstilo = onSnapshot(estiloDoc, d => { if (!$("estilo").dataset.leido) { $("estilo").dataset.leido = "1"; leerEstilo(d.data() || {}); } }, fallo);
  pararLocal = onSnapshot(localDoc, d => { if (!$("local").dataset.leido) { $("local").dataset.leido = "1"; pintarLocal(d.data() || {}); } }, fallo);
  pararCarta = onSnapshot(cartaDoc, d => pintarCarta((d.data() || {}).platos || {}, (d.data() || {}).categorias), e => { pintarCarta({}); fallo(e); });
  pararEstado = onSnapshot(cocinaDoc, d => {
    modo = (d.data() || {}).modo || "normal";
    pintarEstado();
  }, fallo);
  soloLectura();
}
