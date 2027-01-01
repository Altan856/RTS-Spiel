/** Warteschlange der Ausbildung: ein Bild je Auftrag, das laufende mit Uhr und Prozent. Ist ein Gebäude gewählt, zeigt sie seine Aufträge, sonst die aller Gebäude. */
import { HUMAN, type Session } from '../app/session';
import { SQUAD_FACE, SQUAD_TYPES, SQUADS, type SquadType } from '../data/squads';
import type { UnitType } from '../data/units';
import type { Actions } from '../input/actions';
import type { Building } from '../sim/types';
import { defOf } from '../sim/world';
import { byId } from './dom';

interface Entry { at: number; unit: UnitType; squad: number; what: UnitType | SquadType; count: number; progress: number | null; loop: boolean; waits: boolean }
const HOLD_MS = 450;

/** Welcher Trupp das ist, steht nicht im Auftrag, seine Mitglieder verraten ihn. */
function squadOf(members: readonly UnitType[]): SquadType {
  const key = [...members].sort().join();
  return SQUAD_TYPES.find((s) => [...SQUADS[s].units].sort().join() === key) ?? SQUAD_TYPES[0]!;
}

function entriesOf(b: Building, merge: boolean): Entry[] {
  const list: Entry[] = [];
  for (let i = 0; i < b.queue.length; ) {
    const squad = b.queueSquad[i]!;
    const unit = b.queue[i]!;
    const size = squad ? b.queueSquad.filter((s) => s === squad).length : 1;
    const what = squad ? squadOf(b.queue.slice(i, i + size)) : unit;
    const before = list.at(-1);
    // Gleiche Aufträge hintereinander sind ein Bild mit Zahl, das laufende bleibt für sich
    if (before && before.what === what && (merge || list.length > 1)) before.count++;
    else list.push({ at: b.id, unit, squad, what, count: 1, progress: i ? null : b.queueProgress, loop: b.repeat?.includes(what) ?? false, waits: false });
    i += size;
  }
  for (const what of b.repeat ?? []) if (!list.some((e) => e.what === what)) list.push({ at: b.id, unit: what in SQUADS ? SQUADS[what as SquadType].units[0]! : (what as UnitType), squad: 0, what, count: 0, progress: null, loop: true, waits: !b.queue.length });
  return list;
}

export class QueueStrip {
  private readonly root = byId('queue');
  private shown = '';
  private entries: Entry[] = [];

  constructor(private readonly session: Session, private readonly actions: Actions, private readonly picture: (type: UnitType) => string) {
    let timer = 0;
    let held = false;
    const entryOf = (e: Event): Entry | undefined => this.entries[Number((e.target as HTMLElement).closest('button')?.dataset.i ?? -1)];
    this.root.onpointerdown = (e) => {
      held = false;
      const entry = entryOf(e);
      if (entry && e.button === 0) timer = window.setTimeout(() => ((held = true), this.loop(entry)), HOLD_MS);
    };
    this.root.onpointerup = this.root.onpointerleave = this.root.onpointercancel = () => clearTimeout(timer);
    this.root.onclick = (e) => {
      const entry = entryOf(e);
      if (entry && !held) {
        if (e.shiftKey) this.loop(entry);
        else this.actions.cancelQueued(entry.unit, this.nameOf(entry), entry.at, entry.squad || undefined, entry.what);
      }
      held = false;
    };
    this.root.oncontextmenu = (e) => e.preventDefault();
  }

  private loop(e: Entry): void {
    this.actions.toggleRepeat(e.what, this.nameOf(e), e.at);
  }

  private nameOf(e: Entry): string {
    return e.what in SQUADS ? SQUADS[e.what as SquadType].name : defOf(this.session.world, HUMAN, e.unit).name;
  }

  update(): void {
    const w = this.session.world;
    const makers = w.buildings.filter((b) => b.team === HUMAN && !b.dead && (b.queue.length || b.repeat?.length));
    const chosen = this.session.selectedBuildings().filter((b) => PRODUCING.has(b.type));
    const all = (chosen.length ? makers.filter((b) => chosen.includes(b)) : makers).flatMap((b) => entriesOf(b, !chosen.length));
    // Was gerade läuft, steht vorn
    this.entries = all.sort((a, b) => Number(b.progress !== null) - Number(a.progress !== null));
    const key = this.entries.map((e) => `${e.at}${e.what}${e.count}${e.progress === null}${e.loop}${e.waits}`).join('|');
    if (key !== this.shown) {
      this.shown = key;
      this.root.classList.toggle('empty', !this.entries.length);
      this.root.innerHTML = this.entries.map((e, i) =>
        `<button data-i="${i}" class="${e.loop ? 'loop' : ''}${e.waits ? ' waits' : ''}${e.progress !== null ? ' now' : ''}" title="${this.nameOf(e)}: Klick bricht ab, lange drücken schaltet die Dauerproduktion um"><img alt="${this.nameOf(e)}" src="${this.picture(e.what in SQUADS ? SQUAD_FACE[e.what as SquadType] : e.unit)}">${e.count > 1 ? `<em>${e.count}</em>` : ''}${e.loop ? '<tt>∞</tt>' : ''}<b></b></button>`).join('');
    }
    const buttons = this.root.querySelectorAll('button');
    this.entries.forEach((e, i) => {
      if (e.progress === null) return;
      const button = buttons[i]!;
      button.style.setProperty('--fertig', `${e.progress * 360}deg`);
      const text = `${Math.floor(e.progress * 100)} %`;
      const label = button.querySelector('b')!;
      if (label.textContent !== text) label.textContent = text;
    });
  }
}
const PRODUCING = new Set<string>(['hq', 'kaserne', 'fabrik', 'flugfeld', 'werft']);
