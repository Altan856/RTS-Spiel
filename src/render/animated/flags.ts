/** Fahnen auf besetzten Zivilgebäuden, wehen im Wind. */
import * as THREE from 'three';
import type { Team } from '../../sim/types';
import { withFog } from '../fog';
import { InstanceBatch, pose } from '../instances';

const COLORS = ['#2f7fd0', '#c03222'] as const;

export class FlagRenderer {
  private readonly time = { value: 0 };
  private readonly poles: InstanceBatch;
  private readonly cloths: [InstanceBatch, InstanceBatch];

  constructor(scene: THREE.Scene) {
    const shadows = { castShadow: true };
    const pole = new THREE.CylinderGeometry(0.045, 0.06, 2.6, 7).translate(0, 1.3, 0);
    glowless(pole);
    this.poles = new InstanceBatch(scene, pole, withFog(new THREE.MeshStandardMaterial({ color: '#8b8d88', roughness: 0.45, metalness: 0.7 })), shadows, 16);
    const cloth = new THREE.PlaneGeometry(1.7, 1, 12, 4).translate(0.88, 2.05, 0);
    glowless(cloth);
    this.cloths = COLORS.map((color) => {
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide });
      return new InstanceBatch(scene, cloth, withFog(material, {
        key: 'fahne', uniforms: { flagTime: this.time },
        code: `uniform float flagTime;
          void deform(inout vec3 p, inout vec3 n) {
            float w = p.x * 3.4 - flagTime * 6.;
            float a = .13 * p.x;
            p.z += sin(w) * a;
            p.y -= p.x * .07;
            n = normalize(vec3(-cos(w) * a * 3.4, 0., 1.));
          }`,
      }), shadows, 16);
    }) as [InstanceBatch, InstanceBatch];
  }

  begin(dt: number): void {
    this.time.value += dt;
    this.poles.begin();
    for (const c of this.cloths) c.begin();
  }

  end(): void {
    this.poles.end();
    for (const c of this.cloths) c.end();
  }

  draw(team: Team, x: number, y: number, z: number): void {
    const m = pose(x, y, z, 1, 1, 1, 0, 0.35);
    this.poles.push(m);
    this.cloths[team].push(m);
  }
}

/** Das gemeinsame Material erwartet einen Wert für leuchtende Flächen. */
function glowless(g: THREE.BufferGeometry): void {
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
}
