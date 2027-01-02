/** Zeichnet während der Partie auf, wer wann wo war und was verloren ging. Daraus entsteht am Ende der Zeitraffer. */
import { REPLAY } from '../data/replay';
import { WORLD } from '../map/terrain';
import type { Entity, Team, World } from '../sim/types';

/** Je Einheit vier Zahlen: Nummer, x, z, Seite und Art. */
export const PER_UNIT = 4;
export const KINDS = ['infantry', 'vehicle', 'ship', 'air'] as const;
/** So fein wird die Karte aufgeteilt. */
const FINE = 60000;

export interface Frame {
  time: number;
  units: Uint16Array;
  /** Wert der Truppen je Seite. */
  worth: number[];
}
export interface Fall { time: number; x: number; z: number; team: Team; worth: number; building: boolean }
export interface Site { id: number; x: number; z: number; size: number; team: Team; from: number; to: number; main: boolean }
export interface Clash { time: number; x: number; z: number; losses: number[]; worth: number }

export class Recorder {
  frames: Frame[] = [];
  falls: Fall[] = [];
  readonly sites = new Map<number, Site>();
  private every: number = REPLAY.every;
  private next = 0;

  reset(): void {
    this.frames = [];
    this.falls = [];
    this.sites.clear();
    this.every = REPLAY.every;
    this.next = 0;
  }

  /** Nach jedem Schritt der Simulation. Macht nur alle paar Sekunden etwas. */
  track(w: World): void {
    if (w.time < this.next) return;
    this.next = w.time + this.every;
    const alive = w.units.filter((u) => !u.dead && !u.sortie);
    const units = new Uint16Array(alive.length * PER_UNIT);
    const worth = w.teams.map(() => 0);
    alive.forEach((u, i) => {
      const at = (v: number): number => Math.round((Math.min(WORLD, Math.max(0, v)) / WORLD) * FINE);
      units.set([u.id & 0xffff, at(u.x), at(u.z), u.team * 8 + Math.max(0, KINDS.indexOf(u.def.armor as (typeof KINDS)[number]))], i * PER_UNIT);
      if (u.def.weapon) worth[u.team]! += u.def.cost;
    });
    this.frames.push({ time: w.time, units, worth });
    const seen = new Set<number>();
    for (const b of w.buildings) {
      if (b.dead || !b.done || b.type === 'mauer') continue;
      seen.add(b.id);
      const known = this.sites.get(b.id);
      if (known && known.team === b.team) known.to = Infinity;
      else this.sites.set(b.id, { id: b.id, x: b.x, z: b.z, size: b.radius * 1.6, team: b.team, from: w.time, to: Infinity, main: b.type === 'hq' });
    }
    for (const s of this.sites.values()) if (s.to === Infinity && !seen.has(s.id)) s.to = w.time;
    if (this.frames.length < REPLAY.frames) return;
    // Lange Partie: jedes zweite Bild weglassen und seltener aufnehmen
    this.frames = this.frames.filter((_, i) => i % 2 === 0);
    this.every *= 2;
  }

  /** Etwas wurde zerstört. */
  fell(e: Entity, time: number): void {
    if (e.kind === 'building' && (e.civil || e.type === 'mauer')) return;
    this.falls.push({ time, x: e.x, z: e.z, team: e.team, worth: e.def.cost, building: e.kind === 'building' });
  }

  static place(units: Uint16Array, i: number): [x: number, z: number] {
    return [(units[i + 1]! / FINE) * WORLD, (units[i + 2]! / FINE) * WORLD];
  }

  /** Die größten Gefechte nach dem Wert der Verluste, in zeitlicher Reihenfolge. */
  clashes(teams: number): Clash[] {
    const { seconds, reach, top, least } = REPLAY.clash;
    let left = [...this.falls];
    const found: Clash[] = [];
    while (found.length < top && left.length >= least) {
      let best: Fall[] = [];
      let most = 0;
      // Jeder Verlust ist einmal Mittelpunkt, der wertvollste Kreis gewinnt. Bei sehr vielen reicht jeder dritte
      const skip = left.length > 900 ? 3 : 1;
      for (let i = 0; i < left.length; i += skip) {
        const c = left[i]!;
        const near = left.filter((f) => Math.abs(f.time - c.time) < seconds / 2 && Math.hypot(f.x - c.x, f.z - c.z) < reach);
        const worth = near.reduce((n, f) => n + f.worth, 0);
        if (near.length >= least && worth > most) [most, best] = [worth, near];
      }
      if (!best.length) break;
      const losses = Array.from({ length: teams }, (_, t) => best.filter((f) => f.team === t).length);
      found.push({
        time: Math.min(...best.map((f) => f.time)), worth: most, losses,
        x: best.reduce((n, f) => n + f.x, 0) / best.length, z: best.reduce((n, f) => n + f.z, 0) / best.length,
      });
      const gone = new Set(best);
      left = left.filter((f) => !gone.has(f));
    }
    return found.sort((a, b) => a.time - b.time);
  }
}
