/** Rangtafel des Generals: jede Fähigkeit eine Zeile, jeder Rang eine Spalte. Ein Druck auf einen offenen Stern schaltet die Stufe frei. */
import { HUMAN, type Session } from '../app/session';
import { COUNTRIES } from '../data/countries';
import { GENERALS } from '../data/generals';
import { CAREER, POWERS, powersOf, type PowerType } from '../data/powers';
import type { Actions } from '../input/actions';
import { rankProgress, whyNotLearn } from '../sim/career';
import { byId, setText } from './dom';
import { GENERAL_ICONS, POWER_ICONS } from './icons';

const RANKS = CAREER.thresholds.map((_, i) => i + 1);

export class SkillBoard {
  private readonly root = byId('skills');
  private shown = '';
  /** Stufe, deren Erklärung unten steht. */
  private picked: { power: PowerType; level: number } | null = null;

  constructor(private readonly session: Session, private readonly actions: Actions) {
    // Vor der übrigen Tastatur: Escape schließt nur die Tafel
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || !this.close()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  toggle(): void {
    if (this.close()) return;
    this.picked = null;
    this.root.hidden = false;
    this.update();
  }

  /** true, wenn sie offen war. */
  close(): boolean {
    if (!this.open) return false;
    this.root.hidden = true;
    return true;
  }

  update(): void {
    if (!this.open) return;
    const w = this.session.world;
    const general = w.generals[HUMAN];
    const country = w.countries[HUMAN];
    const powers = powersOf(general, country);
    const c = w.careers[HUMAN];
    const key = `${general} ${country}`;
    if (key !== this.shown) this.build(key, powers);
    setText(this.root.querySelector('.free b')!, String(c.points));
    this.root.querySelector('.free')!.classList.toggle('some', c.points > 0);
    this.root.querySelector<HTMLElement>('.climb i')!.style.width = `${rankProgress(c) * 100}%`;
    const next = CAREER.thresholds[c.rank];
    setText(this.root.querySelector('.climb span')!, next === undefined ? 'Höchster Rang erreicht' : `Noch ${Math.ceil(next - c.xp)} bis Rang ${c.rank + 1}`);
    this.root.querySelectorAll<HTMLElement>('.rank').forEach((e, i) => {
      e.classList.toggle('reached', i < c.rank);
      e.classList.toggle('now', i + 1 === c.rank);
    });
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.step')) {
      const power = b.dataset.p as PowerType;
      const level = Number(b.dataset.l);
      const known = c.levels[power] > level;
      const open = c.levels[power] === level && whyNotLearn(w, HUMAN, power) === '';
      b.classList.toggle('known', known);
      b.classList.toggle('open', open);
      b.classList.toggle('picked', this.picked?.power === power && this.picked.level === level);
    }
    this.explain(powers);
  }

  private build(key: string, powers: PowerType[]): void {
    this.shown = key;
    const w = this.session.world;
    const general = w.generals[HUMAN];
    const country = COUNTRIES[w.countries[HUMAN]];
    this.root.innerHTML = `
      <header>${general ? GENERAL_ICONS[general] : ''}<div><h2>${general ? country.generals[general] : country.name}</h2><p>${general ? `${GENERALS[general].title}, ${country.name}` : ''}</p></div>
        <div class="climb"><span></span><u><i></i></u></div><div class="free"><b></b><span>Punkte</span></div><button class="shut" aria-label="Rangtafel schließen">✕</button></header>
      <div class="grid" style="--ranks:${RANKS.length}"><span class="corner"></span>${RANKS.map((r) => `<span class="rank"><b>${'★'.repeat(r)}</b><small>Rang ${r}</small></span>`).join('')}
        ${powers.map((p) => {
          const { name, ranks } = POWERS[p];
          return `<div class="who">${POWER_ICONS[p]}<b>${name}</b></div><div class="line" style="--from:${ranks[0]};--to:${ranks[2]}"></div>` +
            ranks.map((r, i) => `<button class="step" data-p="${p}" data-l="${i}" style="--at:${r}" aria-label="${name} Stufe ${i + 1}, ab Rang ${r}">${POWER_ICONS[p]}<b>${i + 1}</b></button>`).join('');
        }).join('')}</div>
      <footer><p></p><button class="buy"></button></footer>`;
    // Jede Zeile bekommt ihre Rasterzeile, die Rangsterne stehen in der ersten
    powers.forEach((p, i) => {
      const row = String(i + 2);
      this.root.querySelectorAll<HTMLElement>('.who')[i]!.style.gridRow = row;
      this.root.querySelectorAll<HTMLElement>('.line')[i]!.style.gridRow = row;
      for (const b of this.root.querySelectorAll<HTMLElement>(`.step[data-p="${p}"]`)) b.style.gridRow = row;
    });
    this.root.querySelector<HTMLElement>('.shut')!.onclick = () => this.close();
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.step')) {
      const pick = (): void => {
        this.picked = { power: b.dataset.p as PowerType, level: Number(b.dataset.l) };
        this.update();
      };
      b.onpointerenter = (e) => e.pointerType === 'mouse' && pick();
      b.onclick = () => {
        pick();
        if (b.classList.contains('open')) this.actions.learn(this.picked!.power);
      };
    }
    this.root.querySelector<HTMLElement>('.buy')!.onclick = () => this.picked && this.actions.learn(this.picked.power);
  }

  /** Unten steht, was die gewählte Stufe bewirkt und warum sie noch zu ist. */
  private explain(powers: PowerType[]): void {
    const w = this.session.world;
    const { levels } = w.careers[HUMAN];
    // Ohne Wahl: die erste Stufe, die gerade zu haben ist
    const pick = this.picked ?? { power: powers.find((p) => whyNotLearn(w, HUMAN, p) === '') ?? powers[0]!, level: -1 };
    const level = pick.level < 0 ? Math.min(2, levels[pick.power]) : pick.level;
    const { name, levels: texts, ranks } = POWERS[pick.power];
    const known = levels[pick.power] > level;
    const reason = known ? 'Freigeschaltet' : levels[pick.power] < level ? `Zuerst Stufe ${level}` : whyNotLearn(w, HUMAN, pick.power);
    const html = `<b>${name}, Stufe ${level + 1}</b> ${texts[level]}. <em>${reason || `Ab Rang ${ranks[level]}, kostet 1 Punkt`}</em>`;
    const line = this.root.querySelector('footer p')!;
    if (line.innerHTML !== html) line.innerHTML = html;
    const buy = this.root.querySelector<HTMLButtonElement>('.buy')!;
    buy.hidden = reason !== '';
    setText(buy, 'Freischalten');
    this.picked ??= reason === '' ? { power: pick.power, level } : null;
  }
}
