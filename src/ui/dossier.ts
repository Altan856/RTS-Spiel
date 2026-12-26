/** Steckbrief beim langen Draufhalten: Balken für Stärke, Schutz, Tempo, Reichweite und Sicht, im Vergleich zu allen Einheiten. */
import type { Session } from '../app/session';
import { COUNTRIES } from '../data/countries';
import { RANKS } from '../data/rules';
import { UNIT_TYPES, UNITS } from '../data/units';
import { damagePerSecond, targetsOf, type WeaponDef } from '../data/weapons';
import type { Pictures } from '../render/thumbnails';
import type { Entity } from '../sim/types';
import { byId } from './dom';

const most = (value: (t: (typeof UNIT_TYPES)[number]) => number): number => Math.max(...UNIT_TYPES.map(value));
/** Bestwerte aller Einheiten, daran misst sich die Länge der Balken. */
const BEST = {
  damage: most((t) => (UNITS[t].weapon ? damagePerSecond(UNITS[t].weapon) : 0)),
  hp: most((t) => UNITS[t].hp),
  speed: most((t) => (UNITS[t].jet ? 0 : UNITS[t].speed)),
  range: 34,
  sight: most((t) => UNITS[t].sight),
};
const RANK = ['', 'Veteran', 'Elite'];
const LEVELS: [number, string][] = [[0.18, 'sehr gering'], [0.38, 'gering'], [0.6, 'mittel'], [0.82, 'hoch'], [9, 'sehr hoch']];
const ARMOUR = { infantry: 'Soldat', vehicle: 'Fahrzeug', building: 'Gebäude', air: 'Luftfahrzeug', ship: 'Schiff' };

export class Dossier {
  private shown: Entity | null = null;

  constructor(private readonly session: Session, private readonly thumbnails: Pictures) {}

  update(): void {
    const box = byId('dossier');
    const seen = this.session.inspected;
    if (!seen || seen.entity.dead) {
      box.hidden = true;
      this.shown = null;
      return;
    }
    if (this.shown === seen.entity) {
      const life = box.querySelector<HTMLElement>('.life i');
      if (life) life.style.width = `${(100 * Math.max(0, seen.entity.hp)) / seen.entity.maxHp}%`;
      return;
    }
    this.shown = seen.entity;
    box.innerHTML = this.content(seen.entity);
    box.hidden = false;
    // Neben dem Finger, aber immer ganz im Bild
    const view = byId('view');
    const [w, h] = [box.offsetWidth, box.offsetHeight];
    const x = seen.x + 34 + w < view.clientWidth ? seen.x + 34 : seen.x - w - 34;
    box.style.left = `${Math.min(view.clientWidth - w - 8, Math.max(8, x))}px`;
    box.style.top = `${Math.min(view.clientHeight - h - 8, Math.max(8, seen.y - h * 0.6))}px`;
  }

  private content(e: Entity): string {
    const { def } = e;
    const weapon: WeaponDef | undefined = def.weapon;
    const rank = e.kind === 'unit' ? e.rank : 0;
    const bar = (name: string, share: number, value: string): string => {
      const s = Math.min(1, share);
      const word = LEVELS.find(([limit]) => s <= limit)![1];
      return `<dt>${name}</dt><dd><i style="width:${Math.round(6 + 94 * s)}%"></i><span>${word}</span><b>${value}</b></dd>`;
    };
    const rows: string[] = [];
    if (weapon) {
      const damage = damagePerSecond(weapon) * RANKS.damage[rank]!;
      // Wurzel, damit auch kleine Unterschiede sichtbar bleiben
      rows.push(bar('Feuerkraft', Math.sqrt(damage / BEST.damage), `${Math.round(damage)}/s`), bar('Reichweite', weapon.range / BEST.range, String(Math.round(weapon.range))));
    }
    rows.push(bar('Schutz', Math.sqrt(def.hp / (e.kind === 'unit' ? BEST.hp : 5000)), String(e.maxHp)));
    if (e.kind === 'unit') rows.push(bar('Tempo', e.def.speed / BEST.speed, String(Math.round(e.def.speed * 10) / 10)));
    rows.push(bar('Sicht', def.sight / BEST.sight, String(def.sight)));
    const w = this.session.world;
    const civil = e.kind === 'building' && e.civil && !e.occupants.length;
    const side = civil ? 'Unbewohnt' : COUNTRIES[w.countries[e.team]].name;
    const kind = e.kind === 'unit' ? ARMOUR[e.def.armor] : 'Gebäude';
    const image = this.thumbnails.of(COUNTRIES[w.countries[e.team]].look, e.type);
    return `<header>${image ? `<img alt="" src="${image}">` : ''}<div><b>${def.name}</b><small>${side}, ${kind}${RANK[rank] ? `, ${RANK[rank]}` : ''}</small><div class="life"><i style="width:${(100 * e.hp) / e.maxHp}%"></i></div></div></header>` +
      `<dl>${rows.join('')}</dl>${weapon ? `<p>Trifft ${targetsOf(weapon.kind)}</p>` : ''}<p>${def.text}</p>`;
  }
}
