/** Maus und Touch auf der 3D-Ansicht: tippen, ziehen, zoomen, verschieben. */
import type { Session } from '../app/session';
import { clamp } from '../core/math';
import type { Stage } from '../render/stage';
import type { Actions } from './actions';

const LONG_PRESS_MS = 330;
const LONG_PRESS_MOUSE_MS = 420;
const DRAG_START_TOUCH = 11;
const DRAG_START_MOUSE = 5;
const RIGHT_BUTTON = 2;
const MIDDLE_BUTTON = 1;

type Point = [x: number, y: number];

type Gesture =
  /** Noch unentschieden: wird ein Klick oder eine Bewegung. */
  | { kind: 'tap' | 'pan' | 'box' | 'wall' | 'inspect' | 'none'; start: Point; ground: { x: number; z: number }; touch: boolean; button: number; shift: boolean }
  | { kind: 'pinch'; distance: number; zoom: number; ground: { x: number; z: number } };

/** Doppelter Rechtsklick: höchstens so viele Millisekunden und Pixel auseinander. */
const DOUBLE_RIGHT = { ms: 400, px: 16 };

export class PointerInput {
  private readonly points = new Map<number, Point>();
  private gesture: Gesture | null = null;
  private longPress = 0;
  /** Mausposition im Fenster, für das Verschieben am Bildrand. */
  private mouseInWindow: Point | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly session: Session,
    private readonly stage: Stage,
    private readonly actions: Actions,
    private readonly refresh: () => void,
  ) {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener('pointerleave', () => (this.session.pointer = null));
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    window.addEventListener('pointermove', (e) => {
      this.mouseInWindow = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null;
    });
    document.documentElement.addEventListener('pointerleave', () => (this.mouseInWindow = null));
    window.addEventListener('blur', () => (this.mouseInWindow = null));
  }

  /** Laufende Geste verwerfen, zum Beispiel bei Pause. */
  reset(): void {
    clearTimeout(this.longPress);
    this.points.clear();
    this.gesture = null;
    this.session.dragBox = this.session.inspected = null;
  }

  /** Richtung, in die der Mauszeiger am Bildrand schiebt. */
  edgeScroll(): Point {
    if (!this.mouseInWindow || this.gesture) return [0, 0];
    const [x, y] = this.mouseInWindow;
    return [
      x < 6 ? -1 : x > window.innerWidth - 7 ? 1 : 0,
      y < 6 ? -1 : y > window.innerHeight - 7 ? 1 : 0,
    ];
  }

  private locate(e: PointerEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  private twoFingers(): { distance: number; center: Point } {
    const [a, b] = [...this.points.values()] as [Point, Point];
    return { distance: Math.hypot(a[0] - b[0], a[1] - b[1]), center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
  }

  private down(e: PointerEvent): void {
    if (!this.session.playing) return;
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Der Zeiger kann schon wieder weg sein.
    }
    const p = this.locate(e);
    this.points.set(e.pointerId, p);
    clearTimeout(this.longPress);
    if (this.points.size === 2) {
      const { distance, center } = this.twoFingers();
      this.session.dragBox = null;
      // Der erste Finger wollte die Karte schieben, keine Mauer ziehen
      this.actions.endWall(false);
      this.gesture = { kind: 'pinch', distance, zoom: this.stage.distance, ground: this.stage.groundAt(...center) };
      return;
    }
    if (this.points.size > 2) return;
    const touch = e.pointerType !== 'mouse';
    const gesture: Gesture = {
      kind: 'tap', start: p, ground: this.stage.groundAt(...p), touch, button: e.button, shift: e.shiftKey,
    };
    this.gesture = gesture;
    if (!touch && e.button === MIDDLE_BUTTON) gesture.kind = 'pan';
    else if (this.session.ghost?.type === 'mauer' && e.button !== RIGHT_BUTTON) {
      gesture.kind = 'wall';
      this.actions.beginWall(gesture.ground.x, gesture.ground.z);
    }
    else if (touch && this.session.tool === 'box') gesture.kind = 'box';
    else if (!this.session.ghost && e.button !== RIGHT_BUTTON) {
      this.longPress = window.setTimeout(() => {
        if (this.gesture !== gesture || gesture.kind !== 'tap') return;
        // Auf einer Einheit zeigt langes Drücken ihre Werte, auf freiem Boden zieht der Finger einen Rahmen.
        if (this.actions.inspect(p[0], p[1], touch)) {
          gesture.kind = 'inspect';
          navigator.vibrate?.(10);
          return;
        }
        if (!touch) return;
        gesture.kind = 'box';
        navigator.vibrate?.(15);
        this.session.dragBox = { x0: p[0], y0: p[1], x1: p[0], y1: p[1] };
      }, touch ? LONG_PRESS_MS : LONG_PRESS_MOUSE_MS);
    }
  }

  private move(e: PointerEvent): void {
    const p = this.locate(e);
    if (e.pointerType === 'mouse') {
      this.session.pointer = { x: p[0], y: p[1] };
      if (this.session.ghost && this.session.playing) {
        const g = this.stage.groundAt(...p);
        this.actions.moveGhost(g.x, g.z);
      }
    }
    const g = this.gesture;
    if (!g || !this.points.has(e.pointerId)) return;
    this.points.set(e.pointerId, p);
    if (g.kind === 'pinch') {
      if (this.points.size !== 2) return;
      const { distance, center } = this.twoFingers();
      this.stage.zoomTo((g.zoom * g.distance) / Math.max(distance, 20));
      this.stage.updateCamera();
      this.dragGround(g.ground, center);
      return;
    }
    const moved = Math.hypot(p[0] - g.start[0], p[1] - g.start[1]);
    if (g.kind === 'tap' && moved > (g.touch ? DRAG_START_TOUCH : DRAG_START_MOUSE)) {
      clearTimeout(this.longPress);
      g.kind = g.touch ? 'pan' : g.button === 0 && !this.session.ghost ? 'box' : 'none';
    }
    if (g.kind === 'pan') this.dragGround(g.ground, p);
    else if (g.kind === 'wall') {
      const to = this.stage.groundAt(...p);
      this.actions.drawWall(to.x, to.z);
    }
    else if (g.kind === 'box') this.session.dragBox = { x0: g.start[0], y0: g.start[1], x1: p[0], y1: p[1] };
  }

  /** Verschiebt die Kamera so, dass der gegriffene Bodenpunkt unter dem Zeiger bleibt. */
  private dragGround(grabbed: { x: number; z: number }, p: Point): void {
    const now = this.stage.groundAt(...p);
    this.stage.look.x += grabbed.x - now.x;
    this.stage.look.z += grabbed.z - now.z;
    this.stage.updateCamera();
  }

  private up(e: PointerEvent): void {
    if (!this.points.delete(e.pointerId)) return;
    clearTimeout(this.longPress);
    const g = this.gesture;
    if (!g) return;
    if (g.kind === 'pinch') {
      // Der verbleibende Finger soll keinen Klick auslösen.
      this.gesture = this.points.size
        ? { kind: 'none', start: [0, 0], ground: g.ground, touch: true, button: 0, shift: false }
        : null;
      return;
    }
    if (this.points.size) return;
    this.gesture = null;
    if (e.type === 'pointercancel' || !this.session.playing) {
      this.session.dragBox = this.session.inspected = null;
      return;
    }
    if (g.kind === 'inspect') this.actions.endInspect();
    else if (g.kind === 'box') this.actions.finishDragBox();
    else if (g.kind === 'wall') this.actions.endWall();
    else if (g.kind === 'tap') this.tap(g);
  }

  private tap(g: Exclude<Gesture, { kind: 'pinch' }>): void {
    if (g.button !== RIGHT_BUTTON) {
      this.actions.tap(...g.start, { touch: g.touch, shift: g.shift });
      return;
    }
    // Rechtsklick beim Mauerbau nimmt zuerst die letzte Linie zurück
    if (this.session.ghost?.wall?.lines.length) this.actions.undoWall();
    else if (this.session.ghost) this.actions.cancelPlacing();
    else if (this.session.tool !== 'none') {
      this.session.tool = 'none';
      this.refresh();
    } else {
      // Zweiter Rechtsklick kurz danach an derselben Stelle: Bereich sichern
      const now = performance.now();
      const [x, y] = g.start;
      const again = now - this.lastRight.time < DOUBLE_RIGHT.ms && Math.hypot(x - this.lastRight.x, y - this.lastRight.y) < DOUBLE_RIGHT.px;
      this.lastRight = again ? { x: 0, y: 0, time: -1e9 } : { x, y, time: now };
      if (!again || !this.actions.guardAt(x, y)) this.actions.tap(x, y, { right: true });
    }
  }

  private lastRight = { x: 0, y: 0, time: -1e9 };

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    if (this.session.mode === 'play') this.stage.zoomTo(this.stage.distance * (1 + clamp(e.deltaY, -120, 120) * 0.0012));
  }
}
