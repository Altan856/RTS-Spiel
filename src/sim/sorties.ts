/** Flugzeuge der Generalsfähigkeiten: kommen von der eigenen Kartenecke, werfen über dem Ziel ab und fliegen geradeaus weiter. Wer vorher abstürzt, wirft nichts mehr. */
import { clamp, turnTowards } from '../core/math';
import { BOMBING, dropLead, fallSeconds } from '../data/bombing';
import { SORTIE_RULES, SORTIES, type SortieType } from '../data/sorties';
import type { UnitType } from '../data/units';
import { cellAt, cellX, cellZ, WORLD } from '../map/terrain';
import { freeSpot } from './collision';
import { freeCellNear } from './pathing';
import type { Bomb, Team, Unit, World } from './types';
import { spawnUnit } from './world';

/** Was über dem Ziel herausfällt. `along`: Weg in Flugrichtung, 0 = Zielpunkt. `side`: quer dazu. */
export type Drop = { along: number; side: number } & ({ bomb: Pick<Bomb, 'kind' | 'damage' | 'radius' | 'hazard'> } | { soldier: UnitType });
// `soldier` darf auch ein Fahrzeug sein, es kommt genauso am Schirm herunter

export interface Sortie {
  type: SortieType;
  x: number;
  z: number;
  angle: number;
  speed: number;
  drops: Drop[];
  next: number;
  /** Hat die Bomben notabgeworfen und dreht ab. */
  broken?: boolean;
}

/** Eigene Kartenecke, von dort kommt jede Verstärkung. */
export function cornerOf(w: World, team: Team): [x: number, z: number] {
  const [x, z] = w.homes[team];
  const half = WORLD / 4;
  return [x < half ? 0 : WORLD, z < half ? 0 : WORLD];
}

/** Eigene Werte statt der des Bombers vom Flughafen, auch nach dem Laden eines Spielstands. */
export function outfit(u: Unit): void {
  const { type, speed } = u.sortie!;
  u.def = { ...u.def, name: SORTIES[type].name, crew: true, speed };
  u.maxHp = SORTIES[type].hp;
  u.flares = BOMBING.flares[type];
  u.speed = speed;
}

/** Flugzeit bis zum Ziel in Sekunden. */
export function arrivalOf(w: World, team: Team, type: SortieType, x: number, z: number, within = Infinity): number {
  const [cx, cz] = cornerOf(w, team);
  return Math.min(within, Math.hypot(x - cx, z - cz) / SORTIES[type].speed);
}

/** So lange brauchen schwere Bomber mindestens bis über das Ziel. */
export function bomberSeconds(w: World, team: Team, x: number, z: number): number {
  const [cx, cz] = cornerOf(w, team);
  const away = Math.hypot(x - cx, z - cz);
  const last = Math.min(away, SORTIE_RULES.approach.bomber);
  return last / SORTIES.bomber.speed + (away - last) / SORTIE_RULES.bomberTop;
}

/** Schickt eine Rotte los, je Eintrag in `loads` ein Flugzeug. `within`: soll nach höchstens so vielen Sekunden da sein. */
export function launchSortie(w: World, team: Team, type: SortieType, x: number, z: number, loads: Drop[][], within = Infinity): Unit[] {
  const def = SORTIES[type];
  const [cx, cz] = cornerOf(w, team);
  const angle = Math.atan2(x - cx, z - cz);
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  // Das letzte Stück geht es mit normalem Tempo, die Zeit dafür fehlt auf dem Weg dorthin
  const away = Math.hypot(x - cx, z - cz);
  const last = Math.min(away, SORTIE_RULES.approach[type]);
  const speed = Math.max(def.speed, (away - last) / Math.max(0.5, within - last / def.speed));
  return loads.map((drops, i) => {
    // Keilformation, die äußeren fliegen etwas dahinter
    const side = (i - (loads.length - 1) / 2) * def.spacing;
    const back = Math.abs(side) * 0.75;
    const u = spawnUnit(w, 'habicht', team, cx + cos * side - sin * back, cz - sin * side - cos * back, {
      heading: angle,
      flight: { phase: 'fly', base: 0, slot: -1, ammo: 0, alt: def.height, prevAlt: def.height, reload: 0, away: false, loiter: 0, wing: null, calmUntil: Infinity },
      sortie: { type, x: x + cos * side, z: z - sin * side, angle, speed, drops: [...drops].sort((a, b) => a.along - b.along), next: 0 },
    });
    outfit(u);
    u.hp = u.maxHp;
    return u;
  });
}

export function stepSortie(w: World, u: Unit, dt: number): void {
  const s = u.sortie!;
  const f = u.flight!;
  const [sin, cos] = [Math.sin(s.angle), Math.cos(s.angle)];
  f.prevAlt = f.alt;
  u.heading = s.angle;
  const before = (s.x - u.x) * sin + (s.z - u.z) * cos;
  const calm = SORTIES[s.type].speed;
  // Weich abbremsen, wenn der Zielanflug beginnt
  u.speed = calm + (u.def.speed - calm) * clamp((before - SORTIE_RULES.approach[s.type]) / 12, 0, 1);
  if (!SORTIE_RULES.approach[s.type]) u.speed = u.def.speed;
  u.x += sin * u.speed * dt;
  u.z += cos * u.speed * dt;
  if (s.broken) {
    // Brennend auf dem kürzesten Weg heim, hinter dem Kartenrand ist er weg
    const [hx, hz] = cornerOf(w, u.team);
    s.angle = turnTowards(s.angle, Math.atan2(hx - u.x, hz - u.z), BOMBING.jettison.turn * dt);
    if (u.x < 1 || u.z < 1 || u.x > WORLD - 1 || u.z > WORLD - 1) u.dead = true;
    return;
  }
  const armed = s.drops.slice(s.next).filter((d) => 'bomb' in d) as Extract<Drop, { bomb: unknown }>[];
  if (armed.length && u.hp < u.maxHp * BOMBING.jettison.below) {
    jettison(w, u, armed.map((d) => d.bomb));
    s.next = s.drops.length;
    s.broken = true;
    return;
  }
  const lead = dropLead(f.alt, u.speed);
  const along = (u.x - s.x) * sin + (u.z - s.z) * cos;
  for (; s.next < s.drops.length; s.next++) {
    const d = s.drops[s.next]!;
    // Bomben fliegen beim Fallen noch ein Stück weiter
    if (along < d.along - ('bomb' in d ? lead : 0)) break;
    const x = clamp(s.x + sin * d.along + cos * d.side, 1, WORLD - 1);
    const z = clamp(s.z + cos * d.along - sin * d.side, 1, WORLD - 1);
    if ('bomb' in d) dropBomb(w, u, d.bomb, x, z);
    else {
      const cell = freeCellNear(w, cellAt(x, z));
      const [px, pz] = freeSpot(w, d.soldier, cellX(cell), cellZ(cell));
      spawnUnit(w, d.soldier, u.team, px, pz, { fall: SORTIE_RULES.jumpHeight, heading: s.angle, raid: true });
    }
  }
  // Hinter dem Kartenrand ist er weg, das ist kein Abschuss
  if (along > 0 && (u.x < 0 || u.z < 0 || u.x > WORLD || u.z > WORLD)) u.dead = true;
}

/** Klinkt eine Bombe aus. Sie fällt sichtbar vom Flugzeug bis zum Ziel und lässt sich unterwegs abschießen. */
export function dropBomb(w: World, u: Unit, bomb: Pick<Bomb, 'kind' | 'damage' | 'radius' | 'hazard' | 'target'>, x: number, z: number, seconds = fallSeconds(u.flight!.alt)): void {
  const from = u.flight!.alt - 0.5;
  w.bombs.push({ team: u.team, ...bomb, x, z, t: seconds, from, drop: { x: u.x, z: u.z, seconds } });
}

/** Notabwurf: Schwer getroffen wirft er alles weg, was noch da ist. Es landet irgendwo unter ihm. */
export function jettison(w: World, u: Unit, bombs: readonly Pick<Bomb, 'kind' | 'damage' | 'radius' | 'hazard'>[]): void {
  const { most, scatter } = BOMBING.jettison;
  const lead = dropLead(u.flight!.alt, u.speed);
  for (const b of bombs.slice(0, most)) {
    const inside = (v: number): number => clamp(v + w.rng.centered() * scatter * 2, 1, WORLD - 1);
    dropBomb(w, u, b, inside(u.x + Math.sin(u.heading) * lead), inside(u.z + Math.cos(u.heading) * lead));
  }
  w.emit({ type: 'jettison', unit: u });
}

/** Bombenteppich: gleichmäßig verteilt, quer und längs mit etwas Streuung. */
export function carpet(w: World, count: number, length: number, width: number, bomb: (i: number) => Extract<Drop, { bomb: unknown }>['bomb']): Drop[] {
  return Array.from({ length: count }, (_, i) => ({ along: ((count > 1 ? i / (count - 1) : 0.5) - 0.5) * length + w.rng.centered() * 1.5, side: w.rng.centered() * width, bomb: bomb(i) }));
}
