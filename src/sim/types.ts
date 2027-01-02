import type { SquadType } from '../data/squads';
import type { BattleSize } from '../data/battle';
import type { EventType, StyleType, VictoryType } from '../data/variety';
import type { Shape } from '../data/rules';
import type { Daytime } from '../data/light';
import type { BuildingDef, BuildingType } from '../data/buildings';
import type { CaptiveKind } from '../data/captives';
import type { Difficulty } from '../data/difficulty';
import type { CountryType } from '../data/countries';
import type { Stance } from '../data/rules';
import type { TeamColor } from '../data/teamColors';
import type { GeneralType } from '../data/generals';
import type { PowerType } from '../data/powers';
import type { HazardKind, ShotKind, SuperweaponType } from '../data/superweapons';
import type { UpgradeType } from '../data/upgrades';
import type { UnitDef, UnitType } from '../data/units';
import type { WeaponKind } from '../data/weapons';
import type { Facing } from '../core/facing';
import type { LoadType } from '../data/loadouts';
import type { GunState } from './guns';
import type { MountState } from './mounts';
import type { Sortie } from './sorties';
import type { MissionState } from './mission';
import type { MapType } from '../data/map';
import type { Rng } from '../core/rng';

/** 0 = Mensch (blau, Südwesten), 1 = Computer (rot, Nordosten). */
/** Eine Seite. 0 ist immer der Mensch. */
export type Team = 0 | 1 | 2 | 3 | 4 | 5;
export const MAX_TEAMS = 6;
/** Ein Wert je Seite. Gefüllt sind nur die Plätze der mitspielenden Seiten (`World.teams`). */
export type PerTeam<T> = [T, T, T, T, T, T];
export const perTeam = <T>(count: number, make: (team: Team) => T): PerTeam<T> => Array.from({ length: count }, (_, i) => make(i as Team)) as unknown as PerTeam<T>;

/** Aktueller Auftrag einer Einheit. */
export type Order = 'idle' | 'move' | 'attackMove' | 'attack' | 'harvest' | 'build' | 'enter' | 'capture' | 'mend' | 'guard';

interface EntityBase {
  id: number;
  team: Team;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  dead: boolean;
  /** Ausrichtung von Turm oder Waffe. `prevTurret` ist der Wert vor dem letzten Schritt. */
  turret: number;
  prevTurret: number;
  target: Entity | null;
  cooldown: number;
  /** Sekunden bis zur nächsten Zielsuche. */
  scanIn: number;
  /** Seite des nächsten Schusses bei Doppelrohren. */
  side: 1 | -1;
  /** So viele Sekunden noch durch einen Störimpuls lahmgelegt. */
  stun: number;
  /** Frühestens dann feuert sie wieder auf fallende Bomben oder Bomber. */
  skyAt?: number;
  /** Soldaten in Bunker, Haus oder Fahrzeug. */
  occupants: Occupant[];
}

export interface Unit extends EntityBase {
  kind: 'unit';
  type: UnitType;
  def: UnitDef;
  /** Lage vor dem letzten Schritt. Die Darstellung blendet dazwischen. */
  prevX: number;
  prevZ: number;
  prevHeading: number;
  heading: number;
  speed: number;
  /** Drehgeschwindigkeit eines trägen Turms. */
  turretSpeed: number;
  order: Order;
  /** Hierhin kehrt eine wartende Einheit nach einem Gefecht zurück. */
  homeX: number;
  homeZ: number;
  goalX: number;
  goalZ: number;
  goalCell: number;
  waypoint: [number, number] | null;
  /** Aktuelle Teilstrecke eines Fahrzeugs: von x, z nach x, z. Rechts daneben liegt seine Spur. */
  leg: [number, number, number, number] | null;
  /** Sekunden, bis der Weg neu geprüft wird. */
  repathIn: number;
  stuckFor: number;
  /** Ausweichen: gewählte Abweichung vom geraden Weg, Tempo, bevorzugte Seite und Zeit bis zur nächsten Entscheidung. */
  steerOffset: number;
  steerPace: number;
  steerSide: 1 | -1;
  steerIn: number;
  /** So lange geht es schon nicht weiter, und so lange wird noch zurückgesetzt. */
  blockedFor: number;
  reverseFor: number;
  /** Kleinste Entfernung zum Ziel bisher, Sekunden ohne Fortschritt und restliche Zeit, in der sich das Fahrzeug vorbeidrängt. */
  closest: number;
  noProgressFor: number;
  squeezeFor: number;
  /** Stellplatz am Transportflugplatz, vor dem die Einheit ansteht, und seit wann (laufende Nummer). */
  bay?: number;
  lined?: number;
  /** Feindliches Tor, das den Weg versperrt und aufgeschossen wird. */
  breach?: Building | null;
  /** Letzte Prüfung, ob das Fahrzeug vorankommt: Ort und Sekunden seitdem. */
  probeX: number;
  probeZ: number;
  probeFor: number;
  /** Soll in Formation marschieren, sobald die Gruppe einen Auftrag bekommt. */
  formation: Shape | '';
  /** Laufender Marsch: Gruppe, Platz bei der Aufstellung, Abstand nach hinten und zur Seite und erlaubtes Tempo. */
  march: { group: March; x: number; z: number; back: number; side: [x: number, z: number]; speed: number; /** Spur neben der Linie und Punkt, bei dem die Einheit gerade ist. */ lane: number; at: number } | null;
  /** Ziel, auf das im Vorbeifahren geschossen wird. */
  passingTarget: Entity | null;
  /** Noch ausstehende Schüsse der laufenden Salve. */
  burstLeft: number;
  lastHit: number;
  /** Wann zuletzt Nachbarn zu Hilfe gerufen wurden. */
  calledAt: number;
  xp: number;
  rank: number;
  cargo: number;
  unloading: boolean;
  /** Bereich, den die Einheit sichert. Ihr Platz darin ist homeX, homeZ. */
  guard: { x: number; z: number; r: number } | null;
  stance: Stance;
  /** Zuletzt aufgegebenes Vorkommen, weil andere davorstanden. */
  skipOre: number;
  oreIndex: number;
  /** Baustelle, an der ein Bulldozer arbeitet, seine Stelle dort und die Zeit, bis er weiterrückt. */
  buildId: number;
  /** Haus, das ein Soldat gerade ansteuert. */
  houseId: number;
  workSpot: [number, number] | null;
  workLeft: number;
  /** Sammler und Bulldozer bleiben nach dem Fahren stehen, statt sich Arbeit zu suchen. */
  stayPut: boolean;
  /** Gehört zu einer Angriffswelle der KI. */
  inWave: boolean;
  /** Fährt gerade aus einem Gebäude: dessen Nummer, die Richtung und der Weg, der noch fehlt. */
  /** Verlässt gerade ein Gebäude: restlicher Weg und, bei einem Trupp, Sekunden bis er an der Reihe ist. */
  /** Beim Landungsboot führt `angle` über die Bugklappe, mit `boards` hinein statt hinaus. */
  exit: { building: number; facing: Facing; left: number; wait?: number; angle?: number; boards?: boolean; /** Über die Rampe dieses Transportflugzeugs, mit diesem Anteil des Tempos. */ into?: number; pace?: number } | null;
  /** Nur bei Kampfjets. */
  flight: Flight | null;
  /** Flugzeuge: übrige Täuschkörper, Zeit bis zum nächsten, und laufendes Ausweichmanöver (Sekunden, Seite im Vorzeichen). */
  /** Fernabwehr: bereite Abfangraketen und Pause bis zum nächsten Start. */
  shield?: number;
  shieldIn?: number;
  flares: number;
  flareIn: number;
  evade: number;
  /** Restliche Fallhöhe bei einer Luftlandung, am Fallschirm oder am Seil eines Hubschraubers. */
  fall: number;
  onRope: boolean;
  /** Schiffe: offene Lecks nach Torpedotreffern und wann sie dicht sind. */
  leaks?: number;
  leaksUntil?: number;
  leaksBy?: Team;
  /** Jets: gewünschte Bestückung und die, die gerade darunter hängt. Ohne Angabe die übliche. */
  load?: LoadType;
  loaded?: LoadType;
  /** Aus der Luft gelandet: greift von selbst an, bis ein anderer Befehl kommt. */
  raid?: boolean;
  /** Hubschrauber setzt gerade Soldaten ab, Sekunden bis zum nächsten. */
  dropping: boolean;
  /** Hubschrauber: 1 = in der Luft, 0 = gelandet. */
  hover: number;
  /** Wann der Letzte eingestiegen ist. So lange bleibt ein Hubschrauber noch kurz am Boden. */
  boardedAt?: number;
  dropIn: number;
  /** Springen im Flug mit Fallschirmen ab, statt sich abzuseilen. */
  jumping?: boolean;
  /** Nur noch so viele steigen aus, ohne Angabe alle. */
  dropOnly?: number;
  /** Landungsboot: Hierher sollen die Truppen, sobald es am Strand liegt. */
  landAt: { x: number; z: number; onward: boolean } | null;
  /** Landungsboot: Liegeplatz am Strand, in den es gleich gerade einläuft. */
  berth?: number;
  /** Wann zuletzt ein Sanitäter geholfen hat. */
  healedAt: number;
  /** Commander in der Nähe bis zu diesem Zeitpunkt, und wie stark er wirkt. */
  ledUntil: number;
  led: { armour: number; haste: number } | null;
  /** Unter welcher Fähigkeit er gerade steht, für die Darstellung. */
  boost: 'schild' | 'sturm' | '';
  /** Hilft Kameraden bis zu diesem Zeitpunkt, und bis wann ihn der Mensch auch im Nebel sieht. */
  helpUntil: number;
  spotted: number;
  /** Sichert einen Bereich und wurde beschossen: von wem, und wie lange er sich das merkt. */
  alertedAt?: number;
  rival?: { by: Entity; until: number } | null;
  /** Von einem Aufklärer markiert: für welche Seite und bis wann. */
  marked?: { side: number; until: number };
  /** Schiffe: Drehgeschwindigkeit, das Ruder hat Schwung. */
  yaw?: number;
  /** Nummer des Trupps, 0 = keiner. */
  squad: number;
  /** Flugzeugträger: Sekunden bis zum nächsten Ersatzjet. */
  refit: number;
  /** Träger: Das Deck brennt, schon gemeldet. */
  ablaze?: boolean;
  /** Werfer: Stelle, auf die die nächste Salve geht, ab wann und bis wann. */
  salvo?: { x: number; z: number; at: number; until: number };
  /** Soldat läuft aus einem Einschlagkreis, oder liegt bis zu diesem Zeitpunkt flach. */
  dodge?: { x: number; z: number; cell: number; until: number } | null;
  prone?: number;
  /** Steht an der Tür eines besetzten Hauses: Ab dann stürmt er hinein. */
  stormAt?: number;
  /** Sanitäter: Verletzter, um den er sich kümmert, und sein Posten davor. */
  aid?: number;
  post?: { x: number; z: number };
  /** Transporthubschrauber: Verletzte an Bord. */
  patients?: UnitType[];
  /** Nummer der Patrouille, zu der die Einheit gehört. */
  patrol?: number;
  /** Eingegraben: Stelle, Richtung der Sandsäcke, seit wann, und ab wann er wieder heraus ist. */
  dug?: { x: number; z: number; heading: number; since: number; out?: number };
  /** Panzer: Ab dann sind die Nebelbecher wieder geladen. */
  smokeAt?: number;
  /** Geschütz hat sich beim Schießen verraten, bis dahin sieht es der Gegner auf der Karte. */
  betrayed?: number;
  /** Flugabwehr: Platz hinter den kämpfenden Panzern. */
  cover?: { x: number; z: number; cell: number; until: number } | null;
  /** Platz in der Schlachtlinie, solange zwei Flotten kämpfen. */
  line?: { x: number; z: number; heading: number } | null;
  /** Platz im Geleit: welcher Träger, wie weit voraus und wie weit zur Seite. */
  escort?: { ship: number; ahead: number; aside: number; /** Reihenfolge im Kielwasser, wenn es eng wird. */ rank: number } | null;
  /** Nur Träger mit Geleit: Ausrichtung des Rings und Tempo, bei dem alle mitkommen. */
  ring?: number;
  pace?: number;
  /** Geschenk einer eroberten Stadt. */
  gift?: boolean;
  /** Weitere Geschütze, siehe `MOUNTS`. */
  mounts: MountState[];
  /** Einsatz der Bordjets eines Trägers: Ort oder Ziel. Der Träger bleibt, wo er ist. */
  strike: { x: number; z: number; target: number } | null;
  /** Flugzeug einer Generalsfähigkeit, hört auf keine Befehle. */
  /** Bordjet, dessen Träger gesunken ist: kämpft allein weiter und nimmt keine Befehle mehr an. `sturz`: am Ende auf ein Ziel, `weg`: von der Karte. */
  stray?: 'jagt' | 'sturz' | 'weg';
  /** Führt eine Schiffsformation an, auch ohne Träger. `slowest`: Tempo, bei dem alle mitkommen. */
  leads?: { shape: Shape; slowest: number; /** Kielwasser der Kolonne: x und z im Wechsel, das Neueste zuletzt. */ track?: number[]; start?: number };
  /** Transporthubschrauber: Pilot, den er gerade holt, wie viele schon an Bord sind, und wohin er sie bringt. */
  rescue?: number;
  pilots?: number;
  bringTo?: number;
  unloadIn?: number;
  /** Schiff mit eigenem Befehl des Spielers: Es schließt sich keinem Träger von selbst an. */
  apart?: boolean;
  sortie: Sortie | null;
}

/** Zustand eines Kampfjets. */
export interface Flight {
  /** Bomber: Stelle, auf die dieser Anflug zielt. */
  aim?: { target: number; x: number; z: number; until: number; /** Reihe über eine Gruppe: Länge, Breite, wie viele Bomben und wie viele davon noch kommen. */ carpet?: { length: number; width: number; all: number; left: number } };
  /** Geparkt, mit dem Aufzug nach oben, zur Bahn, Start, freier Flug, Rückflug, Landeanflug, Ausrollen, zum Stellplatz. */
  phase: 'parked' | 'hoist' | 'out' | 'roll' | 'fly' | 'home' | 'final' | 'rollout' | 'in';
  /** Nummer des Flughafens und Stellplatz dort. 0 und -1 = heimatlos. */
  base: number;
  slot: number;
  ammo: number;
  /** Höhe über dem Boden, jetzt und vor dem letzten Schritt. */
  alt: number;
  prevAlt: number;
  reload: number;
  /** Fliegt nach einem Angriff erst weiter, bevor er wendet. */
  away: boolean;
  loiter: number;
  /** Gemeinsam losgeschickte Jets fliegen in Formation: Nummer der Gruppe, eigener Platz und bisherige Wartezeit. */
  wing: { id: number; index: number; waited: number } | null;
  /** Schert vor dem Ziel aus: Richtung und restliche Sekunden. */
  split?: { angle: number; left: number } | null;
  /** Flieht: Richtung und restliche Sekunden. */
  flee?: { angle: number; left: number } | null;
  /** Augenblickliche Drehgeschwindigkeit, damit Kurven weich beginnen und enden. */
  yaw?: number;
  calmUntil?: number;
  /** Startbahn (0 oder 1), und ob er am Start steht und auf den Partner wartet, seit so vielen Sekunden. */
  lane?: number;
  /** Heckklappe eines Transportflugzeugs, 0 = zu, 1 = offen, und Sekunden, bis die Nächsten hineindürfen. */
  door?: number;
  admit?: number;
  /** Auftrag eines Transportflugzeugs: Absprungort, Anflugrichtung, Platz in der Formation. */
  lift?: { id: number; x: number; z: number; angle: number; index: number; count: number; stage: 'gather' | 'entry' | 'run'; waited: number; next: number } | null;
  /** Rollt auf dem Träger: Lage ab der Schiffsmitte, seitlich und nach vorn. */
  deck?: [number, number];
  /** Auf dem Katapult: so lange läuft das Triebwerk schon hoch. */
  spool?: number;
  /** Rollt auf der Startbahn seit so vielen Sekunden. */
  run?: number;
  /** Sekunden auf dem Weg aus dem Hangar an Deck. */
  hoist?: number;
  /** Landebahn des Trägers, auf der er gerade landet. */
  strip?: number;
  waited?: number;
  /** Bordjet mit eigenem Befehl des Spielers. Er gehört erst wieder zur Decksbereitschaft, wenn der Auftrag endet. */
  free?: boolean;
}

export interface Building extends EntityBase {
  kind: 'building';
  type: BuildingType;
  def: BuildingDef;
  /** Linke obere Ecke in Zellen, auch mit Nachkommastellen. */
  cellX: number;
  cellZ: number;
  /** Wohin das Tor zeigt. */
  facing: Facing;
  done: boolean;
  /** Baufortschritt von 0 bis 1. */
  progress: number;
  queue: UnitType[];
  /** Zuletzt getroffen. */
  struckAt: number;
  /** Warnturm heult und blinkt bis zu diesem Zeitpunkt, `alerted` ist der letzte gemeldete Luftalarm. */
  alertUntil: number;
  /** Seit wann er ohne Unterbrechung heult. */
  alertFrom: number;
  alerted: number;
  /** Gehört der Auftrag an dieser Stelle zu einem Trupp? 0 = nein. */
  queueSquad: number[];
  /** Dauerproduktion: Diese Truppen kommen der Reihe nach, bis man sie abbricht. */
  repeat?: (UnitType | SquadType)[];
  queueProgress: number;
  rally: [number, number] | null;
  /** Gebäude oder Fahrzeug, in das neue Truppen gehen. */
  rallyInto: number | null;
  repairing: boolean;
  /** Drehgeschwindigkeit des Geschützes. */
  turretSpeed: number;
  /** Nebenstellungen, siehe `guns.ts`. */
  guns?: GunState[];
  /** Sammler, der gerade ablädt oder den Platz angesteuert hat, sonst 0. */
  dock: number;
  /** Kasse: seit der letzten Auszahlung verdient, wie lange das her ist, und was das Gebäude insgesamt eingebracht hat. */
  till?: number;
  tillFor?: number;
  earned?: number;
  /** Häftlinge, nur im Gefängnis. */
  inmates?: { kind: CaptiveKind; team: Team }[];
  /** Zivilgebäude, siehe `House`. */
  civil?: true;
  /** Ladung der Superwaffe in Sekunden. */
  charge: number;
  /** Noch ausstehende Schüsse einer Raketensalve. */
  burstLeft: number;
  /** Laufende Forschung im Techzentrum und Sekunden bis zum Ende. */
  research: { upgrade: UpgradeType; left: number } | null;
  /** Wurde einmal von einem Pionier eingenommen. */
  captured: boolean;
  /** Mauerstück, das zu einem Tor gehört: 1 = das Tor liegt längs der x-Achse, 2 = längs der z-Achse. Eigene und Verbündete kommen durch. */
  gate?: 1 | 2;
  /** Vom Menschen schon entdeckt. */
  known: number;
  /** Teil einer gespeicherten Basis (Testhilfe): Platz in der Reihenfolge. */
  plan?: number;
}

/** Soldat in einem besetzten Haus. */
export interface Occupant {
  type: UnitType;
  hp: number;
  xp: number;
  rank: number;
  cooldown: number;
}

/** Zivilgebäude. `team` gilt nur, solange jemand drin ist, sonst ist es neutral. */
export interface House extends Building {
  civil: true;
}

export type Entity = Unit | Building;

/** Wer einen Schaden verursacht hat. Bei Bomben gibt es nur die Seite. */
export type DamageSource = Entity | { kind: 'power'; team: Team };

/** Ausgebranntes Fahrzeug. Liegt als Hindernis auf dem Schlachtfeld. */
export interface Wreck {
  id: number;
  type: UnitType;
  team: Team;
  x: number;
  z: number;
  heading: number;
  turretAngle: number;
  age: number;
  /** Hier landet der abgesprengte Turm, null = bleibt auf der Wanne. */
  turret: { x: number; z: number; upsideDown: boolean } | null;
  /** Abgeschossenes Flugzeug: Hier wurde es getroffen, von dort stürzt es zur Wrackstelle. */
  crash?: { x: number; y: number; z: number };
  /** Große Flugzeuge der Einsätze sehen anders aus als ihr Typ. */
  big?: 'frachter' | 'bomber';
}

export interface Projectile {
  kind: Exclude<WeaponKind, 'mg' | 'gatling' | 'bomb' | 'flame' | 'sniper' | 'railgun' | 'laser'>;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  startY: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  target: Entity;
  source: Entity;
  damage: number;
  splash: number;
  speed: number;
  /** Gesamte Strecke und bisher geflogene Strecke. */
  distance: number;
  travelled: number;
  pitch: number;
  yaw: number;
  /** Von einem Täuschkörper abgelenkt oder ausmanövriert: fliegt ins Leere. */
  lost: boolean;
  /** Von weit außen abgefeuert: zieht am Ziel vorbei und macht keinen Schaden. */
  wide?: boolean;
  /** Das Ziel hat schon darauf reagiert. */
  tried: boolean;
  seeker?: number;
  /** Legt das getroffene Ziel so viele Sekunden lahm. */
  jams?: number;
  /** Nur für die Raketenabwehr, siehe `Threat`. */
  shotDown?: boolean;
  pledged?: number;
  hits?: number;
  menace?: Partial<Record<Team, boolean>>;
}

/** Was die Raketenabwehr abfangen kann. `pledged`: Treffer, die schon unterwegs sind, `hits`: Treffer bisher, `menace`: Seiten, die es treffen würde. */
export type Threat = Bomb | Projectile;

/** Abfangrakete auf dem Weg zum Treffpunkt. `t`: Sekunden bis dorthin, `power`: Treffer, die sie zählt, 0 = geht vorbei. */
export interface Interceptor {
  team: Team;
  x: number;
  y: number;
  z: number;
  toX: number;
  toY: number;
  toZ: number;
  t: number;
  seconds: number;
  threat: Threat;
  power: number;
  /** So viel zählt sie als „schon unterwegs“. */
  pledge: number;
  size: number;
  /** Seitliche Neigung beim Start, −1 bis 1. */
  lean: number;
}

/** Angriff einer Superwaffe. `t` ist die Zeit ab dem ersten Einschlag, vorher negativ. */
export interface SuperStrike {
  team: Team;
  kind: SuperweaponType;
  x: number;
  z: number;
  t: number;
  fired: number;
}

export interface Scan {
  team: Team;
  x: number;
  z: number;
  /** Restliche Sekunden. */
  t: number;
  radius: number;
  /** Sekunden, bis die Sicht beginnt. */
  wait?: number;
  /** Blick auf einen eigenen Einschlag, siehe `STRIKE_VIEW`. */
  strike?: true;
}

/** Laufbahn eines Generals. */
export interface Career {
  xp: number;
  /** Rang ab 1. */
  rank: number;
  /** Nicht ausgegebene Generalspunkte. */
  points: number;
  /** Stufe je Fähigkeit, 0 = nicht freigeschaltet. */
  levels: Record<PowerType, number>;
}

export type BombKind = 'jet' | ShotKind;

export interface Bomb {
  team: Team;
  kind: BombKind;
  x: number;
  z: number;
  /** Sekunden bis zum Einschlag. */
  t: number;
  damage: number;
  radius: number;
  /** Nummer des Ziels, damit andere sich ihren Schuss sparen können. */
  target?: number;
  /** Abwurfhöhe, nur für die Darstellung. */
  from?: number;
  /** Hinterlässt ein verseuchtes Gebiet. */
  hazard?: { kind: HazardKind; radius: number; seconds: number };
  /** Fliegt sichtbar in einem Bogen heran: Startpunkt, Flugzeit, Gipfelhöhe und seitlicher Schwenk. */
  path?: { x: number; y: number; z: number; seconds: number; high: number; aside: number };
  /** Fällt aus einem Flugzeug: wo sie ausgeklinkt wurde und wie lange sie fällt. */
  drop?: { x: number; z: number; seconds: number };
  shotDown?: boolean;
  pledged?: number;
  hits?: number;
  menace?: Partial<Record<Team, boolean>>;
}

export interface Hazard {
  kind: HazardKind;
  team: Team;
  x: number;
  z: number;
  radius: number;
  /** Restliche Sekunden. */
  left: number;
}

export interface RepairField {
  team: Team;
  x: number;
  z: number;
  t: number;
  level: number;
}

export interface Ore {
  cell: number;
  x: number;
  z: number;
  amount: number;
  max: number;
  /** Erschöpft: So viel ist im Boden schon nachgewachsen. */
  growing: number;
}

/** Gruppe, die gemeinsam in Formation unterwegs ist. */
export interface March {
  order: 'move' | 'attackMove' | 'attack';
  x: number;
  z: number;
  cell: number;
  /** Tempo des Langsamsten. */
  pace: number;
  /** Stellt sich noch auf, seit `time` Sekunden und höchstens `limit`. */
  gathering: boolean;
  time: number;
  limit: number;
  /** Gewählte Aufstellung. */
  shape: Shape;
  /** Gemeinsame Linie zum Ziel, x und z abwechselnd, alle `MARCH.stride` ein Punkt. Leer: kein gemeinsamer Weg. */
  path: number[];
  /** Freier Platz links und rechts jedes Punktes, abwechselnd. */
  free: number[];
  /** Breite im freien Gelände, jetzige Breite und wann sie zuletzt geändert wurde. */
  natural: number;
  width: number;
  changed: number;
}

/** Angriffsgruppe des Computers: marschiert in die Bereitstellung, dann zum Ziel. */
export interface AttackGroup {
  units: number[];
  stage: 'anmarsch' | 'belagerung' | 'angriff' | 'aufmarsch' | 'feuer' | 'vorruecken' | 'rueckzug';
  /** Aufgabe im Angriffsplan: Hauptmacht, zweite Zange, Köder, Belagerer oder Hubschrauberschwarm. */
  role: 'armee' | 'haupt' | 'zange' | 'koeder' | 'belagerung' | 'schwarm' | 'nachhut';
  x: number;
  z: number;
  /** Nummer des Gebäudes. */
  target: number;
  since: number;
  /** Armee: durchschnittliches Leben beim Aufmarsch. */
  strength?: number;
}

export interface AiState {
  /** Spielweise in dieser Runde. */
  style: StyleType;
  /** Plant Angriffe, statt nur in Wellen anzulaufen. */
  tactics: boolean;
  groups: AttackGroup[];
  /** Laufender Sturm, den die Jets unterstützen. */
  support: { x: number; z: number; until: number } | null;
  nextWave: number;
  waveSize: number;
  /** So viele Wellen sind schon losgezogen. Davon hängt ab, wann eine Armee kommt. */
  waves?: number;
  nextAirstrike: number;
  saving: boolean;
  alarm: { x: number; z: number; time: number } | null;
  /** Für diese Gebäude gab es zuletzt keinen Bauplatz: Zeitpunkt des nächsten Versuchs. */
  noSite: Partial<Record<BuildingType, number>>;
  /** Nächster Störangriff auf Sammler und Bulldozer. */
  nextRaid: number;
  /** Geplante Mauern, je Gegner eine, dazu wo das Tor hinkommt. Fehlende Stücke werden nachgebaut. */
  walls?: { lines: [number, number, number, number][]; gate: [number, number]; foe: Team }[];
  nextWall?: number;
  nextMan?: number;
  /** Transportflugzeuge: nächstes Einsteigen, und seit wann genug Leute an Bord sind. */
  nextBoard?: number;
  /** Gibt es einen Landweg: Frühestens dann startet der nächste Transportflug. */
  nextFlight?: number;
  loadedAt?: number;
  /** Landungsboote: nächstes Einsteigen, nächstes Auslaufen, und seit wann Truppen an Bord warten. */
  nextEmbark?: number;
  nextLanding?: number;
  boatsSince?: number;
  /** Letzter eigener Angriff, egal ob zu Lande, zu Wasser oder aus der Luft. */
  attacked?: number;
  /** Bis zu diesem Zeitpunkt lief zuletzt ein eigener Angriff. */
  busy?: number;
  /** Nächstes Auslaufen der Flotte. */
  nextFleet: number;
  /** Schon einmal angegriffen? Die erste Welle ist kleiner. */
  struck?: boolean;
}

/** Abgesprungener Pilot oder schwer Verletzter. `jail`: Gefängnis, zu dem er gerade abgeführt wird. */
export interface Captive {
  id: number;
  kind: CaptiveKind;
  /** Seite, für die er gekämpft hat. */
  team: Team;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  heading: number;
  /** Zeitpunkt der Landung am Schirm, und wie lange er durchhält. */
  lands: number;
  until: number;
  jail: number | null;
  /** Wer gerade danebensteht und wie lange schon. */
  by: Team | null;
  grip: number;
  waypoint: [number, number] | null;
  repathIn: number;
  checkIn?: number;
  told?: boolean;
  /** Kamerad, der den Verletzten gerade wegzieht, wohin und wie lange noch. */
  puller?: number;
  pull?: { heading: number; left: number };
  /** Panzerfahrer: rennt vom Wrack weg, bis er dort ist. */
  flee?: [number, number];
  /** Soldat, der gerade von selbst hingeht. */
  sent?: number;
  gone?: boolean;
  /** Pilot im Wasser, sitzt auf einer Rettungsinsel. */
  sea?: boolean;
  /** Wird gerade von diesem Hubschrauber hochgezogen, Anteil 0 bis 1. */
  hoist?: { by: number; k: number };
  /** Verletzter: was für ein Soldat er war, wie weit der Sanitäter ist, seit wann er verbunden ist, und der Hubschrauber, der ihn gerade einlädt. */
  soldier?: UnitType;
  treated?: number;
  /** Ein Kamerad hat ihn schon aus der Schusslinie gezogen. */
  safe?: boolean;
  stable?: number;
  load?: { by: number; k: number };
  /** Gemeldet, dass er auf Rettung wartet. */
  waits?: boolean;
  /** Gerettet: geht zu diesem Flugzeug und gibt ihm einen Rang. */
  to?: number;
}

/** Kiste auf der Karte: Vorräte oder zwei Panzer. */
export interface Crate {
  id: number;
  content: 'vorrat' | 'panzer';
  x: number;
  z: number;
  /** Zeitpunkt der Landung am Schirm und des Verschwindens. */
  lands: number;
  until: number;
}

/** Umkämpfte Stellung. `side`: Bündnis, das sie hält, `claim` nimmt sie gerade ein. */
export interface Zone {
  x: number;
  z: number;
  name: string;
  side: number | null;
  claim: number | null;
  progress: number;
}

/** Ereignisse und Siegziel einer Runde. `next`: Zeitpunkt des nächsten Ereignisses, null = aus. */
export interface Variety {
  goal: VictoryType;
  next: number | null;
  now: { kind: EventType; until: number } | null;
  last: EventType | null;
  crates: Crate[];
  zones: Zone[];
  /** Punkte je Bündnis. */
  points: number[];
}

/** Meldungen der Simulation an Darstellung, Ton und Oberfläche. */
export type GameEvent =
  /** `mount`: Nummer des Nebengeschützes, ohne Angabe schoss der Hauptturm. */
  | { type: 'shot'; shooter: Entity; weapon: WeaponKind; x: number; y: number; z: number; yaw: number; target: Entity; mount?: number }
  /** Schiff schießt eine Rakete ab oder lenkt einen Torpedo weg. */
  /** Rakete von der Startrampe unterwegs, `seconds` bis zum Einschlag. */
  | { type: 'missileLaunch'; team: Team; x: number; y: number; z: number; kind: 'marsch'; to: { x: number; z: number }; seconds: number }
  /** Friedenszeit: `left` Sekunden übrig, 0 = vorbei. */
  | { type: 'truce'; left: number }
  | { type: 'smoke'; unit: Unit; x: number; z: number }
  /** Hier schlagen gleich Raketen ein. */
  | { type: 'salvoWarning'; team: Team; x: number; z: number; radius: number; seconds: number }
  /** Feldschlacht: Die einmalige Verstärkung trifft ein. */
  | { type: 'reserve'; team: Team; x: number; z: number; count: number }
  /** Eine Armee marschiert in Sichtweite auf oder ein Trägerverband läuft aus. */
  | { type: 'army'; what: 'aufmarsch' | 'flotte'; team: Team; x: number; z: number; count: number }
  /** Ein Gebäude hat Geld eingebracht. */
  | { type: 'income'; building: Building; amount: number }
  /** Gefangene. `team`: Seite, die festnimmt oder rettet. */
  | { type: 'captive'; what: 'verhaftet' | 'eingeliefert' | 'gerettet' | 'ausgetauscht' | 'ausbruch' | 'keinPlatz' | 'wartet' | 'geborgen' | 'eingestiegen' | 'versorgt' | 'eingeladen' | 'geheilt'; kind: CaptiveKind; team: Team; x: number; z: number; amount: number }
  /** Verbündete Computer greifen zugleich an. */
  | { type: 'jointAttack'; team: Team }
  | { type: 'missileReady'; team: Team; stock: number }
  | { type: 'skyFire'; x: number; y: number; z: number; to: { x: number; y: number; z: number }; hit: boolean }
  | { type: 'jettison'; unit: Unit }
  | { type: 'interceptorLaunch'; x: number; y: number; z: number; size: number }
  | { type: 'interceptorMiss'; x: number; y: number; z: number }
  /** Abfangtreffer. `down`: Die Rakete ist zerstört, sonst nur beschädigt. */
  | { type: 'missileDown'; team: Team; x: number; y: number; z: number; kind: string; down: boolean; size: number }
  | { type: 'intercepted'; x: number; y: number; z: number; ship: Unit; weapon: WeaponKind }
  | { type: 'critical'; x: number; y: number; z: number; damage: number; team: Team; /** Volltreffer, das Ziel ist hin. */ fatal?: boolean }
  | { type: 'impact'; weapon: WeaponKind; damage: number; x: number; y: number; z: number }
  | { type: 'bombHit'; kind: BombKind; x: number; z: number; radius: number }
  /** Beschuss durch eine Fähigkeit beginnt in `seconds` Sekunden. */
  | { type: 'barrage'; team: Team; x: number; z: number; radius: number; seconds: number; power: PowerType }
  | { type: 'boost'; team: Team; x: number; z: number; radius: number; power: 'schild' | 'sturm' }
  | { type: 'supplies'; team: Team; amount: number }
  | { type: 'event'; kind: EventType; name: string; text: string; at: { x: number; z: number } | null }
  | { type: 'crateTaken'; team: Team; content: Crate['content']; amount: number; x: number; z: number }
  | { type: 'townTaken'; team: Team; name: string; x: number; z: number }
  | { type: 'townGift'; team: Team; unit: UnitType | null; money: number; name: string; x: number; z: number }
  | { type: 'zoneTaken'; side: number; name: string; x: number; z: number }
  /** `weapon`: womit zerstört, null beim Verkauf. `fromX`, `fromZ`: Herkunft des Schadens. */
  | { type: 'killed'; entity: Entity; weapon: WeaponKind | null; fromX: number; fromZ: number; /** Bleibt schwer verletzt liegen, siehe `captives`. */ wounded?: boolean }
  /** `dodge`: Manöver ohne Täuschkörper. */
  | { type: 'flare'; unit: Unit; dodge: boolean }
  /** `unit`: wer gerade ein- oder ausgestiegen ist, damit man es sieht. */
  /** Häuserkampf: `tuer` wird eingetreten, `kampf` im Haus, `frei` ist das Haus erobert. */
  | { type: 'storm'; what: 'tuer' | 'kampf' | 'frei'; house: Entity; unit: Unit; won: boolean }
  | { type: 'garrison'; shelter: Entity; team: Team; inside: boolean; unit?: Unit }
  | { type: 'stepsOut'; shelter: Entity; unit: Unit }
  | { type: 'deckFire'; ship: Unit; burns: boolean }
  | { type: 'captured'; building: Building; team: Team }
  | { type: 'researched'; team: Team; upgrade: UpgradeType }
  /** Ein Gebäude ist auf Stufe 1 (beschädigt) oder 2 (schwer beschädigt) gefallen. */
  | { type: 'damaged'; building: Building; stage: 1 | 2 }
  | { type: 'placed'; building: Building }
  | { type: 'built'; building: Building }
  | { type: 'trained'; unit: Unit }
  /** Der letzte Soldat eines Trupps ist fertig. */
  | { type: 'squadReady'; squad: number; team: Team }
  | { type: 'promoted'; unit: Unit }
  | { type: 'underAttack'; target: Entity }
  /** Der Warnturm meldet feindliche Flugzeuge. */
  | { type: 'airAlert'; team: Team; tower: Building; x: number; z: number; count: number }
  /** Jet zündet den Nachbrenner und startet, vom Träger oder vom Flughafen. */
  | { type: 'takeoff'; unit: Unit }
  /** Eine Ersatzstaffel ist zum Träger unterwegs. */
  | { type: 'ferry'; ship: Unit; count: number }
  | { type: 'airstrike'; team: Team; x: number; z: number; power: PowerType; seconds: number }
  | { type: 'emp'; team: Team; x: number; z: number; radius: number }
  | { type: 'generalRank'; team: Team; rank: number }
  | { type: 'superReady'; team: Team }
  | { type: 'superLaunch'; team: Team; kind: SuperweaponType; x: number; z: number }
  | { type: 'airdrop'; team: Team; x: number; z: number }
  /** Missionsziel erreicht, `left`: so viele sind noch offen. */
  | { type: 'goal'; text: string; left: number }
  | { type: 'story'; text: string }
  | { type: 'oreChanged' }
  | { type: 'gridChanged' };

/** Stadt, die man erobern kann. */
export interface TownHold {
  x: number;
  z: number;
  name: string;
  team: Team | null;
  /** Wer sie gerade einnimmt und wie weit, in Sekunden. */
  claim: Team | null;
  progress: number;
  /** Nächste Lieferung (Spielzeit) und wie viele Fahrzeuge schon kamen. */
  next: number;
  sent: number;
}

export interface World {
  map: MapType;
  difficulty: Difficulty;
  /** Gewählte Generäle. null = Grundwerte ohne eigene Einheit und Superwaffe. */
  /** Mitspielende Seiten, 0 ist der Mensch. */
  teams: readonly Team[];
  /** Bündnis je Seite. Gleiche Nummer heißt verbündet. */
  sides: PerTeam<number>;
  /** Startplatz je Seite in Zellen. */
  homes: PerTeam<readonly [number, number]>;
  generals: PerTeam<GeneralType | null>;
  countries: PerTeam<CountryType>;
  /** Tageszeit, nur fürs Auge. */
  daytime: Daytime;
  /** Gewählte Farben und Spieltempo. Die Simulation selbst benutzt beides nicht, es gehört aber zum Spielstand. */
  colors: PerTeam<TeamColor>;
  speed: number;
  careers: PerTeam<Career>;
  rng: Rng;
  time: number;
  /** 0 = läuft, 1 = das Bündnis des Menschen gewinnt, -1 = es verliert. */
  result: 0 | 1 | -1;
  /** Ohne Siegbedingung, für Startbildschirm und Leistungstest. */
  sandbox: boolean;
  /** Sandbox zum Testen: alles kostenlos und sofort, siehe `creative.ts`. */
  creative: boolean;
  /** Laufende Mission, sonst ein freies Gefecht. */
  mission: MissionState | null;
  /** Nummer der Runde in der Generals-Herausforderung, sonst null. */
  challenge: number | null;
  /** Friedenszeit: Bis zu diesem Zeitpunkt kann niemand angreifen. 0 = von Anfang an Krieg. */
  truce: number;
  units: Unit[];
  buildings: Building[];
  /** Leer stehende Zivilgebäude, die Soldaten besetzen können. */
  houses: House[];
  wrecks: Wreck[];
  captives: Captive[];
  projectiles: Projectile[];
  bombs: Bomb[];
  interceptors: Interceptor[];
  repairFields: RepairField[];
  superStrikes: SuperStrike[];
  scans: Scan[];
  /** Stellen, an denen gleich Raketen einschlagen. */
  dangers?: { x: number; z: number; radius: number; team: Team; by: number; until: number }[];
  /** Feldschlacht: Stärke jeder Armee zu Beginn. */
  battle?: { start: PerTeam<number>; size: BattleSize; reserves: Team[] };
  /** Ereignisse und Siegziel, null in Kampagne und Einführung. */
  variety: Variety | null;
  /** Städte der Karte und wem sie gehören. */
  towns: TownHold[];
  /** Letzte Warnung vor einem gemeinsamen Angriff. */
  jointAt?: number;
  hazards: Hazard[];
  /** Nebelwände auf dem Feld. */
  /** Laufende Patrouillen: Wegpunkte, welcher gerade dran ist, seit wann, und seit wann sie dort stehen. */
  patrols: { id: number; team: Team; points: [number, number][]; at: number; since: number; there: number }[];
  smokes: { x: number; z: number; radius: number; from: number; until: number }[];
  hazardIn: number;
  /** Erforschte Verbesserungen je Seite. */
  upgrades: PerTeam<UpgradeType[]>;
  ore: Ore[];
  money: PerTeam<number>;
  power: PerTeam<PowerBalance>;
  cooldowns: PerTeam<Record<PowerType, number>>;
  kills: PerTeam<number>;
  /** Alles, was bisher eingenommen wurde, ohne Startgeld und Erstattungen. */
  earned: PerTeam<number>;
  losses: PerTeam<number>;
  /** Computergesteuerte Seiten, sonst null. */
  ai: PerTeam<AiState | null>;
  /** Gebäudenummer je Zelle, 0 = frei. */
  occupied: Int32Array;
  /** Freigehaltener Bauplatz je Seite für den Transportflugplatz: Mitte und Ausrichtung. */
  sites?: Partial<Record<Team, [x: number, z: number, facing: Facing]>>;
  /** 1 = fest zu, an Land und auf dem Wasser, Tore zählen als offen. Fertig ausgerechnet für die Wegsuche. */
  solid: Uint8Array;
  solidSea: Uint8Array;
  /** Wessen Tor in der Zelle steht, als Nummer der Seite plus 1. 0 = keines. Abgeleitet aus den Gebäuden. */
  gateAt: Uint8Array;
  /** Anzahl der Zellen mit Toren. */
  gates: number;
  /** Zellen direkt neben Hindernissen. Wege meiden sie. */
  nearBlocked: Uint8Array;
  /** Engstellen, durch die keine Fahrzeuge passen. */
  narrow: Uint8Array;
  /** Dasselbe für Schiffe: Zellen nah am Ufer und Engstellen im Wasser. */
  nearShore: Uint8Array;
  straits: Uint8Array;
  /** Flussfelder nach Ziel. */
  fields: Map<string, Uint16Array>;
  /** Sicht des Menschen und seiner Verbündeten: 0 unbekannt, 1 erkundet, 2 sichtbar. */
  vision: Uint8Array;
  /** Seiten, die Menschen spielen, und je ihr eigenes Sichtfeld. `vision` ist das von `viewer`, der Seite an diesem Gerät. */
  humans: Team[];
  visions: Uint8Array[];
  viewer: Team;
  /** Schaden, der je Ziel schon unterwegs ist, und Schaden je Salve aller, die es gerade beschießen. Jeden Schritt neu. */
  incoming: Map<number, number>;
  focus: Map<number, number>;
  revealAll: boolean;
  nextId: number;
  marchIn: number;
  visionIn: number;
  lastAlarm: number;
  emit: (event: GameEvent) => void;
}

export interface PowerBalance {
  made: number;
  used: number;
}
