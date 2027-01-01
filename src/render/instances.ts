/** Gleiche Objekte werden gesammelt gezeichnet: ein Zeichenaufruf je Sorte statt einer je Objekt. */
import * as THREE from 'three';
import type { Team } from '../sim/types';
import { useDetailLevels } from './models/detail';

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

/** Für wen gerade gezeichnet wird. Stapel mit Teamfarbe schreiben das zu jedem Objekt dazu, so reicht ein Stapel für alle Seiten. */
let painted: Team = 0;
export function paintFor(team: Team): void {
  painted = team;
}

export interface InstanceOptions {
  /** Gehört zu diesem Teil des Bildes, siehe `DrawPart`. */
  name?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  renderOrder?: number;
  /** Eigenes Material für den Schatten, nötig bei Bewegung im Shader. */
  depthMaterial?: THREE.Material;
  /** Zusatzwerte je Objekt für den Shader: Name und Anzahl der Zahlen. */
  attributes?: Record<string, number>;
}

/** Feste Menge gleicher Objekte, deren Plätze einzeln beschrieben werden. */
export function createInstances(
  scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, count: number, o: InstanceOptions = {},
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  // Steht selbst fest, nur die Objekte darin bewegen sich
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = o.castShadow ?? false;
  mesh.receiveShadow = o.receiveShadow ?? false;
  mesh.renderOrder = o.renderOrder ?? 0;
  mesh.name = o.name ?? '';
  if (o.depthMaterial) mesh.customDepthMaterial = o.depthMaterial;
  scene.add(mesh);
  return mesh;
}

/** Menge, die in jedem Bild neu gefüllt wird und bei Bedarf wächst. */
export class InstanceBatch {
  private mesh: THREE.InstancedMesh;
  private capacity: number;
  private count = 0;
  private extra: THREE.InstancedBufferAttribute[] = [];
  /** Letztes Zusatzattribut ist die Seite, deren Farbe der Lack bekommt. */
  private readonly colored: boolean;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly geometry: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    private readonly options: InstanceOptions = {},
    capacity = 16,
    private readonly limit = Infinity,
  ) {
    this.capacity = capacity;
    this.colored = material.userData.teamPaint === true;
    this.mesh = this.create();
  }

  private create(): THREE.InstancedMesh {
    let geometry = this.geometry;
    const wanted = [...Object.entries(this.options.attributes ?? {}), ...(this.colored ? [['iTeam', 1] as [string, number]] : [])];
    if (wanted.length) {
      // Eckpunkte gemeinsam nutzen, nur die Werte je Objekt sind eigene.
      geometry = new THREE.BufferGeometry();
      geometry.setIndex(this.geometry.index);
      geometry.setDrawRange(this.geometry.drawRange.start, this.geometry.drawRange.count);
      for (const [name, a] of Object.entries(this.geometry.attributes)) geometry.setAttribute(name, a);
      this.extra = wanted.map(([name, size]) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * size), size);
        geometry.setAttribute(name, a.setUsage(THREE.DynamicDrawUsage));
        return a;
      });
    }
    const mesh = createInstances(this.scene, geometry, this.material, this.capacity, this.options);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    useDetailLevels(mesh, this.geometry);
    mesh.count = 0;
    mesh.visible = false;
    return mesh;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
  }

  begin(): void {
    this.count = 0;
  }

  /** `values`: Zusatzwerte in der Reihenfolge von `attributes`, alle hintereinander. */
  push(m: THREE.Matrix4, ...values: number[]): void {
    if (this.count >= this.limit) return;
    if (this.count >= this.capacity) this.grow();
    if (this.colored) values.push(painted);
    let from = 0;
    for (const a of this.extra) {
      for (let i = 0; i < a.itemSize; i++) a.array[this.count * a.itemSize + i] = values[from++]!;
    }
    this.mesh.setMatrixAt(this.count++, m);
  }

  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    // Nur die belegten Plätze zur Grafikkarte schicken
    for (const a of [this.mesh.instanceMatrix, ...this.extra]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  private grow(): void {
    const old = this.mesh;
    const oldExtra = this.extra;
    this.capacity *= 2;
    this.mesh = this.create();
    (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    this.extra.forEach((a, i) => (a.array as Float32Array).set(oldExtra[i]!.array as Float32Array));
    this.scene.remove(old);
    old.dispose();
  }
}
