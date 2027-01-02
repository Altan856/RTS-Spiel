/** Bomber, fallende Bomben und was die Abwehr dagegen tut. */
import { FLIGHT } from './airfield';
import type { WeaponKind } from './weapons';

export const BOMBING = {
  /** Reiseflughöhe von Flugzeugen mit Bomben an Bord, etwa doppelt so hoch wie Jäger. */
  altitude: 23,
  /** Höher reichen kurze Waffen nicht. Flugabwehrraketen, Flak, Laser und andere Flugzeuge schon. */
  ceiling: 17,
  shortArms: ['gatling', 'rocket', 'mg'] as readonly WeaponKind[],
  /** Hoch oben sieht das Radar sie von weitem: Flugabwehrraketen und Flak reichen dort so viel weiter, höchstens bis `most`. */
  radar: { kinds: ['sam', 'flak'] as readonly WeaponKind[], factor: 1.5, most: 86 },
  /** Fallzeit: Sekunden mal Wurzel der Höhe. */
  fall: 0.62,
  /** Anteil der Fluggeschwindigkeit, den die Bombe im Fallen mitnimmt. Um diesen Weg wird früher ausgeklinkt. */
  carry: 0.36,
  /** Gleitbomben der Jets: Mit ausgeklappten Flügeln segeln sie so weit, und der Bomber dreht ab, bevor er über dem Ziel ist. */
  glide: { lead: 38, seconds: 3 },
  /** Beladene Bomber sind träge: Anteil der üblichen Wirkung von Täuschkörpern und Ausweichmanövern. */
  sluggish: 0.62,
  /** Flak trifft so hoch oben eher mit Glück: Anteil ihres üblichen Schadens. */
  flakHigh: 0.55,
  /** Störsender: Je weiterer Bomber in diesem Umkreis steigt die Chance, dass eine Rakete danebengeht. */
  jammer: { reach: 30, each: 0.12, most: 0.45 },
  /** Begleitende Jäger lenken jede zweite Stellung ab, solange sie so nah bei den Bombern fliegen. */
  escort: { reach: 50, pull: 0.35 },
  /**
   * Bombenteppich auf Gruppen: ab `from` Gegnern im Umkreis `reach`. Je Gegner `each` Bomben, mindestens `least`. Die Reihe ist so lang und breit wie die Gruppe, in diesen Grenzen.
   * `foresee`: So stark zählt das Marschziel gegenüber der Blickrichtung. `dense`: Umkreis, in dem Nachbarn zählen. Was ein anderer schon abdeckt (mit `margin` Rand), lässt er aus. Bleiben weniger als `worth` übrig, spart er die Bomben und kommt noch einmal.
   */
  carpet: { from: 4, reach: 17, each: 0.5, least: 6, foresee: 0.35, dense: 6, margin: 2.5, worth: 3, shortest: 8, longest: 24, widest: 9 },
  /** Wer fährt, ist beim Einschlag woanders: So viel weiter weg zählt er bei der Wahl des Ziels. */
  moving: 14,
  /** Ab dieser Schieflage zum Ziel wird noch nicht ausgeklinkt. */
  aim: 0.3,
  /** Eine Bombe ist klein und schnell: Treffer, die sie aushält, und Anteil der üblichen Trefferchance der Abfangraketen. */
  bomb: { toughness: 1, agile: 0.52, size: 0.55 },
  /** Gegen fallende Bomben feuert die Abwehr so viel schneller als sonst. */
  haste: 1.7,
  /** Frühestens so viele Sekunden vor dem Einschlag wird eine Bombe getroffen, also schon hoch am Himmel. */
  from: 2.4,
  /** So viele Abfangraketen bekommt eine Bombe höchstens, wenn genug da sind. */
  perBomb: 2,
  /** So tief wird eine Bombe noch getroffen. */
  lowest: 3,
  /** Schnellfeuer und Flak gegen alles, was vom Himmel fällt: Trefferchance je Feuerstoß, Pause dazwischen, Reichweite und Höhe. */
  guns: { chance: { gatling: 0.16, flak: 0.1 } as Partial<Record<WeaponKind, number>>, every: 0.32, reach: 24, height: 21, from: 1.9 },
  /** Der Abfangschild schießt auch auf Bomber, hebt sich dabei aber so viele Raketen für Bomben und Raketen auf. */
  hunter: { keep: 8, weapon: { kind: 'sam', damage: 58, cooldown: 1.2, range: 56, sure: 40, muzzle: { forward: 0.6, height: 3.4, side: 0.5 } } },
  /** Täuschkörper der gerufenen Flugzeuge. */
  flares: { jet: 2, transport: 0, bomber: 2 },
  /** Notabwurf: unter diesem Anteil an Leben, so viele Bomben fallen, so weit gestreut, und so schnell dreht er ab. */
  jettison: { below: 0.4, most: 5, scatter: 7, turn: 0.55 },
  /** Fliegeralarm auch ohne Warnturm: so nah an einem Gebäude. */
  alarm: 95,
} as const;

/** Fallzeit aus dieser Höhe in Sekunden. */
export const fallSeconds = (height: number): number => BOMBING.fall * Math.sqrt(Math.max(1, height));
/** So weit vor dem Ziel wird ausgeklinkt. */
export const dropLead = (height: number, speed: number): number => fallSeconds(height) * speed * BOMBING.carry;

/** Reiseflughöhe: Wer Bomben trägt, fliegt weit oben. */
export const cruiseOf = (def: { weapon?: { kind: WeaponKind } }): number => (def.weapon?.kind === 'bomb' ? BOMBING.altitude : FLIGHT.altitude);
