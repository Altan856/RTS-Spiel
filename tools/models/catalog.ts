import { combatDrone, flakTank, interceptor, strikeJet } from './aircraft.ts';
import { BUILDING_SOURCES } from './buildings.ts';
import { bomber, gunship, heavyTank, rocketLauncher } from './generals.ts';
import { HOUSE_SOURCES } from './houses.ts';
import type { ModelSource } from './model.ts';
import { plant } from './plant.ts';
import { soldier } from './soldier.ts';
import { tank } from './tank.ts';
import { rubbleAndBeams } from './staging.ts';
import { USA_LIVERIES, USA_SOURCES } from './usa.ts';
import { bulldozer, harvester, helicopter, howitzer, scoutCar } from './vehicles.ts';

/** Alle Modelle, die `npm run models` erzeugt. */
export const MODELS: Record<string, () => ModelSource> = {
  bulldozer,
  baustelle: rubbleAndBeams,
  bulle: tank,
  fuchs: scoutCar,
  haubitze: howitzer,
  sammler: harvester,
  falke: helicopter,
  sperber: interceptor,
  habicht: strikeJet,
  stachel: flakTank,
  drohne: combatDrone,
  koloss: heavyTank,
  adler: gunship,
  hagel: rocketLauncher,
  bomber,
  kraftwerk: plant,
  ...BUILDING_SOURCES,
  ...HOUSE_SOURCES,
  ...USA_SOURCES,
  schuetze: () => soldier('schuetze', 'gewehr'),
  rakete: () => soldier('rakete', 'werfer'),
  'usa-schuetze': () => soldier('usa-schuetze', 'gewehr', USA_LIVERIES),
  'usa-rakete': () => soldier('usa-rakete', 'werfer', USA_LIVERIES),
};
