/** Kettenspuren im Sand, die langsam verblassen. */
import * as THREE from 'three';
import { VEHICLE_MOTION } from '../../data/animation';
import { createInstances, HIDDEN } from '../instances';
import type { VehiclePose } from './vehicles';

const COUNT = 2400;
const FADE_SECONDS = 26;

export class TrackMarks {
  private readonly mesh: THREE.InstancedMesh;
  private readonly born: THREE.InstancedBufferAttribute;
  private readonly time = { value: 0 };
  private next = 0;
  private dirtyFrom = -1;
  private readonly matrix = new THREE.Matrix4();
  private readonly euler = new THREE.Euler();

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.PlaneGeometry(3.2, VEHICLE_MOTION.bulle.markSpacing * 1.08).rotateX(-Math.PI / 2);
    this.born = new THREE.InstancedBufferAttribute(new Float32Array(COUNT).fill(-999), 1);
    geometry.setAttribute('iBorn', this.born);
    const material = new THREE.MeshBasicMaterial({
      map: trackTexture(), color: '#4a2f1a', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.markTime = this.time;
      shader.vertexShader = `attribute float iBorn;\nuniform float markTime;\nvarying float vFade;\n${shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; float age = (markTime - iBorn) / ${FADE_SECONDS.toFixed(1)}; vFade = clamp(1. - age, 0., 1.);`,
      )}`;
      shader.fragmentShader = `varying float vFade;\n${shader.fragmentShader.replace(
        '#include <opaque_fragment>', 'diffuseColor.a *= vFade * .4;\n#include <opaque_fragment>',
      )}`;
    };
    material.customProgramCacheKey = () => 'kettenspur';
    this.mesh = createInstances(scene, geometry, material, COUNT, { renderOrder: 1 });
    this.clear();
  }

  clear(): void {
    for (let i = 0; i < COUNT; i++) this.mesh.setMatrixAt(i, HIDDEN);
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  add(p: VehiclePose): void {
    this.matrix.makeRotationFromEuler(this.euler.set(p.groundPitch, p.heading, p.groundRoll, 'YXZ')).setPosition(p.x, p.ground + 0.05, p.z);
    if (this.dirtyFrom < 0) this.dirtyFrom = this.next;
    this.mesh.setMatrixAt(this.next, this.matrix);
    this.born.setX(this.next, this.time.value);
    this.next = (this.next + 1) % COUNT;
  }

  update(dt: number): void {
    this.time.value += dt;
    if (this.dirtyFrom < 0) return;
    // Nur die neuen Plätze zur Grafikkarte schicken.
    const wrapped = this.next <= this.dirtyFrom;
    for (const a of [this.mesh.instanceMatrix, this.born]) {
      a.clearUpdateRanges();
      a.addUpdateRange(this.dirtyFrom * a.itemSize, ((wrapped ? COUNT : this.next) - this.dirtyFrom) * a.itemSize);
      if (wrapped && this.next > 0) a.addUpdateRange(0, this.next * a.itemSize);
      a.needsUpdate = true;
    }
    this.dirtyFrom = -1;
  }
}

/** Zwei Kettenabdrücke nebeneinander mit weichen Rändern. */
function trackTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const width = 48;
  for (const center of [128 - 101, 128 + 101]) {
    for (let y = 0; y < 64; y += 16) {
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.fillRect(center - width / 2, y, width, 16);
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.fillRect(center - width / 2 + 2, y + 3, width - 4, 8);
    }
    // Ränder ausfransen
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.5})`;
      const side = Math.random() < 0.5 ? -1 : 1;
      ctx.fillRect(center + side * (width / 2 - Math.random() * 7), Math.random() * 64, 5, 3);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
