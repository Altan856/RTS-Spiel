/** Leiste im Spiel: Kupfer, Energie, Ziel, Knöpfe und Karten zum Bauen. */
import { HUMAN, type Session } from '../app/session';
import type { GameAudio } from '../audio/audio';
import { BUILDING_TYPES, BUILDINGS, type BuildingType } from '../data/buildings';
import { POWER_TYPES, POWERS, type PowerType } from '../data/powers';
import { RULES } from '../data/rules';
import { UNIT_TYPES, UNITS, type UnitType } from '../data/units';
import { CARD_KEYS, type KeyAction } from '../data/keys';
import type { Actions } from '../input/actions';
import type { KeyBindings } from '../input/keyBindings';
import type { EntityType } from '../render/thumbnails';
import { builderAt, buildersOf } from '../sim/builders';
import { PRODUCERS } from '../sim/commands';
import { countUnits, hasBuilding, lowPower } from '../sim/world';
import { byId, setText } from './dom';
import { InfoPanel } from './infoPanel';

type Tab = 'b' | 'u' | 'g';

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

/** Symbole der Fähigkeiten als SVG-Pfade. */
const POWER_ICONS: Record<PowerType, string> = {
  luft: 'M10 60L70 34l18-22 8 3-8 24 10 34-9 3-22-26-20 9 2 14-8 3-7-14-15-6z',
  drop: 'M50 8C26 8 10 24 10 40c8-6 14-6 20 0 6-6 14-6 20 0 6-6 14-6 20 0 6-6 12-6 20 0C90 24 74 8 50 8zM12 42l34 30M88 42L54 72M50 42v28M42 70h16v18H42z',
  rep: 'M38 10h24v28h28v24H62v28H38V62H10V38h28z',
};

/** Hinweise für den Anfang, der Reihe nach. */
const GOALS: [BuildingType, string][] = [
  ['kraftwerk', 'Baue ein <b>Kraftwerk</b>.'],
  ['raffinerie', 'Baue eine <b>Raffinerie</b> nah am Kupfer.'],
  ['kaserne', 'Baue eine <b>Kaserne</b> für Infanterie.'],
  ['fabrik', 'Baue eine <b>Fabrik</b> für Panzer.'],
  ['turm', 'Schütze die Basis mit einem <b>Wachturm</b>.'],
  ['labor', 'Baue ein <b>Techzentrum</b> für Haubitze und Falke.'],
];

export class Hud {
  private cards: Card[] = [];
  private goal = '';
  private readonly info: InfoPanel;

  constructor(
    private readonly session: Session,
    private readonly actions: Actions,
    private readonly audio: GameAudio,
    private readonly thumbnails: Map<EntityType, string>,
    private readonly keys: KeyBindings,
  ) {
    this.info = new InfoPanel(session, actions, thumbnails);
    keys.onChange(() => this.showKeys());
    this.showKeys();
    byId('tabs').onclick = (e) => {
      const tab = (e.target as HTMLElement).dataset.t as Tab | undefined;
      if (!tab) return;
      this.showTab(tab);
      this.audio.play('click');
    };
    byId('cArmy').onclick = () => actions.selectArmy();
    byId('cBox').onclick = () => actions.toggleTool('box');
    byId('cAm').onclick = () => actions.toggleTool('attackMove');
    byId('cStop').onclick = () => actions.stop();
    byId('cNone').onclick = () => actions.clearSelection();
    byId('cDoz').onclick = () => actions.nextBuilder();
    byId('cBase').onclick = () => actions.showBase();
    byId('cRep').onclick = () => actions.toggleRepair();
    byId('cSell').onclick = () => actions.sell();
    byId('pOk').onclick = () => actions.confirmPlacing();
    byId('pNo').onclick = () => actions.cancelPlacing();
  }

  setVisible(visible: boolean): void {
    for (const id of ['hud', 'top', 'goal']) byId(id).hidden = !visible;
    if (!visible) byId('place').hidden = true;
  }

  /** Tastenkürzel auf Knöpfen und Karten. */
  private showKeys(): void {
    const hints: [string, KeyAction][] = [
      ['cArmy', 'army'], ['cBox', 'box'], ['cAm', 'attackMove'], ['cStop', 'stop'], ['cRep', 'repair'], ['cSell', 'sell'], ['cBase', 'base'], ['cDoz', 'builder'],
    ];
    for (const [id, action] of hints) byId(id).dataset.key = this.keys.label(action);
    const tabs: Record<string, KeyAction> = { b: 'tabBuildings', u: 'tabUnits', g: 'tabPowers' };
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
    if (tab === 'b') this.cards = BUILDING_TYPES.map((t) => this.buildingCard(box, t));
    else if (tab === 'u') this.cards = UNIT_TYPES.map((t) => this.unitCard(box, t));
    else this.cards = POWER_TYPES.map((t) => this.powerCard(box, t));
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
    byId('place').hidden = !this.session.ghost;
    byId<HTMLButtonElement>('pOk').disabled = this.session.ghostProblem !== '';
    this.info.update();
  }

  private updateButtons(): void {
    const s = this.session;
    const units = s.selectedUnits();
    const building = s.selectedBuildings()[0];
    byId('cAm').hidden = byId('cStop').hidden = !units.length;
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

  private updateGoal(): void {
    const w = this.session.world;
    const next = GOALS.find(([type]) => !hasBuilding(w, HUMAN, type, true));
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
    onClick: () => void, onCancel?: () => void,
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
    button.onclick = () => {
      if (!held) onClick();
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
    const def = BUILDINGS[type];
    const title = `${def.name}: Energie ${def.power > 0 ? '+' : ''}${def.power}`;
    const c = this.createCard(box, def.name, String(def.cost), title, this.thumbnail(type), () =>
      this.actions.toggleBuilding(type),
    );
    return {
      button: c.button,
      update: () => {
        const w = this.session.world;
        const available = buildersOf(w, HUMAN).length > 0 && (!def.requires || hasBuilding(w, HUMAN, def.requires));
        c.button.classList.toggle('off', !available);
        c.button.classList.toggle('poor', available && w.money[HUMAN] < def.cost);
        c.button.classList.toggle('act', this.session.ghost?.type === type);
        const sites = w.buildings.filter((b) => b.team === HUMAN && b.type === type && !b.done);
        this.setProgress(c, sites.length, sites[0]?.progress ?? 0);
      },
    };
  }

  private unitCard(box: HTMLElement, type: UnitType): Card {
    const def = UNITS[type];
    const title = `${def.name}: ${def.hp} Leben${def.weapon ? `, Reichweite ${def.weapon.range}` : ''}`;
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
    const icon =
      '<svg viewBox="-35 -14 170 150">' +
      `<path d="${POWER_ICONS[type]}" fill="#f4e7d0" stroke="#f4e7d0" stroke-width="2"/></svg>`;
    const c = this.createCard(box, def.name, '', def.name, icon, () => this.actions.togglePower(type));
    return {
      button: c.button,
      update: () => {
        const left = this.session.world.cooldowns[HUMAN][type];
        setText(c.price, left > 0 ? `${Math.ceil(left)} s` : 'bereit');
        c.button.classList.toggle('off', left > 0);
        c.button.classList.toggle('act', this.session.tool === type);
        c.bar.style.width = `${100 - (100 * left) / def.cooldown}%`;
      },
    };
  }
}
