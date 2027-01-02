/** Anzeige der Auswahl: Bild, Zustand und Werte, bei mehreren Einheiten eine Übersicht nach Art. */
import { hubLoad } from '../sim/airlift';
import { isWall } from '../sim/walls';
import { crewOf } from '../sim/carrier';
import { UPGRADES } from '../data/upgrades';
import { HUMAN, type Session } from '../app/session';
import { COUNTRIES } from '../data/countries';
import { GENERALS } from '../data/generals';
import { CAREER } from '../data/powers';
import { targetsOf } from '../data/weapons';
import { RANKS } from '../data/rules';
import type { UnitType } from '../data/units';
import { firepower } from '../data/units';
import { outage } from '../sim/power';
import { defOf } from '../sim/world';
import type { Actions } from '../input/actions';
import type { Pictures } from '../render/thumbnails';
import { builderAt } from '../sim/builders';
import { capacityOf, isHouse, loadOf } from '../sim/houses';
import { rankProgress } from '../sim/career';
import type { Building, Flight, Unit } from '../sim/types';
import { byId, setText } from './dom';
import { GENERAL_ICONS } from './icons';
import { tradeRate } from '../sim/income';

const ORDERS: Record<Unit['order'], string> = {
  idle: 'Wartet', move: 'Unterwegs', attackMove: 'Rückt kämpfend vor', attack: 'Greift an', harvest: 'Sammelt Vorräte', build: 'Baut', enter: 'Besetzt ein Haus', capture: 'Nimmt ein Gebäude ein', mend: 'Zur Reparatur', guard: 'Sichert den Bereich',
};
const FLIGHT_STATES: Partial<Record<Flight['phase'], string>> = {
  parked: 'Am Stellplatz', out: 'Rollt zum Start', roll: 'Startet', home: 'Kehrt zurück', final: 'Landet', rollout: 'Landet', in: 'Rollt zum Stellplatz',
};
const RANK_NAMES = ['Rekrut', 'Veteran', 'Elite'];

export class InfoPanel {
  private readonly root = byId('info');
  /** Kennung des gezeigten Inhalts. Nur bei Wechsel wird neu aufgebaut, sonst nur Werte aktualisiert. */
  private shown = '-';

  constructor(
    private readonly session: Session,
    private readonly actions: Actions,
    private readonly thumbnails: Pictures,
    private readonly openBoard: () => void,
  ) {}

  update(): void {
    const units = this.session.selectedUnits();
    const building = this.session.selectedBuildings()[0];
    const house = this.session.selectedHouse();
    if (units.length > 1) this.showGroup(units);
    else if (units.length) this.showOne(units[0]!);
    else if (building ?? house) this.showOne((building ?? house)!);
    else this.showGeneral();
  }

  /** Ohne Auswahl: der eigene General mit Rang und Fortschritt. */
  private showGeneral(): void {
    const { generals, careers, countries } = this.session.world;
    const general = generals[HUMAN];
    if (!general) {
      this.rebuild('', '<div class="idle"><i></i><span>Keine Auswahl</span></div>');
      return;
    }
    const { title } = GENERALS[general];
    const { name: country, generals: names } = COUNTRIES[countries[HUMAN]];
    const c = careers[HUMAN];
    this.rebuild(
      `general ${general} ${countries[HUMAN]}`,
      `<div class="general">${GENERAL_ICONS[general]}<div class="data"><b>${names[general]}</b><p>${title}, ${country}</p><span class="stars"></span><div class="life"><i></i></div><dl><dt>Rang</dt><dd></dd><dt>Punkte</dt><dd></dd></dl></div></div>`,
    );
    this.root.querySelector<HTMLElement>('.general')!.onclick = this.openBoard;
    const max = CAREER.thresholds.length;
    setText(this.root.querySelector('.stars')!, '★'.repeat(c.rank) + '☆'.repeat(max - c.rank));
    this.root.querySelector<HTMLElement>('.life i')!.style.width = `${rankProgress(c) * 100}%`;
    const [rank, points] = this.root.querySelectorAll('dd');
    setText(rank!, c.rank < max ? `${c.rank}, noch ${Math.ceil(CAREER.thresholds[c.rank]! - c.xp)} bis ${c.rank + 1}` : `${c.rank}, höchster`);
    setText(points!, String(c.points));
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
    this.root.querySelector<HTMLElement>('img')!.onclick = () => this.actions.showSelection();
    // Eine Mauer zählt als Ganzes
    const all = e.type === 'mauer' ? this.session.selectedBuildings() : [e];
    const [hp, maxHp] = [all.reduce((s, b) => s + b.hp, 0), all.reduce((s, b) => s + b.maxHp, 0)];
    const share = Math.max(0, hp / maxHp);
    const life = this.root.querySelector<HTMLElement>('.life i')!;
    life.style.width = `${share * 100}%`;
    life.className = share > 0.6 ? '' : share > 0.3 ? 'warn' : 'bad';
    setText(this.root.querySelector('b')!, 'role' in e.def && e.def.role ? `${e.def.name}, ${e.def.role}` : e.def.name);
    setText(this.root.querySelector('p')!, e.kind === 'unit' ? this.unitState(e) : this.buildingState(e));
    const values: [string, string][] = [['Leben', `${Math.ceil(hp)} / ${maxHp}`]];
    if (e.type === 'mauer') values.push(['Länge', `${all.length} Stück`]);
    const weapon = e.def.weapon;
    if (weapon) {
      const rank = e.kind === 'unit' ? RANKS.damage[e.rank]! : 1;
      values.push(['Schaden', String(Math.round(firepower(e.def) * rank)) + ' /s'], ['Reichweite', String(Math.round(weapon.range))], ['Trifft', targetsOf(weapon.kind)]);
    }
    if (e.kind === 'unit' && weapon) values.push(['Rang', RANK_NAMES[e.rank]!]);
    if (e.kind === 'unit' && e.flight && e.def.jet) values.splice(2, 0, ['Munition', `${e.flight.ammo} / ${e.def.jet.ammo}`]);
    if (e.type === 'sammler') values.push(['Ladung', String(Math.floor((e as Unit).cargo))]);
    if (e.kind === 'building' && isHouse(e)) {
      values.push(['Besatzung', `${loadOf(e)} / ${capacityOf(e)}`]);
      if (e.def.civil!.income) values.push(['Vorräte', `+${e.def.civil!.income} /s`]);
    } else if (e.kind === 'building' && e.def.power) values.push(['Energie', `${e.def.power > 0 ? '+' : ''}${e.def.power}`]);
    if (e.kind === 'unit' && e.def.squadron) {
      const jets = crewOf(this.session.world, e);
      const up = jets.filter((j) => j.flight!.phase !== 'parked').length;
      values.splice(2, 0, ['Jets', `${jets.length - up} an Deck, ${up} in der Luft`]);
    }
    if (e.kind === 'unit') values.push(['Tempo', String(Math.round(e.def.speed * 10) / 10)]);
    if (e.kind === 'building' && e.def.cells) values.push(['Häftlinge', `${e.inmates?.length ?? 0} / ${e.def.cells}`]);
    if (e.kind === 'building' && (e.def.income || e.inmates?.length) && e.done) values.push(['Einkommen', `+${Math.round(tradeRate(this.session.world, e) * 60)} pro Minute`]);
    if (e.kind === 'building' && e.earned) values.push(['Eingebracht', Math.floor(e.earned).toLocaleString('de-DE')]);
    if (capacityOf(e) && !(e.kind === 'building' && isHouse(e))) values.push(['Besatzung', `${e.kind === 'building' && e.def.hub ? hubLoad(this.session.world, e).load : loadOf(e)} / ${capacityOf(e)}`]);
    const list = this.root.querySelector('dl')!;
    if (list.children.length !== values.length * 2) {
      list.textContent = '';
      for (const [name] of values) list.insertAdjacentHTML('beforeend', `<dt>${name}</dt><dd></dd>`);
    }
    values.forEach(([, value], i) => setText(list.children[i * 2 + 1] as HTMLElement, value));
  }

  private unitState(u: Unit): string {
    if (u.stun > 0) return `Lahmgelegt, noch ${Math.ceil(u.stun)} s`;
    if (u.def.hauler) return u.flight!.phase === 'parked' ? (u.flight!.lift ? 'Schließt die Klappe' : 'Klappe offen, wartet auf Truppen') : u.flight!.phase === 'fly' ? (u.flight!.lift?.stage === 'gather' ? 'Sammelt sich in der Luft' : 'Im Anflug auf das Ziel') : FLIGHT_STATES[u.flight!.phase] ?? 'Auf dem Heimflug';
    if (u.ablaze) return 'Deck brennt, Starts dauern länger';
    if (u.flight && FLIGHT_STATES[u.flight.phase]) return FLIGHT_STATES[u.flight.phase]!;
    if (u.target && u.order !== 'harvest') return 'Im Gefecht';
    return ORDERS[u.order];
  }

  private buildingState(b: Building): string {
    if (isHouse(b)) return b.occupants.length ? 'Besetzt' : 'Leer, Soldaten können hinein';
    if (b.stun > 0) return `Lahmgelegt, noch ${Math.ceil(b.stun)} s`;
    if (isWall(b)) {
      const left = this.session.selectedBuildings().filter((o) => !o.done).length;
      return left ? `Im Bau, noch ${left} Stück` : 'Deckung für Soldaten';
    }
    if (!b.done) return builderAt(this.session.world, b) ? `Im Bau: ${Math.floor(b.progress * 100)} %` : 'Wartet auf einen Bulldozer';
    const power = outage(this.session.world, b);
    if (power === 'aus') return 'Kein Strom: Die Anlage ist aus. Baue ein Kraftwerk';
    if (b.research) return `Forscht: ${UPGRADES[b.research.upgrade].name}, ${Math.ceil(b.research.left)} s`;
    if (b.queue.length) return `Bildet aus: ${defOf(this.session.world, b.team, b.queue[0]!).name}${b.queue.length > 1 ? ` und ${b.queue.length - 1} weitere` : ''}`;
    if (power === 'halb' && b.def.income) return 'Strommangel: nur halbe Einnahmen';
    return b.repairing ? 'Wird repariert' : 'In Betrieb';
  }

  private showGroup(units: Unit[]): void {
    const counts = new Map<UnitType, Unit[]>();
    for (const u of units) counts.set(u.type, [...(counts.get(u.type) ?? []), u]);
    const types = [...counts.keys()];
    const isNew = this.rebuild(
      `gruppe ${types.join()}`,
      `<div class="group">${types.map((t) => `<button title="Nur ${defOf(this.session.world, HUMAN, t).name} wählen"><img alt="" src="${this.thumbnails.get(t) ?? ''}"><em></em><i></i></button>`).join('')}</div>`,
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
