/**
 * Welche Klänge aus welcher Aufnahme geschnitten werden.
 * Quelle: USC Optical Sound Effects Library und Sunset Editorial, Internet Archive, CC0 1.0.
 */
import type { Mix } from './mix.ts';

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
  /** Neue Mischung in Schichten statt `thump` und `drive`, siehe `mix.ts`. */
  mix?: Mix;
  /** Zwei Kanäle: der Nachhall liegt breit um den Einsatz. */
  stereo?: boolean;
  /** Spitzenpegel, 1 = voll. */
  peak?: number;
}

const CLEAN = 'highpass=f=40,afftdn=nr=14:nf=-38';

export const CLIPS: Clip[] = [
  // Handwaffen
  { name: 'mg', from: [sse('GUNS', 'M16 automatic rifle shots'), sse('GUNS', 'Large machine gun')], takes: 6, seconds: 0.24, gap: 0.09, filter: `${CLEAN},treble=g=4`, mix: { rec: 0.8, fall: 0.045, rest: 0.12, crack: [0.95, 0.012], body: [0.75, 0.03, 900], boom: [0.35, 190, 90, 0.035], air: 0.5, roll: [0.16, 0.12], drive: 1.6 } },
  { name: 'gatling', from: [sse('GUNS', '50 cal Browning machine gun')], takes: 5, seconds: 0.26, gap: 0.09, filter: `${CLEAN},treble=g=3`, mix: { rec: 0.8, fall: 0.05, rest: 0.15, crack: [0.8, 0.014], body: [1, 0.04, 620], boom: [0.55, 150, 62, 0.05], air: 0.45, roll: [0.2, 0.15], drive: 1.6 } },
  { name: 'sniper', from: [sse('GUNS', 'Mountain rifle with reverb'), sse('GUNS', 'Optical rifle shot with long reverb'), sse('GUNS', 'Elephant gun')], takes: 3, seconds: 2.3, gap: 2, filter: `${CLEAN},treble=g=3`, mix: { rec: 0.5, fall: 0.16, rest: 0.22, crack: [1.25, 0.018], body: [0.7, 0.06, 1000], boom: [0.45, 160, 60, 0.08], air: 0.4, roll: [0.42, 1.3], clank: [0.12, 0.62, 0.71] } },
  { name: 'querschlaeger', from: [sse('BULLETS', 'Machine gun ricochets'), sse('BULLETS', 'Rifle ricochets')], takes: 6, seconds: 0.9, gap: 0.8, filter: CLEAN, peak: 0.7 },
  { name: 'durchladen', from: [sse('GUNS', 'Cocking bolt action rifle'), sse('GUNS', 'Loading a clip into a rifle')], takes: 4, seconds: 0.55, gap: 0.5, filter: CLEAN, peak: 0.7 },
  // Geschütze
  { name: 'kanone', from: [WAR('37mm Anti-Tank'), WAR('Large Gun Firing'), sse('GUNS', '8? gun; cannon')], takes: 5, seconds: 1.5, gap: 1.6, filter: `${CLEAN}`, mix: { rec: 0.8, fall: 0.2, rest: 0.16, crack: [1.2, 0.022], body: [1.3, 0.11, 820], boom: [0.68, 140, 50, 0.15], air: 0.4, debris: [0.1, 0.12, 0.7, 34], roll: [0.4, 0.9], clank: [0.16, 0.84, 0.93], drive: 1.6 } },
  { name: 'turm', from: [sse('GUNS', 'squad firing 37mm'), sse('GUNS', 'Cannon shot')], takes: 4, seconds: 1.0, gap: 0.9, filter: CLEAN, mix: { rec: 0.6, fall: 0.14, rest: 0.16, crack: [1.05, 0.018], body: [1.15, 0.085, 900], boom: [0.6, 150, 52, 0.12], air: 0.4, roll: [0.3, 0.6], clank: [0.14, 0.55], drive: 1.5 } },
  { name: 'artillerie', from: [sse('GUNS', '6 inch navel cannon fired up close'), sse('GUNS', 'Big cannon with reverb'), WAR('Booming Gun and Debris')], takes: 4, seconds: 2.6, gap: 2.4, filter: `${CLEAN}`, mix: { rec: 0.85, fall: 0.3, rest: 0.2, crack: [1.15, 0.03], body: [1.4, 0.18, 700], boom: [0.78, 118, 42, 0.26], air: 0.35, debris: [0.1, 0.2, 1.2, 26], roll: [0.55, 1.6], clank: [0.13, 1.25, 1.42], drive: 1.7 }, stereo: true },
  { name: 'schiffsgeschuetz', from: [sse('GUNS', '8 inch navel cannon'), WAR('Loud Burst with Echo'), WAR('Loud Burst and Roar')], takes: 4, seconds: 3, gap: 3, filter: `${CLEAN}`, mix: { rec: 0.9, fall: 0.4, rest: 0.22, crack: [1.1, 0.036], body: [1.5, 0.24, 640], boom: [0.85, 104, 38, 0.36], air: 0.35, roll: [0.7, 2], drive: 1.9 }, stereo: true },
  { name: 'moerser', from: [WAR('Mortar Gun'), sse('GUNS', 'Mortar fire'), sse('GUNS', 'Mortar Fire; long reverb')], takes: 4, seconds: 1.1, gap: 1.5, filter: CLEAN, mix: { rec: 0.55, fall: 0.12, rest: 0.14, crack: [0.6, 0.012], body: [1.4, 0.07, 640], boom: [0.6, 220, 92, 0.1], air: 0.2, roll: [0.25, 0.6], drive: 1.4 } },
  { name: 'grosskanone', from: [sse('GUNS', '6 inch navel cannon fired up close'), WAR('Large Gun Firing'), sse('GUNS', '8? gun; cannon')], takes: 4, seconds: 1.9, gap: 1.8, filter: CLEAN, mix: { rec: 0.85, fall: 0.26, rest: 0.18, crack: [1.2, 0.026], body: [1.4, 0.15, 720], boom: [0.78, 124, 44, 0.2], air: 0.38, debris: [0.12, 0.15, 0.9, 34], roll: [0.5, 1.2], clank: [0.17, 1.05, 1.17], drive: 1.7 } },
  { name: 'flak', from: [sse('GUNS', 'squad firing 37mm'), sse('GUNS', '50 cal Browning machine gun')], takes: 4, seconds: 0.55, gap: 0.4, filter: CLEAN, mix: { rec: 0.6, fall: 0.07, rest: 0.14, crack: [1.1, 0.013], body: [1, 0.045, 900], boom: [0.5, 170, 70, 0.07], air: 0.45, roll: [0.28, 0.4], drive: 1.5 } },
  { name: 'panzertreffer', from: [sse('METAL', 'Metal hits against metal')], takes: 4, seconds: 0.7, gap: 0.8, filter: CLEAN, mix: { rec: 0.7, fall: 0.14, rest: 0.15, crack: [1, 0.01], body: [0.8, 0.05, 1200], boom: [0.35, 180, 80, 0.06], air: 0.4, clank: [0.75, 0.002], debris: [0.22, 0.05, 0.5, 40] } },
  // Raketen
  { name: 'rakete', from: [sse('GUNS', 'Bazooka shot'), WAR('Bazooka'), sse('GUNS', 'Bazooka shooting')], takes: 5, seconds: 1.3, gap: 1.8, filter: CLEAN, mix: { rec: 0.8, fall: 0.35, rest: 0.25, crack: [0.7, 0.02], body: [0.7, 0.12, 900], boom: [0.4, 130, 60, 0.1], air: 0.85, roll: [0.25, 0.7] } },
  { name: 'lenkrakete', from: [sse('AIRCRAFT', 'Small rocket launch'), sse('FIRE', 'Flare whoosh'), sse('AIRCRAFT', 'Multiple rocket takeoffs')], takes: 4, seconds: 1.7, gap: 2.4, filter: `${CLEAN}`, mix: { rec: 0.8, fall: 0.6, rest: 0.3, crack: [0.45, 0.02], body: [0.6, 0.2, 1000], boom: [0.35, 110, 55, 0.14], air: 1, roll: [0.3, 0.9] } },
  { name: 'start', from: [sse('AIRCRAFT', 'Atlas missile launch')], takes: 1, seconds: 7, start: [4], filter: `${CLEAN},bass=g=7`, drive: 1.9, fadeIn: 0.25 },
  // Einschläge
  { name: 'explosion', from: [sse('EXPLOSIONS', 'Heavy sharp explosion with reverb'), sse('EXPLOSIONS', 'Explosion; good'), sse('EXPLOSIONS', 'Explosion with falling debris'), sse('EXPLOSIONS', 'Single explosion; medium'), WAR('Explosion with Metallic Debris'), sse('EXPLOSIONS', 'Explosion; bomb or shell')], takes: 7, seconds: 2.6, gap: 3, filter: `${CLEAN}`, mix: { rec: 1, fall: 0.55, rest: 0.22, crack: [1.05, 0.03], body: [1.45, 0.2, 760], boom: [0.72, 128, 46, 0.24], air: 0.55, debris: [0.42, 0.16, 2, 70], roll: [0.7, 1.6], drive: 2 }, stereo: true },
  { name: 'grossexplosion', from: [sse('EXPLOSIONS', 'Heavy explosion with reverberation'), sse('EXPLOSIONS', 'Large explosion with debris'), sse('EXPLOSIONS', 'Violent explosion and debris'), sse('EXPLOSIONS', 'Single heavy explosions 1')], takes: 5, seconds: 4.6, gap: 5, filter: `${CLEAN}`, mix: { rec: 1.1, fall: 1.1, rest: 0.25, crack: [1.05, 0.04], body: [1.6, 0.36, 660], boom: [0.85, 104, 36, 0.45], air: 0.6, debris: [0.55, 0.25, 3.9, 85], roll: [1.05, 3], drive: 2.2 }, stereo: true },
  { name: 'granate', from: [sse('EXPLOSIONS', 'Grenade explodes'), sse('EXPLOSIONS', 'Hand grenade; 3 explosions'), WAR('Grenades Exploding')], takes: 6, seconds: 1.2, gap: 1, filter: CLEAN, mix: { rec: 0.85, fall: 0.22, rest: 0.14, crack: [1.15, 0.02], body: [1.3, 0.11, 900], boom: [0.6, 165, 55, 0.13], air: 0.5, debris: [0.26, 0.08, 0.9, 60], roll: [0.3, 0.7], drive: 1.7 } },
  { name: 'atom', from: [sse('EXPLOSIONS', 'Atomic bomb explosion then rumble')], takes: 1, seconds: 11, gap: 5, filter: `${CLEAN}`, mix: { rec: 0.9, fall: 3.2, rest: 0.3, crack: [1, 0.06], body: [1.7, 0.9, 520], boom: [1, 72, 28, 1.8], air: 0.35, debris: [0.35, 1, 8, 50], roll: [1.1, 6.5], drive: 2.2 }, stereo: true },
  { name: 'napalm', from: [sse('EXPLOSIONS', 'Napalm bomb explosion')], takes: 1, seconds: 3.6, gap: 3, filter: `${CLEAN}`, mix: { rec: 0.85, fall: 0.9, rest: 0.25, crack: [0.5, 0.03], body: [1.4, 0.38, 900], boom: [0.62, 104, 42, 0.38], air: 0.9, roll: [0.6, 1.8], drive: 1.8 }, stereo: true },
  { name: 'einsturz', from: [sse('DESTRUCTION', 'Wall falls down'), sse('EXPLOSIONS', 'Several large buildings exploding')], takes: 3, seconds: 4.2, gap: 6, filter: `${CLEAN}`, mix: { rec: 1.2, fall: 1.6, rest: 0.35, crack: [0.45, 0.05], body: [1, 0.4, 700], boom: [0.5, 80, 38, 0.5], air: 0.6, debris: [0.6, 0.05, 3.6, 95], roll: [0.7, 2.6], drive: 1.8 }, stereo: true },
  { name: 'wasser', from: [sse('EXPLOSIONS', 'Depth charge with water'), sse('EXPLOSIONS', 'Underwater explosions')], takes: 4, seconds: 2.4, gap: 3, filter: `${CLEAN}`, mix: { rec: 0.8, fall: 0.7, rest: 0.3, crack: [0.35, 0.03], body: [1.2, 0.26, 800], boom: [0.5, 110, 44, 0.28], air: 1.1, roll: [0.4, 1.2], drive: 1.6 } },
  { name: 'pfeifen', from: [sse('EXPLOSIONS', 'Bomb whine and explosion')], takes: 1, seconds: 1.8, start: [1], filter: CLEAN, fadeIn: 0.2, peak: 0.6 },
  // Strom, Strahl, Feuer
  { name: 'strom', from: [sse('ELECTRICITY', 'Machine made electrical lightning'), sse('ELECTRICITY', 'Huge electrical arcs')], takes: 4, seconds: 1.4, gap: 2, filter: CLEAN, mix: { rec: 0.9, fall: 0.5, rest: 0.25, crack: [0.9, 0.02], body: [0.4, 0.08, 1500], boom: [0.4, 140, 50, 0.16], air: 0.9 } },
  { name: 'strahl', from: [sse('ELECTRICITY', 'Tesla coil sparking and humming')], takes: 1, seconds: 3, start: [3], filter: `${CLEAN},bass=g=8`, fadeIn: 0.15, drive: 2.4 },
  { name: 'flamme', from: [sse('FIRE', 'Flame thrower')], takes: 3, seconds: 1.1, gap: 6, filter: `${CLEAN}`, fadeIn: 0.08, peak: 0.8, mix: { rec: 0.9, fall: 0.8, rest: 0.6, air: 0.8, body: [0.3, 0.3, 700] } },
  // Flugzeuge
  { name: 'jet', from: [JET('F-86 Fast Fly Bys'), JET('Jet By Super Fast')], takes: 3, seconds: 5.5, gap: 9, filter: `${CLEAN},bass=g=5`, fadeIn: 1.1, lead: 2.3, drive: 1.6 },
  // Alarm und Meldungen
  { name: 'alarm', from: [sse('BOATS', 'Navy ship classic danger whistle')], takes: 1, seconds: 1.5, start: [1], filter: CLEAN, fadeIn: 0.02, peak: 0.6 },
  { name: 'sirene', from: [sse('ALARMS', 'Single air raid siren')], takes: 1, seconds: 8, start: [3], filter: CLEAN, fadeIn: 0.4, peak: 0.8 },
  { name: 'metall', from: [sse('METAL', 'Metal hits against metal'), sse('METAL', 'Two cars crash foley')], takes: 4, seconds: 0.9, gap: 1, filter: CLEAN, peak: 0.8, mix: { rec: 0.85, fall: 0.25, rest: 0.2, crack: [0.4, 0.01], air: 0.4, clank: [0.5, 0.0, 0.05] } },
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
