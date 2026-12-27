/** Menüseiten für Kampagne und Generals-Herausforderung. */
import { ladder, type Ladder, missionsWon, newLadder } from '../app/progress';
import { COUNTRIES, COUNTRY_TYPES, type CountryType } from '../data/countries';
import { DIFFICULTIES } from '../data/difficulty';
import { GENERAL_TYPES, GENERALS, type GeneralType } from '../data/generals';
import { MAPS } from '../data/map';
import { CAMPAIGNS, CHALLENGE } from '../data/missions';
import { byId } from './dom';
import { GENERAL_ICONS } from './icons';
import { mountFlags } from './waveFlags';

export interface CampaignHooks {
  mission(campaign: number, index: number): void;
  challenge(l: Ladder): void;
}

const flag = (c: CountryType): string => `<canvas data-flag="${c}"></canvas>`;

export class CampaignPages {
  private picked: { country: CountryType; general: GeneralType } = { country: 'usa', general: 'panzer' };

  constructor(private readonly hooks: CampaignHooks) {}

  showCampaign(): void {
    const box = byId('campaigns');
    box.innerHTML = CAMPAIGNS.map((c, i) => {
      const won = missionsWon(i);
      return `<section><header>${flag(c.country)}<div><h2>${c.title}</h2><p>${c.text}</p></div></header>` +
        c.missions.map((m, k) => {
          const state = k < won ? 'won' : k === won ? 'next' : 'locked';
          const goals = m.goals.map((g) => `<li>${g.text}</li>`).join('');
          return `<details class="${state}" ${state === 'next' ? 'open' : ''}><summary><b>${k + 1}. ${m.title}</b><small>${state === 'won' ? 'Gewonnen' : state === 'locked' ? 'Gesperrt' : MAPS[m.map].name}</small></summary>` +
            (state === 'locked' ? '<p>Gewinne zuerst die Mission davor.</p>' : `<p>${m.briefing}</p><ul>${goals}</ul><button data-c="${i}" data-m="${k}">Einsatz beginnen</button>`) + '</details>';
        }).join('') + '</section>';
    }).join('');
    mountFlags(box);
    box.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.m) this.hooks.mission(Number(b.dataset.c), Number(b.dataset.m));
    };
  }

  showChallenge(): void {
    const box = byId('challenge');
    const running = ladder();
    box.innerHTML = running ? this.ladderPage(running) : this.pickPage();
    mountFlags(box);
    box.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.country) this.picked.country = b.dataset.country as CountryType;
      else if (b.dataset.general) this.picked.general = b.dataset.general as GeneralType;
      else if (b.dataset.act === 'neu') this.hooks.challenge(newLadder(this.picked.country, this.picked.general));
      else if (b.dataset.act === 'weiter' && running) this.hooks.challenge(running);
      else if (b.dataset.act === 'wahl') box.innerHTML = this.pickPage();
      if (!b.dataset.act || b.dataset.act === 'wahl') {
        box.innerHTML = this.pickPage();
        mountFlags(box);
      }
    };
  }

  private pickPage(): string {
    const { country, general } = this.picked;
    return `<p>Wähle dein Land und deinen General. Dann warten ${CHALLENGE.steps.length} Gegner, jeder stärker als der davor.</p>` +
      `<div class="lands">${COUNTRY_TYPES.map((c) => `<button data-country="${c}" aria-pressed="${c === country}">${flag(c)}<b>${COUNTRIES[c].name}</b></button>`).join('')}</div>` +
      `<div class="gens">${GENERAL_TYPES.map((g) => `<button data-general="${g}" aria-pressed="${g === general}">${GENERAL_ICONS[g]}<b>${COUNTRIES[country].generals[g]}</b><small>${GENERALS[g].title}</small></button>`).join('')}</div>` +
      '<button class="big" data-act="neu">Herausforderung beginnen</button>';
  }

  private ladderPage(l: Ladder): string {
    const rows = l.foes.map((f, i) => {
      const state = i < l.step ? 'won' : i === l.step ? 'next' : 'locked';
      const s = CHALLENGE.steps[i]!;
      return `<li class="${state}">${flag(f.country)}<div><b>${COUNTRIES[f.country].generals[f.general]}</b><small>${GENERALS[f.general].title}, ${COUNTRIES[f.country].name}</small></div><span>${i < l.step ? 'Besiegt' : `${MAPS[s.map].name}, ${DIFFICULTIES[s.difficulty].name}`}</span></li>`;
    }).join('');
    return `<p>Du spielst ${COUNTRIES[l.country].generals[l.general]}, ${COUNTRIES[l.country].name}. ${l.step} von ${l.foes.length} Gegnern besiegt.</p>` +
      `<button class="big" data-act="weiter">Gegen ${COUNTRIES[l.foes[l.step]!.country].generals[l.foes[l.step]!.general]} antreten</button><ol>${rows}</ol><button data-act="wahl">Neu beginnen</button>`;
  }
}
