/** Flugbahn der Fehlschüsse einer Flugabwehr. Kennt nur Orte und Zeiten, gezeichnet wird in `effects.ts`. */
import { FLAK } from '../data/flak';

interface Point {
  x: number;
  y: number;
  z: number;
}

export interface Stray extends Point {
  /** Flugrichtung als Einheitsvektor und Tempo. */
  dx: number;
  dy: number;
  dz: number;
  speed: number;
  /** Das Flugzeug, an dem sie vorbeifliegt, und um wie viel. */
  target: Point;
  ox: number;
  oy: number;
  oz: number;
  /** Wartet noch im Rohr. */
  delay: number;
  age: number;
  nearest: number;
}

const between = ([a, b]: readonly [number, number], k: number): number => a + (b - a) * k;

export class Flak {
  readonly flying: Stray[] = [];
  /** Anteil der Fehlschüsse nach Grafikstufe. */
  share = 1;

  constructor(private readonly random: () => number = Math.random) {}

  /** `count`: Fehlschüsse zu einer echten Rakete, die gerade von hier startet. */
  launch(from: Point, yaw: number, target: Point, count: number): void {
    const r = this.random;
    let delay = 0;
    for (let i = 0; i < Math.round(count * this.share) && this.flying.length < FLAK.most; i++) {
      delay += between(FLAK.delay, r());
      const away = between(FLAK.miss, r());
      const [around, up] = [r() * Math.PI * 2, (r() - 0.35) * 1.5];
      // Beim Start fächern sie auseinander
      const [side, climb] = [yaw + (r() - 0.5) * 1.1, 0.5 + r() * 0.6];
      this.flying.push({
        x: from.x + (r() - 0.5) * 0.9, y: from.y, z: from.z + (r() - 0.5) * 0.9, dx: Math.sin(side) * Math.cos(climb), dy: Math.sin(climb), dz: Math.cos(side) * Math.cos(climb), speed: FLAK.speed[0],
        target, ox: Math.cos(around) * Math.cos(up) * away, oy: Math.sin(up) * away, oz: Math.sin(around) * Math.cos(up) * away, delay, age: 0, nearest: Infinity,
      });
    }
  }

  /** Fliegt alle ein Stück weiter. `burst` wird dort gerufen, wo eine zerplatzt, `start` beim Verlassen des Rohrs. */
  step(dt: number, burst: (s: Stray) => void, start: (s: Stray) => void): void {
    for (let i = this.flying.length; i--; ) {
      const s = this.flying[i]!;
      if (s.delay > 0) {
        s.delay -= dt;
        if (s.delay <= 0) start(s);
        continue;
      }
      s.age += dt;
      s.speed = Math.min(FLAK.speed[1], s.speed + FLAK.push * dt);
      const [ax, ay, az] = [s.target.x + s.ox - s.x, Math.max(3, s.target.y + s.oy) - s.y, s.target.z + s.oz - s.z];
      const away = Math.hypot(ax, ay, az);
      // Vorbei am Zielpunkt, angekommen oder zu lange unterwegs: Zünder
      if (away < 1.4 + s.speed * dt || (away > s.nearest + 0.3 && s.nearest < 9) || s.age > FLAK.longest) {
        this.flying.splice(i, 1);
        burst(s);
        continue;
      }
      s.nearest = Math.min(s.nearest, away);
      // Richtung nur so schnell ändern, wie die Rakete Kurven fliegen kann. Je näher, desto enger
      const k = Math.min(1, dt * FLAK.turn * (1 + 8 / Math.max(4, away)));
      const [nx, ny, nz] = [s.dx + (ax / away - s.dx) * k, s.dy + (ay / away - s.dy) * k, s.dz + (az / away - s.dz) * k];
      const l = Math.hypot(nx, ny, nz) || 1;
      [s.dx, s.dy, s.dz] = [nx / l, ny / l, nz / l];
      s.x += s.dx * s.speed * dt;
      s.y += s.dy * s.speed * dt;
      s.z += s.dz * s.speed * dt;
    }
  }
}
