/**
 * Angriffsplanung des Computers ab „Normal“: schwache Stellen suchen, sich sammeln, umgehen, mit zwei Gruppen zugleich angreifen,
 * Geschütze auf Türme ansetzen, Angeschlagene herausziehen und Verbündeten helfen. Nur Befehle, wie beim Menschen.
 */
import { AI } from '../data/ai';
import { CELL, cellAt, ROCK_CELLS, WORLD } from '../map/terrain';
import { execute } from '../sim/commands';
import { mendsAt } from '../sim/mend';
import type { AiState, AttackGroup, Building, Team, Unit, World } from '../sim/types';
import { allied } from '../sim/world';

const T = AI.tactics;
interface Spot { x: number; z: number }
const ids = (list: { id: number }[]): number[] => list.map((e) => e.id);
const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);
export const strengthOf = (u: Unit): number => u.def.cost * (u.hp / u.maxHp) * (1 + u.rank * 0.3);
const centre = (list: Spot[]): Spot => ({ x: list.reduce((s, e) => s + e.x, 0) / list.length, z: list.reduce((s, e) => s + e.z, 0) / list.length });

/** Was den Truppen dieser Seite an einer Stelle entgegensteht: Türme in Reichweite und Truppen in der Nähe. */
export function dangerAt(w: World, team: Team, at: Spot): number {
  let sum = 0;
  for (const b of w.buildings) if (b.def.weapon && b.done && !allied(w, b.team, team) && far(b, at) < b.def.weapon.range + 3) sum += b.def.cost * (b.hp / b.maxHp) * T.towerFear;
  for (const u of w.units) if (u.def.weapon && !allied(w, u.team, team) && far(u, at) < T.seeRadius) sum += strengthOf(u);
  return sum;
}

/** Lohnendes Ziel: viel wert, wenig bewacht, nicht zu weit weg. `avoid`: hier greift schon jemand an. */
function chooseTarget(w: World, team: Team, enemy: Building[], from: Spot, avoid: Spot | null = null): Building {
  let best = enemy[0]!;
  let bestScore = Infinity;
  for (const b of enemy) {
    const score = far(b, from) * 0.6 - AI.targetValue[b.type] * 1.3 + dangerAt(w, team, b) * T.fear + w.rng.next() * T.whim + (avoid && far(b, avoid) < 26 ? 60 : 0);
    if (score < bestScore) [best, bestScore] = [b, score];
  }
  return best;
}

/** Bereitstellung kurz vor dem Ziel: die Seite, auf der am wenigsten steht, ohne großen Umweg. */
function approach(w: World, team: Team, target: Spot, from: Spot): Spot {
  const direct = Math.atan2(from.x - target.x, from.z - target.z);
  let best: Spot = target;
  let bestScore = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = direct + (i / 12) * Math.PI * 2;
    const p = { x: target.x + Math.sin(a) * T.stageDistance, z: target.z + Math.cos(a) * T.stageDistance };
    if (p.x < 6 || p.z < 6 || p.x > WORLD - 6 || p.z > WORLD - 6 || ROCK_CELLS[cellAt(p.x, p.z)]) continue;
    const score = dangerAt(w, team, p) * T.fear * 1.5 + far(p, from) * 0.5 + w.rng.next() * T.whim * 0.4;
    if (score < bestScore) [best, bestScore] = [p, score];
  }
  return best;
}

/** Schickt eine neue Welle los. Große Wellen teilen sich auf zwei Ziele auf. */
export function launch(w: World, team: Team, ai: AiState, base: Spot, enemy: Building[], troops: Unit[]): void {
  const groups: Unit[][] = [troops];
  // Schnelle Fahrzeuge bilden die zweite Zange, wenn genug Truppen da sind
  if (troops.length >= T.splitFrom) {
    const quick = [...troops].sort((a, b) => b.def.speed - a.def.speed).slice(0, Math.floor(troops.length * 0.38));
    groups[0] = troops.filter((u) => !quick.includes(u));
    groups.push(quick);
  }
  let first: Spot | null = null;
  for (const g of groups) {
    const target = chooseTarget(w, team, enemy, base, first);
    first ??= target;
    const stage = approach(w, team, target, base);
    for (const u of g) u.inWave = true;
    if (T.formation) execute(w, team, { type: 'formation', units: ids(g), on: true });
    ai.groups.push({ units: ids(g), stage: 'anmarsch', x: stage.x, z: stage.z, target: target.id, since: w.time });
    execute(w, team, { type: 'attackMove', units: ids(g), x: stage.x, z: stage.z });
  }
}

/** Führt laufende Angriffe weiter. */
export function direct(w: World, team: Team, ai: AiState, base: Building, enemy: Building[]): void {
  const byId = new Map(w.units.filter((u) => u.team === team && u.inWave).map((u) => [u.id, u]));
  for (const g of ai.groups) g.units = g.units.filter((id) => byId.has(id));
  ai.groups = ai.groups.filter((g) => g.units.length);
  for (const g of [...ai.groups]) {
    const troops = g.units.map((id) => byId.get(id)!);
    const at = centre(troops);
    pullOut(w, team, g, troops, at, base);
    if (outmatched(w, team, troops, at, base)) {
      execute(w, team, { type: 'move', units: ids(troops), x: base.x + 6, z: base.z + 10 });
      for (const u of troops) u.inWave = false;
      ai.groups.splice(ai.groups.indexOf(g), 1);
      ai.nextWave = Math.max(ai.nextWave, w.time + AI.regroupSeconds);
      continue;
    }
    if (g.stage === 'anmarsch') {
      const there = troops.filter((u) => far(u, g) < T.gatherRadius).length;
      const fighting = troops.filter((u) => u.target).length > troops.length * 0.4;
      // Alle da, zu lange gewartet oder schon entdeckt: angreifen. Zwei Gruppen warten aufeinander.
      const other = ai.groups.find((o) => o !== g && o.stage === 'anmarsch');
      const ready = there >= troops.length * T.gatherShare && (!other || w.time - g.since > T.waitForOther || byId.size < T.splitFrom * 0.6);
      if (!ready && !fighting && w.time - g.since < T.patience) continue;
      g.stage = 'angriff';
      g.since = w.time;
      strike(w, team, g, troops, enemy, at);
      continue;
    }
    siege(w, team, troops, at);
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

function strike(w: World, team: Team, g: AttackGroup, troops: Unit[], enemy: Building[], at: Spot): void {
  if (!enemy.length || !troops.length) return;
  const target = enemy.find((b) => b.id === g.target) ?? chooseTarget(w, team, enemy, at);
  g.target = target.id;
  // Zum Sturm löst sich die Formation, jeder kämpft mit vollem Tempo
  if (T.formation) execute(w, team, { type: 'formation', units: ids(troops), on: false });
  execute(w, team, { type: 'attackMove', units: ids(troops), x: target.x, z: target.z });
}

/** Weitreichende Waffen nehmen sich Türme vor, bevor die Panzer hineinfahren. */
function siege(w: World, team: Team, troops: Unit[], at: Spot): void {
  const guns = troops.filter((u) => u.def.weapon!.minRange && !(u.target?.kind === 'building' && u.target.def.weapon));
  if (!guns.length) return;
  const towers = w.buildings.filter((b) => b.def.weapon && b.done && !allied(w, b.team, team) && far(b, at) < T.siegeRadius);
  if (!towers.length) return;
  const nearest = towers.sort((a, b) => far(a, at) - far(b, at))[0]!;
  execute(w, team, { type: 'attack', units: ids(guns), target: nearest.id });
}

/** Schwer beschädigte Fahrzeuge fahren zur Reparatur, solange der Rest die Stellung hält. */
function pullOut(w: World, team: Team, g: AttackGroup, troops: Unit[], at: Spot, base: Building): void {
  if (far(at, base) < 30 || troops.length < 4) return;
  const hurt = troops.filter((u) => u.def.armor === 'vehicle' && u.hp < u.maxHp * T.pullOutBelow && mendsAt(u)).slice(0, 2);
  if (!hurt.length || execute(w, team, { type: 'mend', units: ids(hurt) }) !== '') return;
  for (const u of hurt) {
    u.inWave = false;
    g.units.splice(g.units.indexOf(u.id), 1);
  }
}

/** Deutlich unterlegen und nicht direkt vor der eigenen Haustür? */
function outmatched(w: World, team: Team, troops: Unit[], at: Spot, base: Building): boolean {
  if (far(at, base) < AI.retreatRadius * 1.5) return false;
  const own = w.units.filter((u) => u.def.weapon && allied(w, u.team, team) && far(u, at) < AI.retreatRadius).reduce((s, u) => s + strengthOf(u), 0);
  let against = 0;
  for (const u of w.units) if (!allied(w, u.team, team) && u.def.weapon && far(u, at) < AI.retreatRadius) against += strengthOf(u);
  for (const b of w.buildings) if (!allied(w, b.team, team) && b.def.weapon && b.done && far(b, at) < AI.retreatRadius) against += b.def.cost * (b.hp / b.maxHp);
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
