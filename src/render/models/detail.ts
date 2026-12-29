/**
 * Fünf Detailstufen je Modell: voll aus der Nähe, vereinfacht aus Spielhöhe, grob von weit oben, dazu zwei für den Schattenwurf.
 * Alle teilen sich die Eckpunkte: Im Index liegen die Stufen hintereinander.
 */
import * as THREE from 'three';
import { DETAIL } from '../../data/light';
import { type Range, simplify, type SimplifyJob, type SimplifyResult } from './simplify';

interface Ranges {
  full: Range;
  far: Range;
  tiny: Range;
  shadow: Range;
  tinyShadow: Range;
}

const view = { far: false, tiny: false };
/** `pixels`: Bildpunkte je Spieleinheit in der Bildmitte. */
export function setViewDistance(distance: number, pixels: number): void {
  view.far = distance > DETAIL.farFrom;
  view.tiny = view.far && pixels < DETAIL.tinyBelow;
}

export interface DetailOptions {
  /** Offene Ränder bleiben unverändert, damit Nachbarkacheln aneinander passen. */
  keepEdges?: boolean;
  /** Fester, geschlossener Boden: Nur Hänge, die von der Sonne weg zeigen, werfen Schatten. Alles andere entfällt dort. */
  ground?: boolean;
}

/** Eigener Thread zum Vereinfachen. Gibt es keinen, rechnet die Seite selbst. */
let worker: Worker | null | undefined;
let jobs = 0;
const waiting = new Map<number, { job: SimplifyJob; done: (r: SimplifyResult | Promise<SimplifyResult>) => void }>();

/** Der Thread ist ausgefallen: Alles Offene hier fertig rechnen. */
function giveUp(): void {
  worker?.terminate();
  worker = null;
  for (const { job, done } of waiting.values()) done(simplify(job));
  waiting.clear();
}

function simplifyAside(job: SimplifyJob): Promise<SimplifyResult> {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./simplify.worker.ts', import.meta.url), { type: 'module' });
      worker.onerror = giveUp;
      worker.onmessage = ({ data }: MessageEvent<{ id: number; result?: SimplifyResult }>) => {
        const entry = waiting.get(data.id);
        waiting.delete(data.id);
        entry?.done(data.result ?? simplify(entry.job));
      };
    } catch {
      worker = null;
    }
  }
  if (!worker) return simplify(job);
  return new Promise((done) => {
    const id = jobs++;
    waiting.set(id, { job, done });
    worker!.postMessage({ id, job });
  });
}

export async function addDetailLevels(geometry: THREE.BufferGeometry, { keepEdges = false, ground = false }: DetailOptions = {}): Promise<void> {
  const { index } = geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  const gear = geometry.getAttribute('_a') as THREE.BufferAttribute | undefined;
  if (!index) return;
  const n = position.count;
  const points = new Float32Array(n * 3);
  // Normalen und Texturlage zählen mit, damit sich nichts sichtbar verzieht
  const extra = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    const [p, e] = [i * 3, i * 5];
    points[p] = position.getX(i);
    points[p + 1] = position.getY(i);
    points[p + 2] = position.getZ(i);
    // Alle Kettenglieder liegen im Modell übereinander, erst der Shader verteilt sie. Zum Vereinfachen werden sie ausgerollt, sonst verkeilen sie sich.
    if (gear && gear.getX(i) > 1.5) points[p + 2]! += gear.getY(i) * DETAIL.unroll;
    if (normal) {
      extra[e] = normal.getX(i);
      extra[e + 1] = normal.getY(i);
      extra[e + 2] = normal.getZ(i);
    }
    if (uv) {
      extra[e + 3] = uv.getX(i);
      extra[e + 4] = uv.getY(i);
    }
  }
  const { index: joined, ranges: r } = await simplifyAside({ index: Uint32Array.from(index.array), points, extra, keepEdges, ground });
  geometry.setIndex(new THREE.BufferAttribute(joined, 1));
  geometry.setDrawRange(...r[0]!);
  geometry.userData.ranges = { full: r[0]!, far: r[1]!, tiny: r[2]!, shadow: r[3]!, tinyShadow: r[4] ?? r[3]! } satisfies Ranges;
}

/** Hat das Modell in der Schattenstufe überhaupt etwas zu zeichnen? */
export const throwsShadow = (g: THREE.BufferGeometry): boolean => ((g.userData.ranges as Ranges | undefined)?.shadow[1] ?? 1) > 0;

/** Wählt vor jedem Zeichnen die passende Stufe. */
export function useDetailLevels(object: THREE.Object3D, source: THREE.BufferGeometry): void {
  const ranges = source.userData.ranges as Ranges | undefined;
  if (!ranges) return;
  object.onBeforeRender = (_r, _s, _c, geometry) => geometry.setDrawRange(...(view.tiny ? ranges.tiny : view.far ? ranges.far : ranges.full));
  object.onAfterRender = (_r, _s, _c, geometry) => geometry.setDrawRange(...ranges.full);
  object.onBeforeShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(...(view.tiny ? ranges.tinyShadow : ranges.shadow));
  object.onAfterShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(...ranges.full);
}
