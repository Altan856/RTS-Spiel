import type { CivilType } from './buildings';
import type { Climate } from './map';
import type { UnitType } from './units';

/** Wandfarben der Stadthäuser je Landschaft. Jedes Haus bekommt eine davon, sie färbt nur helle Wände, nicht Fenster und Dächer. */
export const WALL_COLORS: Record<Climate, readonly string[]> = {
  wueste: ['#ecd9b4', '#dcb98a', '#cc9c74', '#efe6d2', '#b98a66', '#d9c7a6', '#c7a58c', '#e3c9b0'],
  duenen: ['#ecd9b4', '#dcb98a', '#cc9c74', '#efe6d2', '#c9b08a', '#d9c7a6'],
  mild: ['#e0d4bd', '#bb6b50', '#d0b77c', '#a9b3b0', '#d6a98c', '#94604c', '#e6e2d8', '#9fb09a', '#c98f7a'],
  schnee: ['#bd7257', '#dcca92', '#97adb7', '#e6e3db', '#b08a72', '#8f5a4c', '#c9d2d4'],
  tropen: ['#ebcd76', '#86bcae', '#e6a08c', '#a4cadb', '#f3ecda', '#d0966f', '#b8d08f', '#e8b7c0'],
};
/** Wie stark die Farbe deckt, 0 bis 1. Glasfassaden kaum. */
export const WALL_TINT: Record<CivilType, number> = { wohnhaus: 0.85, hochhaus: 0.75, lagerhalle: 0.5, oelpumpe: 0, buero: 0.35, laden: 0.55, tankstelle: 0.2, altbau: 0.9, hotel: 0.75, glasturm: 0.3, markthalle: 0.25, parkhaus: 0.4 };
/** Kleinste und größte Höhe gegenüber dem Modell. */
export const HOUSE_HEIGHT: Partial<Record<CivilType, readonly [number, number]>> = { wohnhaus: [0.92, 1.18], hochhaus: [0.82, 1.35], buero: [0.78, 1.32], laden: [0.94, 1.14], altbau: [0.94, 1.15], hotel: [0.86, 1.22], glasturm: [0.84, 1.24], parkhaus: [0.9, 1.1] };

/**
 * Eroberte Städte: Umkreis um die Stadtmitte, Sekunden bis zur Einnahme, erstes Fahrzeug nach `first` Sekunden, danach alle `every` Sekunden eines,
 * reihum aus `gifts`, höchstens `most` davon zugleich auf dem Feld. Dazu jedes Mal `money` Vorräte. `guards`: So viele Wachen schickt der Computer.
 */
export const TOWN_HOLD = {
  radius: 13, seconds: 8, first: 20, every: 60, money: 300, most: 10, guards: 5,
  gifts: ['bulle', 'fuchs', 'bulle', 'haubitze'] as readonly UnitType[],
  names: ['Altstadt', 'Neustadt', 'Hafenviertel', 'Marktstadt'],
};
