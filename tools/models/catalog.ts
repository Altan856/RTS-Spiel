import { combatDrone, flakTank, interceptor, interceptTank, strikeJet } from './aircraft.ts';
import { BUILDING_SOURCES } from './buildings.ts';
import { bomber, gunship, heavyTank, rocketLauncher } from './generals.ts';
import { CHINA_LIVERY, CHINA_SOURCES } from './china.ts';
import { CHINA_VEHICLES } from './chinaVehicles.ts';
import { GRF_SOURCES, GRF_STYLE } from './grf.ts';
import { NATION_SOURCES } from './nations.ts';
import { HOUSE_SOURCES } from './houses.ts';
import { CITY_SOURCES } from './city.ts';
import { CIVILIAN_SOURCES } from './civilians.ts';
import { CITY_HOUSE_SOURCES } from './cityhouses.ts';
import { SUPPLY_SOURCES } from './supply.ts';
import { lateSources, type Style } from './late.ts';
import { shipSources, unmannedSources } from './ships.ts';
import type { ModelSource } from './model.ts';
import { plant } from './plant.ts';
import { soldier } from './soldier.ts';
import { tank } from './tank.ts';
import { withStores } from './stores.ts';
import { wall } from './wall.ts';
import { livingParts, rubbleAndBeams } from './staging.ts';
import type { Livery } from './surface.ts';
import { USA_LIVERY, USA_SOURCES } from './usa.ts';
import { USA_VEHICLES } from './usaVehicles.ts';
import { bulldozer, harvester, helicopter, howitzer, scoutCar } from './vehicles.ts';
import { dressTank } from './tankDress.ts';
import { countryDozer, countryHarvester } from './workers.ts';

/** Dasselbe Modell in den Farben eines Landes. */
const repaint = (source: ModelSource, country: string, livery: Livery): ModelSource => ({ ...source, name: `${country}-${source.name}`, surface: { ...source.surface, livery } });

const STYLES: Style[] = [
  { look: '', wall: '#b3aa97', stone: '#9f9785', roof: '#6d6c5e', trim: '#b98d2e', gun: '#5c5b4c' },
  { look: 'usa', wall: '#b9ab8d', stone: '#8a7d63', roof: '#cfc4a8', trim: '#25292c', gun: '#b09c74', livery: USA_LIVERY },
  { look: 'china', wall: '#bdb8a8', stone: '#8d897c', roof: '#3d5c48', trim: '#8c2a20', gun: '#5f6f3d', livery: CHINA_LIVERY },
];

/** Alle Truppengattungen in der Ausrüstung aller Länder. */
function soldiers(): Record<string, () => ModelSource> {
  const troops = { schuetze: 'gewehr', rakete: 'werfer', scharfschuetze: 'scharf', moerser: 'rohr', sanitaeter: 'koffer', pionier: 'tasche', kommando: 'schwer', offizier: 'chef' } as const;
  const list: Record<string, () => ModelSource> = {};
  for (const [type, weapon] of Object.entries(troops)) {
    list[type] = () => soldier(type, weapon);
    for (const look of ['usa', 'china', 'grf']) list[`${look}-${type}`] = () => soldier(`${look}-${type}`, weapon, look);
  }
  return list;
}

const ALL: Record<string, () => ModelSource> = {
  bulldozer,
  baustelle: rubbleAndBeams,
  leben: livingParts,
  mauer: wall,
  arbeiter: () => soldier('arbeiter', 'keine'),
  pilot: () => soldier('pilot', 'keine', '', 'pilot'),
  decksmann: () => soldier('decksmann', 'keine', '', 'decksmann'),
  fahrer: () => soldier('fahrer', 'keine', '', 'fahrer'),
  haeftling: () => soldier('haeftling', 'keine', '', 'haeftling'),
  bulle: tank,
  fuchs: scoutCar,
  haubitze: howitzer,
  sammler: harvester,
  falke: helicopter,
  sperber: interceptor,
  habicht: strikeJet,
  stachel: flakTank,
  schirm: interceptTank,
  drohne: combatDrone,
  koloss: heavyTank,
  adler: gunship,
  hagel: rocketLauncher,
  bomber,
  kraftwerk: plant,
  ...BUILDING_SOURCES,
  ...HOUSE_SOURCES, ...CITY_SOURCES, ...CITY_HOUSE_SOURCES, ...CIVILIAN_SOURCES, ...SUPPLY_SOURCES,
  ...USA_SOURCES,
  ...USA_VEHICLES,
  'usa-bulle': () => dressTank('usa', USA_VEHICLES['usa-bulle']!(), false), 'usa-koloss': () => dressTank('usa', USA_VEHICLES['usa-koloss']!(), true),
  'usa-sammler': () => countryHarvester('usa', USA_LIVERY, 'usa-sammler') ?? repaint(harvester(), 'usa', USA_LIVERY),
  'usa-bulldozer': () => countryDozer('usa', USA_LIVERY, 'usa-bulldozer') ?? repaint(bulldozer(), 'usa', USA_LIVERY),
  ...CHINA_SOURCES,
  ...CHINA_VEHICLES,
  'china-bulle': () => dressTank('china', CHINA_VEHICLES['china-bulle']!(), false), 'china-koloss': () => dressTank('china', CHINA_VEHICLES['china-koloss']!(), true),
  'china-sammler': () => countryHarvester('china', CHINA_LIVERY, 'china-sammler') ?? repaint(harvester(), 'china', CHINA_LIVERY),
  'china-bulldozer': () => countryDozer('china', CHINA_LIVERY, 'china-bulldozer') ?? repaint(bulldozer(), 'china', CHINA_LIVERY),
  ...GRF_SOURCES,
  ...Object.assign({}, ...STYLES.map(lateSources), ...[...STYLES, GRF_STYLE].map(shipSources)),
  ...unmannedSources(GRF_STYLE),
  ...soldiers(),
  ...NATION_SOURCES,
};

/** Alle Modelle, die `npm run models` erzeugt. Kampfhubschrauber bekommen in jedem Land schwere Außenlasten. */
export const MODELS: Record<string, () => ModelSource> = Object.fromEntries(
  Object.entries(ALL).map(([name, make]) => [name, /(^|-)(falke|adler)$/.test(name) ? () => withStores(make(), name.endsWith('adler')) : make]),
);
