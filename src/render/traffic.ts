/** Fahrende Zivilautos: halten Abstand, biegen an Kreuzungen ab, weichen Panzern aus und fliehen, wenn geschossen wird. */
import { clamp, wrapAngle } from '../core/math';
import type { MapRng } from '../core/rng';
import { TRAFFIC as T } from '../data/life';
import { CELL, heightAt, STREETS } from '../map/terrain';
import type { World } from '../sim/types';

export interface Car {
  part: string;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Straße, Fahrtrichtung und zurückgelegter Weg darauf. */
  road: number;
  way: 1 | -1;
  at: number;
  panic: number;
  /** Nach der Zerstörung: Sekunden bis zum Ersatz. */
  gone: number;
  /** An dieser Kreuzung wurde schon entschieden. */
  decided: number;
}

interface Lane { points: [number, number][]; lengths: number[]; total: number; offset: number }
const PARTS = ['auto0', 'auto1', 'auto2', 'auto3', 'lieferwagen', 'auto1', 'auto3', 'bus'];

export class Traffic {
  readonly cars: Car[] = [];
  private readonly lanes: Lane[];

  constructor(private readonly rng: MapRng) {
    this.lanes = STREETS.roads.map((r) => {
      const points = r.points.map(([x, z]) => [x * CELL, z * CELL] as [number, number]);
      const lengths = [0];
      for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
      return { points, lengths, total: lengths.at(-1)!, offset: r.half * CELL * (r.city ? 0.3 : 0.42) };
    });
    const all = this.lanes.reduce((sum, l) => sum + l.total, 0);
    const count = Math.min(T.most, Math.floor(all / T.per));
    for (let i = 0; i < count; i++) {
      const car: Car = { part: PARTS[i % PARTS.length]!, x: 0, z: 0, heading: 0, speed: T.speed, road: 0, way: 1, at: 0, panic: 0, gone: 0, decided: -1 };
      this.place(car);
      this.cars.push(car);
    }
  }

  /** Setzt das Auto an eine zufällige Stelle, möglichst außerhalb des Bildes. */
  private place(car: Car, hidden: (x: number, z: number) => boolean = () => true): void {
    for (let attempt = 0; attempt < 12; attempt++) {
      car.road = Math.floor(this.rng.next() * this.lanes.length);
      car.way = this.rng.next() < 0.5 ? 1 : -1;
      const lane = this.lanes[car.road]!;
      car.at = lane.total * (0.1 + this.rng.next() * 0.8);
      const [x, z, heading] = this.spot(car, 0);
      [car.x, car.z, car.heading] = [x, z, heading];
      if (hidden(x, z) && !this.cars.some((o) => o !== car && !o.gone && Math.hypot(o.x - x, o.z - z) < 12)) break;
    }
    Object.assign(car, { speed: T.speed, panic: 0, gone: 0, decided: -1 });
  }

  /** Punkt auf der rechten Spur, `ahead` Meter voraus. */
  private spot(car: Car, ahead: number): [x: number, z: number, heading: number] {
    const { points, lengths, total, offset } = this.lanes[car.road]!;
    const s = clamp(car.at + car.way * ahead, 0, total);
    let i = 1;
    while (i < lengths.length - 1 && lengths[i]! < s) i++;
    const [a, b] = [points[i - 1]!, points[i]!];
    const t = (s - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]! || 1);
    const heading = Math.atan2((b[0] - a[0]) * car.way, (b[1] - a[1]) * car.way);
    // Rechts der Fahrtrichtung
    return [a[0] + (b[0] - a[0]) * t - Math.cos(heading) * offset, a[1] + (b[1] - a[1]) * t + Math.sin(heading) * offset, heading];
  }

  /** Straßen, die hier abzweigen, mit der Stelle auf ihnen. */
  private branches(car: Car): { road: number; at: number }[] {
    const out: { road: number; at: number }[] = [];
    const [px, pz] = this.spot(car, 0);
    this.lanes.forEach((l, road) => {
      if (road === car.road) return;
      for (let i = 1; i < l.points.length; i++) {
        const [a, b] = [l.points[i - 1]!, l.points[i]!];
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const length = l.lengths[i]! - l.lengths[i - 1]!;
        const t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (length * length || 1), 0, 1);
        if (Math.hypot(a[0] + dx * t - px, a[1] + dz * t - pz) > l.offset + 1.6) continue;
        out.push({ road, at: l.lengths[i - 1]! + t * length });
        return;
      }
    });
    return out;
  }

  /** Schüsse und Einschläge machen Angst. */
  scare(x: number, z: number): void {
    for (const c of this.cars) if (Math.abs(c.x - x) < T.panicRadius && Math.abs(c.z - z) < T.panicRadius) c.panic = T.panicSeconds;
  }

  update(w: World, dt: number, inView: (x: number, z: number) => boolean, onCrush: (car: Car, push: number) => void): void {
    for (const c of this.cars) {
      if (c.gone > 0) {
        c.gone -= dt;
        if (c.gone <= 0) this.place(c, (x, z) => !inView(x, z));
        continue;
      }
      c.panic = Math.max(0, c.panic - dt);
      const [sin, cos] = [Math.sin(c.heading), Math.cos(c.heading)];
      let free = Infinity;
      const look = (x: number, z: number, room: number): void => {
        const [dx, dz] = [x - c.x, z - c.z];
        const along = dx * sin + dz * cos;
        if (along > 0 && along < T.brakeAt + room && Math.abs(dx * cos - dz * sin) < 1.2 + room) free = Math.min(free, along - room - 2.2);
      };
      let hit = false;
      for (const u of w.units) {
        if (u.def.armor === 'air' || u.def.armor === 'ship' || Math.abs(u.x - c.x) > 14 || Math.abs(u.z - c.z) > 14) continue;
        if (u.def.armor === 'vehicle' && u.speed > 0.5 && Math.hypot(u.x - c.x, u.z - c.z) < u.radius + 0.9) {
          onCrush(c, u.heading);
          hit = true;
          break;
        }
        look(u.x, u.z, u.radius);
      }
      if (hit) {
        c.gone = T.replaceAfter;
        continue;
      }
      for (const o of this.cars) if (o !== c && !o.gone && Math.cos(o.heading - c.heading) > -0.3) look(o.x, o.z, 1.6);
      const top = c.panic > 0 ? T.panicSpeed : c.part === 'bus' ? T.speed * 0.8 : T.speed;
      const wanted = top * clamp(free / T.brakeAt, 0, 1);
      c.speed += clamp(wanted - c.speed, -12 * dt, 3 * dt);
      this.advance(c, dt, inView);
    }
  }

  private advance(c: Car, dt: number, inView: (x: number, z: number) => boolean): void {
    const lane = this.lanes[c.road]!;
    c.at += c.way * c.speed * dt;
    // An jeder Kreuzung einmal entscheiden
    const junction = STREETS.junctions.findIndex((j) => Math.hypot(j.x * CELL - c.x, j.z * CELL - c.z) < 2.6);
    const ends = c.at <= 0.5 || c.at >= lane.total - 0.5;
    if ((junction >= 0 && junction !== c.decided && this.rng.next() < T.turnChance) || ends) {
      const ways = this.branches(c);
      const next = ways[Math.floor(this.rng.next() * ways.length)];
      if (next) {
        const { total } = this.lanes[next.road]!;
        c.road = next.road;
        c.at = next.at;
        c.way = next.at < 6 ? 1 : next.at > total - 6 ? -1 : this.rng.next() < 0.5 ? 1 : -1;
      } else if (ends) {
        // Sackgasse: Wer nicht zu sehen ist, taucht anderswo wieder auf, die anderen wenden
        if (!inView(c.x, c.z)) return this.place(c, (x, z) => !inView(x, z));
        c.way = c.way === 1 ? -1 : 1;
        c.at = clamp(c.at, 1, lane.total - 1);
      }
    }
    if (junction >= 0) c.decided = junction;
    const [tx, tz] = this.spot(c, 3.2);
    const turn = wrapAngle(Math.atan2(tx - c.x, tz - c.z) - c.heading);
    c.heading = wrapAngle(c.heading + clamp(turn, -T.turnRate * dt, T.turnRate * dt) * Math.min(1, c.speed / 2));
    c.x += Math.sin(c.heading) * c.speed * dt;
    c.z += Math.cos(c.heading) * c.speed * dt;
    // Die Stelle auf der Straße richtet sich nach dem Auto, nicht umgekehrt
    const [x, z] = this.spot(c, 0);
    const lag = (c.x - x) * Math.sin(this.spot(c, 0)[2]) + (c.z - z) * Math.cos(this.spot(c, 0)[2]);
    c.at += c.way * clamp(lag, -1, 1) * Math.min(1, dt * 4);
    if (Math.hypot(c.x - x, c.z - z) > 14 && !inView(c.x, c.z)) this.place(c, (px, pz) => !inView(px, pz));
  }

  height(c: Car): number {
    return heightAt(c.x, c.z);
  }
}
