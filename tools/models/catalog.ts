import { BUILDING_SOURCES } from './buildings.ts';
import type { ModelSource } from './model.ts';
import { plant } from './plant.ts';
import { soldier } from './soldier.ts';
import { tank } from './tank.ts';
import { harvester, helicopter, howitzer, jet, scoutCar } from './vehicles.ts';

/** Alle Modelle, die `npm run models` erzeugt. */
export const MODELS: Record<string, () => ModelSource> = {
  bulle: tank,
  fuchs: scoutCar,
  haubitze: howitzer,
  sammler: harvester,
  falke: helicopter,
  jet,
  kraftwerk: plant,
  ...BUILDING_SOURCES,
  schuetze: () => soldier('schuetze', 'gewehr'),
  rakete: () => soldier('rakete', 'werfer'),
};
