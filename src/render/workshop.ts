/** Montageplatz vor der Fabrik: Portalkran, an dem das nächste Fahrzeug Teil für Teil entsteht. Nur Darstellung. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ASSEMBLY as A } from '../data/animation';
import { InstanceBatch, pose } from './instances';

/** Färbt eine Form über Eckenfarben ein, damit alles in einen Zeichenaufruf passt. */
export function tinted(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const n = g.attributes.position!.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
  return g.index ? g.toNonIndexed() : g;
}
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, tilt = 0): THREE.BufferGeometry => tinted(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), color);

const YELLOW = '#d9a31f';
const DARK = '#2b2f31';

function gantry(): THREE.BufferGeometry {
  const { half, height } = A.gantry;
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    // Zwei schräge Beine auf einem Fahrwerk, dazwischen eine Strebe
    for (const k of [-1, 1]) parts.push(box(0.2, height, 0.2, s * half, height / 2 + 0.1, k * 0.52, YELLOW, k * -0.17));
    parts.push(box(0.26, 0.2, 2.5, s * half, 0.24, 0, DARK), box(0.12, 0.12, 1.5, s * half, height * 0.42, 0, YELLOW));
    for (const k of [-1, 1]) parts.push(tinted(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 10).rotateZ(Math.PI / 2).translate(s * half, 0.17, k * 1.0), '#151718'));
    // Warnstreifen und Lampe
    for (let i = 0; i < 3; i++) parts.push(box(0.215, 0.16, 0.215, s * half, 0.75 + i * 0.36, 0.95 - i * 0.062, DARK, -0.17), box(0.215, 0.16, 0.215, s * half, 0.75 + i * 0.36, -0.95 + i * 0.062, DARK, 0.17));
    parts.push(box(0.2, 0.14, 0.2, s * half, height + 0.62, 0, '#ffb23a'));
  }
  for (const k of [-1, 1]) parts.push(box(half * 2 + 0.7, 0.3, 0.14, 0, height + 0.2, k * 0.24, YELLOW));
  for (let i = -3; i <= 3; i++) parts.push(box(0.1, 0.1, 0.5, (i * half) / 3.4, height + 0.2, 0, DARK));
  return mergeGeometries(parts);
}

const trolley = (): THREE.BufferGeometry => mergeGeometries([box(0.7, 0.34, 0.8, 0, 0.2, 0, '#3b4144'), box(0.3, 0.2, 0.3, 0, 0.46, 0, YELLOW)]);
const hook = (): THREE.BufferGeometry => mergeGeometries([box(1.5, 0.1, 0.1, 0, 0, 0, YELLOW), box(0.1, 0.1, 1.5, 0, 0, 0, YELLOW), box(0.2, 0.24, 0.2, 0, 0.15, 0, DARK)]);

export class Workshop {
  private readonly frame: InstanceBatch;
  private readonly cart: InstanceBatch;
  private readonly hook: InstanceBatch;
  private readonly cable: InstanceBatch;

  constructor(scene: THREE.Scene) {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15 });
    const batch = (g: THREE.BufferGeometry): InstanceBatch => new InstanceBatch(scene, g, paint, { castShadow: true, receiveShadow: true }, 4);
    this.frame = batch(gantry());
    this.cart = batch(trolley());
    this.hook = batch(hook());
    this.cable = batch(tinted(new THREE.CylinderGeometry(0.03, 0.03, 1, 5).translate(0, 0.5, 0), '#1b1d1e'));
  }

  begin(): void {
    for (const b of [this.frame, this.cart, this.hook, this.cable]) b.begin();
  }

  end(): void {
    for (const b of [this.frame, this.cart, this.hook, this.cable]) b.end();
  }

  /** `load`: Höhe des Hakens über dem Boden. */
  draw(x: number, y: number, z: number, turn: number, load: number): void {
    const top = A.gantry.height + 0.2;
    this.frame.push(pose(x, y, z, 1, 1, 1, 0, turn));
    this.cart.push(pose(x, y + top, z, 1, 1, 1, 0, turn));
    this.hook.push(pose(x, y + load, z, 1, 1, 1, 0, turn));
    this.cable.push(pose(x, y + load, z, 1, Math.max(0.1, top - load), 1));
  }
}
