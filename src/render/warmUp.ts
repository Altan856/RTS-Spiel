/**
 * Vorwärmen: Shader übersetzen, Modelle und Texturen hochladen, bevor sie gebraucht werden.
 * Sonst passiert das genau in dem Augenblick, in dem ein Panzer oder eine Explosion zum ersten Mal im Bild ist, und das Bild bleibt kurz stehen.
 * Modelle kommen erst dran, wenn es so etwas in der Partie gibt. Alles auf Vorrat hochzuladen würde den Speicher von Handys sprengen.
 */
import * as THREE from 'three';

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Name des Modells, zu dem ein Objekt gehört. Leer bei Gelände, Effekten und allem anderen, was immer gebraucht wird. */
function modelOf(o: THREE.Object3D): string {
  const { material } = o as THREE.Mesh;
  return Array.isArray(material) ? '' : ((material as THREE.MeshStandardMaterial).map?.name ?? '');
}

export class WarmUp {
  private readonly seen = new WeakSet<THREE.Object3D>();
  private queue: THREE.Object3D[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  /** Merkt vor, was seit dem letzten Mal dazugekommen ist. */
  collect(): void {
    for (const o of this.scene.children) {
      if (this.seen.has(o)) continue;
      this.seen.add(o);
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) this.queue.push(o);
    }
  }

  /**
   * Zeichnet das nächste Bild mit bis zu `count` vorgemerkten Objekten. Leere Stapel bekommen dafür ein Exemplar der Größe null.
   * `wanted`: Modelle, die in dieser Partie vorkommen. `hidden`: Das Ladebild verdeckt alles, dann darf auch Sichtbares mit.
   */
  render(count: number, wanted: ReadonlySet<string>, render: () => void, hidden: boolean): void {
    const undo: (() => void)[] = [];
    if (count > 0 && this.queue.length) {
      const later: THREE.Object3D[] = [];
      for (const o of this.queue) {
        if (o.parent !== this.scene) continue;
        const name = modelOf(o);
        if (undo.length >= count || (name && !wanted.has(name))) {
          later.push(o);
          continue;
        }
        const empty = o instanceof THREE.InstancedMesh && o.count === 0;
        // Steht schon im Bild oder wird selbst gezeigt: erledigt
        if (!hidden && !empty) continue;
        undo.push(this.show(o, empty));
      }
      this.queue = later;
    }
    render();
    for (const f of undo) f();
  }

  private show(o: THREE.Object3D, empty: boolean): () => void {
    const { visible, frustumCulled } = o;
    const batch = empty ? (o as THREE.InstancedMesh) : null;
    if (batch) {
      batch.setMatrixAt(0, NOWHERE);
      batch.count = 1;
    }
    o.visible = true;
    o.frustumCulled = false;
    return () => {
      if (batch) batch.count = 0;
      o.visible = visible;
      o.frustumCulled = frustumCulled;
    };
  }
}
