/**
 * Angriffsplanung des Computers ab „Normal“: schwache Stellen suchen, sich sammeln, umgehen, mit zwei Gruppen zugleich angreifen,
 * Geschütze auf Türme ansetzen, Angeschlagene herausziehen und Verbündeten helfen. Nur Befehle, wie beim Menschen.
 */
import { hubLoad, hubOf } from '../sim/airlift';
import { AI, type TacticType } from '../data/ai';
import { directArmy } from './army';
import { DIFFICULTIES } from '../data/difficulty';
import { CELL, cellAt, ROCK_CELLS, WORLD } from '../map/terrain';
import { execute } from '../sim/commands';
import { mendsAt } from '../sim/mend';
import { flies } from '../sim/units';
import type { AiState, AttackGroup, Building, Team, Unit, World } from '../sim/types';
import { allied } from '../sim/world';

const T = AI.tactics;
export interface Spot { x: number; z: number }
export const ids = (list: { id: number }[]): number[] => list.map((e) => e.id);
export const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);
export const strengthOf = (u: Unit): number => u.def.cost * (u.hp / u.maxHp) * (1 + u.rank * 0.3);
export const centre = (list: Spot[]): Spot => ({ x: list.reduce((s, e) => s + e.x, 0) / list.length, z: list.reduce((s, e) => s + e.z, 0) / list.length });

/** Was den Truppen dieser Seite an einer Stelle entgegensteht: Türme in Reichweite und Truppen in der Nähe. */
export function dangerAt(w: World, team: Team, at: Spot): number {
  let sum = 0;
  for (const b of w.buildings) if (b.def.weapon && b.done && !allied(w, b.team, team) && far(b, at) < b.def.weapon.range + 3) sum += b.def.cost * (b.hp / b.maxHp) * T.towerFear;
  for (const u of w.units) if (u.def.weapon && !allied(w, u.team, team) && far(u, at) < T.seeRadius) sum += strengthOf(u);
  return sum;
}

/** Lohnendes Ziel: viel wert, wenig bewacht, nicht zu weit weg. `avoid`: hier greift schon jemand an. */
export function chooseTarget(w: World, team: Team, enemy: Building[], from: Spot, avoid: Spot | null = null): Building {
  let best = enemy[0]!;
  let bestScore = Infinity;
  for (const b of enemy) {
    const score = far(b, from) * 0.6 - AI.targetValue[b.type] * 1.3 + dangerAt(w, team, b) * T.fear + w.rng.next() * T.whim + (avoid && far(b, avoid) < 26 ? 60 : 0);
    if (score < bestScore) [best, bestScore] = [b, score];
  }
  return best;
}

/** Bereitstellung kurz vor dem Ziel: die Seite, auf der am wenigsten steht, ohne großen Umweg. `apart`: weit weg von dieser Seite. */
export function approach(w: World, team: Team, target: Spot, from: Spot, apart: Spot | null = null, distance: number = T.stageDistance): Spot {
  const direct = Math.atan2(from.x - target.x, from.z - target.z);
  const other = apart && Math.atan2(apart.x - target.x, apart.z - target.z);
  let best: Spot = target;
  let bestScore = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = direct + (i / 12) * Math.PI * 2;
    const p = { x: target.x + Math.sin(a) * distance, z: target.z + Math.cos(a) * distance };
    if (p.x < 6 || p.z < 6 || p.x > WORLD - 6 || p.z > WORLD - 6 || ROCK_CELLS[cellAt(p.x, p.z)]) continue;
    const turn = other === null ? Math.PI : Math.abs(Math.atan2(Math.sin(a - other), Math.cos(a - other)));
    const score = dangerAt(w, team, p) * T.fear * 1.5 + far(p, from) * 0.5 + w.rng.next() * T.whim * 0.4 + (turn < T.pincerAngle ? 200 : 0);
    if (score < bestScore) [best, bestScore] = [p, score];
  }
  return best;
}

export const isGun = (u: Unit): boolean => (u.def.weapon?.minRange ?? 0) > 0;
export const towersNear = (w: World, team: Team, at: Spot, radius: number): Building[] => w.buildings.filter((b) => b.def.weapon && b.done && !b.dead && !allied(w, b.team, team) && far(b, at) < radius);

/** Welche Angriffspläne gerade möglich sind, und einen davon auslosen. */
export function drawPlan(w: World, team: Team, ai: AiState, troops: Unit[], target: Spot): TacticType {
  const general = w.generals[team];
  const wide = !DIFFICULTIES[w.difficulty].oneFront;
  const possible: Record<TacticType, boolean> = {
    sturm: true, zange: wide, ablenkung: wide, doppelschlag: wide,
    belagerung: troops.filter(isGun).length >= T.siege.guns && towersNear(w, team, target, T.siege.towers).length > 0,
    schwarm: troops.filter(flies).length >= T.swarm.from,
  };
  const weight = (p: TacticType): number => {
    const { weight: base, from, likes } = T.plans[p];
    return possible[p] && troops.length >= from ? base * ((general && likes[general]) || 1) * (likes[ai.style] ?? 1) : 0;
  };
  const plans = Object.keys(T.plans) as TacticType[];
  let r = w.rng.next() * plans.reduce((sum, p) => sum + weight(p), 0);
  return plans.find((p) => (r -= weight(p)) < 0) ?? 'sturm';
}

/** Schickt eine neue Welle los. Wie sie angreift, sagt der ausgeloste Plan. */
export function launch(w: World, team: Team, ai: AiState, base: Spot, enemy: Building[], troops: Unit[]): void {
  const target = chooseTarget(w, team, enemy, base);
  const plan = drawPlan(w, team, ai, troops, target);
  const send = (units: Unit[], role: AttackGroup['role'], stage: Spot, goal: Building): void => {
    if (!units.length) return;
    for (const u of units) u.inWave = true;
    if (T.formation && role !== 'koeder' && role !== 'schwarm') execute(w, team, { type: 'formation', units: ids(units), on: true });
    ai.groups.push({ units: ids(units), role, stage: 'anmarsch', x: stage.x, z: stage.z, target: goal.id, since: w.time });
    execute(w, team, { type: role === 'schwarm' ? 'move' : 'attackMove', units: ids(units), x: stage.x, z: stage.z });
  };
  if (plan === 'zange') {
    // Zwei gleich starke Hälften, jede mit Panzern und Soldaten, aus zwei Richtungen auf dasselbe Ziel
    const sorted = [...troops].sort((a, b) => a.type.localeCompare(b.type) || a.id - b.id);
    const [left, right] = [sorted.filter((_, i) => i % 2 === 0), sorted.filter((_, i) => i % 2 === 1)];
    const first = approach(w, team, target, base);
    send(left, 'haupt', first, target);
    send(right, 'zange', approach(w, team, target, base, first), target);
  } else if (plan === 'doppelschlag') {
    // Zwei Wellen kurz nacheinander auf dieselbe Stelle, die Panzer in der ersten
    const sorted = [...troops].sort((a, b) => Number(b.def.armor === 'vehicle') - Number(a.def.armor === 'vehicle') || a.id - b.id);
    const half = Math.ceil(sorted.length / 2);
    const stage = approach(w, team, target, base);
    send(sorted.slice(0, half), 'haupt', stage, target);
    send(sorted.slice(half), 'nachhut', base, target);
  } else if (plan === 'ablenkung') {
    // Ein paar Schnelle locken die Verteidiger auf die falsche Seite, dann schlägt die Hauptmacht zu
    const bait = [...troops].filter((u) => !isGun(u)).sort((a, b) => b.def.speed - a.def.speed).slice(0, T.bait.size);
    const decoy = chooseTarget(w, team, enemy, base, target);
    const main = approach(w, team, target, base, decoy);
    send(bait, 'koeder', approach(w, team, decoy, base, main), decoy);
    send(troops.filter((u) => !bait.includes(u)), 'haupt', main, target);
  } else if (plan === 'belagerung') {
    const guns = troops.filter(isGun);
    const reach = Math.min(...guns.map((u) => u.def.weapon!.range)) * T.siege.standOff;
    const tower = towersNear(w, team, target, T.siege.towers).sort((a, b) => far(a, base) - far(b, base))[0]!;
    send(troops, 'belagerung', approach(w, team, tower, base, null, Math.max(reach, 14)), target);
  } else if (plan === 'schwarm') {
    // Hubschrauber und Drohnen fliegen um die Flugabwehr herum auf das wertvollste Ziel dahinter
    const swarm = troops.filter(flies);
    const cover = (b: Spot): number => w.buildings.filter((d) => !allied(w, d.team, team) && (d.type === 'luftabwehr' || d.type === 'flak') && far(d, b) < 30).length + w.units.filter((u) => !allied(w, u.team, team) && (u.type === 'stachel' || u.type === 'kuppel') && far(u, b) < 26).length;
    const prey = enemy.reduce((a, b) => (far(b, base) * 0.2 - AI.targetValue[b.type] * 1.5 + cover(b) * T.swarm.fear < far(a, base) * 0.2 - AI.targetValue[a.type] * 1.5 + cover(a) * T.swarm.fear ? b : a));
    send(swarm, 'schwarm', approach(w, team, prey, base), prey);
    const rest = troops.filter((u) => !swarm.includes(u));
    if (rest.length >= T.pushFrom) send(rest, 'haupt', approach(w, team, target, base), target);
  } else send(troops, 'haupt', approach(w, team, target, base), target);
}

/** Kann die Gruppe losschlagen? Zangen warten aufeinander, die Hauptmacht auf den Köder. */
function isReady(w: World, ai: AiState, g: AttackGroup, troops: Unit[]): boolean {
  const waited = w.time - g.since;
  if (g.role === 'nachhut') {
    // Erst wenn die erste Hälfte schon eine Weile kämpft
    const first = ai.groups.find((o) => o.role === 'haupt');
    return !first || (first.stage === 'angriff' && w.time - first.since > T.second.after) || waited > T.patience * 2;
  }
  if (waited > T.patience) return true;
  const there = troops.filter((u) => far(u, g) < T.gatherRadius).length >= troops.length * T.gatherShare;
  if (!there) return troops.filter((u) => u.target).length > troops.length * 0.4;
  if (g.role === 'koeder' || g.role === 'schwarm' || g.role === 'belagerung') return true;
  const bait = ai.groups.find((o) => o.role === 'koeder');
  if (bait) return bait.stage === 'angriff' && w.time - bait.since > T.bait.lead;
  const other = ai.groups.find((o) => o !== g && o.stage === 'anmarsch' && (o.role === 'zange' || o.role === 'haupt'));
  return !other || waited > T.waitForOther;
}

/** Führt laufende Angriffe weiter. */
export function direct(w: World, team: Team, ai: AiState, base: Building, enemy: Building[]): void {
  const byId = new Map(w.units.filter((u) => u.team === team && u.inWave).map((u) => [u.id, u]));
  for (const g of ai.groups) g.units = g.units.filter((id) => byId.has(id));
  ai.groups = ai.groups.filter((g) => g.units.length);
  for (const g of [...ai.groups]) {
    const troops = g.units.map((id) => byId.get(id)!);
    const at = centre(troops);
    if (g.role === 'armee' && g.stage !== 'angriff') {
      if (!directArmy(w, team, ai, g, troops, base, enemy)) ai.groups.splice(ai.groups.indexOf(g), 1);
      continue;
    }
    pullOut(w, team, g, troops, at, base);
    const done = g.role === 'koeder' && g.stage === 'angriff' && w.time - g.since > T.bait.stay;
    if (done || outmatched(w, team, troops, at, base)) {
      execute(w, team, { type: 'move', units: ids(troops), x: base.x + 6, z: base.z + 10 });
      for (const u of troops) u.inWave = false;
      ai.groups.splice(ai.groups.indexOf(g), 1);
      if (g.role !== 'koeder') ai.nextWave = Math.max(ai.nextWave, w.time + AI.regroupSeconds);
      continue;
    }
    if (g.stage === 'anmarsch') {
      if (!isReady(w, ai, g, troops)) continue;
      g.since = w.time;
      if (g.role === 'belagerung') {
        g.stage = 'belagerung';
        // Geschütze nehmen sich die Türme vor, alle anderen sichern sie ringsum
        const guards = troops.filter((u) => !isGun(u));
        execute(w, team, { type: 'formation', units: ids(troops), on: false });
        if (guards.length) execute(w, team, { type: 'guard', units: ids(guards), x: g.x, z: g.z });
        siege(w, team, troops, at);
        continue;
      }
      g.stage = 'angriff';
      strike(w, team, g, troops, enemy, at);
      callSupport(w, team, ai, g, enemy, at);
      continue;
    }
    siege(w, team, troops, at);
    if (g.stage === 'belagerung') {
      if (troops.some(isGun) && towersNear(w, team, g, T.siegeRadius).length && w.time - g.since < T.siege.longest) continue;
      g.stage = 'angriff';
      g.since = w.time;
      strike(w, team, g, troops, enemy, at);
      callSupport(w, team, ai, g, enemy, at);
      continue;
    }
    const idle = troops.filter((u) => u.order === 'idle' && !u.target);
    const alive = enemy.some((b) => b.id === g.target);
    if (!alive || idle.length > troops.length * 0.5) strike(w, team, g, alive ? idle : troops, enemy, at);
    // Einzelne, die gerade nichts zu tun haben, nehmen sich das nächste Gebäude vor
    else for (const u of idle) {
      const next = enemy.reduce((best, b) => (far(b, u) - AI.targetValue[b.type] * 0.5 < far(best, u) - AI.targetValue[best.type] * 0.5 ? b : best));
      execute(w, team, { type: 'attackMove', units: [u.id], x: next.x, z: next.z });
    }
  }
}

/** Mit dem Sturm kommen die Jets: Für eine Weile gehen Ziele rund um den Angriff vor. */
export function callSupport(w: World, team: Team, ai: AiState, g: AttackGroup, enemy: Building[], at: Spot): void {
  const target = enemy.find((b) => b.id === g.target);
  if (!target || g.role === 'koeder') return;
  // Sitzen schon Truppen in den Transportflugzeugen, springen sie zum Sturm ab
  const hub = hubOf(w, team);
  if (hub && hubLoad(w, hub).load >= AI.airlift.least) execute(w, team, { type: 'airborne', x: target.x + (at.x - target.x) * 0.35, z: target.z + (at.z - target.z) * 0.35 });
  ai.support = { x: target.x, z: target.z, until: w.time + T.support.seconds };
}

export function strike(w: World, team: Team, g: AttackGroup, troops: Unit[], enemy: Building[], at: Spot): void {
  if (!enemy.length || !troops.length) return;
  const target = enemy.find((b) => b.id === g.target) ?? chooseTarget(w, team, enemy, at);
  g.target = target.id;
  // Zum Sturm löst sich die Formation, jeder kämpft mit vollem Tempo
  if (T.formation) execute(w, team, { type: 'formation', units: ids(troops), on: false });
  execute(w, team, { type: 'attackMove', units: ids(troops), x: target.x, z: target.z });
}

/** Weitreichende Waffen nehmen sich Türme vor, bevor die Panzer hineinfahren. */
export function siege(w: World, team: Team, troops: Unit[], at: Spot, radius: number = T.siegeRadius): void {
  const guns = troops.filter((u) => u.def.weapon!.minRange && !(u.target?.kind === 'building' && u.target.def.weapon));
  if (!guns.length) return;
  const towers = w.buildings.filter((b) => b.def.weapon && b.done && !allied(w, b.team, team) && far(b, at) < radius);
  if (!towers.length) return;
  const nearest = towers.sort((a, b) => far(a, at) - far(b, at))[0]!;
  execute(w, team, { type: 'attack', units: ids(guns), target: nearest.id });
}

/** Schwer beschädigte Fahrzeuge fahren zur Reparatur, solange der Rest die Stellung hält. */
export function pullOut(w: World, team: Team, g: AttackGroup, troops: Unit[], at: Spot, base: Building): void {
  if (far(at, base) < 30 || troops.length < 4) return;
  const hurt = troops.filter((u) => u.def.armor === 'vehicle' && u.hp < u.maxHp * T.pullOutBelow && mendsAt(u)).slice(0, 2);
  if (!hurt.length || execute(w, team, { type: 'mend', units: ids(hurt) }) !== '') return;
  for (const u of hurt) {
    u.inWave = false;
    g.units.splice(g.units.indexOf(u.id), 1);
  }
}

/** Deutlich unterlegen und nicht direkt vor der eigenen Haustür? */
export function outmatched(w: World, team: Team, troops: Unit[], at: Spot, base: Building, radius: number = AI.retreatRadius): boolean {
  if (far(at, base) < AI.retreatRadius * 1.5) return false;
  const own = w.units.filter((u) => u.def.weapon && allied(w, u.team, team) && far(u, at) < radius).reduce((s, u) => s + strengthOf(u), 0);
  let against = 0;
  for (const u of w.units) if (!allied(w, u.team, team) && u.def.weapon && far(u, at) < radius) against += strengthOf(u);
  for (const b of w.buildings) if (!allied(w, b.team, team) && b.def.weapon && b.done && far(b, at) < radius) against += b.def.cost * (b.hp / b.maxHp);
  return against > 0 && own < against * AI.retreatBelow && troops.length > 0;
}

/** Größte Bedrohung in der Nähe eigener oder verbündeter Gebäude. */
export function threat(w: World, team: Team): { x: number; z: number; strength: number; own: boolean } | null {
  let worst: { x: number; z: number; strength: number; own: boolean } | null = null;
  for (const b of w.buildings) {
    if (!allied(w, b.team, team) || b.dead) continue;
    const own = b.team === team;
    const near = w.units.filter((u) => u.def.weapon && !allied(w, u.team, team) && u.def.armor !== 'ship' && far(u, b) < T.guardRadius);
    if (!near.length) continue;
    const strength = near.reduce((s, u) => s + strengthOf(u), 0) * (own ? 2 : 1);
    if (!worst || strength > worst.strength) worst = { ...centre(near), strength, own };
  }
  return worst;
}

/** Schickt so viele Truppen, wie für die Abwehr nötig sind, statt immer alle. */
export function defend(w: World, team: Team, free: Unit[]): void {
  const t = threat(w, team);
  if (!t) return;
  // Dem Verbündeten hilft man nur, wenn daheim genug steht
  if (!t.own && free.length < T.helpFrom) return;
  const near = [...free].sort((a, b) => far(a, t) - far(b, t));
  const already = w.units.filter((u) => u.team === team && !u.inWave && u.def.weapon && far(u, t) < 14).reduce((s, u) => s + strengthOf(u), 0);
  const need = (t.strength / (t.own ? 2 : 1)) * T.defendWith - already;
  const send: Unit[] = [];
  let sum = 0;
  for (const u of near) {
    if (sum >= need || (!t.own && send.length >= free.length * 0.6)) break;
    send.push(u);
    sum += strengthOf(u);
  }
  if (send.length) execute(w, team, { type: 'attackMove', units: ids(send), x: t.x, z: t.z });
}

/** Gegner, den das ganze Bündnis zuerst angeht: der nächste zum gemeinsamen Mittelpunkt. */
export function mainFoe(w: World, team: Team): Team | null {
  const mates = w.teams.filter((t) => allied(w, t, team) && w.buildings.some((b) => b.team === t));
  const foes = w.teams.filter((t) => !allied(w, t, team) && w.buildings.some((b) => b.team === t));
  if (!foes.length || !mates.length) return foes[0] ?? null;
  const spot = (t: Team): Spot => ({ x: w.homes[t][0] * CELL, z: w.homes[t][1] * CELL });
  const middle = centre(mates.map(spot));
  return foes.sort((a, b) => far(spot(a), middle) - far(spot(b), middle))[0]!;
}

/** Guter Zeitpunkt? 1 = sofort zuschlagen, 0 = wie geplant, -1 = noch warten. */
export function timing(w: World, team: Team, ai: AiState, troops: Unit[]): -1 | 0 | 1 {
  if (threat(w, team)?.own) return -1;
  const own = troops.reduce((s, u) => s + strengthOf(u), 0);
  const foe = mainFoe(w, team);
  let against = 0;
  for (const u of w.units) if (u.team === foe && u.def.weapon && !u.flight && u.def.armor !== 'ship') against += strengthOf(u);
  if (troops.length >= T.pushFrom && own > against * T.pushAt) return 1;
  return own < against * T.holdBelow && w.time < ai.nextWave + T.holdSeconds ? -1 : 0;
}
