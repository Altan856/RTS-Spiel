import { combatDrone, flakTank, interceptor, strikeJet } from './aircraft.ts';
import { BUILDING_SOURCES } from './buildings.ts';
import { bomber, gunship, heavyTank, rocketLauncher } from './generals.ts';
import { CHINA_LIVERY, CHINA_SOURCES } from './china.ts';
import { CHINA_VEHICLES } from './chinaVehicles.ts';
import { HOUSE_SOURCES } from './houses.ts';
import type { ModelSource } from './model.ts';
import { plant } from './plant.ts';
import { soldier } from './soldier.ts';
import { tank } from './tank.ts';
import { rubbleAndBeams } from './staging.ts';
import type { Livery } from './surface.ts';
import { USA_LIVERY, USA_SOURCES } from './usa.ts';
import { USA_VEHICLES } from './usaVehicles.ts';
import { bulldozer, harvester, helicopter, howitzer, scoutCar } from './vehicles.ts';

/** Dasselbe Modell in den Farben eines Landes. */
const repaint = (source: ModelSource, country: string, livery: Livery): ModelSource => ({ ...source, name: `${country}-${source.name}`, surface: { ...source.surface, livery } });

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
  ...USA_VEHICLES,
  'usa-sammler': () => repaint(harvester(), 'usa', USA_LIVERY),
  'usa-bulldozer': () => repaint(bulldozer(), 'usa', USA_LIVERY),
  ...CHINA_SOURCES,
  ...CHINA_VEHICLES,
  'china-sammler': () => repaint(harvester(), 'china', CHINA_LIVERY),
  'china-bulldozer': () => repaint(bulldozer(), 'china', CHINA_LIVERY),
  schuetze: () => soldier('schuetze', 'gewehr'),
  rakete: () => soldier('rakete', 'werfer'),
  'china-schuetze': () => soldier('china-schuetze', 'gewehr', { kit: 'china', livery: CHINA_LIVERY }),
  'china-rakete': () => soldier('china-rakete', 'werfer', { kit: 'china', livery: CHINA_LIVERY }),
  'usa-schuetze': () => soldier('usa-schuetze', 'gewehr', { kit: 'usa', livery: USA_LIVERY }),
  'usa-rakete': () => soldier('usa-rakete', 'werfer', { kit: 'usa', livery: USA_LIVERY }),
};
