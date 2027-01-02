/** Leiste im Spiel: Kupfer, Energie, Ziel, Knöpfe und Karten zum Bauen. */
import { canPatrol } from '../sim/patrol';
import { canDig, hasSmoke } from '../sim/fieldcraft';
import { armyLeft } from '../sim/battle';
import { LOADOUTS, type LoadType, loadsOf, USUAL, usualLoad } from '../data/loadouts';
import { EVENTS, ZONES } from '../data/variety';
import { FORMATIONS, type Shape, SHAPES } from '../data/rules';
import { COMMAND_HELP } from '../data/help';
import { type SquadDef, SQUAD_FACE, SQUADS, SQUAD_TYPES, type SquadType } from '../data/squads';
import { type Kind, KIND_TYPES, KINDS } from '../input/kinds';
import { isWall } from '../sim/walls';
import { squadCost } from '../sim/commands';
import { HUMAN, type Session } from '../app/session';
import type { GameAudio } from '../audio/audio';
import { BUILDING_TYPES, BUILDINGS, type BuildingType } from '../data/buildings';
import { COUNTRIES } from '../data/countries';
import { hasBuildingType, hasUnit, unitFor } from '../data/generals';
import { UPGRADE_TYPES, UPGRADES, type UpgradeType } from '../data/upgrades';
import { MAX_LEVEL, POWERS, powersOf, type PowerType } from '../data/powers';
import { SUPERWEAPON_CHARGE, type SuperweaponType, SUPERWEAPONS } from '../data/superweapons';
import { INCOME_VIEW, STANCES } from '../data/rules';
import { landConnected, hasSea } from '../map/terrain';
import { firepower, UNITS, type UnitType, UNIT_CARDS } from '../data/units';
import { CARD_KEYS, KEY_ACTIONS, type KeyAction } from '../data/keys';
import type { Actions } from '../input/actions';
import type { KeyBindings } from '../input/keyBindings';
import type { EntityType, Pictures } from '../render/thumbnails';
import { builderAt, buildersOf } from '../sim/builders';
import { isHurt, mendsAt } from '../sim/mend';
import { inZone, missionOf } from '../sim/mission';
import { missingForBuilding, PRODUCERS, whyNotResearch } from '../sim/commands';
import { canMarch, inFormation } from '../sim/march';
import { whyNotLearn } from '../sim/career';
import { choicesOf, superPrice, superweaponOf, weaponCentre } from '../sim/superweapons';
import { type Building, MAX_TEAMS, type Unit, type World } from '../sim/types';
import { targetsOf } from '../data/weapons';
import { outage } from '../sim/power';
import { allied, buildingDefOf, countUnits, defOf, hasBuilding, isSeen, lowPower } from '../sim/world';
import { HUB_SEATS, hubLoad, hubOf, missingForAirborne, planesOf } from '../sim/airlift';
import { capacityOf, loadOf } from '../sim/houses';
import { isCompact } from './compact';
import { byId, press, setText } from './dom';
import { MAGAZINES, RAMP } from '../data/missiles';
import { COMMAND_ICONS, KIND_ICONS, SHAPE_ICONS, POWER_ICONS, STANCE_ICONS, SUPER_ICONS, MISSILE_ICON, BOARD_ICON, TAB_ICONS, UPGRADE_ICONS } from './icons';
import { Dossier } from './dossier';
import { InfoPanel } from './infoPanel';
import { QueueStrip } from './queue';
import { SkillBoard } from './skills';
import { DEFENCES, SOLDIERS, type Tab, tabOfBuilding, tabOfUnit } from '../data/tabs';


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
/** So oft erinnert die Zentrale an fehlenden Strom, in Sekunden Spielzeit. */
const POWER_NOTE = 25;

/** So breit muss eine Karte am PC mindestens sein, sonst stehen sie in zwei Reihen. */
const CARD_ROOM = 84;

export class Hud {
  private ridersShown = '';
  private cards: Card[] = [];
  private goal = '';
  /** Zuletzt von Hand gewählter Reiter, der gerade gezeigte, und das Gebäude, an das die Aufträge gehen. */
  private tab: Tab = 'b';
  private shown: Tab = 'b';
  private producer = 0;
  /** Truppenarten der Auswahl. Die Leiste zeigt ihre Gattung und hebt sie hervor. */
  private troops = '';
  /** Trotz Auswahl von Hand einen anderen Reiter geöffnet: Dabei bleibt es, bis die Auswahl aufgehoben ist. */
  private browsing = false;
  private squadsShown = '';
  private quickShown = '-';
  private readonly info: InfoPanel;
  private readonly queue: QueueStrip;
  private readonly dossier: Dossier;
  private readonly board: SkillBoard;

  constructor(
    private readonly session: Session,
    private readonly actions: Actions,
    private readonly audio: GameAudio,
    private readonly thumbnails: Pictures,
    private readonly keys: KeyBindings,
    private readonly toast: (text: string) => void,
  ) {
    this.board = new SkillBoard(session, actions);
    this.queue = new QueueStrip(session, actions, (t) => thumbnails.get(t) ?? '');
    this.info = new InfoPanel(session, actions, thumbnails, () => this.board.toggle());
    this.dossier = new Dossier(session, thumbnails);
    for (const [id, icon] of Object.entries(COMMAND_ICONS)) document.getElementById(id)?.insertAdjacentHTML('afterbegin', icon);
    for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) b.insertAdjacentHTML('afterbegin', TAB_ICONS[b.dataset.t as keyof typeof TAB_ICONS]);
    for (const [id, { name, text }] of Object.entries(COMMAND_HELP)) this.explain(byId(id), () => `<b>${name}<span>${byId(id).dataset.key ?? ''}</span></b><p>${text}</p>`);
    window.addEventListener('resize', () => this.arrange());
    keys.onChange(() => this.showKeys());
    this.showKeys();
    byId('tabs').onclick = (e) => {
      const tab = (e.target as HTMLElement).closest('button')?.dataset.t as Tab | undefined;
      if (!tab) return;
      // Hochkant klappt ein zweiter Tipp auf den offenen Reiter die Karten weg, das gibt mehr Sicht
      const { classList } = byId('hud');
      classList.toggle('folded', !classList.contains('folded') && tab === this.shown);
      this.browsing = this.troops !== '' || this.producer !== 0;
      this.showTab(tab);
      this.audio.play('click');
    };
    byId('cBox').onclick = () => actions.toggleTool('box');
    byId('cAm').onclick = () => actions.toggleTool('attackMove');
    byId('cSail').onclick = () => actions.toggleSail();
    byId('cDeck').onclick = () => actions.toggleDeck();
    byId('cEscort').onclick = () => actions.callEscort();
    byId('cSide').onclick = () => actions.switchSide();
    byId('cFoes').onclick = () => actions.toggleFoes();
    byId('cErase').onclick = () => actions.toggleErase();
    byId('cGuard').onclick = () => actions.toggleTool('guard');
    byId('cStance').onclick = () => actions.cycleStance();
    byId('shapes').innerHTML = SHAPES.map((f) => `<button data-f="${f}">${SHAPE_ICONS[f]}<span>${FORMATIONS[f].name}</span></button>`).join('') + `<button data-f="">${SHAPE_ICONS.aus}<span>Keine</span></button>`;
    byId('cForm').onclick = () => {
      byId('shapes').hidden = !byId('shapes').hidden;
      this.updateButtons();
    };
    byId('shapes').onclick = (e) => {
      const shape = (e.target as HTMLElement).closest('button')?.dataset.f;
      if (shape === undefined) return;
      byId('shapes').hidden = true;
      actions.setFormation(shape as Shape | '');
    };
    byId('cStop').onclick = () => actions.stop();
    byId('cPatrol').onclick = () => actions.toggleTool('patrol');
    byId('cDig').onclick = () => actions.toggleDig();
    byId('cSmoke').onclick = () => actions.smokeScreen();
    byId('cNone').onclick = byId('none').onclick = () => actions.clearSelection();
    byId('cDoz').onclick = () => actions.nextBuilder();
    byId('cBase').onclick = () => actions.showBase();
    byId('cRep').onclick = () => actions.toggleRepair();
    byId('cEvac').onclick = () => actions.evacuate();
    byId('cGate').onclick = () => actions.toggleGate();
    byId('cSell').onclick = () => actions.sell();
    byId('pOk').onclick = () => actions.confirmPlacing();
    byId('pTurn').onclick = () => (this.session.ghost?.wall ? actions.undoWall() : actions.turnGhost());
    byId('pNo').onclick = () => actions.cancelPlacing();
  }

  /** Neue Partie: alles auf Anfang. */
  reset(): void {
    this.producer = 0;
    this.troops = '';
    this.browsing = false;
    this.board.close();
    this.squadsShown = this.quickShown = '-';
    this.ridersShown = '';
    // Feldschlacht: Es gibt nichts zu bauen, nur die Fähigkeiten bleiben
    const { battle } = this.session.world;
    for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) b.hidden = battle ? b.dataset.t !== 'g' : b.dataset.t === 's' && !hasSea;
  }

  setVisible(visible: boolean): void {
    byId('shapes').hidden = true;
    for (const id of ['hud', 'top', 'goal', 'supers', 'squads', 'quick']) byId(id).hidden = !visible;
    if (!visible) this.board.close();
    if (!visible) byId('riders').hidden = byId('place').hidden = byId('tip').hidden = byId('dossier').hidden = true;
  }

  /** Tastenkürzel auf Knöpfen und Karten. */
  private showKeys(): void {
    const hints: [string, KeyAction][] = [
      ['cBox', 'box'], ['cAm', 'attackMove'], ['cGuard', 'guard'], ['cSail', 'sail'], ['cDeck', 'deck'], ['cStance', 'stance'], ['cForm', 'formation'], ['cStop', 'stop'], ['cDig', 'special'], ['cRep', 'repair'], ['cSell', 'sell'], ['cBase', 'base'], ['cDoz', 'builder'], ['pTurn', 'turn'],
    ];
    for (const [id, action] of hints) {
      const b = byId(id);
      b.dataset.key = this.keys.label(action);
      b.title = `${KEY_ACTIONS[action].label} (${this.keys.label(action)})`;
    }
    const tabs: Record<string, KeyAction> = { b: 'tabBuildings', d: 'tabDefence', i: 'tabSoldiers', u: 'tabUnits', a: 'tabAir', s: 'tabSea', g: 'tabPowers' };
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

  /** Rangtafel schließen, etwa mit der Zurück-Taste. true, wenn sie offen war. */
  closeBoard(): boolean {
    return this.board.close();
  }

  /** Reiter per Taste. „General“ ein zweites Mal öffnet und schließt die Rangtafel. */
  openTab(tab: Tab): void {
    if (tab === 's' && !hasSea) return;
    if (tab === 'g' && this.shown === 'g') {
      this.board.toggle();
      return;
    }
    this.browsing = this.troops !== '' || this.producer !== 0;
    this.showTab(tab);
  }

  /** `follow`: nur der Auswahl hinterher, der von Hand gewählte Reiter bleibt gemerkt. */
  showTab(wanted: Tab, follow = false): void {
    const tab = this.session.world.battle && !(wanted === 'a' && this.session.selectedJets().length) ? 'g' : wanted;
    if (tab !== this.shown) byId('hud').classList.remove('folded');
    if (!follow) this.tab = tab;
    this.shown = tab;
    byId('tip').hidden = true;
    const box = byId('cards');
    box.textContent = '';
    const { generals, countries } = this.session.world;
    const general = generals[HUMAN];
    const land = countries[HUMAN];
    // Ist ein passendes Gebäude gewählt, gehen die Aufträge genau dorthin
    const building = follow || !this.browsing ? this.session.selectedBuildings().find((o) => o.id === this.producer) : undefined;
    const own = UNIT_CARDS.filter((t) => hasUnit(general, t, land) && tabOfUnit(t) === tab);
    const at = (t: UnitType): number | undefined => (building && UNITS[t].builtAt === building.type ? building.id : undefined);
    if (tab === 'b' || tab === 'd') {
      const list = BUILDING_TYPES.filter((t) => (general || t !== 'waffe') && hasBuildingType(t, land) && (hasSea || !BUILDINGS[t].shore) && tabOfBuilding(t) === tab);
      if (tab === 'd') list.sort((p, q) => DEFENCES.indexOf(p) - DEFENCES.indexOf(q));
      this.cards = list.map((t) => this.buildingCard(box, t));
      // Der Bulldozer kommt aus dem Hauptquartier, deshalb steht er bei den Gebäuden
      if (tab === 'b') {
        const card = this.unitCard(box, 'bulldozer', building?.type === 'hq' ? building.id : undefined);
        box.prepend(card.button);
        this.cards.unshift(card);
      }
    } else if (tab === 'i') {
      own.sort((p, q) => SOLDIERS.indexOf(p) - SOLDIERS.indexOf(q));
      this.cards = [...own.map((t) => this.unitCard(box, t, at(t))), ...this.squadCards(box, building?.type === 'kaserne' ? building.id : undefined)];
    } else if (tab !== 'g') {
      const jets = tab === 'a' && !this.browsing ? this.session.selectedJets() : [];
      const loads = jets.length ? loadsOf(jets[0]!.type).map((l) => this.loadCard(box, jets[0]!.type, l)) : [];
      this.cards = [...loads, ...own.filter((t) => t !== 'bulldozer').map((t) => this.unitCard(box, t, at(t))), ...(tab === 'a' ? [this.airborneCard(box)] : [])];
    } else {
      this.cards = building?.type === 'labor' ? [] : [this.boardCard(box), ...powersOf(general, land).map((t) => this.powerCard(box, t)), ...choicesOf(this.session.world, HUMAN).map((k) => this.superCard(box, k))];
      this.cards.push(...UPGRADE_TYPES.map((t) => this.upgradeCard(box, t)));
    }
    this.arrange();
    box.scrollLeft = box.scrollTop = 0;
    for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) b.setAttribute('aria-selected', String(b.dataset.t === tab));
    this.showKeys();
    this.update();
  }

  /** Passen alle Karten groß nebeneinander? Sonst zwei Reihen, damit am PC nichts verborgen bleibt. */
  private arrange(): void {
    const box = byId('cards');
    box.classList.toggle('many', this.cards.length * CARD_ROOM > box.clientWidth);
    box.style.setProperty('--cols', String(Math.ceil(this.cards.length / 2)));
  }

  /** Zwischenstände der Einnahmen, daraus ergibt sich, was in der letzten Minute hereinkam. */
  private takings: { time: number; sum: number }[] = [];

  private updateRate(w: World): void {
    const list = this.takings;
    const last = list.at(-1);
    if (last && w.time < last.time) list.length = 0;
    if (!last || w.time - last.time >= INCOME_VIEW.every) list.push({ time: w.time, sum: w.earned[HUMAN] });
    while (list.length > 2 && w.time - list[1]!.time >= INCOME_VIEW.over) list.shift();
    const over = w.time - list[0]!.time;
    byId('rate').hidden = over < INCOME_VIEW.from;
    if (over >= INCOME_VIEW.from) setText(byId('rate'), `+${Math.round(((w.earned[HUMAN] - list[0]!.sum) / over) * 6) * 10} / min`);
  }

  /** Nächster Hinweis auf fehlenden Strom, in Spielzeit. */
  private powerNote = 0;
  private warnPower(w: World, dim: boolean): void {
    if (!dim) {
      this.powerNote = 0;
      return;
    }
    if (w.time < this.powerNote && this.powerNote - w.time <= POWER_NOTE) return;
    this.powerNote = w.time + POWER_NOTE;
    const off = w.buildings.filter((b) => b.team === HUMAN && outage(w, b) === 'aus').length;
    this.audio.announce('strom');
    this.toast(`Kein Strom! ${off ? `${off} ${off === 1 ? 'Anlage ist' : 'Anlagen sind'} aus. ` : ''}Baue ${buildingDefOf(w, HUMAN, 'kraftwerk').name}.`);
  }

  update(): void {
    if (this.session.mode !== 'play') return;
    const w = this.session.world;
    setText(byId('mon'), String(Math.floor(w.money[HUMAN])));
    byId('mon').classList.toggle('minus', w.money[HUMAN] < 0);
    this.updateRate(w);
    setText(byId('pw'), `${w.power[HUMAN].used} / ${w.power[HUMAN].made}`);
    byId('pwr').hidden = COUNTRIES[w.countries[HUMAN]].noPower === true;
    const dim = lowPower(w, HUMAN);
    byId('pwr').classList.toggle('low', dim);
    this.warnPower(w, dim);
    this.followSelection();
    for (const card of this.cards) card.update();
    this.updateSquads();
    this.updateQuick();
    this.updateRiders();
    this.updateButtons();
    this.updateGoal();
    this.updateSupers();
    const { points } = w.careers[HUMAN];
    byId('gPts').hidden = !points;
    setText(byId('gPts'), String(points));
    this.dockPlacing();
    const { ghost } = this.session;
    const wall = ghost?.wall;
    byId<HTMLButtonElement>('pOk').disabled = wall ? wall.drawing || !wall.plan || wall.plan.problem !== '' : this.session.ghostProblem !== '';
    setText(byId('pOk'), wall ? (wall.plan?.count ? `Bauen (${wall.plan.cost})` : 'Mauern zeichnen') : 'Hier bauen');
    setText(byId('pTurn'), wall ? 'Zurück' : 'Drehen');
    byId<HTMLButtonElement>('pTurn').disabled = wall !== undefined && !wall.lines.length;
    this.info.update();
    this.queue.update();
    this.dossier.update();
    this.board.update();
  }

  /** Auf dem Handy liegen „Bauen, Zurück, Abbrechen“ in der Leiste, damit im Spielfeld nichts den Bauplatz verdeckt. */
  private dockPlacing(): void {
    const place = byId('place');
    const building = this.session.ghost !== null;
    const home = byId(isCompact() ? 'hud' : 'view');
    if (building && place.parentElement !== home) home.append(place);
    place.hidden = !building;
    byId('app').classList.toggle('placing', building);
  }

  /**
   * Die Leiste folgt der Auswahl: Truppen und Gebäude öffnen den Reiter ihrer Gattung, bei Jets steht die Bestückung davor.
   * Danach kommt der von Hand gewählte Reiter zurück. Wer selbst einen anderen öffnet, behält ihn, bis sich die Auswahl ändert.
   */
  private followSelection(): void {
    const units = this.session.selectedUnits();
    // Bulldozer bauen: Bei ihnen bleiben die Gebäudekarten offen
    const troops = units.length && !this.session.ghost && units.some((u) => u.type !== 'bulldozer') ? [...new Set(units.map((u) => u.type))].join() : '';
    const building = troops ? undefined : this.session.selectedBuildings().find((b) => b.done && (PRODUCERS.has(b.type) || b.type === 'labor' || b.type === 'waffe'));
    const id = building?.id ?? 0;
    if (troops === this.troops && id === this.producer) return;
    this.troops = troops;
    this.producer = id;
    this.browsing = false;
    this.showTab(troops ? this.tabOfTroops(units) : building ? this.tabOfProducer(building) : this.tab, true);
  }

  /** Reiter der häufigsten Gattung in der Auswahl. */
  private tabOfTroops(units: Unit[]): Tab {
    const counts = new Map<Tab, number>();
    for (const u of units) counts.set(tabOfUnit(u.type), (counts.get(tabOfUnit(u.type)) ?? 0) + 1);
    return [...counts].sort((p, q) => q[1] - p[1])[0]![0];
  }

  private tabOfProducer({ type }: Building): Tab {
    return type === 'kaserne' ? 'i' : type === 'flugfeld' || type === 'frachthof' ? 'a' : type === 'werft' ? 's' : type === 'labor' || type === 'waffe' ? 'g' : type === 'hq' ? 'b' : 'u';
  }

  /** Kärtchen der gespeicherten Gruppen. */
  private updateSquads(): void {
    const groups = [...this.actions.groups.keys()].sort().map((n) => ({ n, units: this.actions.groupOf(n) })).filter((g) => g.units.length);
    const selected = this.session.selectedUnits();
    // Schon genau so gespeichert? Dann braucht es keinen neuen Knopf.
    const saved = groups.find((g) => g.units.length === selected.length && g.units.every((u) => this.session.selection.has(u)));
    const canSave = selected.length > 1 && !saved && groups.length < 9;
    const mine = this.session.world.units.filter((u) => u.team === HUMAN && !u.dead);
    const kinds = KIND_TYPES.map((k) => ({ k, count: mine.filter(KINDS[k].has).length })).filter((e) => e.count);
    const key = groups.map((g) => `${g.n}${g.units[0]!.type}`).join() + canSave + kinds.map((e) => e.k).join();
    const box = byId('squads');
    if (key !== this.squadsShown) {
      this.squadsShown = key;
      // Ab fünf Arten schmaler, damit alle in eine Reihe passen
      box.classList.toggle('tight', kinds.length >= 5);
      box.innerHTML = kinds.map(({ k }) => `<button class="kind" data-k="${k}" title="Alle wählen: ${KINDS[k].label}, zweimal nur die im Bild (${this.keys.label(KINDS[k].key)})">${KIND_ICONS[k]}<b></b><span>${KINDS[k].label}</span></button>`).join('') + '<hr>' + groups.map((g) => `<button data-n="${g.n}" aria-label="Gruppe ${g.n}">${this.thumbnail(this.leadOf(g.units))}<b>${g.n}</b><em></em><i></i></button>`).join('') +
        (canSave ? '<button class="new">+ Gruppe</button>' : '');
      for (const b of box.querySelectorAll<HTMLElement>('button')) b.onclick = () => (b.dataset.k ? this.actions.selectKind(b.dataset.k as Kind) : b.dataset.n ? this.actions.recallGroup(Number(b.dataset.n)) : this.actions.saveGroup());
    }
    for (const { k, count } of kinds) {
      const b = box.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
      // Nur ein Teil gewählt: Der Knopf zeigt, wie viele von allen
      const on = selected.length > 0 && selected.every(KINDS[k].has);
      setText(b.querySelector('b')!, on && selected.length < count ? `${selected.length}/${count}` : String(count));
      b.classList.toggle('on', on);
    }
    for (const g of groups) {
      const b = box.querySelector<HTMLElement>(`[data-n="${g.n}"]`)!;
      setText(b.querySelector('em')!, String(g.units.length));
      b.querySelector<HTMLElement>('i')!.style.width = `${(100 * g.units.reduce((sum, u) => sum + u.hp / u.maxHp, 0)) / g.units.length}%`;
      b.classList.toggle('on', g === saved);
    }
  }

  /** Leiste am Bildrand: freigeschaltete Fähigkeiten und die Superwaffe, ein Tipp genügt. Bei freien Punkten führt ein Knopf zum General. */
  private updateQuick(): void {
    const w = this.session.world;
    const { levels, points } = w.careers[HUMAN];
    const own = powersOf(w.generals[HUMAN], w.countries[HUMAN]).filter((p) => levels[p] > 0);
    const centre = weaponCentre(w, HUMAN);
    const kinds = centre?.done ? choicesOf(w, HUMAN) : [];
    const box = byId('quick');
    const free = points > 0 && powersOf(w.generals[HUMAN], w.countries[HUMAN]).some((p) => whyNotLearn(w, HUMAN, p) === '');
    const ramps = w.buildings.filter((b) => b.team === HUMAN && b.type === 'rampe' && b.done && !b.dead);
    const key = own.join() + kinds.join() + free + (ramps.length > 0);
    if (key !== this.quickShown) {
      this.quickShown = key;
      box.innerHTML = kinds.map((k) => `<button class="super" data-q="super" data-k="${k}" title="${SUPERWEAPONS[k].name}">${SUPER_ICONS[k]}<i></i><b></b></button>`).join('') +
        (ramps.length ? `<button class="missile" data-q="missile" title="Rakete starten">${MISSILE_ICON}<i></i><b></b><em></em></button>` : '') +
        own.map((p) => `<button data-q="${p}" title="${POWERS[p].name}">${POWER_ICONS[p]}<i></i><b></b></button>`).join('') +
        (free ? '<button class="points" data-q="punkte" title="Generalspunkt vergeben"><b>★</b><span>Punkt frei</span></button>' : '');
      for (const b of box.querySelectorAll<HTMLElement>('button')) b.onclick = () => {
        const q = b.dataset.q!;
        if (q === 'punkte') this.board.toggle();
        else if (q === 'super') this.actions.toggleSuperweapon(b.dataset.k as SuperweaponType);
        else if (q === 'missile') this.actions.toggleMissile();
        else this.actions.togglePower(q as PowerType);
      };
    }
    box.hidden = !box.children.length;
    for (const b of box.querySelectorAll<HTMLElement>('button[data-q]')) {
      const q = b.dataset.q!;
      if (q === 'punkte') continue;
      if (q === 'missile') {
        // Fertige Raketen als Zahl, solange keine da ist die Sekunden bis zur nächsten
        const stock = ramps.reduce((n, r) => n + Math.floor(r.charge), 0);
        const next = Math.max(0, ...ramps.map((r) => r.charge % 1));
        setText(b.querySelector('b')!, stock ? '' : String(Math.ceil((1 - next) * RAMP.every)));
        setText(b.querySelector('em')!, stock ? String(stock) : '');
        b.querySelector<HTMLElement>('i')!.style.height = stock ? '0%' : `${100 * (1 - next)}%`;
        b.classList.toggle('ready', stock > 0);
        b.classList.toggle('act', this.session.tool === 'missile');
        continue;
      }
      const [left, all] = q === 'super' ? [SUPERWEAPON_CHARGE - centre!.charge, SUPERWEAPON_CHARGE] : [w.cooldowns[HUMAN][q as PowerType], POWERS[q as PowerType].cooldown];
      setText(b.querySelector('b')!, left > 0 ? String(Math.ceil(left)) : '');
      b.querySelector<HTMLElement>('i')!.style.height = `${Math.max(0, Math.min(100, (100 * left) / all))}%`;
      b.classList.toggle('ready', left <= 0);
      b.classList.toggle('act', this.session.tool === q && (q !== 'super' || this.session.superKind === b.dataset.k));
    }
  }

  /** Häufigste Einheit einer Gruppe, sie gibt ihr das Bild. */
  private leadOf(units: Unit[]): UnitType {
    const counts = new Map<UnitType, number>();
    for (const u of units) counts.set(u.type, (counts.get(u.type) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1])[0]![0];
  }

  private updateButtons(): void {
    const s = this.session;
    const units = s.selectedUnits();
    const building = s.selectedBuildings()[0];
    const armed = units.filter((u) => u.def.weapon);
    const needed: Record<string, boolean> = {
      cDoz: !s.world.creative, cBase: true, cBox: true, cSide: s.world.creative, cFoes: s.world.creative, cErase: s.world.creative, cEscort: units.some((u) => u.def.squadron),
      cAm: armed.length > 0, cGuard: armed.length > 0, cSail: units.some((u) => u.def.squadron), cDeck: units.some((u) => u.def.squadron || u.def.crew), cStance: armed.length > 0, cForm: units.filter(canMarch).length > 1, cStop: units.length > 0, cPatrol: units.some(canPatrol), cDig: units.some(canDig), cSmoke: units.some(hasSmoke),
      cNone: s.selection.size > 0, cEvac: s.selectedShelter() !== null || units.some((u) => u.def.carries && !u.def.hauler),
      cRep: units.length ? units.some((u) => isHurt(u) && mendsAt(u) !== null) : s.selectedBuildings().some((b) => b.done && b.hp < b.maxHp),
      cGate: building !== undefined && building.done && isWall(building) && building.team === HUMAN,
      cSell: building !== undefined && !(building.done && building.type === 'hq'),
    };
    for (const [id, on] of Object.entries(needed)) byId(id).classList.toggle('idle', !on);
    // Was es in dieser Partie gar nicht gibt, nimmt auch am PC keinen Platz weg
    for (const id of ['cSail', 'cDeck', 'cEscort']) byId(id).hidden = !hasSea;
    for (const id of ['cSide', 'cFoes', 'cErase']) byId(id).hidden = !s.world.creative;
    byId('cDoz').hidden = s.world.creative;
    const men = units.filter(canDig);
    byId('cDig').classList.toggle('on', men.length > 0 && men.every((u) => u.dug));
    const tanks = units.filter(hasSmoke);
    const wait = tanks.length ? Math.ceil(Math.max(0, Math.min(...tanks.map((u) => (u.smokeAt ?? 0) - s.world.time)))) : 0;
    byId('cSmoke').classList.toggle('wait', wait > 0);
    setText(byId('cSmoke').querySelector('span')!, wait > 0 ? `${wait} s` : 'Nebel');
    byId('none').hidden = !s.selection.size;
    setText(byId('none').querySelector('b')!, s.selection.size > 1 ? String(s.selection.size) : '');
    setText(byId('cEvac').querySelector('span')!, !s.selectedShelter() && units.some((u) => u.def.carries) ? 'Einsteigen' : 'Aussteigen');
    byId('cGuard').classList.toggle('on', s.tool === 'guard');
    byId('cPatrol').classList.toggle('on', s.tool === 'patrol' || (units.length > 0 && units.every((u) => u.patrol !== undefined)));
    byId('cSail').classList.toggle('on', s.tool === 'sail');
    byId('cErase').classList.toggle('on', s.tool === 'erase');
    setText(byId('cSide').querySelector('span')!, HUMAN === 0 ? 'Meine Seite' : 'Gegner');
    byId('cSide').classList.toggle('on', HUMAN !== 0);
    const awake = s.world.teams.some((t) => s.world.ai[t]);
    setText(byId('cFoes').querySelector('span')!, awake ? 'Gegner: an' : 'Gegner: aus');
    byId('cFoes').classList.toggle('on', awake);
    setText(byId('cDeck').querySelector('span')!, units.some((u) => u.def.squadron) ? 'Jets steuern' : 'Zum Träger');
    byId('cForm').classList.toggle('on', inFormation(units));
    if (units.filter(canMarch).length < 2) byId('shapes').hidden = true;
    press('shapes', (b) => b.dataset.f === this.actions.shapeOfSelection());
    setText(byId('cGate').querySelector('span')!, building?.gate ? 'Zumauern' : 'Tor');
    setText(byId('cSell').querySelector('span')!, building && !building.done ? 'Abbrechen' : 'Verkaufen');
    byId('cRep').classList.toggle('on', building?.repairing ?? false);
    byId('cAm').classList.toggle('on', s.tool === 'attackMove');
    byId('cBox').classList.toggle('on', s.tool === 'box');
    const stance = armed[0]?.stance ?? 'frei';
    const button = byId('cStance');
    if (button.dataset.stance !== stance) {
      button.dataset.stance = stance;
      button.querySelector('svg')!.outerHTML = STANCE_ICONS[stance];
      setText(button.querySelector('span')!, STANCES[stance].name);
      button.title = `Haltung: ${STANCES[stance].name} (${this.keys.label('stance')})`;
    }

    let text = `${countUnits(s.world, HUMAN)} Truppen`;
    if (units.length === 1) text = `${units[0]!.def.name}, ${Math.ceil(units[0]!.hp)} Leben`;
    else if (units.length) text = `${units.length} ausgewählt`;
    else if (building) {
      const produces = building.done && PRODUCERS.has(building.type);
      const waiting = !building.done && !builderAt(s.world, building);
      const magazine = building.done && MAGAZINES[building.type];
      text = building.def.name + (magazine ? `, ${Math.floor(building.charge)} von ${magazine.stock} Raketen bereit` : produces ? ', Klick auf den Boden = Sammelpunkt' : waiting ? ' wartet auf einen Bulldozer' : '');
    }
    setText(byId('sel'), text);
  }

  /** Countdown der Superwaffen aller Seiten, Verbündete wie die eigene. */
  private updateSupers(): void {
    const w = this.session.world;
    for (let i = 0; i < MAX_TEAMS; i++) {
      const row = byId(`super${i}`);
      const team = w.teams[i];
      if (team === undefined) {
        row.hidden = true;
        continue;
      }
      row.classList.toggle('foe', !allied(w, team, HUMAN));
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
    const placing = this.session.ghost && isCompact();
    // Keine Bautipps: Hier steht nur, was zu dieser Partie gehört oder was gerade klemmt
    const trouble = w.battle ? `<span>Deine ${landConnected ? 'Armee' : 'Flotte'} <b>${Math.ceil(armyLeft(w, false) * 100)} %</b>, Gegner <b>${Math.ceil(armyLeft(w, true) * 100)} %</b></span>` : w.creative ? this.conjuringLine() : !buildersOf(w, HUMAN).length && hasBuilding(w, HUMAN, 'hq')
      ? `Bilde einen <b>Bulldozer</b> aus (${buildingDefOf(w, HUMAN, 'hq').name}), er errichtet deine Gebäude.`
      : lowPower(w, HUMAN) ? `Energie knapp. Baue noch einmal: <b>${buildingDefOf(w, HUMAN, 'kraftwerk').name}</b>.` : '';
    const shown = placing ? this.placingProblem() : this.truceLine() + this.varietyLines() + (this.session.sandboxHint || this.missionGoals() || trouble);
    if (shown === this.goal) return;
    this.goal = shown;
    byId('goal').innerHTML = shown;
  }

  /** Sandbox: was der nächste Tipp hinstellt und für wen. */
  private conjuringLine(): string {
    const { tool, conjuring, side, world } = this.session;
    const mine = HUMAN === 0;
    if (tool === 'erase') return 'Tippe an, was <b>zerstört</b> werden soll';
    const who = mine ? 'für <b>dich</b>' : 'für den <b>Gegner</b>';
    if (tool !== 'conjure' || !conjuring) return mine ? '' : 'Du steuerst den <b>Gegner</b>';
    const name = conjuring.card in SQUADS ? SQUADS[conjuring.card as SquadType].name : defOf(world, side, conjuring.put[0]!).name;
    return `Jeder Tipp stellt auf: <b>${name}</b> ${who}`;
  }

  /** Beim Bauen steht oben nur, warum es hier nicht geht. */
  private placingProblem(): string {
    const { ghost, ghostProblem } = this.session;
    const problem = ghost?.wall ? ghost.wall.plan?.problem : ghostProblem;
    return problem ? `<em>${problem}</em>` : '';
  }

  /** Restliche Friedenszeit. */
  private truceLine(): string {
    const w = this.session.world;
    const left = Math.ceil(w.truce - w.time);
    return left > 0 ? `<span>Frieden, noch <b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b></span>` : '';
  }

  /** Punkte und Stellungen bei „Vorherrschaft“, dazu das laufende Ereignis mit Restzeit. */
  private varietyLines(): string {
    const w = this.session.world;
    const v = w.variety;
    byId('siren').hidden = !w.buildings.some((b) => b.alertUntil > w.time && !b.dead && allied(w, b.team, HUMAN));
    if (!v) return '';
    let text = '';
    if (v.zones.length) {
      const mine = w.sides[HUMAN]!;
      const best = Math.max(...w.sides.filter((o) => o !== mine).map((o) => v.points[o] ?? 0));
      const zones = v.zones.map((z) => `<i class="${z.side === null ? '' : z.side === mine ? 'ours' : 'theirs'}">${z.name}</i>`).join('');
      text += `<span class="zones">${zones} Du <b>${v.points[mine] ?? 0}</b> : ${best}${w.time < Math.max(ZONES.opens, w.truce) ? `, zählt in ${Math.ceil(Math.max(ZONES.opens, w.truce) - w.time)} s` : ` von ${ZONES.points}`}</span>`;
    }
    if (v.now) text += `<span>${EVENTS[v.now.kind].name}, noch <b>${Math.max(0, Math.ceil(v.now.until - w.time))} s</b></span>`;
    return text;
  }

  /** Zielliste einer Mission mit Haken und Restzeit. */
  private missionGoals(): string {
    const w = this.session.world;
    if (!w.mission) return '';
    const m = w.mission;
    const { goals, deadline } = missionOf(m);
    const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const time = deadline ? `<span>Zeit <b>${clock(Math.max(0, Math.ceil(deadline.seconds - w.time)))}</b></span>` : '';
    return time + goals.map((g, i) => {
      const count = m.done[i] ? '' : g.type === 'versenken' ? ` <b>${m.sunk ?? 0}/${g.count}</b>` : g.type === 'erreichen' ? ` <b>${inZone(w, g)}/${g.count}</b>` : '';
      const left = g.type === 'halten' && !w.mission!.done[i] ? Math.max(0, Math.ceil(g.seconds - w.time)) : 0;
      return `<span class="${w.mission!.done[i] ? 'done' : ''}">${w.mission!.done[i] ? '✓' : '○'} ${g.text}${count}${left ? `, noch <b>${clock(left)}</b>` : ''}</span>`;
    }).join('');
  }

  /* ---------- Karten ---------- */

  private createCard(
    box: HTMLElement, name: string, price: string, title: (() => string) | null, picture: string,
    onClick: (e: MouseEvent) => void, onCancel?: () => void,
  ): CardParts {
    const button = document.createElement('button');
    button.className = 'card';
    if (title) this.explain(button, title, picture.startsWith('<img') ? picture : '');
    button.innerHTML = `${picture}<b class="edge"></b><u></u><em hidden></em><span></span><small></small><i></i><tt>∞</tt>`;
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

  /** Erklärung über der Karte, solange die Maus darauf steht. */
  private explain(button: HTMLElement, text: () => string, picture = ''): void {
    const tip = byId('tip');
    button.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      tip.innerHTML = picture + text();
      tip.hidden = false;
      const x = button.getBoundingClientRect().left - byId('view').getBoundingClientRect().left;
      tip.style.left = `${Math.max(8, Math.min(x, byId('view').clientWidth - 340))}px`;
    });
    button.addEventListener('pointerleave', () => (tip.hidden = true));
  }

  private tipText(name: string, cost: number | string, text: string, values: [string, string][], missing: string): string {
    return `<b>${name}<span>${cost}</span></b><p>${text}</p><dl>${values.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${missing ? `<p class="need">${missing}</p>` : ''}`;
  }

  private thumbnail(type: EntityType): string {
    // Bei Soldaten sitzt der Kopf ganz oben im Bild, auf breiten Karten darf er nicht abgeschnitten werden
    const soldier = type in UNITS && UNITS[type as UnitType].armor === 'infantry';
    return `<img alt=""${soldier ? ' class="soldier"' : ''} src="${this.thumbnails.get(type) ?? ''}">`;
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
    const def = buildingDefOf(this.session.world, HUMAN, type);
    const title = (): string => {
      const each = type === 'mauer' ? ' je Stück' : '';
      const values: [string, string][] = [['Leben', def.hp + each], ['Bauzeit', `${def.buildTime} s${each}`]];
      if (def.income) values.push(['Einkommen', `+${def.income} /s`]);
      if (def.shelter) values.push(['Plätze', String(def.shelter)]);
      if (def.power) values.push(['Energie', `${def.power > 0 ? '+' : ''}${def.power}`]);
      if (def.weapon) values.push(['Reichweite', String(def.weapon.range)], ['Trifft', targetsOf(def.weapon.kind)]);
      return this.tipText(def.name, def.cost, def.text, values, missingForBuilding(this.session.world, HUMAN, type));
    };
    const c = this.createCard(box, def.name, String(def.cost), title, this.thumbnail(type), () =>
      this.actions.toggleBuilding(type),
    );
    c.button.dataset.card = type;
    return {
      button: c.button,
      update: () => {
        if (type === 'kraftwerk') c.button.classList.toggle('need', lowPower(this.session.world, HUMAN));
        const w = this.session.world;
        const available = w.creative || buildersOf(w, HUMAN).length > 0 && (!def.requires || hasBuilding(w, HUMAN, def.requires)) &&
          !(def.limit && w.buildings.filter((b) => b.team === HUMAN && b.type === type).length >= def.limit);
        c.button.classList.toggle('off', !available);
        c.button.classList.toggle('poor', available && w.money[HUMAN] < def.cost);
        c.button.classList.toggle('act', this.session.ghost?.type === type);
        if (w.creative) setText(c.price, 'sofort');
        const sites = w.buildings.filter((b) => b.team === HUMAN && b.type === type && !b.done);
        this.setProgress(c, sites.length, sites[0]?.progress ?? 0);
      },
    };
  }

  /** Luftlandung mit den eigenen Transportflugzeugen: zeigt, wie voll sie sind, und fragt nach dem Absprungort. */
  private airborneCard(box: HTMLElement): Card {
    const w = this.session.world;
    const load = (): string => {
      const hub = hubOf(w, HUMAN);
      return hub ? `${hubLoad(w, hub).load} / ${HUB_SEATS}` : '–';
    };
    const title = (): string => this.tipText('Luftlandung', 0, 'Beladene Transportflugzeuge starten, fliegen in Formation zum Ziel und setzen alle an Fallschirmen ab. Beladen wird am Transportflugplatz.', [['An Bord', load()]], missingForAirborne(w, HUMAN));
    const c = this.createCard(box, 'Luftlandung', '', title, POWER_ICONS.drop, () => this.actions.toggleAirborne());
    c.button.dataset.card = 'staffel';
    return {
      button: c.button,
      update: () => {
        c.button.classList.toggle('off', missingForAirborne(this.session.world, HUMAN) !== '');
        c.button.classList.toggle('act', this.session.tool === 'airborne');
        const hub = hubOf(this.session.world, HUMAN);
        setText(c.price, load());
        c.bar.style.width = hub ? `${(100 * hubLoad(this.session.world, hub).load) / HUB_SEATS}%` : '0';
      },
    };
  }

  private updateRiders(): void {
    const box = byId('riders');
    const found = this.session.selectedHub();
    if (found && !(found.planes.length === 1 && found.planes[0]!.occupants.length)) {
      this.showHub(box, found.hub);
      return;
    }
    const h = this.session.selectedShelter();
    box.hidden = !h;
    if (!h) {
      this.ridersShown = '';
      return;
    }
    const counts = new Map<UnitType, number>();
    for (const o of h.occupants) counts.set(o.type, (counts.get(o.type) ?? 0) + 1);
    const key = `${h.id} ${[...counts.keys()].join()}`;
    if (key !== this.ridersShown) {
      this.ridersShown = key;
      box.innerHTML = `<b></b>${[...counts.keys()].map((t) => `<button data-who="${t}" aria-label="${defOf(this.session.world, HUMAN, t).name} aussteigen lassen">${this.thumbnail(t)}<em></em></button>`).join('')}<button class="all">Alle raus</button>${found ? '<button class="all jump">Abspringen</button>' : ''}`;
      for (const b of box.querySelectorAll<HTMLElement>('button')) b.onclick = () => (b.dataset.who ? this.actions.letOut(b.dataset.who as UnitType) : b.classList.contains('jump') ? this.actions.toggleAirborne() : this.actions.evacuate());
    }
    setText(box.querySelector('b')!, `${loadOf(h)} / ${capacityOf(h)}`);
    for (const [t, n] of counts) setText(box.querySelector<HTMLElement>(`[data-who="${t}"] em`)!, String(n));
  }

  /** Bestückung der gewählten Jets: Bild der Waffe, wofür sie taugt und wie weit das Umrüsten ist. */
  private loadCard(box: HTMLElement, type: UnitType, load: LoadType): Card {
    const usual = usualLoad(type)!;
    const { name, text } = LOADOUTS[type]![load] ?? USUAL[load];
    const c = this.createCard(box, name, '', () => this.tipText(name, '', text, [], ''), `<img alt="" src="${this.thumbnails.loads.get(load) ?? ''}">`, () => this.actions.arm(load));
    c.button.classList.add('load');
    c.button.dataset.load = load;
    return {
      button: c.button,
      update: () => {
        const jets = this.session.selectedJets();
        const wanted = jets.filter((u) => (u.load ?? usual) === load);
        const share = (u: Unit): number => ((u.loaded ?? usual) !== load ? 0 : Math.min(1, u.flight!.ammo / u.def.jet!.ammo));
        const done = wanted.length ? wanted.reduce((sum, u) => sum + share(u), 0) / wanted.length : 0;
        c.button.classList.toggle('act', wanted.length > 0);
        // In der Luft wird nicht umgerüstet, das geschieht nach der Landung
        const flying = wanted.some((u) => u.flight!.phase !== 'parked' && (u.loaded ?? usual) !== load);
        setText(c.price, !wanted.length ? 'umrüsten' : done >= 0.999 ? 'geladen' : flying ? 'nach Landung' : 'wird geladen');
        c.bar.style.width = `${done * 100}%`;
      },
    };
  }

  /** Transportflugplatz gewählt: je Flugzeug, wie voll es ist, dazu Einsteigen und Abspringen. */
  private showHub(box: HTMLElement, hub: Building): void {
    const planes = planesOf(this.session.world, hub).sort((a, b) => a.flight!.slot - b.flight!.slot);
    const key = `platz ${hub.id} ${planes.map((p) => p.id).join()}`;
    box.hidden = false;
    if (key !== this.ridersShown) {
      this.ridersShown = key;
      box.innerHTML = `<b></b>${planes.map((p) => `<button data-plane="${p.id}" aria-label="Flugzeug ${p.flight!.slot + 1} wählen">${this.thumbnail('frachter')}<i></i><em></em></button>`).join('')}<button class="all load">Einsteigen</button><button class="all jump">Abspringen</button>`;
      for (const b of box.querySelectorAll<HTMLElement>('button')) b.onclick = () => (b.dataset.plane ? this.actions.pickPlane(Number(b.dataset.plane)) : b.classList.contains('jump') ? this.actions.toggleAirborne() : this.actions.fillPlanes());
    }
    const { load } = hubLoad(this.session.world, hub);
    setText(box.querySelector('b')!, `${load} / ${HUB_SEATS}`);
    for (const p of planes) {
      const b = box.querySelector<HTMLElement>(`[data-plane="${p.id}"]`)!;
      setText(b.querySelector('em')!, String(loadOf(p)));
      b.querySelector<HTMLElement>('i')!.style.height = `${(100 * loadOf(p)) / capacityOf(p)}%`;
      b.classList.toggle('away', p.flight!.phase !== 'parked');
      b.classList.toggle('on', this.session.selection.has(p));
    }
    box.querySelector('.jump')!.classList.toggle('act', this.session.tool === 'airborne');
    box.querySelector<HTMLButtonElement>('.jump')!.disabled = missingForAirborne(this.session.world, HUMAN) !== '';
  }

  private squadCards(box: HTMLElement, at?: number): Card[] {
    // Fertige Trupps mit Commander, hinter den einzelnen Soldaten
    return SQUAD_TYPES.map((squad) => {
      const def: SquadDef = SQUADS[squad];
      const w = this.session.world;
      const cost = squadCost(w, HUMAN, squad);
      const lacking = (): BuildingType | undefined => (['kaserne', def.requires] as const).find((b) => b && !hasBuilding(this.session.world, HUMAN, b));
      const members = [...new Set(def.units)].map((t): [string, string] => [defOf(w, HUMAN, t).name, `${def.units.filter((u) => u === t).length}×`]);
      const title = (): string => {
        const need = lacking();
        return this.tipText(def.name, cost, def.text, members, need ? `Braucht: ${buildingDefOf(this.session.world, HUMAN, need).name}` : '');
      };
      const c = this.createCard(box, def.name, String(cost), title, this.thumbnail(SQUAD_FACE[squad]), (e) => (e.shiftKey ? this.actions.toggleRepeat(squad, def.name, at) : this.actions.trainSquad(squad, at)), () => this.looped(squad) && this.actions.toggleRepeat(squad, def.name, at));
      c.button.classList.add('squad');
      c.button.dataset.card = squad;
      c.button.querySelector('span')!.insertAdjacentHTML('afterend', `<dfn>${def.units.length} Mann</dfn>`);
      return {
        button: c.button,
        update: () => {
          const { creative } = this.session.world;
          const available = creative || !lacking();
          if (creative) {
            c.button.classList.toggle('act', this.session.tool === 'conjure' && this.session.conjuring?.card === squad);
            setText(c.price, 'sofort');
          }
          c.button.classList.toggle('off', !available);
          c.button.classList.toggle('poor', available && this.session.world.money[HUMAN] < cost);
          c.button.classList.toggle('loop', this.looped(squad));
        },
      };
    });
  }

  /** `at`: Auftrag geht an genau dieses Gebäude, und nur dessen Warteschlange zählt. */
  private looped(what: UnitType | SquadType): boolean {
    return this.session.world.buildings.some((b) => b.team === HUMAN && b.repeat?.includes(what));
  }

  private unitCard(box: HTMLElement, type: UnitType, at?: number): Card {
    const def = unitFor(this.session.world.generals[HUMAN], type, this.session.world.countries[HUMAN]);
    const title = (): string => {
      const now = defOf(this.session.world, HUMAN, type);
      const values: [string, string][] = [['Leben', String(Math.round(now.hp))], ['Bauzeit', `${def.buildTime.toFixed(0)} s`], ['Tempo', String(Math.round(now.speed * 10) / 10)]];
      if (def.carries) values.push(['Plätze', String(def.carries.room)]);
      if (now.weapon) values.push(['Schaden', `${Math.round(firepower(now))} /s`], ['Reichweite', String(Math.round(now.weapon.range))], ['Trifft', targetsOf(now.weapon.kind)]);
      const lacking = [def.builtAt, def.requires].find((b) => b && !hasBuilding(this.session.world, HUMAN, b));
      return this.tipText(def.role ? `${def.name}, ${def.role}` : def.name, def.cost, def.meaning ? `${def.text} Der Name bedeutet „${def.meaning}“.` : def.text, values, lacking ? `Braucht: ${buildingDefOf(this.session.world, HUMAN, lacking).name}` : '');
    };
    const c = this.createCard(
      box, def.name, String(def.cost), title, this.thumbnail(type),
      (e) => (e.shiftKey ? this.actions.toggleRepeat(type, def.name, at) : this.actions.train(type, at)),
      () => this.actions.cancelTraining(type, def.name),
    );
    if (def.role) c.button.querySelector('span')!.insertAdjacentHTML('afterend', `<dfn>${def.role}</dfn>`);
    c.button.dataset.card = type;
    c.button.insertAdjacentHTML('beforeend', '<mark hidden></mark>');
    const mark = c.button.querySelector('mark')!;
    return {
      button: c.button,
      cancel: () => this.actions.cancelTraining(type, def.name),
      update: () => {
        const w = this.session.world;
        const available = w.creative || hasBuilding(w, HUMAN, def.builtAt) && (!def.requires || hasBuilding(w, HUMAN, def.requires));
        if (w.creative) {
          c.button.classList.toggle('act', this.session.tool === 'conjure' && this.session.conjuring?.card === type);
          setText(c.price, 'sofort');
        }
        c.button.classList.toggle('off', !available);
        c.button.classList.toggle('poor', available && w.money[HUMAN] < def.cost);
        // Gerade ausgewählt: heller Rahmen und Anzahl
        const chosen = this.session.selectedUnits().filter((u) => u.type === type).length;
        c.button.classList.toggle('mine', chosen > 0);
        c.button.classList.toggle('loop', this.looped(type));
        mark.hidden = !chosen;
        setText(mark, `${chosen} gewählt`);
        let count = 0;
        let progress = 0;
        for (const b of w.buildings) {
          if (b.team !== HUMAN || (at && b.id !== at)) continue;
          count += b.queue.filter((q) => q === type).length;
          if (b.queue[0] === type) progress = Math.max(progress, b.queueProgress);
        }
        this.setProgress(c, count, progress);
      },
    };
  }

  /** Öffnet die Rangtafel, auf der alle Stufen nach Rang geordnet stehen. */
  private boardCard(box: HTMLElement): Card {
    const c = this.createCard(box, 'Rangtafel', '', () => this.tipText('Rangtafel', '', 'Alle Fähigkeiten deines Generals nach Rang geordnet. Hier vergibst du deine Punkte.', [], ''), BOARD_ICON, () => this.board.toggle());
    c.button.classList.add('board');
    c.button.dataset.card = 'rangtafel';
    return {
      button: c.button,
      update: () => {
        const { points, rank } = this.session.world.careers[HUMAN];
        setText(c.price, points ? `${points} frei` : `Rang ${rank}`);
        c.button.classList.toggle('free', points > 0);
      },
    };
  }

  private powerCard(box: HTMLElement, type: PowerType): Card {
    const def = POWERS[type];
    const c = this.createCard(box, def.name, '', null, POWER_ICONS[type], (e) => {
      if ((e.target as HTMLElement).closest('.learn')) this.actions.learn(type);
      else if (!this.session.world.careers[HUMAN].levels[type]) this.board.toggle();
      else this.actions.togglePower(type);
    });
    c.button.insertAdjacentHTML('beforeend', `<b class="learn" hidden></b><s>${'<q></q>'.repeat(MAX_LEVEL)}</s>`);
    c.button.dataset.card = type;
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
        setText(learn, `+ Stufe ${level + 1}`);
        setText(c.price, !level ? (w.careers[HUMAN].rank < needed! ? `ab Rang ${needed}` : '1 Punkt') : left > 0 ? `${Math.ceil(left)} s` : 'bereit');
        const title = `${def.name}. ${def.levels.map((t, i) => `Stufe ${i + 1} (ab Rang ${def.ranks[i]}): ${t}`).join('. ')}`;
        if (c.button.title !== title) c.button.title = title;
        c.button.classList.toggle('off', !level || left > 0);
        c.button.classList.toggle('act', this.session.tool === type);
        c.bar.style.width = level ? `${100 - (100 * left) / def.cooldown}%` : '0';
      },
    };
  }

  private upgradeCard(box: HTMLElement, type: UpgradeType): Card {
    const def = UPGRADES[type];
    const problem = (): string => whyNotResearch(this.session.world, HUMAN, type);
    const c = this.createCard(box, def.name, String(def.cost), () => this.tipText(def.name, def.cost, def.text, [['Forschung', `${def.seconds} s`]], problem()), UPGRADE_ICONS[type], () => this.actions.research(type));
    return {
      button: c.button,
      update: () => {
        const w = this.session.world;
        const known = w.upgrades[HUMAN].includes(type);
        const running = w.buildings.find((b) => b.team === HUMAN && b.research?.upgrade === type)?.research;
        const reason = problem();
        c.button.classList.toggle('done', known);
        c.button.classList.toggle('off', !running && reason !== '' && reason !== 'Nicht genug Vorräte');
        c.button.classList.toggle('poor', reason === 'Nicht genug Vorräte');
        setText(c.price, known ? 'erforscht' : running ? `${Math.ceil(running.left)} s` : String(def.cost));
        this.setProgress(c, running ? 1 : 0, running ? 1 - running.left / def.seconds : 0);
        c.badge.hidden = true;
      },
    };
  }

  private superCard(box: HTMLElement, kind: SuperweaponType): Card {
    const price = superPrice(this.session.world, HUMAN, kind);
    const c = this.createCard(box, SUPERWEAPONS[kind].name, '', () => this.tipText(SUPERWEAPONS[kind].name, price || 'Superwaffe', SUPERWEAPONS[kind].text, [['Radius', String(SUPERWEAPONS[kind].radius)], ['Vorwarnung', `${SUPERWEAPONS[kind].warning} s`]], weaponCentre(this.session.world, HUMAN) ? '' : `Braucht: ${buildingDefOf(this.session.world, HUMAN, 'waffe').name}`), SUPER_ICONS[kind], () => this.actions.toggleSuperweapon(kind));
    c.button.classList.add('super');
    c.button.dataset.card = kind;
    return {
      button: c.button,
      update: () => {
        const centre = weaponCentre(this.session.world, HUMAN);
        const charge = centre?.charge ?? 0;
        const left = SUPERWEAPON_CHARGE - charge;
        setText(c.price, !centre ? 'gesperrt' : left > 0 ? `${Math.ceil(left)} s` : price ? String(price) : 'bereit');
        c.button.classList.toggle('off', left > 0);
        c.button.classList.toggle('poor', left <= 0 && this.session.world.money[HUMAN] < price);
        c.button.classList.toggle('act', this.session.tool === 'super' && this.session.superKind === kind);
        c.bar.style.width = `${(100 * charge) / SUPERWEAPON_CHARGE}%`;
      },
    };
  }
}
