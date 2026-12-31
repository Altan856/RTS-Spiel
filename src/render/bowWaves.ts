/** Bugwelle: Zwei Wasserwände, die der Bug zur Seite drückt. Je schneller das Schiff, desto höher und länger. */
import * as THREE from 'three';
import { BOW } from '../data/wakes';
import { SEA_LEVEL } from '../data/map';
import { InstanceBatch, pose } from './instances';

const at = new THREE.Matrix4();

/** Gitter mit Lage entlang der Welle (0 = Bug) und quer dazu (0 = am Rumpf). Die Form entsteht im Shader. */
function sheet(): THREE.BufferGeometry {
  const [along, across] = [18, 7];
  const points: number[] = [];
  const index: number[] = [];
  for (const side of [-1, 1]) {
    const from = points.length / 3;
    for (let i = 0; i <= along; i++) for (let k = 0; k <= across; k++) points.push(side, i / along, k / across);
    for (let i = 0; i < along; i++) for (let k = 0; k < across; k++) {
      const a = from + i * (across + 1) + k;
      const b = a + across + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  return g;
}

export class BowWaves {
  private readonly batch: InstanceBatch;
  private readonly clock = { value: 0 };
  private readonly light = { value: new THREE.Color('#ffffff') };

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      uniforms: { clock: this.clock, light: this.light },
      vertexShader: `attribute vec2 iWave; uniform float clock; varying vec2 vAt; varying float vPower; varying float vHigh;
void main() {
  float side = position.x, u = position.y, v = position.z;
  float swell = smoothstep(0., .1, u) * pow(1. - u, 1.25);
  float ripple = .85 + .15 * sin(u * 19. - clock * 7. + iWave.y);
  float high = swell * ripple * sin(3.1416 * clamp(v * .86 + .1, 0., 1.)) * iWave.x;
  vec3 p = vec3(side * (.42 * smoothstep(0., .4, u) + u * .5 + v * (.16 + u * .55)), high, -u);
  vAt = vec2(u, v); vPower = iWave.x; vHigh = high;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
}`,
      fragmentShader: `uniform float clock; uniform vec3 light; varying vec2 vAt; varying float vPower; varying float vHigh;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  float n = noise(vec2(vAt.x * 16. - clock * 4.5, vAt.y * 7.)) * .6 + noise(vec2(vAt.x * 38. - clock * 8., vAt.y * 17.)) * .4;
  float crest = smoothstep(.1, .55, vHigh + (n - .5) * .5);
  float fade = pow(1. - vAt.x, 1.1) * smoothstep(1., .62, vAt.y) * smoothstep(0., .06, vAt.x);
  vec3 c = mix(vec3(.2, .42, .47), vec3(.93, .98, 1.), clamp(crest + n * .35, 0., 1.)) * light;
  gl_FragColor = vec4(c, clamp(fade * (.35 + n * .85) * (.4 + crest * .8), 0., .94) * min(1., vPower * 1.6));
}`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.batch = new InstanceBatch(scene, sheet(), material, { renderOrder: 3, attributes: { iWave: 2 } }, 16);
  }

  /** Nachts leuchtet kein Schaum. */
  setLight(ambient: number): void {
    this.light.value.setScalar(Math.min(1, ambient));
  }

  begin(): void {
    this.batch.begin();
  }

  end(): void {
    this.batch.end();
  }

  tick(time: number): void {
    this.clock.value = time;
  }

  add(x: number, z: number, heading: number, speed: number, width: number, length: number, seed: number): void {
    const power = Math.min(1, Math.max(0, (speed - BOW.from) / (BOW.full - BOW.from)));
    if (power < 0.05) return;
    const reach = length * (BOW.length.base + BOW.length.grow * power);
    const front = length * BOW.stem;
    const high = Math.min(BOW.height.most, BOW.height.base + length * BOW.height.each) * (0.45 + 0.55 * power);
    this.batch.push(pose(x + Math.sin(heading) * front, SEA_LEVEL + 0.05, z + Math.cos(heading) * front, width * BOW.width, high, reach, 0, heading, 0, at), power, seed % 6.28);
  }
}
