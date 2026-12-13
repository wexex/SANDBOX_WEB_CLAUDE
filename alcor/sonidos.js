// Sonidos de los pedidos, hechos con Web Audio (sin ficheros). Cada uno es una lista de [nota en Hz, cuándo en segundos].
const SONIDOS = {
  // cocina
  nuevo: [[880, 0], [1175, 0.25]],
  anulado: [[660, 0], [440, 0.22], [330, 0.44]],
  tarde: [[520, 0], [520, 0.3]],
  // cliente
  enviado: [[660, 0], [990, 0.15]],
  preparando: [[523, 0], [659, 0.18], [784, 0.36]],
  retraso: [[494, 0], [392, 0.25]],
  listo: [[784, 0], [988, 0.18], [1319, 0.36], [784, 0.7], [988, 0.88], [1319, 1.06]],
  entregado: [[1047, 0], [1568, 0.12]],
  cancelado: [[440, 0], [294, 0.3]]
};

// volumen de 10 a 100; por encima de 70 usa un tono que se oye más.
export function tocar(audio, nombre, volumen) {
  if (!audio || audio.state !== "running" || !SONIDOS[nombre]) return;
  for (const [nota, cuando] of SONIDOS[nombre]) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + cuando;
    if (volumen > 70) o.type = "square";
    o.frequency.value = nota;
    g.gain.setValueAtTime(volumen / 100, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.22);
  }
}
