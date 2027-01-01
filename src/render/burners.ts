/** Nachbrenner: heller Kern, außen orange, innen helle Ringe wie bei einem echten Überschallstrahl. */
import * as THREE from 'three';
import { JET } from '../data/animation';
import { InstanceBatch, pose } from './instances';

const nose = new THREE.Matrix4();

export class Burners {
  private readonly batch: InstanceBatch;
  private readonly clock = { value: 0 };

  constructor(scene: THREE.Scene) {
    // Spitze zeigt nach hinten (−z), die offene Seite sitzt an der Düse
    const cone = new THREE.CylinderGeometry(1, 0.12, 1, 14, 6, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);
    const material = new THREE.ShaderMaterial({
      uniforms: { clock: this.clock },
      vertexShader: `attribute vec2 iFlame; varying float vAlong; varying float vEdge; varying vec2 vFlame;
void main() {
  vAlong = -position.z; vFlame = iFlame;
  vec3 p = position; p.xy *= 1. + .16 * sin(vAlong * 21. - iFlame.y * 3.) * (1. - vAlong);
  vec4 v = modelViewMatrix * instanceMatrix * vec4(p, 1.);
  vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(position.xy, 0.));
  vEdge = abs(dot(n, normalize(v.xyz)));
  gl_Position = projectionMatrix * v;
}`,
      fragmentShader: `uniform float clock; varying float vAlong; varying float vEdge; varying vec2 vFlame;
void main() {
  float fade = pow(1. - vAlong, 1.5);
  float rings = pow(.5 + .5 * cos(vAlong * 25.), 5.) * smoothstep(1., .25, vAlong);
  float flicker = .88 + .12 * sin(clock * 71. + vFlame.y * 9. + vAlong * 17.);
  vec3 outer = mix(vec3(.45, .5, 1.), vec3(1., .42, .1), smoothstep(.0, .55, vAlong));
  vec3 c = outer * fade * pow(vEdge, 1.3) * .75 + vec3(1., .86, .62) * rings * pow(vEdge, 2.5) * .9;
  gl_FragColor = vec4(c * vFlame.x * flicker, 1.);
}`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.batch = new InstanceBatch(scene, cone, material, { renderOrder: 5, attributes: { iFlame: 2 } }, 16);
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

  /** `power`: 0 bis 1. Lage und Richtung wie der Jet, `seed` lässt jede Flamme anders flackern. */
  add(x: number, y: number, z: number, pitch: number, heading: number, power: number, scale: number, seed: number): void {
    if (power < 0.04) return;
    const thick = JET.burner.thick * scale * (0.75 + power * 0.25);
    this.batch.push(pose(x, y, z, thick, thick, JET.burner.length * scale * (0.25 + power * 0.75), pitch, heading, 0, nose), Math.min(1, power * 1.2), seed % 7);
  }
}
