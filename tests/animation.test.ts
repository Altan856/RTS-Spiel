import { describe, expect, it } from 'vitest';
import { BUILDINGS, type BuildingType } from '../src/data/buildings';
import { CRANE, SITES } from '../src/data/construction';
import { VEHICLE_MOTION } from '../src/data/animation';
import { craneAt } from '../src/render/animated/crane';
import { fireVehicle, moveVehicle, newVehiclePose, recoilOf } from '../src/render/animated/vehicles';
import { execute } from '../src/sim/commands';
import { createWorld, spawnUnit } from '../src/sim/world';
import { step } from '../src/sim/step';
import { CLIPS, RUN_STRIDE } from '../tools/models/soldierClips';
import { solve } from '../tools/models/skeleton';

describe('Kran', () => {
  const sites = Object.entries(SITES);

  it.each(sites)('%s: setzt jedes Teil genau an seinem Platz ab', (_, site) => {
    for (const lift of site.lifts) {
      const s = craneAt(lift.lands - 1e-6, site)!;
      expect(s.load).toBe(lift.load);
      expect(site.crane.x + Math.sin(s.angle) * s.reach).toBeCloseTo(lift.x, 2);
      expect(site.crane.z + Math.cos(s.angle) * s.reach).toBeCloseTo(lift.z, 2);
      expect(s.hookY - s.sling).toBeCloseTo(lift.y, 2);
    }
  });

  it.each(sites)('%s: bewegt sich ohne Sprünge und bleibt unter dem Ausleger', (type, site) => {
    // Höchstes Tempo in Einheiten und Bogenmaß pro Sekunde
    const seconds = 0.0005 * BUILDINGS[type as BuildingType].buildTime;
    let last = craneAt(CRANE.rises[1], site)!;
    for (let p = CRANE.rises[1]; p < CRANE.leaves[0]; p += 0.0005) {
      const now = craneAt(p, site)!;
      expect(Math.abs(now.hookY - last.hookY) / seconds).toBeLessThan(13);
      expect(Math.abs(Math.sin(now.angle - last.angle)) / seconds).toBeLessThan(6);
      expect(now.hookY).toBeLessThan(site.crane.height);
      last = now;
    }
  });
});

describe('Panzer', () => {
  const drive = (p: ReturnType<typeof newVehiclePose>, speed: number, seconds: number, dt = 1 / 60): void => {
    for (let t = 0; t < seconds; t += dt) moveVehicle(p, p.x + speed * dt, p.z, p.heading, p.turret, dt);
  };

  it('hebt beim Anfahren die Nase und beruhigt sich wieder', () => {
    const p = newVehiclePose('bulle', 30, 34, Math.PI / 2, Math.PI / 2);
    drive(p, 6, 0.15);
    expect(p.pitch).toBeLessThan(-0.01);
    drive(p, 6, 3);
    expect(Math.abs(p.pitch)).toBeLessThan(0.003);
  });

  it('dreht die Ketten beim Wenden gegenläufig und beim Fahren gleich', () => {
    const p = newVehiclePose('bulle', 30, 34, 0, 0);
    for (let i = 0; i < 60; i++) moveVehicle(p, 30, 34, i * 0.02, 0, 1 / 60);
    expect(p.left * p.right).toBeLessThan(0);
    const q = newVehiclePose('bulle', 30, 34, Math.PI / 2, 0);
    drive(q, 6, 1);
    expect(q.left).toBeCloseTo(q.right, 5);
    expect(q.left).toBeCloseTo(6, 0);
  });

  it('fährt das Rohr nach dem Schuss zurück und wieder vor', () => {
    const p = newVehiclePose('bulle', 30, 34, 0, 0);
    fireVehicle(p);
    drive(p, 0, VEHICLE_MOTION.bulle.recoilBack);
    expect(recoilOf(p)).toBeGreaterThan(VEHICLE_MOTION.bulle.recoil * 0.8);
    drive(p, 0, 1);
    expect(recoilOf(p)).toBe(0);
  });

  it('bleibt auch bei ruckelnder Bildrate stabil', () => {
    const p = newVehiclePose('bulle', 30, 34, 0, 0);
    for (let i = 0; i < 200; i++) {
      if (i % 9 === 0) fireVehicle(p);
      moveVehicle(p, p.x, p.z + (i % 7 < 3 ? 0.6 : 0), i * 0.1, 0, 0.1);
      expect(Math.abs(p.pitch) + Math.abs(p.roll)).toBeLessThanOrEqual(2 * VEHICLE_MOTION.bulle.maxTilt);
    }
  });

  it('dreht den schweren Turm mit Anlauf und schießt erst, wenn er zielt', () => {
    const w = createWorld(0, 3);
    w.sandbox = w.revealAll = true;
    const tank = spawnUnit(w, 'bulle', 0, 52, 200, { heading: Math.PI });
    const enemy = spawnUnit(w, 'sammler', 1, 52, 210, { stun: 1e9 });
    execute(w, 0, { type: 'attack', units: [tank.id], target: enemy.id });
    step(w);
    step(w);
    const early = Math.abs(tank.turretSpeed);
    for (let i = 0; i < 12; i++) step(w);
    expect(Math.abs(tank.turretSpeed)).toBeGreaterThan(early);
    expect(enemy.hp).toBe(enemy.maxHp);
    let overshoot = 0;
    for (let i = 0; i < 90; i++) {
      step(w);
      const off = Math.atan2(enemy.x - tank.x, enemy.z - tank.z) - tank.turret;
      if (i > 60) overshoot = Math.max(overshoot, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))));
    }
    expect(overshoot).toBeLessThan(0.08);
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
  });
});

describe('Soldat', () => {
  it('hat Schleifen ohne Sprung am Ende', () => {
    for (const clip of CLIPS.filter((c) => c.loop)) {
      const [a, b] = [solve(clip.pose(0)), solve(clip.pose(clip.duration))];
      a.world.forEach((m, i) => {
        m.elements.forEach((x, k) => expect(x, `${clip.name} Knochen ${i}`).toBeCloseTo(b.world[i]!.elements[k]!, 2));
      });
    }
  });

  it('rutscht beim Laufen nicht mit dem Standfuß', () => {
    const run = CLIPS.find((c) => c.name === 'laufen')!;
    // Solange der Fuß flach aufsteht, muss er genau so schnell nach hinten wandern, wie der Körper vorrückt.
    for (const t of [0.02, 0.06, 0.1]) {
      const speed = (run.pose(t + 0.01).footL[2] - run.pose(t).footL[2]) / 0.01;
      expect(speed).toBeCloseTo(-RUN_STRIDE / run.duration, 1);
    }
  });
});
