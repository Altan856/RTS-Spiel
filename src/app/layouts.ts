/** Testhilfe im Pausemenü: Basis je Karte auf dem Gerät speichern und von den Bulldozern wieder aufbauen lassen. An und aus in `src/data/testTools.ts`. */
import { HUMAN } from '../core/player';
import { MAPS } from '../data/map';
import { TEST_TOOLS } from '../data/testTools';
import { WORLD } from '../map/terrain';
import type { Command } from '../sim/commands';
import { captureLayout, fitLayout, type Layout } from '../sim/layout';
import type { World } from '../sim/types';
import { buildingDefOf } from '../sim/world';
import { byId, setText } from '../ui/dom';
import { loadText, saveText } from './storage';

const keyOf = (w: World): string => `rts-basis-${w.map}`;

export function loadLayout(w: World): Layout | null {
  try {
    const l = JSON.parse(loadText(keyOf(w)) ?? 'null') as Layout | null;
    return l && Array.isArray(l.items) && l.items.length && Array.isArray(l.home) ? l : null;
  } catch {
    return null;
  }
}

/** „14 Gebäude und 30 Mauerstücke“. */
function describe(l: Layout): string {
  const walls = l.items.filter((i) => i.type === 'mauer').length;
  const houses = l.items.length - walls;
  return `${houses} Gebäude${walls ? ` und ${walls} Mauerstücke` : ''}`;
}

export class LayoutButtons {
  private readonly save = byId<HTMLButtonElement>('layoutSave');
  private readonly build = byId<HTMLButtonElement>('layoutBuild');

  constructor(private readonly world: () => World, private readonly allowed: () => boolean, private readonly command: (c: Command) => boolean, private readonly done: (text: string) => void) {
    this.save.onclick = () => this.store();
    this.build.onclick = () => this.raise();
  }

  /** Beim Öffnen der Pause. */
  refresh(): void {
    const on = TEST_TOOLS.layouts && this.allowed();
    this.save.hidden = this.build.hidden = !on;
    if (!on) return;
    const w = this.world();
    const { name } = MAPS[w.map];
    const saved = loadLayout(w);
    setText(this.save.querySelector('small')!, saved ? `Ersetzt die gespeicherte für „${name}“ (${describe(saved)})` : `Merkt sich deine Gebäude für „${name}“`);
    this.build.disabled = !saved;
    if (!saved) {
      setText(this.build.querySelector('small')!, `Für „${name}“ ist noch keine gespeichert`);
      return;
    }
    const cost = saved.items.reduce((n, i) => n + buildingDefOf(w, HUMAN, i.type).cost, 0);
    setText(this.build.querySelector('small')!, `${describe(saved)}, kostet bis zu ${cost.toLocaleString('de-DE')}. Dein Konto darf dabei ins Minus`);
  }

  private store(): void {
    const w = this.world();
    const layout = captureLayout(w, HUMAN);
    if (!layout?.items.length) {
      this.done('Es gibt noch nichts zu speichern, bau zuerst ein Gebäude');
      return;
    }
    saveText(keyOf(w), JSON.stringify(layout));
    this.done(loadLayout(w) ? `Basis gespeichert: ${describe(layout)}` : 'Speichern hat nicht geklappt, der Gerätespeicher ist gesperrt oder voll');
  }

  private raise(): void {
    const w = this.world();
    const layout = loadLayout(w);
    if (!layout) return;
    const before = w.buildings.length;
    if (!this.command({ type: 'layout', items: fitLayout(w, HUMAN, layout, WORLD / 2) })) {
      this.done('');
      return;
    }
    const placed = w.buildings.length - before;
    const missing = layout.items.length - placed;
    this.done(`Deine Basis wird aufgebaut: ${placed} Baustellen${missing > 0 ? `. ${missing} nicht dabei: steht schon oder kein Platz` : ''}`);
  }
}
