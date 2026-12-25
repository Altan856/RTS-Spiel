/** Die 3D-Ansicht: hält alle Teile der Darstellung zusammen und zeichnet ein Bild. */
import * as THREE from 'three';
import type { Session } from '../app/session';
import { BUILDINGS } from '../data/buildings';
import { CELL, heightAt } from '../map/terrain';
import { canPlace } from '../sim/buildings';
import type { GameEvent } from '../sim/types';
import { Effects, type ExplosionListener } from './effects';
import { EntityRenderer } from './entities';
import { resetFog, updateFog } from './fog';
import { InstanceBatch, pose } from './instances';
import { type ModelAssets, paint } from './models/assets';
import { PALETTES } from './models/builder';
import { isSimple, modelOf } from './models/index';
import { drawOverlay, Overlay } from './overlay';
import { Scenery } from './scenery';
import { Stage } from './stage';
import { TerrainMesh } from './terrainMesh';

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GHOST_OK = '#7fd694';
const GHOST_BLOCKED = '#ff5a45';

export class GameView {
  readonly stage: Stage;
  private readonly overlay: Overlay;
  private readonly terrain: TerrainMesh;
  private readonly scenery: Scenery;
  private readonly effects: Effects;
  private readonly entities: EntityRenderer;
  private readonly rings: InstanceBatch;
  private readonly ghostMaterial = new THREE.MeshStandardMaterial({
    color: GHOST_OK, transparent: true, opacity: 0.6, depthWrite: false,
  });
  private ghostModel: THREE.Group | null = null;
  private ghostType = '';
  private oreDirty = true;
  private propsDirty = true;

  constructor(
    canvas: HTMLCanvasElement,
    overlayCanvas: HTMLCanvasElement,
    private readonly models: ModelAssets,
    onExplosion: ExplosionListener,
  ) {
    this.stage = new Stage(canvas);
    this.overlay = new Overlay(overlayCanvas);
    const scene = this.stage.scene;
    this.terrain = new TerrainMesh(scene);
    this.scenery = new Scenery(scene);
    this.effects = new Effects(scene, this.stage.look, onExplosion);
    this.entities = new EntityRenderer(scene, this.effects, models, this.stage.inView);
    this.rings = new InstanceBatch(
      scene,
      new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#9ff0b0', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      }),
      { renderOrder: 2 },
    );
  }

  /** Nach dem Wechsel zu einer anderen Welt aufrufen. */
  reset(): void {
    this.effects.clear();
    this.entities.clear();
    resetFog();
    this.stage.shake = 0;
    this.oreDirty = this.propsDirty = true;
  }

  resize(width: number, height: number): void {
    this.stage.resize(width, height);
    this.overlay.resize(width, height);
  }

  handle(s: Session, e: GameEvent): void {
    this.entities.handle(s.world, e);
    if (e.type === 'oreChanged') this.oreDirty = true;
    else if (e.type === 'gridChanged') this.propsDirty = true;
    this.effects.handle(s.world, e);
  }

  /** `alpha`: Anteil zwischen letztem und aktuellem Simulationsschritt (0 bis 1). */
  draw(s: Session, dt: number, alpha: number): void {
    const w = s.world;
    if (this.oreDirty) this.scenery.updateOre(w);
    if (this.propsDirty) this.scenery.updateProps(w);
    this.oreDirty = this.propsDirty = false;

    this.terrain.update(dt);
    this.entities.update(w, dt, alpha);
    this.effects.update(w, dt, alpha, this.stage.pointScale);
    if (!REDUCED_MOTION) this.stage.shake = Math.min(1, this.stage.shake + this.effects.shake);
    this.effects.shake = 0;
    this.stage.shake = Math.max(0, this.stage.shake - dt * 1.6);

    this.drawRings(s, alpha);
    this.drawGhost(s);
    updateFog(w, dt);
    this.stage.updateCamera();
    this.stage.render();
    drawOverlay(this.overlay, this.stage, s, dt, alpha);
  }

  private drawRings(s: Session, alpha: number): void {
    this.rings.begin();
    for (const e of s.selection) {
      const building = e.kind === 'building';
      const x = building ? e.x : e.prevX + (e.x - e.prevX) * alpha;
      const z = building ? e.z : e.prevZ + (e.z - e.prevZ) * alpha;
      const r = building ? e.radius * 1.35 : e.radius * 1.15 + 0.3;
      this.rings.push(pose(x, (building ? e.y : heightAt(x, z)) + 0.2, z, r, 1, r));
    }
    this.rings.end();
  }

  /** Durchsichtige Vorschau beim Platzieren eines Gebäudes. */
  private drawGhost(s: Session): void {
    const type = s.ghost?.type ?? '';
    if (type !== this.ghostType) {
      if (this.ghostModel) this.stage.scene.remove(this.ghostModel);
      this.ghostModel = null;
      this.ghostType = type;
    }
    if (!s.ghost) return;
    if (!this.ghostModel) {
      const { type } = s.ghost;
      const parts = isSimple(type) ? modelOf(type, 0) : { body: paint(this.models.plant.building.geometry, PALETTES[0]) };
      this.ghostModel = new THREE.Group().add(new THREE.Mesh(parts.body, this.ghostMaterial));
      if ('top' in parts && parts.top) {
        const top = new THREE.Mesh(parts.top, this.ghostMaterial);
        top.position.set(...parts.pivot!);
        this.ghostModel.add(top);
      }
      this.stage.scene.add(this.ghostModel);
    }
    const { cellX, cellZ } = s.ghost;
    const size = BUILDINGS[s.ghost.type].size;
    const x = (cellX + size / 2) * CELL;
    const z = (cellZ + size / 2) * CELL;
    this.ghostModel.position.set(x, heightAt(x, z) + 0.15, z);
    this.ghostMaterial.color.set(canPlace(s.world, 0, s.ghost.type, cellX, cellZ) ? GHOST_OK : GHOST_BLOCKED);
  }
}
