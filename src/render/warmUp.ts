/**
 * Vorwärmen: Shader übersetzen, Modelle und Texturen hochladen, bevor sie gebraucht werden.
 * Sonst passiert das genau in dem Augenblick, in dem ein Panzer oder eine Explosion zum ersten Mal im Bild ist, und das Bild bleibt kurz stehen.
 */
import * as THREE from 'three';

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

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

  get left(): number {
    return this.queue.length;
  }

  /** Zeichnet das nächste Bild mit einigen vorgemerkten Objekten. Sie sind auf null geschrumpft oder werden vom Ladebild verdeckt. */
  render(count: number, render: () => void, hidden: boolean): void {
    if (!this.queue.length) {
      render();
      return;
    }
    const undo: (() => void)[] = [];
    for (const o of this.queue.splice(0, count)) {
      if (o.parent !== this.scene) continue;
      const { visible, frustumCulled } = o;
      const empty = o instanceof THREE.InstancedMesh && o.count === 0;
      // Während des Spiels nur, was dabei unsichtbar bleibt
      if (!hidden && !empty) continue;
      if (empty) {
        o.setMatrixAt(0, NOWHERE);
        o.count = 1;
      }
      o.visible = true;
      o.frustumCulled = false;
      undo.push(() => {
        if (empty) o.count = 0;
        o.visible = visible;
        o.frustumCulled = frustumCulled;
      });
    }
    render();
    for (const f of undo) f();
  }
}
