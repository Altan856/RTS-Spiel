/** Umrechnung vom gebauten Modell auf die Karte: Gebäude stehen größer da, als ihre Modelle gebaut sind. */
import { at, type Facing } from '../core/facing';

export const scaleOf = (b: { def: { scale?: number } }): number => b.def.scale ?? 1;
/** Punkt auf der Karte zu einer Lage im Modell. */
export const onSite = (b: { x: number; z: number; facing: Facing; def: { scale?: number } }, x: number, z: number): [number, number] => at(b, x * scaleOf(b), z * scaleOf(b));
