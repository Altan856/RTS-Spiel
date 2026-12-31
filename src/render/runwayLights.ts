/** Befeuerung von Landebahnen und Flugdecks: Randlichter, Schwelle, Rollwege, Gleitwegfeuer und ein laufendes Licht für landende und startende Jets. */
import * as THREE from 'three';
import { AIRFIELD } from '../data/airfield';
import { DAYTIMES, type Daytime, RUNWAY_LIGHTS as L } from '../data/light';
import { DECK } from '../data/ships';
import { SEA_LEVEL } from '../data/map';
import { onShip } from '../sim/carrier';
import { runwayDirection } from '../sim/jets';
import type { Building, Unit, World } from '../sim/types';
import { isSeen } from '../sim/world';
import { InstanceBatch, pose } from './instances';
import { onSite, scaleOf } from './site';

type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const WHITE = rgb(L.colors.edge);
const GREEN = rgb(L.colors.start);
const RED = rgb(L.colors.end);
const BLUE = rgb(L.colors.taxi);
const RUN = rgb(L.colors.run);

/** Was auf den Bahnen gerade los ist. */
interface Traffic { landing: boolean; starting: boolean }

export class RunwayLights {
  private readonly glows: InstanceBatch;
  private power = 1;
  private time = 0;

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      vertexShader: 'attribute vec4 iTint;\nvarying vec2 vUv; varying vec4 vTint;\nvoid main() { vUv = uv * 2. - 1.; vTint = iTint; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      // Heller Kern mit weichem Hof
      fragmentShader: 'varying vec2 vUv; varying vec4 vTint;\nvoid main() { float r = length(vUv); if (r > 1.) discard; float halo = pow(1. - r, 2.2); float core = smoothstep(.3, .1, r); gl_FragColor = vec4((vTint.rgb * halo * .9 + mix(vTint.rgb, vec3(1.), .55) * core * 1.5) * vTint.a, 1.); }',
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    });
    this.glows = new InstanceBatch(scene, new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material, { renderOrder: 4, attributes: { iTint: 4 } }, 128);
  }

  setDaytime(t: Daytime): void {
    this.power = L.day + (L.night - L.day) * Math.min(1, DAYTIMES[t].lamps * 1.6);
  }

  draw(w: World, dt: number, alpha: number, inView: (x: number, z: number) => boolean): void {
    this.time += dt;
    this.glows.begin();
    const traffic = new Map<number, Traffic>();
    for (const u of w.units) {
      const f = u.flight;
      if (!f || u.dead || !f.base) continue;
      const t = traffic.get(f.base) ?? { landing: false, starting: false };
      if (f.phase === 'home' || f.phase === 'final' || f.phase === 'rollout') t.landing = true;
      if (f.phase === 'roll' || f.phase === 'out') t.starting = true;
      traffic.set(f.base, t);
    }
    for (const b of w.buildings) if (b.type === 'flugfeld' && b.done && !b.dead && b.stun <= 0 && inView(b.x, b.z) && isSeen(w, b)) this.airfield(b, traffic.get(b.id));
    for (const u of w.units) if (u.def.squadron && !u.dead && u.stun <= 0 && inView(u.x, u.z) && isSeen(w, u)) this.deck(u, alpha, traffic.get(u.id));
    this.glows.end();
  }

  private light(x: number, y: number, z: number, [r, g, b]: Rgb, size: number, strength = 1): void {
    const p = this.power;
    this.glows.push(pose(x, y, z, size, 1, size), r, g, b, strength * p);
  }

  /** Lauflicht: Ein heller Punkt wandert die Bahn entlang, dahinter klingt es ab. `k`: Stelle auf der Bahn, 0 bis 1. */
  private pulse(k: number, count: number): number {
    const head = (this.time * L.run.speed) % 1.35;
    const behind = head - k;
    return behind < 0 || behind * count > L.run.tail ? 0 : 1 - (behind * count) / L.run.tail;
  }

  private airfield(b: Building, t?: Traffic): void {
    const y = b.y + L.lift;
    const k = scaleOf(b);
    const dir = runwayDirection(b);
    const put = (x: number, z: number, color: Rgb, size: number, strength = 1): void => {
      const [wx, wz] = onSite(b, x, z);
      this.light(wx, y, wz, color, size * k, strength);
    };
    const { half, every, wide } = L.field;
    const rows = Math.floor((half * 2) / every);
    for (const rx of AIRFIELD.runways) {
      for (let i = 0; i <= rows; i++) {
        const z = -half + i * every;
        for (const s of [-1, 1]) put(rx + s * wide, z, WHITE, L.size.edge);
      }
      // Grün an der Schwelle, rot am Bahnende, von der Anflugseite aus gesehen
      for (let i = -2; i <= 2; i++) {
        put(rx + i * 0.52, -dir * (half + 0.35), GREEN, L.size.edge * 1.1);
        put(rx + i * 0.52, dir * (half + 0.35), RED, L.size.edge * 1.1);
      }
      if (!t || (!t.landing && !t.starting)) continue;
      for (let i = 0; i <= L.run.count; i++) {
        const glow = this.pulse(i / L.run.count, L.run.count);
        if (glow) put(rx, dir * (-half + (i / L.run.count) * half * 2), t.landing ? RUN : GREEN, L.size.run, glow);
      }
    }
    // Gleitwegfeuer neben der äußeren Bahn: zwei weiße, zwei rote
    const outer = Math.min(...AIRFIELD.runways) - wide - 0.45;
    for (let i = 0; i < 4; i++) put(outer, -dir * (half - 2.6) + dir * i * 0.55, i < 2 ? WHITE : RED, L.size.edge * 1.25);
    // Blaue Rollwege in der Mitte und vor den Stellplätzen
    for (let x = L.field.taxi.from; x <= L.field.taxi.to; x += L.field.taxi.every) for (const s of [-1, 1]) put(x, s * L.field.taxi.wide, BLUE, L.size.taxi);
  }

  private deck(u: Unit, alpha: number, t?: Traffic): void {
    const y = SEA_LEVEL + DECK.height - 0.9 + L.lift;
    const ship = { ...u, x: u.prevX + (u.x - u.prevX) * alpha, z: u.prevZ + (u.z - u.prevZ) * alpha };
    const put = (x: number, z: number, color: Rgb, size: number, strength = 1): void => {
      const [wx, wz] = onShip(ship, x, z);
      this.light(wx, y, wz, color, size, strength);
    };
    DECK.strips.forEach(({ from, to }, n) => {
      const [x, z0, z1] = [from[0]!, from[1]!, to[1]!];
      const rows = Math.floor((z1 - z0) / L.deck.every);
      for (let i = 0; i <= rows; i++) {
        const z = z0 + ((z1 - z0) * i) / rows;
        // Die Lichterreihe zwischen beiden Bahnen gibt es nur einmal
        put(x - L.deck.wide, z, WHITE, L.size.deck);
        if (!n) put(x + L.deck.wide, z, WHITE, L.size.deck);
      }
      for (const s of [-0.66, 0, 0.66]) {
        put(x + s * L.deck.wide, z0 - 0.5, GREEN, L.size.deck);
        put(x + s * L.deck.wide, z1 + 0.4, RED, L.size.deck);
      }
      if (t?.landing) for (let i = 0; i <= L.run.count; i++) {
        const glow = this.pulse(i / L.run.count, L.run.count);
        if (glow) put(x, z0 + ((z1 - z0) * i) / L.run.count, RUN, L.size.run, glow);
      }
    });
    if (t?.starting) for (const s of DECK.starts) for (let i = 0; i <= L.run.count; i++) {
      const glow = this.pulse(i / L.run.count, L.run.count);
      const way = (i / L.run.count) * L.deck.start;
      if (glow) put(s.x + Math.sin(s.angle) * way, s.z + Math.cos(s.angle) * way, GREEN, L.size.run, glow);
    }
  }
}
