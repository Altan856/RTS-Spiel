/** Schaum um Schiffe: ein Saum an der Wasserlinie mit Bugwelle, dahinter Kielwasser, das jeder Kurve folgt und langsam zerläuft. */
import * as THREE from 'three';
import { SEA_LEVEL } from '../data/map';
import { WAKE } from '../data/wakes';
import { withFog } from './fog';
import { seaHeight } from './sea';
import { InstanceBatch, pose } from './instances';

const NOISE = `
  float foamHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float foamNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(foamHash(i), foamHash(i + vec2(1., 0.)), f.x), mix(foamHash(i + vec2(0., 1.)), foamHash(i + 1.), f.x), f.y);
  }`;

interface Patch {
  x: number;
  z: number;
  /** Laufrichtung zur Seite, 0 für die Mitte. */
  dx: number;
  dz: number;
  heading: number;
  size: number;
  age: number;
  strength: number;
}

export class Wakes {
  private readonly time = { value: 0 };
  private readonly skirts: InstanceBatch;
  private readonly foam: InstanceBatch;
  private readonly patches: Patch[] = [];
  private readonly travelled = new WeakMap<object, { x: number; z: number; way: number }>();

  constructor(scene: THREE.Scene) {
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const options = { renderOrder: 1 };
    this.skirts = new InstanceBatch(scene, plane, this.material('saum', 'vec2', `
      // x quer, y längs, beide von -1 bis 1, umgerechnet auf den Rumpf
      vec2 h = vec2(vFoam.x * ${WAKE.skirt.width.toFixed(2)}, vFoam.y * ${WAKE.skirt.length.toFixed(2)});
      float bow = max(0., h.y);
      float half_ = .93 * (1. - pow(min(1., bow), 1.7)) * (1. - .14 * smoothstep(-.6, -1., h.y));
      float out_ = (abs(h.x) - half_) * vInfo.y;
      float past = max(0., abs(h.y) - 1.);
      float speed = vInfo.x;
      // Dunkler Schatten direkt am Rumpf, dann der helle Saum, vorn breiter und kräftiger
      float ragged = foamNoise(vWorldXZ * 2.2 + foamTime * .35) * .6 + foamNoise(vWorldXZ * 6. - foamTime * .5) * .4;
      float wide = mix(.34, .55 + 1.5 * smoothstep(-.2, .9, h.y) * (1.1 - h.y), speed);
      float line = smoothstep(wide, .0, out_ + (ragged - .5) * .5) * step(-.4, out_) * smoothstep(.1, .0, past);
      float foam = line * mix(.42, .95, speed) * smoothstep(.25, .6, ragged + speed * .3);
      float shade = smoothstep(1.5, .0, out_) * smoothstep(.16, .0, past) * .38;
      diffuseColor = vec4(mix(vec3(0., .012, .02), vec3(.88, .92, .93), foam), max(foam, shade));`), { ...options, attributes: { iInfo: 2 } }, 16);
    this.foam = new InstanceBatch(scene, plane, this.material('kielwasser', 'vec2', `
      float r = length(vFoam);
      float ragged = foamNoise(vWorldXZ * 1.7 + foamTime * .12) * .55 + foamNoise(vWorldXZ * 5.2) * .45;
      float old = vInfo.x;
      // Junger Schaum ist dicht, alter löst sich in Netze auf
      float a = smoothstep(1., .25, r) * smoothstep(old * .62, old * .62 + .25, ragged) * (1. - old) * vInfo.y;
      diffuseColor = vec4(.84, .9, .92, a * .8);`), { ...options, attributes: { iInfo: 2 } }, 256, WAKE.most);
  }

  private material(key: string, info: string, code: string): THREE.Material {
    const material = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    return withFog(material, undefined, {
      key,
      patch: (shader) => {
        shader.uniforms.foamTime = this.time;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nattribute ${info} iInfo;\nvarying ${info} vInfo;\nvarying vec2 vFoam;`)
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = iInfo;\nvFoam = position.xz * 2.;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\nuniform float foamTime;\nvarying ${info} vInfo;\nvarying vec2 vFoam;${NOISE}`)
          .replace('#include <map_fragment>', code);
      },
    });
  }

  clear(): void {
    this.patches.length = 0;
  }

  begin(dt: number): void {
    this.time.value += dt;
    this.skirts.begin();
    this.foam.begin();
  }

  /** Ein sichtbares Schiff in diesem Bild. */
  ship(key: object, x: number, z: number, heading: number, speed: number, width: number, length: number): void {
    const strength = Math.min(1, Math.max(0, speed) / WAKE.fullAt);
    this.skirts.push(pose(x, SEA_LEVEL + 0.05 + seaHeight(x, z), z, width * WAKE.skirt.width, 1, length * WAKE.skirt.length, 0, heading), strength, width / 2);
    const last = this.travelled.get(key);
    if (!last || Math.hypot(x - last.x, z - last.z) > 12) {
      this.travelled.set(key, { x, z, way: 0 });
      return;
    }
    last.way += Math.hypot(x - last.x, z - last.z);
    [last.x, last.z] = [x, z];
    if (last.way < WAKE.every) return;
    last.way %= WAKE.every;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const stern = length * 0.47;
    for (const side of [-1, 0, 1]) {
      // Die beiden Arme beginnen am Bug, die Mitte am Heck
      const back = side ? -length * 0.26 : stern;
      const across = side * width * 0.4;
      this.patches.push({
        x: x - sin * back + cos * across, z: z - cos * back - sin * across, dx: cos * side, dz: -sin * side, heading,
        size: side ? 0.7 + width * 0.12 : width * 0.62, age: 0, strength: strength * (side ? 0.8 : 1),
      });
    }
    if (this.patches.length > WAKE.most) this.patches.splice(0, this.patches.length - WAKE.most);
  }

  end(dt: number): void {
    for (const p of this.patches) {
      p.age += dt;
      const k = Math.min(1, p.age / WAKE.life);
      if (k >= 1) continue;
      const out = p.age * WAKE.spread * (1 - k * 0.35);
      const size = p.size * (1 + p.age * WAKE.grow);
      this.foam.push(pose(p.x + p.dx * out, SEA_LEVEL + 0.04 + seaHeight(p.x, p.z), p.z + p.dz * out, size * (p.dx || p.dz ? 1 : 1.25), 1, size * 1.5, 0, p.heading), k, p.strength);
    }
    while (this.patches[0] && this.patches[0].age > WAKE.life) this.patches.shift();
    this.skirts.end();
    this.foam.end();
  }
}
