/** Animationsprobe: ein kleines Dauergefecht mit den neuen Modellen. Die blaue Seite lässt sich steuern. */
import { SHOWCASE } from '../data/showcase';
import { CELL, cellAt, cellX, cellZ } from '../map/terrain';
import { destroy } from '../sim/combat';
import { orderMove } from '../sim/orders';
import { freeSpot } from '../sim/collision';
import { freeCellNear } from '../sim/pathing';
import type { Building, Team, World } from '../sim/types';
import { createWorld, spawnBuilding, spawnUnit, TICK, updateVision } from '../sim/world';

export class Showcase {
  readonly world: World;
  /** Das Gebäude, das gerade entsteht, null während der Pause nach der Sprengung. */
  private site: Building | null = null;
  private nextType = 0;
  private waveIn = 0;
  private restIn = 0;

  constructor() {
    const w = createWorld(1, 11);
    w.sandbox = true;
    w.revealAll = true;
    this.world = w;
    this.showNextBuilding();
    this.keepBuilder();
    this.reinforce(0, 1);
    updateVision(w);
  }

  /** Vor jedem Simulationsschritt aufrufen. */
  beforeStep(): void {
    this.waveIn -= TICK;
    const enemies = this.world.units.filter((u) => u.team === 1).length;
    if (this.waveIn <= 0 && enemies <= SHOWCASE.nextWaveBelow) {
      this.waveIn = SHOWCASE.wavePause;
      this.reinforce(0, 0);
      this.reinforce(1, 0);
      const wave = this.world.units.filter((u) => u.team === 1);
      const [x, z] = SHOWCASE.bases[0];
      orderMove(this.world, wave, 'attackMove', x * CELL, z * CELL);
    }
    this.keepBuilder();
    this.updateSite();
  }

  /** Füllt eine Seite wieder auf. `ready`: 1 = sofort am Platz, 0 = kommt vom Rand dazu. */
  private reinforce(team: Team, ready: 0 | 1): void {
    const w = this.world;
    const [cx, cz] = SHOWCASE.bases[team as 0 | 1];
    const back = team === 0 ? -1 : 1;
    for (const [type, count] of SHOWCASE.troops) {
      const missing = count - w.units.filter((u) => u.team === team && u.type === type).length;
      for (let i = 0; i < missing; i++) {
        const row = type === 'bulle' ? 0.6 : 3.4;
        const x = cx + back * (ready ? -row : 4 + w.rng.next() * 2);
        const z = cz + (i - (count - 1) / 2) * (type === 'bulle' ? 2.6 : 1.1);
        const cell = freeCellNear(w, cellAt(x * CELL, z * CELL));
        const heading = (-back * Math.PI) / 2;
        const unit = spawnUnit(w, type, team, ...freeSpot(w, type, cellX(cell), cellZ(cell), heading), { heading });
        if (!ready && team === 0) orderMove(w, [unit], 'attackMove', (cx + row) * CELL, z * CELL);
      }
    }
  }

  private keepBuilder(): void {
    const w = this.world;
    if (w.units.some((u) => u.type === 'bulldozer')) return;
    const [cx, cz] = SHOWCASE.site;
    spawnUnit(w, 'bulldozer', 0, ...freeSpot(w, 'bulldozer', cx * CELL + 13, cz * CELL + 10), { heading: -Math.PI / 2 });
  }

  /** Alle Gebäude nacheinander: entstehen, kurz stehen bleiben, gesprengt werden. */
  private updateSite(): void {
    const b = this.site;
    if (b && !b.done) {
      // Das Gefecht soll den Bau nicht vorzeitig beenden.
      b.hp = Math.max(b.hp, b.maxHp * 0.6);
      this.restIn = SHOWCASE.stands;
      return;
    }
    this.restIn -= TICK;
    if (this.restIn > 0) return;
    if (b) {
      this.site = null;
      this.restIn = SHOWCASE.pause;
      if (!b.dead) destroy(this.world, b, null, 'bomb');
    } else this.showNextBuilding();
  }

  private showNextBuilding(): void {
    const type = SHOWCASE.buildings[this.nextType++ % SHOWCASE.buildings.length]!;
    this.site = spawnBuilding(this.world, type, 0, ...SHOWCASE.site, false);
  }
}
