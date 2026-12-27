/**
 * Rechenfunktionen, die in jedem Browser aufs letzte Bit dasselbe liefern.
 * JavaScript legt nur Grundrechenarten und Wurzel genau fest, Sinus und Co. rechnet jeder Browser etwas anders.
 * Im Mehrspieler laufen dadurch zwei Partien langsam auseinander. Deshalb gelten hier überall dieselben Formeln, nur aus + − × ÷ und Wurzel.
 */
const PI = 3.141592653589793;
const HALF_PI = 1.5707963267948966;
/** π/2 in zwei Teilen, damit beim Zurückfalten nichts verloren geht. */
const PIO2_HI = 1.5707963267341256;
const PIO2_LO = 6.077100506506192e-11;
const PIO2_LO2 = 2.0222662487959506e-21;

/** Taylor-Reihen auf [−π/4, π/4], Fehler unter 1e−16. */
const sinCore = (x: number): number => {
  const z = x * x;
  return x + x * z * (-0.16666666666666632 + z * (0.00833333333332249 + z * (-0.0001984126982985795 + z * (0.0000027557313707070068 + z * (-2.5050760253406863e-8 + z * 1.58969099521155e-10)))));
};
const cosCore = (x: number): number => {
  const z = x * x;
  return 1 - z * 0.5 + z * z * (0.0416666666666666 + z * (-0.001388888888887411 + z * (0.00002480158728947673 + z * (-2.7557314351390663e-7 + z * (2.087572321298175e-9 + z * -1.1359647557788195e-11)))));
};

function turn(x: number, shift: number): number {
  if (!(x - x === 0)) return NaN;
  const n = Math.round(x / HALF_PI);
  const r = x - n * PIO2_HI - n * PIO2_LO - n * PIO2_LO2;
  const q = (((n + shift) % 4) + 4) % 4;
  return q === 0 ? sinCore(r) : q === 1 ? cosCore(r) : q === 2 ? -sinCore(r) : -cosCore(r);
}
export const sin = (x: number): number => turn(x, 0);
export const cos = (x: number): number => turn(x, 1);
export const tan = (x: number): number => sin(x) / cos(x);

const ATAN_HI = [0.4636476090008061, 0.7853981633974483, 0.982793723247329, 1.5707963267948966] as const;
const ATAN_LO = [2.2698777452961687e-17, 3.061616997868383e-17, 1.3903311031230998e-17, 6.123233995736766e-17] as const;
export function atan(v: number): number {
  if (v !== v) return NaN;
  const sign = v < 0 || (v === 0 && 1 / v < 0) ? -1 : 1;
  let x = v < 0 ? -v : v;
  if (x > 1e18) return sign * HALF_PI;
  let id = -1;
  if (x >= 0.4375) {
    if (x < 0.6875) [id, x] = [0, (2 * x - 1) / (2 + x)];
    else if (x < 1.1875) [id, x] = [1, (x - 1) / (x + 1)];
    else if (x < 2.4375) [id, x] = [2, (x - 1.5) / (1 + 1.5 * x)];
    else [id, x] = [3, -1 / x];
  }
  const z = x * x;
  const w = z * z;
  const s1 = z * (0.3333333333333293 + w * (0.14285714272503466 + w * (0.09090887133436507 + w * (0.06661073137387531 + w * (0.049768779946159324 + w * 0.016285820115365782)))));
  const s2 = w * (-0.19999999999876483 + w * (-0.11111110405462356 + w * (-0.0769187620504483 + w * (-0.058335701337905735 + w * -0.036531572744216916))));
  const out = id < 0 ? x - x * (s1 + s2) : ATAN_HI[id]! - (x * (s1 + s2) - ATAN_LO[id]! - x);
  return sign * out;
}
export function atan2(y: number, x: number): number {
  if (x !== x || y !== y) return NaN;
  const minus = y < 0 || (y === 0 && 1 / y < 0);
  if (x === 0 && y === 0) {
    const back = 1 / x < 0;
    return back ? (minus ? -PI : PI) : y;
  }
  if (x === 0) return minus ? -HALF_PI : HALF_PI;
  const a = atan(Math.abs(y / x));
  const r = x > 0 ? a : PI - a;
  return minus ? -r : r;
}
export const hypot = (x = 0, y = 0, z = 0): number => Math.sqrt(x * x + y * y + z * z);
export const asin = (x: number): number => atan2(x, Math.sqrt((1 - x) * (1 + x)));
export const acos = (x: number): number => HALF_PI - asin(x);

const LN2_HI = 0.6931471803691238;
const LN2_LO = 1.9082149292705877e-10;
export function exp(x: number): number {
  if (x !== x) return NaN;
  if (x > 709.78) return Infinity;
  if (x < -745.13) return 0;
  const k = Math.round(x / 0.6931471805599453);
  const hi = x - k * LN2_HI;
  const lo = k * LN2_LO;
  const r = hi - lo;
  const t = r * r;
  const c = r - t * (0.16666666666666602 + t * (-0.0027777777777015593 + t * (0.00006613756321437934 + t * (-0.0000016533902205465252 + t * 4.1381367970572385e-8))));
  return scale(1 - (lo - (r * c) / (2 - c) - hi), k);
}
/** Mal 2 hoch k, in zwei Schritten, damit auch sehr kleine Zahlen stimmen. */
function scale(v: number, k: number): number {
  const half = Math.trunc(k / 2);
  return v * power2(half) * power2(k - half);
}
function power2(k: number): number {
  let r = 1;
  let b = k < 0 ? 0.5 : 2;
  for (let n = Math.abs(k); n > 0; n = Math.floor(n / 2)) {
    if (n % 2) r *= b;
    b *= b;
  }
  return r;
}
export function log(v: number): number {
  if (v !== v || v < 0) return NaN;
  if (v === 0) return -Infinity;
  if (v === Infinity) return v;
  let k = 0;
  let x = v;
  while (x >= 1.4142135623730951) [x, k] = [x / 2, k + 1];
  while (x < 0.7071067811865476) [x, k] = [x * 2, k - 1];
  const f = x - 1;
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const r = z * (0.6666666666666735 + w * (0.2857142874366239 + w * (0.1818357216161805 + w * 0.14798198605116586))) + w * (0.3999999999940942 + w * (0.22222198432149784 + w * 0.15313837699209373));
  const h = 0.5 * f * f;
  return k * LN2_HI - (h - (s * (h + r) + k * LN2_LO) - f);
}
export function pow(a: number, b: number): number {
  if (b === 0) return 1;
  // Ganze Hochzahlen durch Malnehmen, das ist überall gleich
  if (Number.isInteger(b) && Math.abs(b) <= 64) {
    let r = 1;
    let base = a;
    for (let n = Math.abs(b); n > 0; n = Math.floor(n / 2)) {
      if (n % 2) r *= base;
      base *= base;
    }
    return b < 0 ? 1 / r : r;
  }
  if (b === 0.5) return Math.sqrt(a);
  return a === 0 ? (b > 0 ? 0 : Infinity) : exp(b * log(a));
}

/** Ab hier rechnet alles im Spiel mit diesen Formeln. Einmal beim Start aufrufen, bevor die erste Karte entsteht. */
export function useExactMath(): void {
  Object.assign(Math, { sin, cos, tan, atan, atan2, asin, acos, hypot, exp, log, pow });
}
