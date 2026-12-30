import type { UnitType } from './units';

export type QualityLevel = 'niedrig' | 'mittel' | 'hoch';
export type QualitySetting = 'auto' | QualityLevel;

export interface QualityDef {
  name: string;
  /** Höchstes Verhältnis von Bildpunkten zu CSS-Pixeln. */
  maxPixelRatio: number;
  /** Obergrenze für die gezeichneten Bildpunkte. Mittel erreicht genau Full HD. */
  maxPixels: number;
  shadowMapSize: number;
  /** So viele Flammen brennen höchstens zugleich im Bild. */
  flames: number;
  /** Kantenglättung, Leuchten um Feuer und Lampen, Nachschärfen. */
  samples: number;
  bloom: boolean;
  sharpen: number;
}

export const QUALITY: Record<QualityLevel, QualityDef> = {
  niedrig: { name: 'Niedrig', maxPixelRatio: 1, maxPixels: 1280 * 720, shadowMapSize: 1024, flames: 70, samples: 0, bloom: false, sharpen: 0 },
  mittel: { name: 'Mittel', maxPixelRatio: 1.75, maxPixels: 1920 * 1080, shadowMapSize: 2048, flames: 150, samples: 4, bloom: true, sharpen: 0.3 },
  hoch: { name: 'Hoch', maxPixelRatio: 2, maxPixels: 2560 * 1440, shadowMapSize: 4096, flames: 220, samples: 4, bloom: true, sharpen: 0.3 },
};

/** Auf kleinen Bildschirmen, also unter so vielen gezeichneten Bildpunkten, bringt eine größere Schattenkarte nichts Sichtbares mehr, kostet aber viel. */
export const SMALL_SCREEN = { pixels: 1_300_000, shadowMapSize: 2048 };

/** Stufen der automatischen Wahl, von schön nach schnell. `scale` verkleinert zusätzlich die Auflösung. */
export const AUTO_LADDER: { level: QualityLevel; scale: number }[] = [
  { level: 'hoch', scale: 1 },
  { level: 'mittel', scale: 1 },
  { level: 'mittel', scale: 0.8 },
  { level: 'niedrig', scale: 1 },
  { level: 'niedrig', scale: 0.75 },
];

export const AUTO_QUALITY = {
  /** Ausgewertet wird nach so vielen Bildern, bei niedriger Bildrate spätestens nach so vielen Sekunden. */
  windowFrames: 120,
  windowSeconds: 4,
  /** Darunter wird eine Stufe heruntergeschaltet. */
  minFps: 50,
  /** Erst nach so vielen schlechten Auswertungen hintereinander, damit ein kurzes Ruckeln beim Nachladen nichts verschlechtert. */
  badWindows: 2,
  /** Läuft es so viele Auswertungen lang mit dieser Bildrate, geht es wieder eine Stufe hinauf. Klappt das nicht, wird länger gewartet. */
  goodFps: 57,
  goodWindows: 6,
  longerAfterFail: 4,
  /** Bringt das Herunterschalten weniger als diesen Faktor, bremst nicht die Grafik: wieder zurück. */
  minGain: 1.1,
  /** So viele Auswertungen Pause nach einem erfolglosen Versuch. */
  retryAfterWindows: 30,
  /** Grafikkarten, die mit „Hoch“ beginnen. Alle anderen beginnen mit „Mittel“. */
  strongGpu: /RTX|GTX 1[06]|Radeon (RX|Pro W)|Apple M\d/i,
};

export interface BenchmarkPreset {
  name: string;
  units: number;
  /** Zusammensetzung der Truppen, wird reihum verwendet. */
  mix: readonly UnitType[];
}

/** Leistungsziel und Leistungstest. */
export const BENCHMARK = {
  warmupSeconds: 4,
  seconds: 40,
  targetFps: 60,
  /** Bildschirme liefern nie exakt 60, deshalb zählt das Ziel ab diesem Wert als erreicht. */
  targetTolerance: 58,
  minFps: 30,
  presets: {
    gemischt: {
      name: '150 gemischte Einheiten', units: 150,
      mix: ['schuetze', 'bulle', 'schuetze', 'fuchs', 'rakete', 'bulle', 'schuetze', 'haubitze', 'rakete', 'falke'],
    },
    panzer: { name: '50 Panzer', units: 50, mix: ['bulle'] },
  } satisfies Record<string, BenchmarkPreset>,
  /** Mittelpunkte der beiden Armeen in Zellen. */
  armies: [
    [32, 188],
    [53, 188],
  ] as const,
  camera: { x: 42.5, z: 189, distance: 78 },
};

/** Teile des Bildes, die sich zum Messen einzeln abschalten lassen. */
export type DrawPart = 'pflanzen' | 'modelle' | 'effekte' | 'gelaende';
export interface ProbePhase {
  name: string;
  /** Faktor auf die Auflösung. */
  scale?: number;
  samples?: number;
  bloom?: boolean;
  /** Schattenkarte wird nicht neu gezeichnet. */
  stillShadows?: boolean;
  hide?: DrawPart;
  /** Die Spiellogik steht still. */
  frozen?: boolean;
  /** Es wird gar nichts gezeichnet. */
  blank?: boolean;
}

/**
 * Genaue Analyse: dasselbe Gefecht läuft auf Stufe Mittel, dabei wird reihum ein Teil abgeschaltet.
 * Was am meisten Zeit spart, bremst. Der erste Abschnitt kommt am Ende noch einmal, das zeigt, wie sehr die Werte schwanken.
 */
export const PROBE = {
  /** Sekunden zum Einschwingen und zum Messen je Abschnitt. */
  settle: 1.5, seconds: 3.5,
  /** So viele Sekunden Gefecht werden vorab gerechnet, damit von Anfang an überall gekämpft wird. */
  ahead: 14,
  phases: [
    { name: 'Alles an' },
    { name: 'Halbe Auflösung', scale: 0.5 },
    { name: 'Ohne Kantenglättung', samples: 0 },
    { name: 'Ohne Leuchten', bloom: false },
    { name: 'Ohne neue Schatten', stillShadows: true },
    { name: 'Ohne Gras und Bäume', hide: 'pflanzen' },
    { name: 'Ohne Truppen und Häuser', hide: 'modelle' },
    { name: 'Ohne Rauch und Feuer', hide: 'effekte' },
    { name: 'Ohne Boden', hide: 'gelaende' },
    { name: 'Spiellogik steht', frozen: true },
    { name: 'Ohne Grafik', blank: true },
    { name: 'Alles an, noch einmal' },
  ] as readonly ProbePhase[],
};
