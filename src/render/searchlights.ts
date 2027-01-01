/** Suchscheinwerfer: Bei Fliegeralarm tasten abends und nachts Lichtkegel den Himmel ab und folgen den Flugzeugen, die sie finden. */
import * as THREE from 'three';
import { SEARCHLIGHTS as S } from '../data/light';
import type { Building, Unit, World } from '../sim/types';
import { allied, isSeen } from '../sim/world';
import { InstanceBatch } from './instances';

const UP = new THREE.Vector3(0, 1, 0);
const matrix = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const at = new THREE.Vector3();
const size = new THREE.Vector3();

export class Searchlights {
  private readonly cones: InstanceBatch;
  /** Wohin jeder Scheinwerfer gerade zeigt. */
  private readonly aims = new WeakMap<Building, THREE.Vector3>();
  private time = 0;

  constructor(scene: THREE.Scene) {
    // Spitze am Boden, nach oben offen
    const cone = new THREE.CylinderGeometry(1, 0.06, 1, 20, 1, true).translate(0, 0.5, 0);
    const material = new THREE.ShaderMaterial({
      vertexShader: 'varying float vUp; varying float vEdge;\nvoid main() { vUp = position.y; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(position.x, 0., position.z)); vEdge = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying float vUp; varying float vEdge;\nvoid main() { float fade = pow(1. - vUp, 1.4); gl_FragColor = vec4(vec3(${new THREE.Color(S.color).toArray().map((c) => c.toFixed(3)).join(',')}) * fade * vEdge * vEdge * ${S.strength.toFixed(2)}, 1.); }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.cones = new InstanceBatch(scene, cone, material, { renderOrder: 7 }, S.most);
  }

  draw(w: World, dt: number): void {
    this.time += dt;
    this.cones.begin();
    if (w.daytime !== 'tag') {
      let count = 0;
      const alarmed = new Set(w.buildings.filter((b) => b.alertUntil > w.time && !b.dead).map((b) => b.team));
      if (alarmed.size) for (const b of w.buildings) {
        if (count >= S.most) break;
        if (!alarmed.has(b.team) || !b.done || b.dead || !(S.on as readonly string[]).includes(b.type) || !isSeen(w, b)) continue;
        this.beam(w, b, dt);
        count++;
      }
    }
    this.cones.end();
  }

  private beam(w: World, b: Building, dt: number): void {
    const from = b.y + b.def.height * 0.6;
    let found: Unit | null = null;
    let near: number = S.finds;
    for (const u of w.units) {
      if (!u.flight || u.dead || u.flight.alt < 6 || allied(w, u.team, b.team) || !isSeen(w, u)) continue;
      const d = Math.hypot(u.x - b.x, u.z - b.z);
      if (d < near) [near, found] = [d, u];
    }
    const a = this.time * S.sweep + b.id * 1.9;
    const lean = 0.55 + Math.sin(this.time * 0.7 + b.id) * 0.25;
    if (found) at.set(found.x - b.x, found.y - from, found.z - b.z).normalize();
    else at.set(Math.sin(a) * lean, 1, Math.cos(a) * lean).normalize();
    let aim = this.aims.get(b);
    if (!aim) this.aims.set(b, (aim = at.clone()));
    aim.lerp(at, 1 - Math.exp(-dt * S.follow)).normalize();
    turn.setFromUnitVectors(UP, aim);
    at.set(b.x, from, b.z);
    this.cones.push(matrix.compose(at, turn, size.set(S.wide, S.length, S.wide)));
  }
}
