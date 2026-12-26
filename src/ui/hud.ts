/** Leiste im Spiel: Kupfer, Energie, Ziel, Knöpfe und Karten zum Bauen. */
import { HUMAN, type Session } from '../app/session';
import type { GameAudio } from '../audio/audio';
import { BUILDING_TYPES, type BuildingType } from '../data/buildings';
import { buildingFor, GENERALS, hasUnit, unitFor } from '../data/generals';
import { MAX_LEVEL, POWER_TYPES, POWERS, type PowerType } from '../data/powers';
import { SUPERWEAPON_CHARGE, SUPERWEAPONS } from '../data/superweapons';
import { RULES } from '../data/rules';
import { isAircraft, UNIT_TYPES, UNITS, type UnitType } from '../data/units';
import { CARD_KEYS, type KeyAction } from '../data/keys';
import type { Actions } from '../input/actions';
import type { KeyBindings } from '../input/keyBindings';
import type { EntityType, Pictures } from '../render/thumbnails';
import { builderAt, buildersOf } from '../sim/builders';
import { PRODUCERS } from '../sim/commands';
import { ownerOf } from '../sim/houses';
import { whyNotLearn } from '../sim/career';
import { superweaponOf, weaponCentre } from '../sim/superweapons';
import { TEAMS } from '../sim/types';
import { targetsOf } from '../data/weapons';
import { countUnits, hasBuilding, isSeen, lowPower } from '../sim/world';
import { byId, setText } from './dom';
import { POWER_ICONS, SUPER_ICONS } from './icons';
import { InfoPanel } from './infoPanel';

export type Tab = 'b' | 'u' | 'a' | 'g';

interface Card {
  button: HTMLButtonElement;
  cancel?: () => void;
  update(): void;
}

interface CardParts {
  button: HTMLButtonElement;
  badge: HTMLElement;
  price: HTMLElement;
  bar: HTMLElement;
}

const HOLD_MS = 480;
/** Reihenfolge der Truppenkarten, die eigene Einheit des Generals steht vorn bei den Panzern. */
const UNIT_CARDS = UNIT_TYPES.filter((t) => !UNITS[t].special).flatMap((t) => (t === 'bulle' ? [t, ...UNIT_TYPES.filter((u) => UNITS[u].special && !isAircraft(u))] : t === 'falke' ? [t, 'adler' as const, 'drohne' as const] : [t]));

/** Hinweise für den Anfang, der Reihe nach. */
const GOALS: [BuildingType, string][] = [
  ['kraftwerk', 'Baue ein <b>Kraftwerk</b>.'],
  ['raffinerie', 'Baue eine <b>Raffinerie</b> nah am Kupfer.'],
  ['kaserne', 'Baue eine <b>Kaserne</b> für Infanterie.'],
  ['fabrik', 'Baue eine <b>Fabrik</b> für Panzer.'],
  ['flugfeld', 'Baue einen <b>Flughafen</b> für Jets und Hubschrauber.'],
  ['turm', 'Schütze die Basis mit einem <b>Wachturm</b>.'],
  ['labor', 'Baue ein <b>Techzentrum</b> für schwere Einheiten.'],
  ['waffe', 'Baue eine <b>Waffenzentrale</b> für deine Superwaffe.'],
];

export class Hud {
  private cards: Card[] = [];
  private goal = '';
  private readonly info: InfoPanel;

  constructor(
    private readonly session: Session,
    private readonly actions: Actions,
    private readonly audio: GameAudio,
    private readonly thumbnails: Pictures,
    private readonly keys: KeyBindings,
  ) {
    this.info = new InfoPanel(session, actions, thumbnails);
    keys.onChange(() => this.showKeys());
    this.showKeys();
    byId('tabs').onclick = (e) => {
      const tab = (e.target as HTMLElement).closest('button')?.dataset.t as Tab | undefined;
      if (!tab) return;
      this.showTab(tab);
      this.audio.play('click');
    };
    byId('cArmy').onclick = () => actions.selectArmy();
    byId('cAir').onclick = () => actions.selectAirforce();
    byId('cBox').onclick = () => actions.toggleTool('box');
    byId('cAm').onclick = () => actions.toggleTool('attackMove');
    byId('cGuard').onclick = () => actions.toggleTool('guard');
    byId('cStop').onclick = () => actions.stop();
    byId('cNone').onclick = () => actions.clearSelection();
    byId('cDoz').onclick = () => actions.nextBuilder();
    byId('cBase').onclick = () => actions.showBase();
    byId('cRep').onclick = () => actions.toggleRepair();
    byId('cEvac').onclick = () => actions.evacuate();
    byId('cSell').onclick = () => actions.sell();
    byId('pOk').onclick = () => actions.confirmPlacing();
    byId('pNo').onclick = () => actions.cancelPlacing();
  }

  setVisible(visible: boolean): void {
    for (const id of ['hud', 'top', 'goal', 'supers']) byId(id).hidden = !visible;
    if (!visible) byId('place').hidden = true;
  }

  /** Tastenkürzel auf Knöpfen und Karten. */
  private showKeys(): void {
    const hints: [string, KeyAction][] = [
      ['cArmy', 'army'], ['cAir', 'airforce'], ['cBox', 'box'], ['cAm', 'attackMove'], ['cGuard', 'guard'], ['cStop', 'stop'], ['cRep', 'repair'], ['cSell', 'sell'], ['cBase', 'base'], ['cDoz', 'builder'],
    ];
    for (const [id, action] of hints) byId(id).dataset.key = this.keys.label(action);
    const tabs: Record<string, KeyAction> = { b: 'tabBuildings', u: 'tabUnits', a: 'tabAir', g: 'tabPowers' };
    for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) b.dataset.key = this.keys.label(tabs[b.dataset.t!]!);
    this.cards.forEach((c, i) => {
      if (CARD_KEYS[i]) c.button.dataset.key = this.keys.label(CARD_KEYS[i]);
    });
  }

  /** Karte per Taste auslösen. */
  pressCard(index: number, cancel: boolean): void {
    const card = this.cards[index];
    if (!card) return;
    if (cancel) card.cancel?.();
    else card.button.click();
  }

  showTab(tab: Tab): void {
    const box = byId('cards');
    box.textContent = '';
    const general = this.session.world.generals[HUMAN];
    if (tab === 'b') this.cards = BUILDING_TYPES.filter((t) => general || t !== 'waffe').map((t) => this.buildingCard(box, t));
    else if (tab === 'u' || tab === 'a') this.cards = UNIT_CARDS.filter((t) => hasUnit(general, t, this.session.world.countries[HUMAN]) && isAircraft(t) === (tab === 'a')).map((t) => this.unitCard(box, t));
    else {
      this.cards = POWER_TYPES.map((t) => this.powerCard(box, t));
      if (general) this.cards.push(this.superCard(box));
    }
    box.scrollLeft = 0;
    for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) {
      b.setAttribute('aria-selected', String(b.dataset.t === tab));
    }
    this.showKeys();
    this.update();
  }

  update(): void {
    if (this.session.mode !== 'play') return;
    const w = this.session.world;
    setText(byId('mon'), String(Math.floor(w.money[HUMAN])));
    setText(byId('pw'), `${w.power[HUMAN].used} / ${w.power[HUMAN].made}`);
    byId('pwr').classList.toggle('low', lowPower(w, HUMAN));
    for (const card of this.cards) card.update();
    this.updateButtons();
    this.updateGoal();
    this.updateSupers();
    const { points } = w.careers[HUMAN];
    byId('gPts').hidden = !points;
    setText(byId('gPts'), String(points));
    byId('place').hidden = !this.session.ghost;
    byId<HTMLButtonElement>('pOk').disabled = this.session.ghostProblem !== '';
    this.info.update();
  }

  private updateButtons(): void {
    const s = this.session;
    const units = s.selectedUnits();
    const building = s.selectedBuildings()[0];
    byId('cAm').hidden = byId('cStop').hidden = !units.length;
    byId('cGuard').hidden = !units.some((u) => u.def.weapon);
    byId('cGuard').classList.toggle('on', s.tool === 'guard');
    const house = s.selectedHouse();
    byId('cEvac').hidden = !house || ownerOf(house) !== HUMAN;
    byId('cAir').hidden = !s.world.units.some((u) => u.team === HUMAN && u.def.armor === 'air');
    byId('cNone').hidden = !s.selection.size;
    byId('cRep').hidden = !(building?.done && building.hp < building.maxHp);
    byId('cSell').hidden = !building || (building.done && building.type === 'hq');
    setText(byId('cSell').querySelector('span')!, building && !building.done ? 'Bau abbrechen' : 'Verkaufen');
    byId('cRep').classList.toggle('on', building?.repairing ?? false);
    byId('cAm').classList.toggle('on', s.tool === 'attackMove');
    byId('cBox').classList.toggle('on', s.tool === 'box');

    let text = `${countUnits(s.world, HUMAN)} / ${RULES.unitCap} Truppen`;
    if (units.length === 1) text = `${units[0]!.def.name}, ${Math.ceil(units[0]!.hp)} Leben`;
    else if (units.length) text = `${units.length} ausgewählt`;
    else if (building) {
      const produces = building.done && PRODUCERS.has(building.type);
      const waiting = !building.done && !builderAt(s.world, building);
      text = building.def.name + (produces ? ', Karte antippen = Sammelpunkt' : waiting ? ' wartet auf einen Bulldozer' : '');
    }
    setText(byId('sel'), text);
  }

  /** Countdown der Superwaffen beider Seiten. */
  private updateSupers(): void {
    const w = this.session.world;
    for (const team of TEAMS) {
      const row = byId(`super${team}`);
      const centre = weaponCentre(w, team);
      const kind = superweaponOf(w, team);
      row.hidden = !centre || !kind || !isSeen(w, centre);
      if (row.hidden || !centre || !kind) continue;
      const left = Math.ceil(SUPERWEAPON_CHARGE - centre.charge);
      const held = centre.stun > 0 || lowPower(w, team);
      setText(row.querySelector('span')!, SUPERWEAPONS[kind].name);
      setText(row.querySelector('b')!, left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'BEREIT');
      row.classList.toggle('ready', left <= 0);
      row.classList.toggle('held', held && left > 0);
      row.style.setProperty('--ladung', `${(100 * centre.charge) / SUPERWEAPON_CHARGE}%`);
    }
  }

  private updateGoal(): void {
    const w = this.session.world;
    const next = GOALS.find(([type]) => !hasBuilding(w, HUMAN, type, true) && (type !== 'waffe' || w.generals[HUMAN]));
    const goal =
      this.session.sandboxHint ||
      (!buildersOf(w, HUMAN).length && hasBuilding(w, HUMAN, 'hq')
        ? 'Bilde im Hauptquartier einen <b>Bulldozer</b> aus, er errichtet deine Gebäude.'
        : lowPower(w, HUMAN)
        ? 'Energie knapp: Baue ein weiteres <b>Kraftwerk</b>.'
        : (next?.[1] ?? 'Zerstöre alle Gebäude des <b>Syndikats</b> im Nordosten.'));
    if (goal === this.goal) return;
    this.goal = goal;
    byId('goal').innerHTML = goal;
  }

  /* ---------- Karten ---------- */

  private createCard(
    box: HTMLElement, name: string, price: string, title: string, picture: string,
    onClick: (e: MouseEvent) => void, onCancel?: () => void,
  ): CardParts {
    const button = document.createElement('button');
    button.className = 'card';
    button.title = title;
    button.innerHTML = `${picture}<u></u><em hidden></em><span></span><small></small><i></i>`;
    const badge = button.querySelector('em')!;
    const priceLabel = button.querySelector('small')!;
    const bar = button.querySelector('i')!;
    button.querySelector('span')!.textContent = name;
    priceLabel.textContent = price;

    // Lange drücken oder Rechtsklick bricht den letzten Auftrag ab.
    let timer = 0;
    let held = false;
    button.onpointerdown = (e) => {
      held = false;
      if (e.button === 0) timer = window.setTimeout(() => ((held = true), onCancel?.()), HOLD_MS);
    };
    button.onpointerup = button.onpointerleave = button.onpointercancel = () => clearTimeout(timer);
    button.oncontextmenu = (e) => {
      e.preventDefault();
      // Auf dem Handy löst langes Drücken beides aus, abgebrochen wird aber nur einmal.
      if ((e as PointerEvent).pointerType !== 'touch') onCancel?.();
    };
    button.onclick = (e) => {
      if (!held) onClick(e);
      held = false;
    };
    box.append(button);
    return { button, badge, price: priceLabel, bar };
  }

  private thumbnail(type: EntityType): string {
    return `<img alt="" src="${this.thumbnails.get(type) ?? ''}">`;
  }

  private setProgress(c: CardParts, count: number, progress: number): void {
    c.badge.hidden = !count;
    setText(c.badge, String(count));
    c.bar.style.width = `${progress * 100}%`;
    // Dunkler Schleier, der sich mit dem Fortschritt im Uhrzeigersinn öffnet
    c.button.classList.toggle('busy', count > 0);
    c.button.style.setProperty('--fertig', `${progress * 360}deg`);
  }

  private buildingCard(box: HTMLElement, type: BuildingType): Card {
    const def = buildingFor(this.session.world.generals[HUMAN], type);
    const title = `${def.name}: Energie ${def.power > 0 ? '+' : ''}${def.power}`;
    const c = this.createCard(box, def.name, String(def.cost), title, this.thumbnail(type), () =>
      this.actions.toggleBuilding(type),
    );
    return {
      button: c.button,
      update: () => {
        const w = this.session.world;
        const available = buildersOf(w, HUMAN).length > 0 && (!def.requires || hasBuilding(w, HUMAN, def.requires)) &&
          !(def.limit && w.buildings.filter((b) => b.team === HUMAN && b.type === type).length >= def.limit);
        c.button.classList.toggle('off', !available);
        c.button.classList.toggle('poor', available && w.money[HUMAN] < def.cost);
        c.button.classList.toggle('act', this.session.ghost?.type === type);
        const sites = w.buildings.filter((b) => b.team === HUMAN && b.type === type && !b.done);
        this.setProgress(c, sites.length, sites[0]?.progress ?? 0);
      },
    };
  }

  private unitCard(box: HTMLElement, type: UnitType): Card {
    const def = unitFor(this.session.world.generals[HUMAN], type, this.session.world.countries[HUMAN]);
    const title = `${def.name}: ${def.hp} Leben${def.weapon ? `, Reichweite ${def.weapon.range}, trifft ${targetsOf(def.weapon.kind)}` : ''}`;
    const c = this.createCard(
      box, def.name, String(def.cost), title, this.thumbnail(type),
      () => this.actions.train(type),
      () => this.actions.cancelTraining(type, def.name),
    );
    return {
      button: c.button,
      cancel: () => this.actions.cancelTraining(type, def.name),
      update: () => {
        const w = this.session.world;
        const available = hasBuilding(w, HUMAN, def.builtAt) && (!def.requires || hasBuilding(w, HUMAN, def.requires));
        c.button.classList.toggle('off', !available);
        c.button.classList.toggle('poor', available && w.money[HUMAN] < def.cost);
        let count = 0;
        let progress = 0;
        for (const b of w.buildings) {
          if (b.team !== HUMAN) continue;
          count += b.queue.filter((q) => q === type).length;
          if (b.queue[0] === type) progress = Math.max(progress, b.queueProgress);
        }
        this.setProgress(c, count, progress);
      },
    };
  }

  private powerCard(box: HTMLElement, type: PowerType): Card {
    const def = POWERS[type];
    const c = this.createCard(box, def.name, '', '', POWER_ICONS[type], (e) => {
      if ((e.target as HTMLElement).closest('.learn')) this.actions.learn(type);
      else this.actions.togglePower(type);
    });
    c.button.insertAdjacentHTML('beforeend', `<b class="learn" hidden></b><s>${'<q></q>'.repeat(MAX_LEVEL)}</s>`);
    const learn = c.button.querySelector<HTMLElement>('.learn')!;
    const pips = c.button.querySelectorAll('q');
    return {
      button: c.button,
      // Umschalt + Taste schaltet die nächste Stufe frei.
      cancel: () => this.actions.learn(type),
      update: () => {
        const w = this.session.world;
        const level = w.careers[HUMAN].levels[type];
        const left = w.cooldowns[HUMAN][type];
        const problem = whyNotLearn(w, HUMAN, type);
        const needed = def.ranks[level];
        pips.forEach((p, i) => p.classList.toggle('on', i < level));
        learn.hidden = problem !== '';
        setText(learn, level ? `+ Stufe ${level + 1}` : 'Freischalten');
        setText(c.price, !level ? (w.careers[HUMAN].rank < needed! ? `ab Rang ${needed}` : '1 Punkt') : left > 0 ? `${Math.ceil(left)} s` : 'bereit');
        const title = `${def.name}. ${def.levels.map((t, i) => `Stufe ${i + 1} (ab Rang ${def.ranks[i]}): ${t}`).join('. ')}`;
        if (c.button.title !== title) c.button.title = title;
        c.button.classList.toggle('off', !level || left > 0);
        c.button.classList.toggle('act', this.session.tool === type);
        c.bar.style.width = level ? `${100 - (100 * left) / def.cooldown}%` : '0';
      },
    };
  }

  private superCard(box: HTMLElement): Card {
    const kind = GENERALS[this.session.world.generals[HUMAN]!].superweapon;
    const c = this.createCard(box, SUPERWEAPONS[kind].name, '', 'Superwaffe, braucht eine Waffenzentrale', SUPER_ICONS[kind], () => this.actions.toggleSuperweapon());
    c.button.classList.add('super');
    return {
      button: c.button,
      update: () => {
        const centre = weaponCentre(this.session.world, HUMAN);
        const charge = centre?.charge ?? 0;
        const left = SUPERWEAPON_CHARGE - charge;
        setText(c.price, !centre ? 'Waffenzentrale' : left > 0 ? `${Math.ceil(left)} s` : 'bereit');
        c.button.classList.toggle('off', left > 0);
        c.button.classList.toggle('act', this.session.tool === 'super');
        c.bar.style.width = `${(100 * charge) / SUPERWEAPON_CHARGE}%`;
      },
    };
  }
}
