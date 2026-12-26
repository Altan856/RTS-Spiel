/** Anzeige der Auswahl: Bild, Zustand und Werte, bei mehreren Einheiten eine Übersicht nach Art. */
import type { Session } from '../app/session';
import { RANKS } from '../data/rules';
import type { UnitType } from '../data/units';
import { UNITS } from '../data/units';
import type { Actions } from '../input/actions';
import type { EntityType } from '../render/thumbnails';
import { builderAt } from '../sim/builders';
import type { Building, Unit } from '../sim/types';
import { byId, setText } from './dom';

const ORDERS: Record<Unit['order'], string> = {
  idle: 'Wartet', move: 'Unterwegs', attackMove: 'Rückt kämpfend vor', attack: 'Greift an', harvest: 'Sammelt Kupfer', build: 'Baut',
};
const RANK_NAMES = ['Rekrut', 'Veteran', 'Elite'];

export class InfoPanel {
  private readonly root = byId('info');
  /** Kennung des gezeigten Inhalts. Nur bei Wechsel wird neu aufgebaut, sonst nur Werte aktualisiert. */
  private shown = '-';

  constructor(
    private readonly session: Session,
    private readonly actions: Actions,
    private readonly thumbnails: Map<EntityType, string>,
  ) {}

  update(): void {
    const units = this.session.selectedUnits();
    const building = this.session.selectedBuildings()[0];
    if (units.length > 1) this.showGroup(units);
    else if (units.length) this.showOne(units[0]!);
    else if (building) this.showOne(building);
    else this.rebuild('', '<div class="idle"><i></i><span>Keine Auswahl</span></div>');
  }

  private rebuild(key: string, html: string): boolean {
    if (this.shown === key) return false;
    this.shown = key;
    this.root.innerHTML = html;
    return true;
  }

  private showOne(e: Unit | Building): void {
    this.rebuild(
      `${e.kind}${e.id}`,
      `<img alt="" src="${this.thumbnails.get(e.type) ?? ''}"><div class="data"><b></b><div class="life"><i></i></div><p></p><dl></dl></div>`,
    );
    const share = Math.max(0, e.hp / e.maxHp);
    const life = this.root.querySelector<HTMLElement>('.life i')!;
    life.style.width = `${share * 100}%`;
    life.className = share > 0.6 ? '' : share > 0.3 ? 'warn' : 'bad';
    setText(this.root.querySelector('b')!, e.def.name);
    setText(this.root.querySelector('p')!, e.kind === 'unit' ? this.unitState(e) : this.buildingState(e));
    const values: [string, string][] = [['Leben', `${Math.ceil(e.hp)} / ${e.maxHp}`]];
    const weapon = e.def.weapon;
    if (weapon) {
      const rank = e.kind === 'unit' ? RANKS.damage[e.rank]! : 1;
      values.push(['Schaden', String(Math.round((weapon.damage * rank) / weapon.cooldown)) + ' /s'], ['Reichweite', String(weapon.range)]);
    }
    if (e.kind === 'unit' && weapon) values.push(['Rang', RANK_NAMES[e.rank]!]);
    if (e.type === 'sammler') values.push(['Ladung', String(Math.floor((e as Unit).cargo))]);
    if (e.kind === 'building') values.push(['Energie', `${e.def.power > 0 ? '+' : ''}${e.def.power}`]);
    const list = this.root.querySelector('dl')!;
    if (list.children.length !== values.length * 2) {
      list.textContent = '';
      for (const [name] of values) list.insertAdjacentHTML('beforeend', `<dt>${name}</dt><dd></dd>`);
    }
    values.forEach(([, value], i) => setText(list.children[i * 2 + 1] as HTMLElement, value));
  }

  private unitState(u: Unit): string {
    if (u.target && u.order !== 'harvest') return 'Im Gefecht';
    return ORDERS[u.order];
  }

  private buildingState(b: Building): string {
    if (!b.done) return builderAt(this.session.world, b) ? `Im Bau: ${Math.floor(b.progress * 100)} %` : 'Wartet auf einen Bulldozer';
    if (b.queue.length) return `Bildet aus: ${UNITS[b.queue[0]!].name}${b.queue.length > 1 ? ` und ${b.queue.length - 1} weitere` : ''}`;
    return b.repairing ? 'Wird repariert' : 'In Betrieb';
  }

  private showGroup(units: Unit[]): void {
    const counts = new Map<UnitType, Unit[]>();
    for (const u of units) counts.set(u.type, [...(counts.get(u.type) ?? []), u]);
    const types = [...counts.keys()];
    const isNew = this.rebuild(
      `gruppe ${types.join()}`,
      `<div class="group">${types.map((t) => `<button title="Nur ${UNITS[t].name} wählen"><img alt="" src="${this.thumbnails.get(t) ?? ''}"><em></em><i></i></button>`).join('')}</div>`,
    );
    const buttons = this.root.querySelectorAll<HTMLElement>('.group button');
    types.forEach((t, i) => {
      const list = counts.get(t)!;
      const button = buttons[i]!;
      if (isNew) button.onclick = () => this.actions.select(this.session.selectedUnits().filter((u) => u.type === t));
      setText(button.querySelector('em')!, String(list.length));
      button.querySelector<HTMLElement>('i')!.style.width = `${(100 * list.reduce((s, u) => s + u.hp / u.maxHp, 0)) / list.length}%`;
    });
  }
}
