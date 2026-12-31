/** Signale im Schiffsverband: Das Führungsschiff setzt Flaggen und blinkt, die anderen antworten mit der Lampe. */
import * as THREE from 'three';
import { SIGNALS as S } from '../data/animation';
import { InstanceBatch, pose } from './instances';

const at = new THREE.Matrix4();
const paint = new THREE.Color();

export class Signals {
  private readonly flags: InstanceBatch;
  private readonly clock = { value: 0 };
  /** Wann jedes Schiff zuletzt ein neues Signal bekam und welchen Befehl es da hatte. */
  private readonly since = new Map<number, { order: string; time: number }>();

  constructor(scene: THREE.Scene) {
    const cloth = new THREE.PlaneGeometry(1, 0.7, 8, 1).translate(0.5, 0, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { clock: this.clock },
      vertexShader: `attribute vec4 iCloth; uniform float clock; varying vec2 vUv; varying vec3 vColor; varying float vFold;
void main() {
  vUv = uv; vColor = iCloth.rgb;
  vec3 p = position; float w = sin(uv.x * 7. - clock * 9. + iCloth.a) * uv.x;
  p.z += w * .16; vFold = w;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
}`,
      // Einfache Muster: Rand, Kreuz oder Streifen, keine echten Signalflaggen nötig
      fragmentShader: `varying vec2 vUv; varying vec3 vColor; varying float vFold;
void main() { vec2 c = abs(vUv - .5); float inner = step(c.x, .22) * step(c.y, .22); vec3 col = mix(vColor, vec3(.95), inner); gl_FragColor = vec4(col * (.82 + vFold * .22), 1.); }`,
      side: THREE.DoubleSide,
    });
    this.flags = new InstanceBatch(scene, cloth, material, { attributes: { iCloth: 4 } }, 16);
  }

  begin(): void {
    this.flags.begin();
  }

  end(): void {
    this.flags.end();
  }

  tick(time: number): void {
    this.clock.value = time;
  }

  /**
   * `lamp` wird mit der Helligkeit gerufen, wenn die Signallampe gerade leuchtet. `height`: Masthöhe über Wasser.
   * Bei jedem neuen Befehl steigen am Führungsschiff Flaggen auf, nach einer Weile werden sie wieder eingeholt.
   */
  ship(id: number, order: string, leads: boolean, x: number, y: number, z: number, height: number, heading: number, time: number, lamp: () => void): void {
    let s = this.since.get(id);
    if (!s || s.order !== order) this.since.set(id, (s = { order, time: s ? time : time - S.shown }));
    const t = time - s.time;
    if (t > S.shown) return;
    if (leads) {
      const up = Math.min(1, t / S.hoist, (S.shown - t) / S.hoist);
      S.colors.forEach((c, i) => {
        paint.set(c);
        this.flags.push(pose(x, y + height * (0.35 + 0.6 * up) - i * S.gap, z, S.size, S.size, S.size, 0, heading + Math.PI / 2 + 0.35, 0, at), paint.r, paint.g, paint.b, i * 1.7 + id);
      });
    }
    // Erst fragt das Führungsschiff, dann antworten die anderen
    const from = leads ? S.lamp.from : S.lamp.answer + (id % 3) * 0.6;
    const beat = (t - from) / S.lamp.beat;
    if (beat >= 0 && beat < S.lamp.code.length && S.lamp.code[Math.floor(beat)] === '1') lamp();
  }

  clear(): void {
    this.since.clear();
  }
}
