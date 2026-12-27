/** Durchgehende Strahlen für Laser und Railgun: heller Kern mit weichem, farbigem Schein. */
import * as THREE from 'three';
import { InstanceBatch, pose } from './instances';

const LOOKS = {
  laser: { color: '#10e860', core: 0.035, halo: 0.24, life: 0.12 },
  railgun: { color: '#2f9dff', core: 0.05, halo: 0.24, life: 0.28 },
} as const;
export type BeamKind = keyof typeof LOOKS;

interface Beam { x: number; y: number; z: number; tx: number; ty: number; tz: number; life: number }

/** Zylinder, der zur Mitte hin heller wird, damit die Ränder weich auslaufen. */
function glowMaterial(color: string, power: number, strength: number, add: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, power: { value: power }, strength: { value: strength } },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vView;
      void main() {
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        // Länge und Dicke sind verschieden gestreckt, die Normale zeigt immer quer zum Strahl
        mat3 m = mat3(instanceMatrix);
        vNormalView = normalize(mat3(modelViewMatrix) * (m[0] / dot(m[0], m[0]) * normal.x + m[1] / dot(m[1], m[1]) * normal.y));
        vView = normalize(-p.xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float power;
      uniform float strength;
      varying vec3 vNormalView;
      varying vec3 vView;
      void main() {
        float a = pow(abs(dot(normalize(vNormalView), normalize(vView))), power) * strength;
        gl_FragColor = vec4(color, min(a, 1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

export class Beams {
  private readonly beams: Record<BeamKind, Beam[]> = { laser: [], railgun: [] };
  private readonly halo: Record<BeamKind, InstanceBatch>;
  private readonly core: InstanceBatch;

  constructor(scene: THREE.Scene) {
    const rod = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).rotateX(Math.PI / 2);
    const batch = (material: THREE.Material): InstanceBatch => new InstanceBatch(scene, rod, material, { renderOrder: 6 }, 8);
    this.halo = { laser: batch(glowMaterial(LOOKS.laser.color, 1.8, 0.7, false)), railgun: batch(glowMaterial(LOOKS.railgun.color, 1.8, 0.75, false)) };
    this.core = batch(glowMaterial('#ffffff', 0.6, 1.4, true));
  }

  add(kind: BeamKind, x: number, y: number, z: number, tx: number, ty: number, tz: number): void {
    if (this.beams[kind].length < 60) this.beams[kind].push({ x, y, z, tx, ty, tz, life: LOOKS[kind].life });
  }

  clear(): void {
    this.beams.laser.length = this.beams.railgun.length = 0;
  }

  update(dt: number): void {
    this.core.begin();
    for (const kind of ['laser', 'railgun'] as const) {
      const look = LOOKS[kind];
      this.halo[kind].begin();
      this.beams[kind] = this.beams[kind].filter((b) => (b.life -= dt) > 0);
      for (const b of this.beams[kind]) {
        const [dx, dy, dz] = [b.tx - b.x, b.ty - b.y, b.tz - b.z];
        const length = Math.hypot(dx, dy, dz) || 1;
        const fade = kind === 'laser' ? 0.85 + Math.sin(b.life * 260) * 0.15 : b.life / look.life;
        for (const [target, r] of [[this.halo[kind], look.halo], [this.core, look.core]] as const) {
          target.push(pose(b.x + dx / 2, b.y + dy / 2, b.z + dz / 2, r * fade, r * fade, length, -Math.asin(dy / length), Math.atan2(dx, dz)));
        }
      }
      this.halo[kind].end();
    }
    this.core.end();
  }
}
