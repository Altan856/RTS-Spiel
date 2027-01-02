/** Was macht ein Gebäude, wenn der Strom nicht reicht? */
import { lowPower } from './world';
import type { Building, World } from './types';

/** `aus`: Abwehr, Radar und Superwaffe stehen still. `halb`: Produktion, Forschung und Einnahmen laufen langsamer. null = davon nicht betroffen. */
export function outage(w: World, b: Building): 'aus' | 'halb' | null {
  if (!b.done || b.dead || !lowPower(w, b.team)) return null;
  const { def } = b;
  if (def.weapon || def.guns || def.warns !== undefined || b.type === 'abfang' || b.type === 'waffe') return 'aus';
  return def.income || b.queue.length || b.research ? 'halb' : null;
}
