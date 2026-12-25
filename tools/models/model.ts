import type { Part, Rig } from './glb.ts';
import type { SurfaceSpec } from './surface.ts';

/** Alles, was zum Erzeugen eines Modells nötig ist. */
export interface ModelSource {
  name: string;
  parts: Part[];
  rig?: Rig;
  surface: SurfaceSpec;
}
