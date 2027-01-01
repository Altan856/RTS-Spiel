/** Kondensierende Luft über den Flügeln eines Jets in engen Kurven: ein weißer Schleier, der mitfliegt und sofort wieder vergeht. */
import * as THREE from 'three';
import { VAPOUR } from '../data/animation';
import { InstanceBatch, pose } from './instances';

const base = new THREE.Matrix4();

export class Vapour {
  readonly batch: InstanceBatch;
  private readonly material: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { daylight: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `
        attribute vec3 iAir;
        varying vec2 vAcross;
        varying vec3 vAir;
        void main() {
          vAcross = vec2(position.x * 2., position.z + .5);
          vAir = iAir;
          // Über der Flügelmitte wölbt sich der Schleier nach oben
          vec3 p = position;
          p.y += (1. - abs(vAcross.x)) * .35 * sin(clamp(vAcross.y, 0., 1.) * 3.14159);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        uniform vec3 daylight;
        varying vec2 vAcross;
        varying vec3 vAir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
        }
        void main() {
          float out_ = abs(vAcross.x);
          // Vorderkante läuft nach hinten, dahinter reißt der Schleier in Fahnen ab
          float along = 1. - out_ * .52 - vAcross.y;
          float n = noise(vec2(vAcross.x * 9. + vAir.y, vAcross.y * 3.2 + vAir.z * 7.)) * .6 + noise(vec2(vAcross.x * 22., vAcross.y * 6. + vAir.z * 13.)) * .4;
          float sheet = smoothstep(.0, .07, along) * smoothstep(.62, .06, along + (n - .5) * .42);
          sheet *= smoothstep(1., .82, out_) * smoothstep(.05, .2, out_);
          float a = sheet * (.45 + n * .75) * vAir.x * ${VAPOUR.alpha.toFixed(2)};
          if (a < .01) discard;
          gl_FragColor = vec4(daylight * 1.15, min(1., a));
        }`,
    });
    this.batch = new InstanceBatch(scene, new THREE.PlaneGeometry(1, 1, 8, 4).rotateX(-Math.PI / 2), this.material, { attributes: { iAir: 3 }, renderOrder: 5 }, 8);
  }

  setDaylight(color: THREE.Color): void {
    this.material.uniforms.daylight!.value.copy(color);
  }

  /** `strength` 0 bis 1, `seed` unterscheidet die Maschinen. */
  add(x: number, y: number, z: number, pitch: number, heading: number, roll: number, scale: number, strength: number, time: number, seed: number): void {
    pose(x, y, z, 1, 1, 1, pitch, heading, roll, base);
    this.batch.push(shape.makeTranslation(0, VAPOUR.above * scale, VAPOUR.back * scale).scale(size.set(VAPOUR.width * scale, scale, VAPOUR.depth * scale)).premultiply(base), strength, seed % 17, time % 100);
  }
}
const shape = new THREE.Matrix4();
const size = new THREE.Vector3();
