/** Leitet durch die Einführung: prüft den Schritt, zeigt Text, Knopf und Pfeil. */
import { TRAINING, TRAINING_STEPS } from '../data/training';
import { CELL, cellAt, HOMES, ROCK_CELLS } from '../map/terrain';
import type { World } from '../sim/types';
import { createMatch, spawnBuilding, spawnUnit, updateVision } from '../sim/world';
import { byId, setText } from '../ui/dom';
import type { Session } from './session';
import { loadText, saveText } from './storage';

const KEY = 'rts-einfuehrung';
export const trainingDone = (): boolean => loadText(KEY) === '1';

export function createTraining(): World {
  const w = createMatch(0, 5, [], [TRAINING.general, TRAINING.general], [TRAINING.country, 'syndikat'], { money: TRAINING.money, map: TRAINING.map });
  w.units = w.units.filter((u) => u.team === 0);
  w.buildings = w.buildings.filter((b) => b.team === 0);
  // Vorposten auf dem Weg zum Gegner, auf der nächsten freien Stelle
  const [[hx, hz], [ex, ez]] = [HOMES[0]!, HOMES[1]!];
  const length = Math.hypot(ex - hx, ez - hz);
  let [x, z] = [hx, hz];
  for (let d = TRAINING.outpost.away; d < length; d++) {
    [x, z] = [Math.round(hx + ((ex - hx) * d) / length), Math.round(hz + ((ez - hz) * d) / length)];
    let free = true;
    for (let a = -3; a <= 5; a++) for (let b = -3; b <= 5; b++) if (ROCK_CELLS[cellAt((x + a) * CELL, (z + b) * CELL)]) free = false;
    if (free) break;
  }
  const post = spawnBuilding(w, 'kaserne', 1, x, z, true);
  post.hp = post.maxHp * TRAINING.outpost.health;
  for (let i = 0; i < TRAINING.outpost.guards; i++) spawnUnit(w, 'schuetze', 1, post.x - 5 + i * 1.6, post.z + 6, { stance: 'halten' });
  updateVision(w);
  return w;
}

export class Training {
  private step = -1;
  private moved = 0;
  private zoomed = 0;
  private last: [number, number, number] | null = null;
  private pointed: Element | null = null;
  /** Kurzes Lob zwischen zwei Schritten. */
  private pause = 0;
  /** Restzeit der Kamerafahrt zum gezeigten Ort. */
  private glide = 0;
  private readonly touch = window.matchMedia('(pointer: coarse)').matches;

  constructor(private readonly session: Session, private readonly onPraise: () => void) {
    this.next();
  }

  private next(): void {
    this.step++;
    const s = TRAINING_STEPS[this.step];
    const box = byId('coach');
    box.hidden = !s;
    this.session.beacon = null;
    if (!s) return;
    setText(box.querySelector('small')!, `Schritt ${this.step + 1} von ${TRAINING_STEPS.length}`);
    setText(box.querySelector('b')!, s.title);
    setText(box.querySelector('p')!, this.touch ? s.touch : s.mouse);
    box.classList.remove('neu');
    void box.offsetWidth;
    box.classList.add('neu');
  }

  private mark(selector: string): void {
    const element = selector ? document.querySelector(selector) : null;
    if (element === this.pointed) return;
    this.pointed?.classList.remove('zeig');
    element?.classList.add('zeig');
    element?.scrollIntoView({ block: 'nearest', inline: 'center' });
    this.pointed = element;
  }

  update(look: { x: number; z: number }, distance: number, dt: number): void {
    const s = TRAINING_STEPS[this.step];
    if (!s) return;
    // Wer die Karte selbst bewegt, bricht die Kamerafahrt ab
    if (this.last && Math.hypot(look.x - this.last[0], look.z - this.last[1]) > 0.01) this.glide = 0;
    if (this.last) {
      this.moved += Math.hypot(look.x - this.last[0], look.z - this.last[1]);
      this.zoomed += Math.abs(distance - this.last[2]);
    }
    this.last = [look.x, look.z, distance];
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.next();
      return;
    }
    const w = this.session.world;
    if (s.done(this.session, this.moved, this.zoomed)) {
      this.mark('');
      this.session.beacon = null;
      this.pause = 0.9;
      byId('coach').classList.add('fertig');
      setTimeout(() => byId('coach').classList.remove('fertig'), 900);
      this.onPraise();
      if (this.step === TRAINING_STEPS.length - 1) saveText(KEY, '1');
      return;
    }
    this.mark(s.point?.(this.session) ?? '');
    const shown = this.session.beacon !== null;
    if (s.place === 'gegner') {
      const post = w.buildings.find((b) => b.team === 1);
      this.session.beacon = post ? { x: post.x, z: post.z } : null;
    } else if (s.place === 'kupfer') {
      const [hx, hz] = [w.homes[0][0] * CELL, w.homes[0][1] * CELL];
      const near = w.ore.reduce((a, b) => (Math.hypot(b.x - hx, b.z - hz) < Math.hypot(a.x - hx, a.z - hz) ? b : a));
      this.session.beacon = { x: near.x, z: near.z };
    }
    const { beacon } = this.session;
    if (beacon && !shown) this.glide = TRAINING.glide;
    if (!beacon || this.glide <= 0) return;
    const share = Math.min(1, (dt * 3) / Math.max(this.glide, dt));
    this.glide -= dt;
    look.x += (beacon.x - look.x) * share;
    look.z += (beacon.z - look.z) * share;
    this.last = [look.x, look.z, distance];
  }

  end(): void {
    this.mark('');
    this.session.beacon = null;
    byId('coach').hidden = true;
  }
}
