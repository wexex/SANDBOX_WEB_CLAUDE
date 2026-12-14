// id: [categoría, nombre, descripción, precio, alérgenos]
const PLATOS = {
  menudo:['Guisos','Menudo del Viso','Con garbanzos y hierbabuena, en cazuela',8.5,[]],
  rabo:['Guisos','Rabo de toro','Estofado al vino, con patatas',15,['sulfitos']],
  carrillada:['Guisos','Carrillada al vino tinto','Con patatas panaderas',12,['sulfitos']],
  pringa:['Tapas','Montaditos de pringá','Dos unidades, pan crujiente',4.5,['gluten']],
  croquetas:['Tapas','Croquetas caseras','De jamón, seis unidades',7.5,['gluten','lácteos','huevo']],
  salmorejo:['Fresquito','Salmorejo','Con huevo y jamón',5.5,['gluten','huevo']],
  gazpacho:['Fresquito','Gazpacho','Vaso grande, bien frío',3,[]],
  'ensalada-naranja':['Fresquito','Ensalada de naranja','Con bacalao y aceitunas negras',7,['pescado']],
  pechugones:['Dulces','Pechugones','Tres unidades, cidra, canela y yema',6,['gluten','huevo']],
  piececitas:['Dulces','Piececitas','Pastas de almendra, bandeja pequeña',5,['frutos secos','huevo']],
  torrija:['Dulces','Torrija con helado','Caramelizada, con vainilla',5,['gluten','lácteos','huevo']]
};

// Menús: id: [plato de la foto, nombre, descripción, precio, precio anterior, platos que incluye (para alérgenos)]
const OFERTAS = {
  'of-domingo':['menudo','Domingo de menudo','2 cazuelas de menudo y 2 gazpachos',19.9,23,['menudo','gazpacho']],
  'of-tapeo':['pringa','Tapeo para dos','Pringá, croquetas y 2 gazpachos',15.5,18,['pringa','croquetas','gazpacho']],
  'of-merienda':['pechugones','Merienda visueña','Pechugones y piececitas',9.5,11,['pechugones','piececitas']]
};

// Ingredientes que el cliente puede quitar (de ejemplo). Quitar no cambia el precio.
const INGREDIENTES = {
  menudo:['hierbabuena','garbanzos','chorizo'],
  rabo:['patatas','zanahoria'],
  carrillada:['patatas','salsa'],
  pringa:['salsa','tocino'],
  croquetas:[],
  salmorejo:['huevo','jamón'],
  gazpacho:['pepino','cebolla','pimiento'],
  'ensalada-naranja':['bacalao','aceitunas','cebolla'],
  pechugones:['canela'],
  piececitas:[],
  torrija:['helado','canela']
};
// Los de un menú son los de los platos que incluye.
const ingredientesDe = id => Object.prototype.hasOwnProperty.call(INGREDIENTES, id) ? INGREDIENTES[id]
  : Object.prototype.hasOwnProperty.call(OFERTAS, id) ? [...new Set(OFERTAS[id][5].flatMap(x => INGREDIENTES[x]))] : [];

// Platos que añade el local: viven en la carta (platos[id].nuevo) y se suman a PLATOS.
const CATEGORIAS = [...new Set(Object.values(PLATOS).map(p => p[0]))];
const ALERGENOS = ['gluten','crustáceos','huevo','pescado','cacahuetes','soja','lácteos','frutos secos','apio','mostaza','sésamo','sulfitos','altramuces','moluscos'];
function sumarPlatos(cambios) {
  for (const id of Object.keys(PLATOS)) if (PLATOS[id].nuevo) delete PLATOS[id];
  for (const [id, c] of Object.entries(cambios || {})) {
    if (!c || !c.nuevo || !/^n-[a-z0-9]+$/.test(id)) continue;
    const p = [CATEGORIAS.includes(c.categoria) ? c.categoria : CATEGORIAS[0], String(c.nombre || 'Plato'), String(c.descripcion || ''),
      Number(c.precio) || 0, Array.isArray(c.alergenos) ? c.alergenos.filter(a => ALERGENOS.includes(a)) : []];
    p.nuevo = true;
    PLATOS[id] = p;
  }
}
// Orden manual dentro de cada categoría; lo que no lo tiene se queda como venía.
function ordenar(entradas, cambios) {
  const clave = ([id, p], i) => [CATEGORIAS.indexOf(p[0]), typeof (cambios[id] || {}).orden === 'number' ? cambios[id].orden : 1000 + i];
  return entradas.map((e, i) => [clave(e, i), e]).sort((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1]).map(x => x[1]);
}
