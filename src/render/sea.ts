/** Wellen auf offenem Wasser. Dieselbe Formel für die Grafikkarte und für die Lage der Schiffe. */
import { clamp } from '../core/math';
import { SEA_LEVEL } from '../data/map';
import { SEA } from '../data/wakes';
import { groundAt } from '../map/terrain';

/** Zeit der Wellen, von Wasser und Schiffen gemeinsam benutzt. */
export const seaTime = { value: 0 };

const f = (v: number): string => v.toFixed(5);
const TAU = Math.PI * 2;

/** GLSL: verschiebt `p` nach Gerstner und liefert die Steigung. `amount`: 0 am Ufer bis 1 auf offener See. */
export const SEA_WAVES = `
vec3 seaWave(inout vec3 p, float amount, float t) {
  vec2 slope = vec2(0.);
  vec2 at = p.xz;
  float a, s, c;
${SEA.waves.map(({ dir: [x, z], length, height, speed }) => `  a = dot(at, vec2(${f(x)}, ${f(z)})) * ${f(TAU / length)} - t * ${f((speed * TAU) / length)}; s = sin(a); c = cos(a);
  p.y += s * ${f(height)} * amount; p.xz -= vec2(${f(x)}, ${f(z)}) * c * ${f(((SEA.steep * length) / TAU) * 0.25)} * amount; slope += vec2(${f(x)}, ${f(z)}) * c * ${f((height * TAU) / length)};`).join('\n')}
  return normalize(vec3(-slope.x * amount, 1., -slope.y * amount));
}`;

/** Wie viel von den Wellen an einer Stelle ankommt. */
function swellAt(x: number, z: number): number {
  const t = clamp((SEA_LEVEL - groundAt(x, z) - SEA.shallow) / (SEA.deep - SEA.shallow), 0, 1);
  return SEA.atShore + (1 - SEA.atShore) * t * t * (3 - 2 * t);
}

/** Wasserstand über dem ruhigen Spiegel. */
export function seaHeight(x: number, z: number): number {
  let y = 0;
  for (const { dir, length, height, speed } of SEA.waves) y += Math.sin(((x * dir[0] + z * dir[1] - seaTime.value * speed) * TAU) / length) * height;
  return y * swellAt(x, z);
}

/** Lage eines Rumpfs: Höhe, Neigung längs und quer, gemittelt über Bug, Heck und beide Seiten. */
export function rideWaves(x: number, z: number, heading: number, length: number, width: number): { y: number; pitch: number; roll: number } {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const [l, b] = [length * 0.36, width * 0.45];
  const [bow, stern] = [seaHeight(x + sin * l, z + cos * l), seaHeight(x - sin * l, z - cos * l)];
  const [port, starboard] = [seaHeight(x + cos * b, z - sin * b), seaHeight(x - cos * b, z + sin * b)];
  const { lift, pitch, roll, most } = SEA.ship;
  // Kurze Wellen heben einen langen Rumpf kaum
  const calm = Math.min(1, 15 / length);
  return {
    y: ((bow + stern + port + starboard) / 4) * lift,
    pitch: clamp(-Math.atan2(bow - stern, l * 2) * pitch, -most, most),
    roll: clamp(Math.atan2(port - starboard, b * 2) * roll * calm, -most, most),
  };
}
