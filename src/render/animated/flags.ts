/** Wehende Flaggen: das Tuch des Landes, darunter ein Wimpel in der Farbe des Spielers. */
import * as THREE from 'three';
import { GUST } from '../../data/animation';
import { COUNTRY_TYPES, type CountryType } from '../../data/countries';
import type { Team } from '../../sim/types';
import { flagCanvas } from '../flagArt';
import { type Deform, withFog } from '../fog';
import { InstanceBatch, pose } from '../instances';
import { TEAM_PAINT } from '../surface';

/** Windrichtung. */
const WIND = 0.35;
const time = { value: 0 };
/** Die drei letzten Druckwellen: Ort, Reichweite und Stärke, die abklingt. */
const gusts = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0));
let turn = 0;
export function gustAt(x: number, z: number, size: number): void {
  gusts[turn++ % 3]!.set(x, z, GUST.reach * Math.min(1.5, 0.5 + size * 0.5), Math.min(1, size));
}

/** Zwei Wellen laufen vom Mast nach außen, das Ende hängt etwas durch. */
const WAVE: Deform = {
  key: 'fahne', uniforms: { flagTime: time, flagGusts: { value: gusts } },
  code: `uniform float flagTime;
    uniform vec4 flagGusts[3];
    void deform(inout vec3 p, inout vec3 n) {
      float phase = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .4;
      float a = p.x * 3.3 - flagTime * 6.2 + phase + p.y * .7;
      float b = p.x * 6.1 - flagTime * 9.1 + phase * 1.7 - p.y * 1.3;
      float grow = smoothstep(0., 1.5, p.x);
      // Druckwelle einer Explosion: Das Tuch schlägt heftig, dann beruhigt es sich
      float gust = 0.;
      for (int i = 0; i < 3; i++) gust = max(gust, flagGusts[i].w * smoothstep(flagGusts[i].z, 0., distance(instanceMatrix[3].xz, flagGusts[i].xy)));
      b *= 1. + gust * .5;
      p.z += (sin(a) * .15 + sin(b) * (.045 + gust * .2)) * grow;
      p.y += gust * grow * .28;
      p.y -= p.x * p.x * .045 + sin(a * .5) * .03 * grow;
      p.x *= .97;
      float slope = (cos(a) * .15 * 3.3 + cos(b) * .045 * 6.1) * grow;
      n = normalize(vec3(-slope * n.z, 0., n.z));
    }`,
};

export class FlagRenderer {
  private readonly poles: InstanceBatch;
  private readonly cloths = {} as Record<CountryType, InstanceBatch>;
  private readonly pennants: InstanceBatch[];

  constructor(scene: THREE.Scene) {
    const shadows = { castShadow: true };
    const pole = glowless(new THREE.CylinderGeometry(0.045, 0.06, 2.6, 7).translate(0, 1.3, 0));
    this.poles = new InstanceBatch(scene, pole, withFog(new THREE.MeshStandardMaterial({ color: '#a9adad', roughness: 0.4, metalness: 0.7 })), shadows, 16);
    // Ursprung ist das obere Ende des Masts.
    const cloth = glowless(new THREE.PlaneGeometry(1.65, 1.1, 14, 5).translate(0.86, -0.62, 0));
    for (const country of COUNTRY_TYPES) {
      const map = new THREE.CanvasTexture(flagCanvas(country, 384));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const material = new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
      this.cloths[country] = new InstanceBatch(scene, cloth, withFog(material, WAVE), shadows, 16);
    }
    const strip = new THREE.PlaneGeometry(1.5, 0.3, 12, 1).translate(0.78, -1.5, 0);
    // Spitz zulaufend
    const p = strip.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, -1.5 + (p.getY(i) + 1.5) * (1 - 0.75 * (p.getX(i) / 1.55)));
    glowless(strip);
    this.pennants = TEAM_PAINT.map((paint) => {
      const material = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
      // Dasselbe Farbobjekt wie bei den Modellen, damit ein Wechsel sofort wirkt
      material.color = paint.value;
      return new InstanceBatch(scene, strip, withFog(material, WAVE), shadows, 16);
    });
  }

  private all(): InstanceBatch[] {
    return [this.poles, ...Object.values(this.cloths), ...this.pennants];
  }

  begin(dt: number): void {
    time.value += dt;
    for (const g of gusts) g.w = Math.max(0, g.w - dt / GUST.seconds);
    for (const b of this.all()) b.begin();
  }

  end(): void {
    for (const b of this.all()) b.end();
  }

  /** `y` ist das obere Ende des Masts. `wind`: Richtung, in die das Tuch weht. */
  draw(country: CountryType, team: Team, x: number, y: number, z: number, scale = 1, wind = WIND): void {
    const m = pose(x, y, z, scale, scale, scale, 0, wind);
    this.cloths[country].push(m);
    this.pennants[team]!.push(m);
  }

  /** Nur das Tuch, ohne Wimpel. */
  cloth(country: CountryType, x: number, y: number, z: number, scale: number, wind: number): void {
    this.cloths[country].push(pose(x, y, z, scale, scale, scale, 0, wind));
  }

  /** Dasselbe mit eigenem Mast, `y` ist der Fuß. */
  drawWithPole(country: CountryType, team: Team, x: number, y: number, z: number): void {
    this.poles.push(pose(x, y, z, 1, 1, 1));
    this.draw(country, team, x, y + 2.6, z);
  }
}

/** Das gemeinsame Material erwartet einen Wert für leuchtende Flächen. */
function glowless(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
  return g;
}
