import type { CountryType } from './countries';

/** Klänge: welche Aufnahme zu welchem Ereignis gehört und wie laut. Dateien liegen in `src/assets/ton/`, Herkunft in `ASSETS.md`. */
export interface Layer {
  /** Dateiname ohne Nummer. Aus mehreren Varianten wird zufällig gewählt. */
  clip: string;
  gain: number;
  /** Streuung der Tonhöhe um diesen Wert. */
  rate?: number;
  /** Verzögerung in Sekunden. */
  delay?: number;
}

export interface SoundDef {
  layers: readonly Layer[];
  /** Mindestabstand zum gleichen Klang in Sekunden. */
  gap?: number;
  /** Wie weit er trägt, 1 = normal. Große Explosionen hört man über die halbe Karte. */
  carry?: number;
  /** Druckwelle: So stark treten Motoren, Musik und kleine Waffen für einen Moment zurück, wenn es in der Nähe kracht. */
  duck?: number;
}

const one = (clip: string, gain: number, rest: Partial<SoundDef> & { rate?: number } = {}): SoundDef => {
  const { rate, ...def } = rest;
  return { layers: [{ clip, gain, ...(rate !== undefined && { rate }) }], ...def };
};

export const SOUNDS = {
  /** Jubelnde Menge bei der Siegesparade. */
  cheer: one('jubel', 0.9, { gap: 5 }),
  // Waffen
  mg: one('mg', 0.46, { gap: 0.05 }),
  gatling: one('gatling', 0.55, { gap: 0.055 }),
  sniper: one('sniper', 0.95, { duck: 0.12, carry: 1.4 }),
  flame: one('flamme', 0.5, { gap: 0.22 }),
  cannon: one('kanone', 0.82, { gap: 0.05, carry: 1.3 }),
  /** Großkaliber: ab der Wucht in `HEAVY_FROM`. */
  cannonHeavy: one('grosskanone', 0.95, { gap: 0.07, carry: 1.6, duck: 0.16 }),
  tower: one('turm', 0.6, { gap: 0.06, carry: 1.1 }),
  artillery: one('artillerie', 0.85, { gap: 0.1, carry: 1.9, duck: 0.2 }),
  mortar: one('moerser', 0.75, { gap: 0.08 }),
  rocket: one('rakete', 0.6, { gap: 0.07, carry: 1.2 }),
  missile: one('lenkrakete', 0.55, { gap: 0.08, carry: 1.2 }),
  sam: one('lenkrakete', 0.75, { gap: 0.1, carry: 1.5, rate: 0.92 }),
  salvo: one('lenkrakete', 0.5, { gap: 0.07, carry: 1.4, rate: 1.12 }),
  ballistic: { layers: [{ clip: 'lenkrakete', gain: 0.8, rate: 0.7 }, { clip: 'start', gain: 0.5, rate: 1.1 }], gap: 0.6, carry: 2 },
  flak: one('flak', 0.62, { gap: 0.09, carry: 1.6 }),
  naval: one('schiffsgeschuetz', 0.9, { gap: 0.12, carry: 2.4, duck: 0.28 }),
  railgun: { layers: [{ clip: 'strom', gain: 0.8, rate: 1.25 }, { clip: 'schiffsgeschuetz', gain: 0.75, rate: 1.35, delay: 0.03 }], gap: 0.2, carry: 2 },
  torpedo: { layers: [{ clip: 'wasser', gain: 0.7, rate: 0.8, delay: 0.25 }, { clip: 'lenkrakete', gain: 0.3, rate: 0.7 }], gap: 0.12, carry: 1.3 },
  laser: one('strahl', 0.4, { gap: 0.3, rate: 1.8 }),
  // Treffer
  boom: one('explosion', 0.68, { gap: 0.05, carry: 1.7, duck: 0.2 }),
  bigboom: one('grossexplosion', 0.85, { gap: 0.15, carry: 2.8, duck: 0.45 }),
  /** Rakete steigt von der Startrampe, Abfangrakete, Treffer am Himmel. */
  missileStart: { layers: [{ clip: 'start', gain: 0.85 }, { clip: 'rakete', gain: 0.6, delay: 0.1 }], gap: 0.5, carry: 2 },
  interceptor: one('rakete', 0.5, { gap: 0.06, carry: 1.8, rate: 1.35 }),
  pop: one('granate', 0.55, { gap: 0.045 }),
  /** Granate schlägt auf Panzerstahl. */
  clang: one('panzertreffer', 0.5, { gap: 0.07 }),
  ricochet: one('querschlaeger', 0.22, { gap: 0.16 }),
  splash: one('wasser', 0.5, { gap: 0.1 }),
  collapse: one('einsturz', 0.62, { gap: 0.4, carry: 1.8, duck: 0.25 }),
  napalm: one('napalm', 0.6, { gap: 0.2, carry: 1.8, duck: 0.25 }),
  // Großereignisse
  jet: one('jet', 0.6, { gap: 1.2, carry: 2 }),
  /** Kampfjet startet: der Nachbrenner zündet mit einem Schlag, dann reißt er an einem vorbei. */
  burner: { layers: [{ clip: 'napalm', gain: 0.2, rate: 1.5 }, { clip: 'start', gain: 0.55, rate: 1.35 }, { clip: 'jet', gain: 0.75, rate: 0.92, delay: 0.15 }], gap: 0.5, carry: 2 },
  launch: { layers: [{ clip: 'sirene', gain: 0.5 }, { clip: 'start', gain: 0.8, delay: 0.3 }], gap: 2 },
  mega: { layers: [{ clip: 'grossexplosion', gain: 1, rate: 0.75 }, { clip: 'einsturz', gain: 0.5, delay: 0.35 }], gap: 0.4, carry: 3, duck: 0.65 },
  nuke: one('atom', 1, { gap: 2, duck: 0.85 }),
  emp: { layers: [{ clip: 'strom', gain: 0.9, rate: 0.8 }], carry: 2 },
  beam: { layers: [{ clip: 'strahl', gain: 0.8 }, { clip: 'strom', gain: 0.5 }], gap: 0.5, carry: 3 },
  whistle: one('pfeifen', 0.35, { gap: 0.4, carry: 1.6 }),
  // Meldungen
  alarm: one('alarm', 0.4, { gap: 2.5 }),
  basisalarm: one('basisalarm', 0.5, { gap: 6 }),
  done: { layers: [{ clip: 'metall', gain: 0.3 }], gap: 0.3 },
  ready: one('durchladen', 0.45, { gap: 0.2 }),
  order: one('durchladen', 0.2, { gap: 0.12, rate: 1.15 }),
  attack: one('durchladen', 0.32, { gap: 0.12, rate: 0.9 }),
  place: { layers: [{ clip: 'metall', gain: 0.5, rate: 0.8 }], gap: 0.2 },
  build: one('nieten', 0.28, { gap: 1.1 }),
} satisfies Record<string, SoundDef>;

/** Ab diesem Schaden klingt eine Kanone nach Großkaliber. `reference`: Schaden, bei dem eine Waffe ihre normale Tonhöhe hat. */
export const CALIBRE = { heavyFrom: 58, reference: { cannon: 42, tower: 34, artillery: 110, mortar: 60, rocket: 40, missile: 60 } as Partial<Record<string, number>>, least: 0.75, most: 1.6 } as const;
/** Ferner Donner: So viele Sekunden kommt der Schall vom Rand der Hörweite später an, bei weit tragenden Klängen. */
export const THUNDER = { near: 0.09, far: 0.5 } as const;

/** Kurze Bediengeräusche, die im Code entstehen. */
export type Beep = 'click' | 'error' | 'rank';
export type Sound = keyof typeof SOUNDS | Beep;

/** Dauerklänge und ihre Lautstärke bei vollem Pegel. */
export const LOOPS = {
  'l-panzer': 0.34, 'l-laster': 0.22, 'l-hubschrauber': 0.42, 'l-duese': 0.3, 'l-schiff': 0.3, 'l-feuer': 0.36, 'l-front': 0.5, 'l-wind': 0.1, 'l-schneewind': 0.16, 'l-brandung': 0.16,
  /** Sirene des Warnturms, läuft, solange er heult. */
  'l-sirene': 0.42, 'l-sirene2': 0.34, 'l-sirene3': 0.4, 'l-sirene4': 0.46, 'l-sirene5': 0.38,
} as const;
export type Loop = keyof typeof LOOPS;
/** Genaue Länge eines Durchlaufs in Sekunden, wo der Übergang auf die Schwingung passen muss. */
export const LOOP_LENGTHS: Partial<Record<Loop, number>> = { 'l-sirene': 5.2, 'l-sirene2': 3.2, 'l-sirene3': 2.4, 'l-sirene4': 6, 'l-sirene5': 2.8 };
/** Die Sirene heult so viele Sekunden laut und sinkt dann auf diesen Anteil. */
export const SIREN_FADE = { loudFor: 7, over: 3, rest: 0.22 };
/** Welche Sirene in welchem Land heult. */
export const SIRENS: Record<CountryType, Loop> = {
  usa: 'l-sirene2', china: 'l-sirene5', grf: 'l-sirene4', syndikat: 'l-sirene4', tuerkei: 'l-sirene', russland: 'l-sirene', europa: 'l-sirene3',
  arabien: 'l-sirene2', indien: 'l-sirene5', pakistan: 'l-sirene', japan: 'l-sirene3', afrika: 'l-sirene4', suedamerika: 'l-sirene5',
};

/** So viele Klänge höchstens gleichzeitig, danach fallen die leisesten weg. */
export const MAX_VOICES = 34;
