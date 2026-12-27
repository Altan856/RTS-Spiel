/**
 * Welche Klänge aus welcher Aufnahme geschnitten werden.
 * Quelle: USC Optical Sound Effects Library und Sunset Editorial, Internet Archive, CC0 1.0.
 */
export interface Source {
  /** So viele Sekunden am Anfang überspringen: Die alten Bänder beginnen mit einer gesprochenen Ansage. */
  skip?: number;
  /** Sammlung auf archive.org und ein eindeutiger Teil des Dateinamens. */
  item: string;
  file: string;
}
const sse = (group: string, file: string): Source => ({ item: `SSE_Library_${group}`, file });
const WAR = (file: string): Source => ({ item: 'GOLD_TAPE_33_Explosions_and_War', file, skip: 7 });
const TANK = (file: string): Source => ({ item: 'GOLD_TAPE_15_Tanks_Bulldozers', file, skip: 7 });
const JET = (file: string): Source => ({ item: 'GOLD_TAPE_08_09_10_11_Aircraft-Jets', file, skip: 7 });
const HELI = (file: string): Source => ({ item: 'GOLD_TAPE_36_Helicopters', file, skip: 7 });

export interface Clip {
  name: string;
  from: Source[];
  /** So viele Varianten, geschnitten an den lautesten Einsätzen. */
  takes: number;
  seconds: number;
  /** Mindestabstand zweier Einsätze in Sekunden. */
  gap?: number;
  /** Fester Beginn in Sekunden statt der Suche nach Einsätzen. */
  start?: number[];
  /** ffmpeg-Filter vor dem Schneiden. */
  filter?: string;
  /** Tiefer Schlag darunter: Anfangs- und Endton in Hertz, Dauer, Stärke. Alte Aufnahmen haben kaum Bass. */
  thump?: [from: number, to: number, seconds: number, gain: number];
  /** Sättigung, macht den Klang dichter und lauter. */
  drive?: number;
  /** Einblenden in Sekunden, für Klänge ohne harten Anfang. */
  fadeIn?: number;
  /** So viele Sekunden vor dem lautesten Punkt beginnen, für Vorbeiflüge. */
  lead?: number;
  /** Endlos-Schleife. */
  loop?: boolean;
  /** Spitzenpegel, 1 = voll. */
  peak?: number;
}

const CLEAN = 'highpass=f=40,afftdn=nr=14:nf=-38';

export const CLIPS: Clip[] = [
  // Handwaffen
  { name: 'mg', from: [sse('GUNS', 'M16 automatic rifle shots'), sse('GUNS', 'Large machine gun')], takes: 6, seconds: 0.24, gap: 0.09, filter: `${CLEAN},treble=g=4`, thump: [150, 62, 0.08, 0.35], drive: 1.8 },
  { name: 'gatling', from: [sse('GUNS', '50 cal Browning machine gun')], takes: 5, seconds: 0.26, gap: 0.09, filter: `${CLEAN},treble=g=3`, thump: [130, 50, 0.1, 0.5], drive: 2.1 },
  { name: 'sniper', from: [sse('GUNS', 'Mountain rifle with reverb'), sse('GUNS', 'Optical rifle shot with long reverb'), sse('GUNS', 'Elephant gun')], takes: 3, seconds: 2.3, gap: 2, filter: `${CLEAN},treble=g=3`, thump: [160, 45, 0.16, 0.5], drive: 1.6 },
  { name: 'querschlaeger', from: [sse('BULLETS', 'Machine gun ricochets'), sse('BULLETS', 'Rifle ricochets')], takes: 6, seconds: 0.9, gap: 0.8, filter: CLEAN, peak: 0.7 },
  { name: 'durchladen', from: [sse('GUNS', 'Cocking bolt action rifle'), sse('GUNS', 'Loading a clip into a rifle')], takes: 4, seconds: 0.55, gap: 0.5, filter: CLEAN, peak: 0.7 },
  // Geschütze
  { name: 'kanone', from: [WAR('37mm Anti-Tank'), WAR('Large Gun Firing'), sse('GUNS', '8? gun; cannon')], takes: 5, seconds: 1.5, gap: 1.6, filter: `${CLEAN},bass=g=4`, thump: [120, 34, 0.34, 0.95], drive: 2 },
  { name: 'turm', from: [sse('GUNS', 'squad firing 37mm'), sse('GUNS', 'Cannon shot')], takes: 4, seconds: 1.0, gap: 0.9, filter: CLEAN, thump: [140, 46, 0.2, 0.7], drive: 1.8 },
  { name: 'artillerie', from: [sse('GUNS', '6 inch navel cannon fired up close'), sse('GUNS', 'Big cannon with reverb'), WAR('Booming Gun and Debris')], takes: 4, seconds: 2.6, gap: 2.4, filter: `${CLEAN},bass=g=6`, thump: [95, 26, 0.6, 1.15], drive: 2.2 },
  { name: 'schiffsgeschuetz', from: [sse('GUNS', '8 inch navel cannon'), WAR('Loud Burst with Echo'), WAR('Loud Burst and Roar')], takes: 4, seconds: 3, gap: 3, filter: `${CLEAN},bass=g=7`, thump: [82, 22, 0.8, 1.3], drive: 2.3 },
  { name: 'moerser', from: [WAR('Mortar Gun'), sse('GUNS', 'Mortar fire'), sse('GUNS', 'Mortar Fire; long reverb')], takes: 4, seconds: 1.1, gap: 1.5, filter: CLEAN, thump: [170, 58, 0.18, 0.8], drive: 1.6 },
  // Raketen
  { name: 'rakete', from: [sse('GUNS', 'Bazooka shot'), WAR('Bazooka'), sse('GUNS', 'Bazooka shooting')], takes: 5, seconds: 1.3, gap: 1.8, filter: CLEAN, thump: [110, 50, 0.16, 0.4], drive: 1.7 },
  { name: 'lenkrakete', from: [sse('AIRCRAFT', 'Small rocket launch'), sse('FIRE', 'Flare whoosh'), sse('AIRCRAFT', 'Multiple rocket takeoffs')], takes: 4, seconds: 1.7, gap: 2.4, filter: `${CLEAN},bass=g=3`, thump: [90, 48, 0.3, 0.45], drive: 1.6 },
  { name: 'start', from: [sse('AIRCRAFT', 'Atlas missile launch')], takes: 1, seconds: 7, start: [4], filter: `${CLEAN},bass=g=7`, drive: 1.9, fadeIn: 0.25 },
  // Einschläge
  { name: 'explosion', from: [sse('EXPLOSIONS', 'Heavy sharp explosion with reverb'), sse('EXPLOSIONS', 'Explosion; good'), sse('EXPLOSIONS', 'Explosion with falling debris'), sse('EXPLOSIONS', 'Single explosion; medium'), WAR('Explosion with Metallic Debris'), sse('EXPLOSIONS', 'Explosion; bomb or shell')], takes: 7, seconds: 2.6, gap: 3, filter: `${CLEAN},bass=g=6`, thump: [100, 28, 0.55, 1.1], drive: 2.2 },
  { name: 'grossexplosion', from: [sse('EXPLOSIONS', 'Heavy explosion with reverberation'), sse('EXPLOSIONS', 'Large explosion with debris'), sse('EXPLOSIONS', 'Violent explosion and debris'), sse('EXPLOSIONS', 'Single heavy explosions 1')], takes: 5, seconds: 4.6, gap: 5, filter: `${CLEAN},bass=g=8`, thump: [78, 20, 1.1, 1.4], drive: 2.5 },
  { name: 'granate', from: [sse('EXPLOSIONS', 'Grenade explodes'), sse('EXPLOSIONS', 'Hand grenade; 3 explosions'), WAR('Grenades Exploding')], takes: 6, seconds: 1.2, gap: 1, filter: CLEAN, thump: [150, 48, 0.2, 0.6], drive: 1.9 },
  { name: 'atom', from: [sse('EXPLOSIONS', 'Atomic bomb explosion then rumble')], takes: 1, seconds: 11, gap: 5, filter: `${CLEAN},bass=g=10`, thump: [60, 16, 3.2, 1.6], drive: 2.6 },
  { name: 'napalm', from: [sse('EXPLOSIONS', 'Napalm bomb explosion')], takes: 1, seconds: 3.6, gap: 3, filter: `${CLEAN},bass=g=6`, thump: [88, 26, 0.7, 0.9], drive: 2 },
  { name: 'einsturz', from: [sse('DESTRUCTION', 'Wall falls down'), sse('EXPLOSIONS', 'Several large buildings exploding')], takes: 3, seconds: 4.2, gap: 6, filter: `${CLEAN},bass=g=6`, thump: [70, 24, 0.9, 0.8], drive: 2 },
  { name: 'wasser', from: [sse('EXPLOSIONS', 'Depth charge with water'), sse('EXPLOSIONS', 'Underwater explosions')], takes: 4, seconds: 2.4, gap: 3, filter: `${CLEAN},bass=g=4`, thump: [90, 30, 0.4, 0.7], drive: 1.8 },
  { name: 'pfeifen', from: [sse('EXPLOSIONS', 'Bomb whine and explosion')], takes: 1, seconds: 1.8, start: [1], filter: CLEAN, fadeIn: 0.2, peak: 0.6 },
  // Strom, Strahl, Feuer
  { name: 'strom', from: [sse('ELECTRICITY', 'Machine made electrical lightning'), sse('ELECTRICITY', 'Huge electrical arcs')], takes: 4, seconds: 1.4, gap: 2, filter: CLEAN, thump: [120, 40, 0.3, 0.5], drive: 1.7 },
  { name: 'strahl', from: [sse('ELECTRICITY', 'Tesla coil sparking and humming')], takes: 1, seconds: 3, start: [3], filter: `${CLEAN},bass=g=8`, fadeIn: 0.15, drive: 2.4 },
  { name: 'flamme', from: [sse('FIRE', 'Flame thrower')], takes: 3, seconds: 1.1, gap: 6, filter: `${CLEAN},bass=g=4`, fadeIn: 0.08, drive: 1.6, peak: 0.8 },
  // Flugzeuge
  { name: 'jet', from: [JET('F-86 Fast Fly Bys'), JET('Jet By Super Fast')], takes: 3, seconds: 5.5, gap: 9, filter: `${CLEAN},bass=g=5`, fadeIn: 1.1, lead: 2.3, drive: 1.6 },
  // Alarm und Meldungen
  { name: 'alarm', from: [sse('BOATS', 'Navy ship classic danger whistle')], takes: 1, seconds: 1.5, start: [1], filter: CLEAN, fadeIn: 0.02, peak: 0.6 },
  { name: 'sirene', from: [sse('ALARMS', 'Single air raid siren')], takes: 1, seconds: 8, start: [3], filter: CLEAN, fadeIn: 0.4, peak: 0.8 },
  { name: 'metall', from: [sse('METAL', 'Metal hits against metal'), sse('METAL', 'Two cars crash foley')], takes: 4, seconds: 0.9, gap: 1, filter: CLEAN, thump: [110, 45, 0.16, 0.6], drive: 1.5, peak: 0.8 },
  { name: 'nieten', from: [sse('TOOLS', 'Riveting gun'), sse('MACHINES', 'Power riveting on steel')], takes: 3, seconds: 1.3, gap: 3, filter: CLEAN, fadeIn: 0.02, peak: 0.6 },
  // Endlos: Motoren, Umgebung
  { name: 'l-panzer', from: [TANK('Tanks Close Up')], takes: 1, seconds: 8, start: [40], filter: `${CLEAN},bass=g=6`, loop: true, drive: 1.5 },
  { name: 'l-laster', from: [TANK('Steady Army Truck')], takes: 1, seconds: 7, start: [20], filter: `${CLEAN},bass=g=4`, loop: true, drive: 1.4 },
  { name: 'l-hubschrauber', from: [HELI('Helicopter Constant Hover')], takes: 1, seconds: 6, start: [8], filter: `${CLEAN},bass=g=7`, loop: true, drive: 1.6 },
  { name: 'l-duese', from: [JET('Constant Jet Noise')], takes: 1, seconds: 6, start: [12], filter: `${CLEAN},bass=g=4`, loop: true, drive: 1.4 },
  { name: 'l-schiff', from: [sse('MACHINES', 'Generator building')], takes: 1, seconds: 7, start: [5], filter: `${CLEAN},lowpass=f=1400,bass=g=8`, loop: true, drive: 1.5 },
  { name: 'l-feuer', from: [sse('FIRE', 'Heavy fire crackle')], takes: 1, seconds: 7, start: [1.5], filter: `${CLEAN},bass=g=3`, loop: true },
  { name: 'l-front', from: [WAR('Constant Bombardment')], takes: 1, seconds: 16, start: [20], filter: `${CLEAN},lowpass=f=900,bass=g=8`, loop: true, drive: 1.5 },
  { name: 'l-wind', from: [sse('WIND', 'Gusty desert wind')], takes: 1, seconds: 14, start: [3], filter: CLEAN, loop: true },
  { name: 'l-schneewind', from: [sse('WIND', 'Cold Arctic wind')], takes: 1, seconds: 14, start: [20], filter: CLEAN, loop: true },
  { name: 'l-brandung', from: [sse('WATER', 'Surf; medium distance; loopable')], takes: 1, seconds: 14, start: [10], filter: CLEAN, loop: true },
];
