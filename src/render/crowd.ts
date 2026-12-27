/**
 * Passanten in den Städten: Sie laufen auf dem Gehweg, bleiben stehen und unterhalten sich. Fällt in der Nähe ein Schuss, rennen sie weg.
 * Reine Darstellung, die Spiellogik weiß nichts davon. Wer aus dem Bild ist, taucht woanders wieder auf.
 */
import * as THREE from 'three';
import { clamp } from '../core/math';
import type { QualityLevel } from '../data/graphics';
import { CROWD } from '../data/life';
import { CELL, cellAt, heightAt, STREETS } from '../map/terrain';
import { isBlocked } from '../sim/pathing';
import type { World } from '../sim/types';
import { isVisibleAt } from '../sim/world';
import { moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer } from './animated/soldiers';
import type { SoldierModel } from './models/skeletonBake';

interface Walker {
  pose: SoldierPose;
  kind: number;
  /** Gehweg: Straße, Weg darauf, Richtung und Seite. */
  road: number;
  at: number;
  way: 1 | -1;
  side: 1 | -1;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Eigenes Tempo, damit nicht alle im Gleichschritt gehen. */
  pace: number;
  /** Sekunden, die er noch stehen bleibt oder rennt. */
  rest: number;
  panic: number;
  talk: boolean;
}

export class Crowd {
  private readonly renderers: SoldierRenderer[];
  private walkers: Walker[] = [];
  private roads: { ax: number; az: number; dx: number; dz: number; length: number; off: number }[] = [];
  private share = 1;

  constructor(scene: THREE.Scene, private readonly models: SoldierModel[]) {
    this.renderers = models.map((m) => new SoldierRenderer(scene, m));
  }

  setQuality(level: QualityLevel): void {
    this.share = CROWD.share[level];
  }

  /** Neue Karte: Gehwege der Stadtstraßen aufnehmen. */
  reset(): void {
    this.walkers = [];
    this.roads = STREETS.roads.filter((r) => r.city && r.points.length > 1).map((r) => {
      const [a, b] = [r.points[0]!, r.points[r.points.length - 1]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) * CELL;
      return { ax: a[0] * CELL, az: a[1] * CELL, dx: ((b[0] - a[0]) * CELL) / length, dz: ((b[1] - a[1]) * CELL) / length, length, off: r.half * CELL + CROWD.fromKerb };
    });
  }

  /** Schüsse und Einschläge: Wer es hört, rennt davon weg. */
  scare(x: number, z: number): void {
    for (const p of this.walkers) {
      if (Math.abs(p.x - x) > CROWD.hears || Math.abs(p.z - z) > CROWD.hears) continue;
      const road = this.roads[p.road]!;
      if (p.panic <= 0) p.way = (p.x - x) * road.dx + (p.z - z) * road.dz > 0 ? 1 : -1;
      p.panic = CROWD.panicSeconds * (0.7 + Math.random() * 0.6);
      p.rest = 0;
    }
  }

  /** Setzt jemanden auf einen Gehweg im gewünschten Bereich. false = keiner gefunden. */
  private place(p: Walker, w: World, fits: (x: number, z: number) => boolean): boolean {
    for (let i = 0; i < 12; i++) {
      p.road = Math.floor(Math.random() * this.roads.length);
      const road = this.roads[p.road]!;
      p.at = Math.random() * road.length;
      p.side = Math.random() < 0.5 ? 1 : -1;
      p.way = Math.random() < 0.5 ? 1 : -1;
      this.stand(p);
      if (!fits(p.x, p.z) || isBlocked(w, cellAt(p.x, p.z))) continue;
      p.panic = p.rest = p.speed = 0;
      p.pose = newSoldierPose(p.x, p.z, Math.floor(Math.random() * 1000), p.heading);
      return true;
    }
    return false;
  }

  private stand(p: Walker): void {
    const r = this.roads[p.road]!;
    p.x = r.ax + r.dx * p.at - r.dz * r.off * p.side;
    p.z = r.az + r.dz * p.at + r.dx * r.off * p.side;
    p.heading = Math.atan2(r.dx * p.way, r.dz * p.way);
  }

  draw(w: World, dt: number, inView: (x: number, z: number) => boolean, look: { x: number; z: number }, distance: number): void {
    for (const r of this.renderers) r.begin();
    if (this.roads.length && distance < CROWD.visibleTo) {
      const wanted = Math.round(CROWD.count * this.share);
      const near = (x: number, z: number): boolean => Math.abs(x - look.x) < CROWD.around && Math.abs(z - look.z) < CROWD.around;
      while (this.walkers.length > wanted) this.walkers.pop();
      if (this.walkers.length < wanted) {
        const p: Walker = { pose: newSoldierPose(0, 0, 0), kind: Math.floor(Math.random() * this.models.length), road: 0, at: 0, way: 1, side: 1, x: 0, z: 0, heading: 0, speed: 0, pace: 0.8 + Math.random() * 0.45, rest: 0, panic: 0, talk: false };
        if (this.place(p, w, near)) this.walkers.push(p);
      }
      for (const p of this.walkers) {
        // Zu weit weg: anderswo am Rand des Bildes wieder auftauchen
        if (!near(p.x, p.z) && !this.place(p, w, (x, z) => near(x, z) && !inView(x, z))) continue;
        this.walk(p, w, dt);
        if (inView(p.x, p.z) && isVisibleAt(w, p.x, p.z)) this.show(p, dt);
      }
    }
    for (const r of this.renderers) r.end();
  }

  private walk(p: Walker, w: World, dt: number): void {
    const road = this.roads[p.road]!;
    p.panic = Math.max(0, p.panic - dt);
    p.rest = Math.max(0, p.rest - dt);
    if (p.rest <= 0 && p.panic <= 0 && Math.random() < CROWD.stopsPerSecond * dt) {
      p.rest = 2 + Math.random() * 6;
      p.talk = Math.random() < 0.5;
    }
    const wanted = p.panic > 0 ? CROWD.run : p.rest > 0 ? 0 : CROWD.stroll * p.pace;
    p.speed += clamp(wanted - p.speed, -9 * dt, 6 * dt);
    p.at += p.way * p.speed * dt;
    if (p.at < 0 || p.at > road.length) {
      p.at = clamp(p.at, 0, road.length);
      this.turnCorner(p);
    }
    const before = { x: p.x, z: p.z };
    this.stand(p);
    // Fahrzeugen und Trümmern ausweichen: kurz zur Hauswand treten
    for (const u of w.units) {
      if (u.def.armor !== 'vehicle' || Math.abs(u.x - p.x) > 5 || Math.abs(u.z - p.z) > 5) continue;
      const d = Math.hypot(p.x - u.x, p.z - u.z) || 1;
      const room = u.radius + 1.1;
      if (d >= room) continue;
      p.x += ((p.x - u.x) / d) * (room - d);
      p.z += ((p.z - u.z) / d) * (room - d);
      if (u.speed > 1) p.panic = Math.max(p.panic, 1.6);
    }
    // Weich nachziehen, damit niemand springt
    const jump = Math.hypot(p.x - before.x, p.z - before.z);
    const most = Math.max(p.speed, 2.4) * dt * 1.6;
    if (jump > most && jump < 6) [p.x, p.z] = [before.x + ((p.x - before.x) / jump) * most, before.z + ((p.z - before.z) / jump) * most];
  }

  /** Am Ende der Straße in eine andere abbiegen, die dort beginnt oder vorbeiführt, sonst umkehren. */
  private turnCorner(p: Walker): void {
    const options: { road: number; at: number }[] = [];
    this.roads.forEach((r, i) => {
      if (i === p.road) return;
      const at = (p.x - r.ax) * r.dx + (p.z - r.az) * r.dz;
      const aside = Math.abs((p.x - r.ax) * -r.dz + (p.z - r.az) * r.dx);
      if (at > -r.off - 2 && at < r.length + r.off + 2 && aside < r.off + 4) options.push({ road: i, at: clamp(at, 0, r.length) });
    });
    const next = options[Math.floor(Math.random() * options.length)];
    if (!next) {
      p.way = p.way > 0 ? -1 : 1;
      return;
    }
    const r = this.roads[next.road]!;
    p.side = (p.x - r.ax) * -r.dz + (p.z - r.az) * r.dx > 0 ? 1 : -1;
    p.road = next.road;
    p.at = next.at;
    p.way = next.at < 3 ? 1 : next.at > r.length - 3 ? -1 : Math.random() < 0.5 ? 1 : -1;
  }

  private show(p: Walker, dt: number): void {
    const still = p.speed < 0.3;
    moveSoldier(this.models[p.kind]!, p.pose, { x: p.x, z: p.z, heading: p.heading + (still && p.talk ? 1.4 * p.side : 0), turret: p.heading, speed: p.speed, engaged: false, doing: still && p.talk ? 'zeichen' : undefined }, dt);
    this.renderers[p.kind]!.draw(0, p.pose, heightAt(p.x, p.z) + CROWD.kerb, p.pose.heading);
  }
}
