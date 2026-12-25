/** Gleiche Objekte werden gesammelt gezeichnet: ein Zeichenaufruf je Sorte statt einer je Objekt. */
import * as THREE from 'three';

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const position = new THREE.Vector3();
const scaling = new THREE.Vector3();
const euler = new THREE.Euler();

export const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** Füllt eine Matrix aus Lage, Größe und Drehung. Gibt ohne `out` immer dieselbe Hilfsmatrix zurück. */
export function pose(
  x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, out = matrix,
): THREE.Matrix4 {
  quaternion.setFromEuler(euler.set(rx, ry, rz, 'YXZ'));
  return out.compose(position.set(x, y, z), quaternion, scaling.set(sx, sy, sz));
}

export interface InstanceOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
  renderOrder?: number;
}

/** Feste Menge gleicher Objekte, deren Plätze einzeln beschrieben werden. */
export function createInstances(
  scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, count: number, o: InstanceOptions = {},
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.castShadow = o.castShadow ?? false;
  mesh.receiveShadow = o.receiveShadow ?? false;
  mesh.renderOrder = o.renderOrder ?? 0;
  scene.add(mesh);
  return mesh;
}

/** Menge, die in jedem Bild neu gefüllt wird und bei Bedarf wächst. */
export class InstanceBatch {
  private mesh: THREE.InstancedMesh;
  private capacity: number;
  private count = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly geometry: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    private readonly options: InstanceOptions = {},
    capacity = 16,
    private readonly limit = Infinity,
  ) {
    this.capacity = capacity;
    this.mesh = this.create();
  }

  private create(): THREE.InstancedMesh {
    const mesh = createInstances(this.scene, this.geometry, this.material, this.capacity, this.options);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  }

  begin(): void {
    this.count = 0;
  }

  push(m: THREE.Matrix4): void {
    if (this.count >= this.limit) return;
    if (this.count >= this.capacity) this.grow();
    this.mesh.setMatrixAt(this.count++, m);
  }

  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count) this.mesh.instanceMatrix.needsUpdate = true;
  }

  private grow(): void {
    const old = this.mesh;
    this.capacity *= 2;
    this.mesh = this.create();
    (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    this.scene.remove(old);
    old.dispose();
  }
}
