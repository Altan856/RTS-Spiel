/** Räumliches Rauschen. Die Muster laufen dadurch ohne Naht über alle Teile eines Modells. */
const PERM = new Uint8Array(512);
{
  let s = 1234567;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j]!, p[i]!];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]!;
}

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h: number, x: number, y: number, z: number): number => {
  const u = h & 8 ? y : x;
  const v = (h & 12) === 0 ? y : (h & 13) === 12 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
};

/** Glattes Rauschen, etwa -1 bis 1. */
export function noise(x: number, y: number, z: number): number {
  const [X, Y, Z] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [a, b, c] = [x - X, y - Y, z - Z];
  const [u, v, w] = [fade(a), fade(b), fade(c)];
  const at = (i: number, j: number, k: number): number =>
    grad(PERM[PERM[PERM[(X + i) & 255]! + ((Y + j) & 255)]! + ((Z + k) & 255)]! & 15, a - i, b - j, c - k);
  const mix = (p: number, q: number, t: number): number => p + (q - p) * t;
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
    w,
  );
}

export function fbm(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0;
  let amplitude = 0.55;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z) * amplitude;
    [x, y, z, amplitude] = [x * 2.03 + 11.3, y * 2.03 + 4.7, z * 2.03 + 7.9, amplitude * 0.5];
  }
  return sum;
}
