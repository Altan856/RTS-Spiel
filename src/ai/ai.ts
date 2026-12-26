/** Computergegner. Er sieht die ganze Karte, spielt aber nur mit denselben Befehlen wie der Mensch. */
import { AI } from '../data/ai';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { DIFFICULTIES } from '../data/difficulty';
import { CELL, HOMES } from '../map/terrain';
import { buildersOf } from '../sim/builders';
import { canPlace } from '../sim/placement';
import { execute } from '../sim/commands';
import type { AiState, Building, Team, Unit, World } from '../sim/types';
import { countUnits, hasBuilding, lowPower } from '../sim/world';

const ids = (list: { id: number }[]): number[] => list.map((e) => e.id);

/** Wird einmal pro Sekunde für jede Seite aufgerufen. */
export function think(w: World, team: Team): void {
  const ai = w.ai[team];
  if (!ai) return;
  const own = w.buildings.filter((b) => b.team === team);
  const enemy = w.buildings.filter((b) => b.team !== team);
  const base = own.find((b) => b.type === 'hq') ?? own[0];
  if (!base) return;

  planEconomy(w, team, ai, own, base);
  for (const b of own) {
    if (b.done && !b.repairing && b.hp < b.maxHp * AI.repairBelow && w.money[team] > AI.repairMinMoney) {
      execute(w, team, { type: 'repair', buildings: [b.id], on: true });
    }
  }
  commandArmy(w, team, ai, base, enemy);
  callAirstrike(w, team, ai, enemy);
}

/** Nächstes Gebäude laut Bauplan, dazu die Position im Plan. */
function nextBuilding(w: World, team: Team, own: Building[]): { type: BuildingType | null; index: number } {
  const sites = own.filter((b) => !b.done).length;
  if (sites && sites >= buildersOf(w, team).length) return { type: null, index: 0 };
  if (!hasBuilding(w, team, 'hq', true)) return { type: 'hq', index: 0 };
  const planned = new Map<BuildingType, number>();
  let index = 0;
  for (const type of AI.buildPlan) {
    const count = (planned.get(type) ?? 0) + 1;
    planned.set(type, count);
    if (own.filter((b) => b.type === type).length < count) break;
    index++;
  }
  if (lowPower(w, team) && hasBuilding(w, team, 'kraftwerk')) return { type: 'kraftwerk', index };
  return { type: AI.buildPlan[index] ?? null, index };
}

function planEconomy(w: World, team: Team, ai: AiState, own: Building[], base: Building): void {
  const { type: wanted, index } = nextBuilding(w, team, own);
  const wantedCost = wanted ? BUILDINGS[wanted].cost : 0;
  if (wanted && w.money[team] >= wantedCost) {
    const site = findSite(w, team, wanted, base);
    if (site) execute(w, team, { type: 'build', building: wanted, x: site[0], z: site[1] });
  }
  const save = wanted !== null && (index < AI.alwaysSaveSteps || ai.saving);
  if (w.rng.next() < AI.saveToggleChance) ai.saving = !ai.saving;

  // Ohne Bulldozer steht alles still, deshalb geht er vor.
  const builders = buildersOf(w, team).length;
  const wantedBuilders = hasBuilding(w, team, 'fabrik') ? AI.buildersWithFactory : 1;
  const hq = own.find((b) => b.type === 'hq' && b.done);
  if (hq && !hq.queue.length && builders < wantedBuilders) execute(w, team, { type: 'train', unit: 'bulldozer' });
  if (!builders && hq && !hq.queue.length) return;

  const harvesters = countUnits(w, team, 'sammler');
  const refineries = own.filter((b) => b.type === 'raffinerie' && b.done).length;
  const infantry = w.units.filter((u) => u.team === team && u.def.armor === 'infantry').length;
  const vehicles = w.units.filter((u) => u.team === team && u.def.weapon && u.def.armor !== 'infantry').length;
  for (const b of own) {
    if (!b.done || b.queue.length) continue;
    if (
      b.type === 'fabrik' &&
      harvesters < refineries * AI.harvestersPerRefinery &&
      !own.some((q) => q.queue.includes('sammler'))
    ) {
      execute(w, team, { type: 'train', unit: 'sammler' });
      continue;
    }
    if (save && w.money[team] < wantedCost + AI.saveReserve) continue;
    if (b.type === 'kaserne') {
      const limit = hasBuilding(w, team, 'fabrik')
        ? AI.infantryBase + vehicles * AI.infantryPerVehicle
        : AI.infantryWithoutFactory;
      if (infantry < limit) {
        execute(w, team, { type: 'train', unit: w.rng.next() < AI.rifleShare ? 'schuetze' : 'rakete' });
      }
    }
    if (b.type === 'fabrik') execute(w, team, { type: 'train', unit: pickVehicle(w, team) });
  }
}

function pickVehicle(w: World, team: Team): 'haubitze' | 'falke' | 'fuchs' | 'bulle' {
  const lab = hasBuilding(w, team, 'labor');
  const r = w.rng.next();
  if (lab && r < AI.howitzerShare) return 'haubitze';
  if (lab && r < AI.howitzerShare + AI.hawkShare) return 'falke';
  return r < AI.howitzerShare + AI.hawkShare + AI.foxShare ? 'fuchs' : 'bulle';
}

function nearest(list: Building[], x: number, z: number, extra: (b: Building) => number = () => 0): Building {
  let best = list[0]!;
  let bestScore = Infinity;
  for (const b of list) {
    const score = Math.hypot(b.x - x, b.z - z) + extra(b);
    if (score < bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

function commandArmy(w: World, team: Team, ai: AiState, base: Building, enemy: Building[]): void {
  const army = w.units.filter((u) => u.team === team && u.def.weapon);
  const home = army.filter((u) => !u.inWave);
  const send = (units: Unit[], x: number, z: number): void => {
    execute(w, team, { type: 'attackMove', units: ids(units), x, z });
  };

  if (ai.alarm && w.time - ai.alarm.time < AI.alarmMemory) {
    const free = army.filter((u) => (u.order === 'idle' && !u.target) || (!u.inWave && u.order === 'attackMove'));
    if (free.length) send(free, ai.alarm.x, ai.alarm.z);
    ai.alarm = null;
  }
  if (!enemy.length) return;
  const worth = (b: Building): number => -AI.targetValue[b.type];
  if (w.time > ai.nextWave && home.length >= ai.waveSize) {
    const target = nearest(enemy, base.x, base.z, (b) => worth(b) + w.rng.next() * 30);
    for (const u of home) u.inWave = true;
    send(home, target.x, target.z);
    ai.waveSize = Math.min(AI.waveMax, ai.waveSize + AI.waveGrowth);
    ai.nextWave = w.time + DIFFICULTIES[w.difficulty].waveGap;
  }
  retreat(w, team, ai, base, army);
  // Wer am Ziel angekommen ist, sucht sich das nächste Gebäude.
  for (const u of army) {
    if (!u.inWave || u.order !== 'idle' || u.target) continue;
    const target = nearest(enemy, u.x, u.z, (b) => worth(b) * 0.5);
    send([u], target.x, target.z);
  }
  raid(w, team, ai, home);
}

const strengthOf = (u: Unit): number => u.def.cost * (u.hp / u.maxHp) * (1 + u.rank * 0.3);

/** Eine zusammengeschmolzene Welle zieht sich zurück und sammelt sich, statt einzeln zu fallen. */
function retreat(w: World, team: Team, ai: AiState, base: Building, army: Unit[]): void {
  const wave = army.filter((u) => u.inWave);
  if (!wave.length) return;
  const x = wave.reduce((sum, u) => sum + u.x, 0) / wave.length;
  const z = wave.reduce((sum, u) => sum + u.z, 0) / wave.length;
  // Nahe der eigenen Basis wird gekämpft, nicht geflohen.
  if (Math.hypot(x - base.x, z - base.z) < AI.retreatRadius * 1.5) return;
  const near = (e: { x: number; z: number }): boolean => Math.hypot(e.x - x, e.z - z) < AI.retreatRadius;
  const own = wave.filter(near).reduce((sum, u) => sum + strengthOf(u), 0);
  let against = 0;
  for (const u of w.units) if (u.team !== team && u.def.weapon && near(u)) against += strengthOf(u);
  for (const b of w.buildings) if (b.team !== team && b.def.weapon && b.done && near(b)) against += b.def.cost * (b.hp / b.maxHp);
  if (!against || own >= against * AI.retreatBelow) return;
  execute(w, team, { type: 'move', units: ids(wave), x: base.x + 6, z: base.z + 10 });
  for (const u of wave) u.inWave = false;
  ai.nextWave = Math.max(ai.nextWave, w.time + AI.regroupSeconds);
}

/** Schnelle Spähwagen jagen Sammler und Bulldozer abseits der Türme. */
function raid(w: World, team: Team, ai: AiState, home: Unit[]): void {
  if (!DIFFICULTIES[w.difficulty].raids || w.time < ai.nextRaid) return;
  const scouts = home.filter((u) => u.type === 'fuchs' && !u.target).slice(0, AI.raidSize);
  if (scouts.length < AI.raidSize) return;
  const towers = w.buildings.filter((b) => b.team !== team && b.def.weapon && b.done);
  const victims = w.units.filter(
    (u) => u.team !== team && !u.def.weapon && towers.every((t) => Math.hypot(t.x - u.x, t.z - u.z) > t.def.weapon!.range + 3),
  );
  if (!victims.length) return;
  const victim = victims[Math.floor(w.rng.next() * victims.length)]!;
  execute(w, team, { type: 'attack', units: ids(scouts), target: victim.id });
  for (const u of scouts) u.inWave = true;
  ai.nextRaid = w.time + AI.raidEvery;
}

function callAirstrike(w: World, team: Team, ai: AiState, enemy: Building[]): void {
  const every = DIFFICULTIES[w.difficulty].airstrikeEvery;
  if (!every || w.time <= ai.nextAirstrike || !enemy.length) return;
  const target = enemy[Math.floor(w.rng.next() * enemy.length)]!;
  if (execute(w, team, { type: 'power', power: 'luft', x: target.x, z: target.z }) === '') {
    ai.nextAirstrike = w.time + every;
  }
}

/** Bester Bauplatz: Raffinerie ans Kupfer, Türme Richtung Gegner, der Rest nah am Hauptquartier. */
function findSite(w: World, team: Team, type: BuildingType, base: Building): [number, number] | null {
  const size = BUILDINGS[type].size;
  const enemyHome = HOMES[team === 0 ? 1 : 0];
  const hx = Math.round(base.x / CELL);
  const hz = Math.round(base.z / CELL);
  const towardsX = enemyHome[0] - hx;
  const towardsZ = enemyHome[1] - hz;
  const length = Math.hypot(towardsX, towardsZ);
  const ore = w.ore.filter((o) => o.amount > 0);
  const sites: { x: number; z: number; score: number }[] = [];
  for (let z = hz - AI.buildSearch; z < hz + AI.buildSearch; z++) {
    for (let x = hx - AI.buildSearch; x < hx + AI.buildSearch; x++) {
      const mx = x + size / 2;
      const mz = z + size / 2;
      let score = Math.hypot(mx - hx, mz - hz) + w.rng.next() * 2;
      if (type === 'raffinerie') {
        let oreDist = Infinity;
        for (const o of ore) oreDist = Math.min(oreDist, Math.hypot(o.x / CELL - mx, o.z / CELL - mz));
        if (ore.length) score = score * 0.4 + oreDist * 1.4;
      } else if (type === 'turm') {
        const forward = ((mx - hx) * towardsX + (mz - hz) * towardsZ) / length;
        score = Math.abs(forward - AI.towerDistance) + w.rng.next() * 5;
      }
      sites.push({ x: mx * CELL, z: mz * CELL, score });
    }
  }
  // Vom besten Platz abwärts, bis einer erlaubt ist
  sites.sort((a, b) => a.score - b.score);
  const best = sites.find((s) => canPlace(w, team, type, s.x, s.z));
  return best ? [best.x, best.z] : null;
}
