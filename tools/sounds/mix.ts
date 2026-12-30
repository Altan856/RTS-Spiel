/**
 * Schichten für Waffen und Explosionen. Die alten Lichtton-Aufnahmen haben kaum Höhen und keinen harten Einsatz,
 * deshalb kommen Knall, Körper, Luft und Trümmer selbst erzeugt dazu. Der Körper liegt dort, wo auch ein Handy-Lautsprecher noch trägt.
 */
const RATE = 44100;

export interface Mix {
  /** Anteil der Aufnahme und wie schnell sie nach dem Einsatz abfällt: Sekunden bis auf ein Drittel, und was als Nachhall stehen bleibt. */
  rec: number;
  fall: number;
  rest: number;
  /** Harter Einsatz: Stärke, Dauer in Sekunden. */
  crack?: [gain: number, seconds: number];
  /** Schlag in den Mitten: Stärke, Dauer, Mitte in Hertz. */
  body?: [gain: number, seconds: number, hertz: number];
  /** Tiefer Druck, in die Sättigung gefahren, damit seine Obertöne auch ohne Bassbox hörbar sind: Stärke, von, bis Hertz, Dauer. */
  boom?: [gain: number, from: number, to: number, seconds: number];
  /** Zischende Höhen, die der Hüllkurve der Aufnahme folgen. */
  air?: number;
  /** Prasselnde Trümmer: Stärke, Beginn, Ende in Sekunden, Stück je Sekunde. */
  debris?: [gain: number, from: number, to: number, perSecond: number];
  /** Rollender Nachhall über das Feld: Stärke, Dauer. */
  roll?: [gain: number, seconds: number];
  /** Mechanik danach (Verschluss, Hülse): Stärke, Zeitpunkte. */
  clank?: [gain: number, ...at: number[]];
  drive?: number;
}

/** Gleichbleibender Zufall je Variante. */
function dice(seed: number): () => number {
  let s = seed * 48271 + 11;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

type Kind = 'low' | 'high' | 'band';
/** Filter zweiter Ordnung, die Frequenz darf sich über die Zeit ändern. */
function filtered(x: Float32Array, kind: Kind, hertz: number | ((t: number) => number), q = 0.7): Float32Array {
  const y = new Float32Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  let [b0, b1, b2, a1, a2] = [0, 0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    if (i % 32 === 0 && (i === 0 || typeof hertz === 'function')) {
      const w = (2 * Math.PI * Math.min(20000, typeof hertz === 'function' ? hertz(i / RATE) : hertz)) / RATE;
      const [cos, alpha] = [Math.cos(w), Math.sin(w) / (2 * q)];
      const a0 = 1 + alpha;
      [b0, b1, b2] = kind === 'low' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : kind === 'high' ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2] : [alpha, 0, -alpha];
      [b0, b1, b2, a1, a2] = [b0 / a0, b1 / a0, b2 / a0, (-2 * cos) / a0, (1 - alpha) / a0];
    }
    const v = b0 * x[i]! + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x[i]!, y1, v];
    y[i] = v;
  }
  return y;
}

const noise = (n: number, roll: () => number): Float32Array => Float32Array.from({ length: n }, () => roll() * 2 - 1);
function normal(x: Float32Array): Float32Array {
  const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  return x.map((v) => v / top);
}

/** `recording` beginnt am Einsatz. Liefert linken und rechten Kanal, der Einsatz ist auf beiden gleich, der Nachhall breit. */
export function layered(recording: Float32Array, m: Mix, seed: number): [Float32Array, Float32Array] {
  const n = recording.length;
  const roll = dice(seed + 1);
  const mono = new Float32Array(n);
  const wide: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)];
  const add = (to: Float32Array, x: Float32Array, gain: (t: number) => number, from = 0): void => {
    for (let i = 0; i < x.length && i + from < n; i++) to[i + from]! += x[i]! * gain(i / RATE);
  };
  const rec = normal(filtered(recording, 'high', 45));
  // Ohne den Abfall stünde die alte Aufnahme wie eine Wand, dann hört man keinen Schlag mehr
  add(mono, rec, (t) => m.rec * (m.rest + (1 - m.rest) * Math.exp((-t / m.fall) * 1.1)));

  if (m.boom) {
    const [gain, f0, f1, seconds] = m.boom;
    let phase = 0;
    for (let i = 0; i < Math.min(n, seconds * RATE * 3); i++) {
      const t = i / RATE;
      phase += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp((-t / seconds) * 4))) / RATE;
      mono[i]! += Math.tanh(Math.sin(phase) * 2.6) * gain * Math.min(1, t / 0.002) * Math.exp((-t / seconds) * 2.2);
    }
  }
  if (m.body) {
    const [gain, seconds, hertz] = m.body;
    const x = normal(filtered(filtered(noise(Math.min(n, Math.round(seconds * RATE * 4)), roll), 'low', (t) => hertz * (0.5 + 2.2 * Math.exp((-t / seconds) * 3))), 'high', 130));
    add(mono, x, (t) => gain * Math.exp((-t / seconds) * 2.4));
  }
  if (m.crack) {
    const [gain, seconds] = m.crack;
    const x = normal(filtered(noise(Math.min(n, Math.round(seconds * RATE * 5)), roll), 'high', 1100));
    add(mono, x, (t) => gain * Math.exp((-t / seconds) * 2.6));
    // Druckwelle: ein einzelner steiler Ausschlag
    for (let i = 0; i < 0.0022 * RATE; i++) mono[i]! += gain * 0.9 * Math.cos((i / (0.0022 * RATE)) * Math.PI);
  }
  if (m.air) {
    // Hüllkurve der Aufnahme, darauf Rauschen in den fehlenden Höhen
    let level = 0;
    const env = rec.map((v) => (level += (Math.abs(v) - level) * (Math.abs(v) > level ? 0.02 : 0.0009)));
    for (const side of wide) {
      const x = normal(filtered(filtered(noise(n, roll), 'high', 2300), 'low', (t) => 3800 + 9000 * Math.exp((-t / m.fall) * 1.4)));
      for (let i = 0; i < n; i++) side[i]! += x[i]! * env[i]! * m.air * (0.18 + 0.82 * Math.exp((-i / RATE / m.fall) * 0.9));
    }
  }
  if (m.debris) {
    const [gain, from, to, per] = m.debris;
    for (let k = 0; k < (to - from) * per; k++) {
      // Dicht am Anfang, dann immer weniger Brocken
      const at = from + (to - from) * roll() ** 1.7;
      const big = roll();
      const length = Math.round(RATE * (0.012 + big * 0.05));
      const x = normal(filtered(noise(length, roll), 'band', 500 + roll() ** 2 * 5200, 2.2));
      const pan = roll();
      const loud = gain * (0.25 + 0.75 * big * roll()) * (1 - ((at - from) / (to - from)) * 0.7);
      wide.forEach((side, c) => add(side, x, (t) => loud * (c ? pan : 1 - pan) * 1.4 * Math.exp(-t * (90 - big * 55)), Math.round(at * RATE)));
    }
  }
  if (m.roll) {
    const [gain, seconds] = m.roll;
    for (const side of wide) {
      const x = normal(filtered(filtered(noise(n, roll), 'low', (t) => 240 + 1500 * Math.exp((-t / seconds) * 2.5)), 'high', 90));
      let wander = 0.5;
      for (let i = 0; i < n; i++) {
        const t = i / RATE;
        if (i % 1800 === 0) wander += (0.35 + roll() * 0.65 - wander) * 0.6;
        side[i]! += x[i]! * gain * wander * Math.min(1, t / 0.09) * Math.exp((-t / seconds) * 2.3);
      }
    }
  }
  if (m.clank) {
    const [gain, ...times] = m.clank;
    for (const at of times) {
      const tones = Array.from({ length: 5 }, () => 900 + roll() * 3600);
      const from = Math.round(at * RATE);
      for (let i = 0; i < 0.16 * RATE && from + i < n; i++) {
        const t = i / RATE;
        mono[from + i]! += tones.reduce((s, f, k) => s + Math.sin(2 * Math.PI * f * t) * Math.exp(-t * (28 + k * 16)), 0) * gain * 0.2 + (roll() * 2 - 1) * gain * 0.6 * Math.exp(-t * 240);
      }
    }
  }
  const drive = m.drive ?? 1.15;
  const out = wide.map((side) => side.map((v, i) => Math.tanh((v + mono[i]!) * drive))) as [Float32Array, Float32Array];
  const top = Math.max(...out.map((x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 1e-9)));
  return out.map((x) => x.map((v, i) => (v / top) * 0.95 * Math.min(1, ((n - i) / n) * 3) ** 1.3)) as [Float32Array, Float32Array];
}
