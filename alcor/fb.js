// Conexión con Firebase y ayudas comunes de la web y del panel del local.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as salir, deleteUser, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, addDoc, deleteDoc, getDocs, query, where, onSnapshot, serverTimestamp, Timestamp, writeBatch, runTransaction, orderBy, limit } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";
export { orderBy, limit, deleteUser, onAuthStateChanged, collection, doc, setDoc, addDoc, deleteDoc, getDocs, query, where, onSnapshot, serverTimestamp, writeBatch, runTransaction };

export const SELLOS_POR_PREMIO = 8;                 // sellos en el mismo mes para un plato gratis
export const NEGOCIO = "wexex.automation@gmail.com"; // cuenta del dueño (igual que en las reglas)

const app = initializeApp({
  apiKey: "AIzaSyBRSSVCoZkkszGPofJ1CRGNv3Pj1gPFU78",
  authDomain: "wexex-chat.firebaseapp.com",
  projectId: "wexex-chat",
  appId: "1:916894982677:web:eaa131522b4ecf0acfa41c"
});
export const auth = getAuth(app), db = getFirestore(app);
// "select_account": Google pregunta siempre con qué cuenta entrar.
// Registro de accesos y de movimientos de sellos: se apunta y ya no se puede cambiar. Si falla, no estorba.
export const registrar = datos => {
  const u = auth.currentUser;
  if (!u) return Promise.resolve();
  return addDoc(collection(db, "alcor_registros"), { ...datos, uid: u.uid, correo: u.email, nombre: (u.displayName || "").split(" ")[0].slice(0, 60), creado: serverTimestamp() }).catch(() => {});
};
export const entrar = async () => {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  const r = await signInWithPopup(auth, p);
  registrar({ tipo: "entrada" });
  return r;
};
// La salida se apunta antes de salir (sin esperar más de 2 segundos).
export const signOut = async a => {
  await Promise.race([registrar({ tipo: "salida" }), new Promise(r => setTimeout(r, 2000))]);
  return salir(a);
};
export const esDueno = u => !!(u && u.email === NEGOCIO && u.emailVerified);
// Roles de La Alcorería: admin (todo), subadmin (todo en solo lectura) y cocina. El dueño es admin siempre.
export const rolDoc = uid => doc(db, "alcor_roles", uid);
export const seguirRol = (u, f) => {
  if (!u || esDueno(u)) { f(u ? "admin" : null); return () => {}; }
  return onSnapshot(rolDoc(u.uid), d => f((d.data() || {}).rol || null), () => f(null));
};
export const sub = (uid, n) => collection(db, "alcor_tarjetas", uid, n);
export const delMes = (uid, n) => { const d = new Date(); return query(sub(uid, n), where("creado", ">=", Timestamp.fromDate(new Date(d.getFullYear(), d.getMonth(), 1)))); };
export const cartaDoc = doc(db, "alcor_carta", "estado");
// Comandas: estado de la cocina y último pedido de cada cliente.
export const cocinaDoc = doc(db, "alcor_cocina", "estado");
export const activoDoc = uid => doc(db, "alcor_activo", uid);
export const mes = new Intl.DateTimeFormat("es-ES", { month: "long" }).format(new Date());
export const premios = (sellos, canjes) => Math.max(Math.floor(sellos / SELLOS_POR_PREMIO) - canjes, 0);
export const mensajeError = e => e && e.code === "permission-denied"
  ? "Sin permiso: faltan las reglas de Firebase o esta no es la cuenta del local." : "No se ha podido completar. Inténtalo de nuevo.";
