/** Schwere Außenlasten für Kampfhubschrauber: Vierfachträger mit Lenkraketen an den Flügelspitzen, dazu Täuschkörperwerfer am Heckausleger. */
import type { Mesh } from './mesh.ts';
import type { ModelSource } from './model.ts';

const FORWARD = [Math.PI / 2, 0, 0] as const;
const SIDES = [-1, 1] as const;

/** Sucht die Spitze der Stummelflügel im fertigen Rumpf. null = das Modell hat keine. */
function wingTip(m: Mesh): { x: number; y: number; z: number } | null {
  let x = 0;
  for (const v of m.v) if (v.kind === 'lack' && v.p.z > -1.7 && v.p.z < 0.7) x = Math.max(x, v.p.x);
  if (x < 1.2) return null;
  const tip = m.v.filter((v) => v.kind === 'lack' && v.p.x > x - 0.12 && v.p.z > -1.7 && v.p.z < 0.7);
  const mean = (f: (v: (typeof tip)[number]) => number): number => tip.reduce((sum, v) => sum + f(v), 0) / tip.length;
  return { x, y: mean((v) => v.p.y), z: mean((v) => v.p.z) };
}

export function withStores(source: ModelSource, heavy: boolean): ModelSource {
  const hull = source.parts.find((p) => p.name === 'hull')?.mesh;
  const tip = hull && wingTip(hull);
  if (!hull || !tip) return source;
  const [length, r] = heavy ? [1.75, 0.095] : [1.4, 0.078];
  for (const s of SIDES) {
    const cx = s * (tip.x + r * 1.6);
    // Träger
    hull.use('metall', '#2b2c2c').box(r * 1.1, r * 5.4, length * 0.5, { at: [cx, tip.y - r * 2.7, tip.z], bevel: 0.012 });
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      const [x, y, z] = [cx + dx * r * 1.55, tip.y + dy * r * 1.45, tip.z - length * 0.5];
      hull.use('lack', '#dcd8c8').cylinder(r, r, length, 12, { at: [x, y, z], rot: FORWARD, bevel: 0 });
      hull.use('lack', '#d9a92f').cylinder(r * 1.04, r * 1.04, 0.07, 12, { at: [x, y, z + length * 0.74], rot: FORWARD, bevel: 0 });
      hull.use('glas', '#16323d').lathe([[r, 0], [r * 0.8, r * 0.9], [r * 0.35, r * 1.5], [0, r * 1.65]], 12, { at: [x, y, z + length], rot: FORWARD });
      hull.use('metall', '#6d7476').box(0.014, r * 3.1, 0.2, { at: [x, y - r * 1.55, z + 0.16], bevel: 0 }).box(r * 3.1, 0.014, 0.2, { at: [x, y, z + 0.16], bevel: 0 });
      hull.use('metall', '#17150f').cylinder(r * 0.75, r * 0.9, 0.05, 10, { at: [x, y, z - 0.05], rot: FORWARD, bevel: 0 });
    }
    // Täuschkörper am Heckausleger
    for (let i = 0; i < 6; i++) hull.use('metall', '#1d2022').box(0.05, 0.05, 0.05, { at: [s * 0.27, 0.72 + (i % 2) * 0.08, -2.35 - (i >> 1) * 0.09], bevel: 0 });
  }
  return source;
}
