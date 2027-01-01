/**
 * Der Computer greift mit einer richtigen Armee an: Anmarsch in Formation, Halt in Sichtweite, Artillerie und Jets schießen die Stellungen weich,
 * dann rückt die ganze Linie vor. Läuft es schlecht, decken die Panzer den Rückzug. Nur Befehle, wie beim Menschen.
 */
import { launchersOf } from './ai';
import { AI } from '../data/ai';
import { DIFFICULTIES } from '../data/difficulty';
import { MARCH } from '../data/rules';
import { execute } from '../sim/commands';
import { flies } from '../sim/units';
import type { AiState, AttackGroup, Building, Team, Unit, World } from '../sim/types';
import { allied } from '../sim/world';
import { approach, callSupport, centre, chooseTarget, far, ids, isGun, outmatched, pullOut, siege, type Spot, strike, towersNear } from './tactics';

const A = AI.tactics.army;

/** Ist die nächste Welle eine Armee? Die zweite und danach jede dritte, in der Feldschlacht jede. */
export const armyNext = (w: World, ai: AiState): boolean => !!w.battle || (DIFFICULTIES[w.difficulty].army > 0 && (ai.waves ?? 0) % A.every === A.first);

/** Steht sie? Dauert es zu lange, geht es mit dem los, was da ist. */
export function armyReady(w: World, ai: AiState, home: readonly Unit[]): boolean {
  // In der Feldschlacht zieht los, was noch steht
  if (w.battle) return home.length > 0 && w.time > ai.nextWave;
  return w.time > ai.nextWave && home.length >= (w.time > ai.nextWave + A.late ? A.from : DIFFICULTIES[w.difficulty].army);
}

/** Meldet die Armee. Wer angegriffen wird, sieht die Stelle kurz, an der sie aufmarschiert. */
export function announce(w: World, team: Team, what: 'aufmarsch' | 'flotte', at: Spot, count: number): void {
  for (const h of w.humans) if (!allied(w, h, team)) w.scans.push({ team: h, x: at.x, z: at.z, t: A.seen, radius: A.view });
  w.emit({ type: 'army', what, team, x: at.x, z: at.z, count });
}

export function launchArmy(w: World, team: Team, ai: AiState, base: Spot, enemy: Building[], home: Unit[]): void {
  // Ein Teil bleibt zur Verteidigung daheim
  const troops = w.battle ? home : home.slice(0, Math.round(DIFFICULTIES[w.difficulty].army * A.most));
  const target = chooseTarget(w, team, enemy, base);
  // Gehalten wird vor der ersten Stellung auf dem Weg, so weit weg, dass nur die Geschütze treffen
  const guns = troops.filter(isGun);
  const tower = towersNear(w, team, target, A.towers).sort((a, b) => far(a, base) - far(b, base))[0];
  const reach = guns.length ? Math.min(...guns.map((u) => u.def.weapon!.range)) * AI.tactics.siege.standOff : 0;
  const stage = approach(w, team, tower ?? target, base, null, Math.max(A.halt, reach));
  for (const u of troops) u.inWave = true;
  execute(w, team, { type: 'formation', units: ids(troops), on: true, shape: launchersOf(w, team) >= AI.catchers.loose ? 'offen' : 'linie' });
  ai.groups.push({ units: ids(troops), role: 'armee', stage: 'anmarsch', x: stage.x, z: stage.z, target: target.id, since: w.time });
  // Hubschrauber sind viel schneller, sie warten und kommen erst zum Beschuss nach
  execute(w, team, { type: 'attackMove', units: ids(troops.filter((u) => !flies(u) || troops.every(flies))), x: stage.x, z: stage.z });
}

const foesNear = (w: World, team: Team, at: Spot, radius: number): Unit[] =>
  w.units.filter((u) => !u.dead && u.def.weapon && !u.flight && u.def.armor !== 'ship' && !flies(u) && !allied(w, u.team, team) && far(u, at) < radius);

/** Steht eine größere feindliche Truppe in Sichtweite? Dann ihre Mitte. */
function contact(w: World, team: Team, troops: Unit[]): Spot | null {
  const front = troops.filter((u) => !flies(u));
  const foes = foesNear(w, team, centre(troops), A.siegeRadius).filter((f) => front.some((u) => far(u, f) < A.contact));
  return foes.length >= A.contactWith ? centre(foes) : null;
}

/** Geschütze nehmen sich Stellungen vor, ohne Stellungen die feindlichen Truppen. */
function shell(w: World, team: Team, troops: Unit[], at: Spot): void {
  if (towersNear(w, team, at, A.siegeRadius).length) return siege(w, team, troops, at, A.siegeRadius);
  const guns = troops.filter((u) => isGun(u) && !u.target);
  const foes = foesNear(w, team, at, A.siegeRadius).sort((a, b) => far(a, at) - far(b, at));
  if (guns.length && foes.length) guns.forEach((u, i) => execute(w, team, { type: 'attack', units: [u.id], target: foes[Math.min(foes.length - 1, i % 4)]!.id }));
}

/** Führt die Armee. Gibt `false` zurück, wenn sie sich aufgelöst hat. */
export function directArmy(w: World, team: Team, ai: AiState, g: AttackGroup, troops: Unit[], base: Building, enemy: Building[]): boolean {
  const walkers = troops.filter((u) => !flies(u));
  const ground = walkers.length ? walkers : troops;
  const at = centre(ground);
  const next = (stage: AttackGroup['stage']): void => {
    g.stage = stage;
    g.since = w.time;
  };
  const waited = w.time - g.since;
  if (g.stage === 'rueckzug') {
    if (waited < A.cover.seconds) return true;
    leave(w, team, troops, base);
    return false;
  }
  pullOut(w, team, g, troops, at, base);
  if (outmatched(w, team, troops, at, base, A.judge)) {
    ai.nextWave = Math.max(ai.nextWave, w.time + AI.regroupSeconds);
    // Gesunde Panzer halten die Stellung, bis alle anderen weg sind
    const cover = troops.filter((u) => u.def.armor === 'vehicle' && u.def.hp >= MARCH.heavyFrom && u.hp > u.maxHp * A.cover.health).slice(0, Math.ceil(troops.length * A.cover.share));
    leave(w, team, troops.filter((u) => !cover.includes(u)), base);
    if (!cover.length) return false;
    g.units = ids(cover);
    execute(w, team, { type: 'guard', units: ids(cover), x: at.x, z: at.z });
    next('rueckzug');
    return true;
  }
  const hurt = troops.reduce((sum, u) => sum + u.hp / u.maxHp, 0) / troops.length;
  if (g.stage === 'anmarsch') {
    const there = ground.filter((u) => far(u, g) < A.gathered).length >= ground.length * A.share;
    const foe = there ? null : contact(w, team, troops);
    if (!there && !foe && waited < A.patience) return true;
    // Unterwegs auf den Gegner gestoßen: anhalten und zur Linie ausrichten, Front zu ihm
    if (foe) {
      const d = far(foe, at) || 1;
      execute(w, team, { type: 'attackMove', units: ids(ground), x: at.x + ((foe.x - at.x) / d) * A.dress, z: at.z + ((foe.z - at.z) / d) * A.dress });
    }
    g.strength = hurt;
    next('aufmarsch');
    announce(w, team, 'aufmarsch', at, troops.length);
  } else if (g.stage === 'aufmarsch') {
    if (waited < A.hold) return true;
    callSupport(w, team, ai, g, enemy, at);
    shell(w, team, troops, at);
    const choppers = troops.filter(flies);
    if (choppers.length && walkers.length) execute(w, team, { type: 'attackMove', units: ids(choppers), x: at.x, z: at.z });
    next('feuer');
  } else if (g.stage === 'feuer') {
    const towers = towersNear(w, team, at, A.siegeRadius).length;
    const guns = troops.some(isGun) && (towers > 0 || foesNear(w, team, at, A.siegeRadius).length > 0);
    // Wer selbst beschossen wird, wartet nicht länger
    if (waited < (guns ? A.fire : A.pause) && hurt > (g.strength ?? 1) - A.losses) {
      shell(w, team, troops, at);
      return true;
    }
    next('vorruecken');
    const target = enemy.find((b) => b.id === g.target) ?? chooseTarget(w, team, enemy, at);
    g.target = target.id;
    // Die Geschütze bleiben zurück und schießen weiter, die Linie geht geschlossen vor
    const line = troops.filter((u) => !isGun(u) || !guns);
    execute(w, team, { type: 'attackMove', units: ids(line), x: target.x, z: target.z });
  } else if (g.stage === 'vorruecken') {
    shell(w, team, troops, at);
    const target = enemy.find((b) => b.id === g.target);
    const line = troops.filter((u) => !isGun(u));
    if (target && waited < A.advance && far(centre(line.length ? line : troops), target) > A.charge) return true;
    next('angriff');
    strike(w, team, g, troops, enemy, at);
    callSupport(w, team, ai, g, enemy, at);
  }
  return true;
}

/** Zurück zur Basis, geschlossen und in Formation. */
function leave(w: World, team: Team, troops: Unit[], base: Spot): void {
  if (!troops.length) return;
  const walkers = troops.filter((u) => !flies(u));
  if (walkers.length > 1) execute(w, team, { type: 'formation', units: ids(walkers), on: true, shape: 'kolonne' });
  execute(w, team, { type: 'move', units: ids(troops), x: base.x + 6, z: base.z + 10 });
  for (const u of troops) u.inWave = false;
}
