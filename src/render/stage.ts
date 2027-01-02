/** Three.js-Grundlage: Renderer, Szene, Licht und Kamera. */
import * as THREE from 'three';
import { clamp } from '../core/math';
import type { ClimateDef } from '../data/climate';
import { CAMERA_NEAR, CAMERA_PITCH, type DaytimeDef, SUN } from '../data/light';
import { type DrawPart, type ProbePhase, QUALITY, SMALL_SCREEN, type QualityLevel } from '../data/graphics';
import { MOUNTAINS } from '../data/landscape';
import { heightAt, WORLD } from '../map/terrain';
import { GpuTimer } from './gpuTimer';
import { PostProcess } from './post';
import { shortGpuName } from './gpuName';

export const CAMERA_FOV = 38;
const VIEW_MARGIN = 12;
export const MIN_ZOOM = 17;
/** So weit hinaus darf der Spieler. Wie weit er wirklich geht, entscheidet er selbst. */
export const MAX_ZOOM = 260;

const tone = new THREE.Color();

/** Zu welchem Teil des Bildes gehört ein Objekt? Modelle erkennt man am Namen ihrer Textur, Rauch und Feuer an eigenen Shadern. */
function partOf(o: THREE.Mesh | THREE.Points): DrawPart | null {
  if (o.name) return o.name as DrawPart;
  if (Array.isArray(o.material)) return null;
  if ((o.material as THREE.MeshStandardMaterial).map?.name) return 'modelle';
  return o instanceof THREE.Points || o.material instanceof THREE.ShaderMaterial ? 'effekte' : null;
}

/** Platz weit außerhalb des Bildes. */
const OFF_SCREEN = -99999;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 2, 400);
  /** Punkt am Boden, auf den die Kamera schaut, und ihr Abstand. */
  readonly look = { x: 0, z: 0 };
  distance = 60;
  /** Wackeln bei Explosionen, 0 bis 1. */
  shake = 0;
  /** Größe der Ansicht in CSS-Pixeln. */
  width = 1;
  height = 1;
  pixelRatio = 1;

  /** Sichtbarer Ausschnitt des Bodens mit Rand für hohe Dinge und lange Schatten. */
  private readonly bounds = { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity };

  private readonly post: PostProcess;
  private readonly sun = new THREE.DirectionalLight(SUN.color, SUN.intensity);
  private readonly fill = new THREE.HemisphereLight(SUN.sky, SUN.ground, SUN.ambient);
  private shadowExtent = 0;
  private level: QualityLevel = 'mittel';
  private scale = 1;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly pointer = new THREE.Vector2();
  private readonly vector = new THREE.Vector3();

  /** Abschaltungen der genauen Analyse. */
  private probe: ProbePhase | null = null;
  private readonly gpu: GpuTimer;
  /** Bekommt die Rechenzeit der Grafikkarte, solange gemessen wird. */
  onGpuTime: (() => (ms: number) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Die Filmkurve kommt erst in der Nachbearbeitung.
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.post = new PostProcess(this.renderer);
    this.gpu = new GpuTimer(this.renderer.getContext() as WebGL2RenderingContext);
    // Die Zähler werden je Bild von Hand zurückgesetzt, damit der Schattendurchgang mitzählt.
    this.renderer.info.autoReset = false;
    this.scene.background = new THREE.Color('#0b2329');
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target, this.fill);
    this.setQuality('mittel', 1);
  }

  /** Name der Grafikkarte, soweit der Browser ihn verrät. */
  get gpuName(): string {
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return shortGpuName(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  }

  /** Licht passend zur Karte. */
  setClimate(c: ClimateDef, day: DaytimeDef): void {
    this.sun.color.set(c.sun).multiply(tone.set(day.sun));
    this.sun.intensity = c.intensity * day.intensity;
    this.fill.color.set(c.sky).multiply(tone.set(day.sky));
    this.fill.groundColor.set(c.ground).multiply(tone);
    this.fill.intensity = c.ambient * day.ambient;
    // Spiegelungen des Himmels werden mit dunkler
    this.scene.environmentIntensity = day.ambient;
  }

  get quality(): QualityLevel {
    return this.level;
  }

  setQuality(level: QualityLevel, scale: number): void {
    this.level = level;
    this.scale = scale;
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const q = QUALITY[this.level];
    const byArea = Math.sqrt(q.maxPixels / (this.width * this.height));
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, q.maxPixelRatio, byArea) * this.scale * (this.probe?.scale ?? 1);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    const { width: w, height: h } = this.renderer.domElement;
    this.post.resize(w, h, { samples: this.probe?.samples ?? q.samples, bloom: this.probe?.bloom ?? q.bloom, sharpen: q.sharpen });
    this.sizeShadows(w * h < SMALL_SCREEN.pixels ? Math.min(q.shadowMapSize, SMALL_SCREEN.shadowMapSize) : q.shadowMapSize);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  private sizeShadows(size: number): void {
    const { shadow } = this.sun;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  /** Faktor von Weltgröße zu Bildpunkten in Entfernung 1, für die Partikel. */
  get pointScale(): number {
    return (this.height * this.pixelRatio) / (2 * Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180));
  }

  /** Bildpunkte (CSS) je Spieleinheit in der Bildmitte. */
  get pixelsPerUnit(): number {
    return this.height / (this.distance * 0.69);
  }

  zoomTo(distance: number): void {
    this.distance = clamp(distance, MIN_ZOOM, MAX_ZOOM);
  }

  updateCamera(): void {
    this.look.x = clamp(this.look.x, 8, WORLD - 8);
    this.look.z = clamp(this.look.z, 10, WORLD - 2);
    // Nah herangezoomt schaut die Kamera flacher über das Feld
    const near = clamp((CAMERA_NEAR.from - this.distance) / (CAMERA_NEAR.from - MIN_ZOOM), 0, 1);
    const pitch = CAMERA_PITCH - (CAMERA_PITCH - CAMERA_NEAR.pitch) * near * near * (3 - 2 * near);
    const up = Math.sin(pitch) * this.distance;
    const back = Math.cos(pitch) * this.distance;
    const wobble = this.shake * this.shake * 1.2;
    this.camera.position.set(
      this.look.x + (Math.random() - 0.5) * wobble,
      Math.max(up, heightAt(this.look.x, clamp(this.look.z + back, 0, WORLD - 1)) + MOUNTAINS.clear) + (Math.random() - 0.5) * wobble,
      this.look.z + back,
    );
    this.camera.lookAt(this.look.x, 0, this.look.z);
    // Weit draußen rückt auch die Sichtgrenze hinaus, sonst schneidet sie den hinteren Kartenrand ab
    const [close, far] = [Math.max(2, this.distance * 0.05), Math.max(400, this.distance * 3.6)];
    if (this.camera.far !== far || this.camera.near !== close) {
      [this.camera.near, this.camera.far] = [close, far];
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
    this.updateSun();
    this.updateBounds();
  }

  private updateBounds(): void {
    const corners = [[0, 0], [this.width, 0], [0, this.height], [this.width, this.height]].map(([x, y]) => this.groundAt(x!, y!));
    const [xs, zs] = [corners.map((c) => c.x), corners.map((c) => c.z)];
    this.bounds.x0 = Math.min(...xs) - VIEW_MARGIN;
    this.bounds.x1 = Math.max(...xs) + VIEW_MARGIN;
    this.bounds.z0 = Math.min(...zs) - VIEW_MARGIN;
    this.bounds.z1 = Math.max(...zs) + VIEW_MARGIN;
  }

  /** Ist an dieser Stelle etwas zu sehen? Alles andere muss nicht gezeichnet werden. */
  readonly inView = (x: number, z: number): boolean =>
    x > this.bounds.x0 && x < this.bounds.x1 && z > this.bounds.z0 && z < this.bounds.z1;

  /** Der Schattenbereich folgt der Kamera in ganzen Schritten, damit die Kanten nicht flimmern. */
  private updateSun(): void {
    const extent = Math.round(clamp(this.distance * 0.95, 40, 190));
    const lift = Math.max(1, extent / 78);
    const x = Math.round(this.look.x / 2) * 2;
    const z = Math.round((this.look.z - 6) / 2) * 2;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + SUN.from[0] * lift, SUN.from[1] * lift, z + SUN.from[2] * lift);
    if (this.shadowExtent === extent) return;
    this.shadowExtent = extent;
    Object.assign(this.sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 5, far: 190 * lift });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  compile(): void {
    this.post.compile(this.scene, this.camera);
  }

  /** Schaltet zum Messen einen Teil des Bildes ab. null = alles wieder an. */
  setProbe(phase: ProbePhase | null): void {
    this.probe = phase;
    this.renderer.shadowMap.autoUpdate = !phase?.stillShadows;
    this.resize(this.width, this.height);
    this.hideParts();
  }

  /** Verstecktes liegt auf einer Ebene, die weder Kamera noch Sonne sieht. */
  private hideParts(): void {
    for (const o of this.scene.children) if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.layers.set(this.probe?.hide && partOf(o) === this.probe.hide ? 1 : 0);
  }

  render(): void {
    this.renderer.info.reset();
    if (this.probe?.hide) this.hideParts();
    const draw = (): void => this.post.render(this.scene, this.camera);
    if (this.onGpuTime) this.gpu.measure(draw, this.onGpuTime());
    else draw();
  }

  /** Bodenpunkt unter einer Bildschirmposition. */
  groundAt(px: number, py: number): { x: number; z: number } {
    this.pointer.set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.vector);
    return hit ? { x: hit.x, z: hit.z } : { x: this.look.x, z: this.look.z };
  }

  /** Bildschirmposition eines Punkts in der Welt. */
  toScreen(x: number, y: number, z: number): [number, number] {
    this.vector.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    // Hinter der Kamera gibt es keinen Ort auf dem Bild, sonst tauchte er gespiegelt vorn wieder auf
    if (this.vector.z > -0.1) return [OFF_SCREEN, OFF_SCREEN];
    this.vector.applyMatrix4(this.camera.projectionMatrix);
    return [((this.vector.x + 1) * this.width) / 2, ((1 - this.vector.y) * this.height) / 2];
  }
}
