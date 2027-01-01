/** Einnahmen: Jede Gutschrift wird mitgezählt, damit man sieht, was hereinkommt und woher. */
import { TRADE } from '../data/rules';
import { UPGRADE_FACTORS } from '../data/upgrades';
import { jailRate } from './captives';
import type { Building, Team, World } from './types';
import { incomeFactor } from './units';
import { lowPower } from './world';

export function earn(w: World, team: Team, amount: number, source?: Building): void {
  // In der Feldschlacht wird nicht gebaut, Geld spielt keine Rolle
  if (w.battle) return;
  w.money[team] += amount;
  w.earned[team] += amount;
  if (source) source.earned = (source.earned ?? 0) + amount;
}

/** Einnahmen eines Handelsgebäudes je Sekunde. Bei Strommangel nur die Hälfte. */
export function tradeRate(w: World, b: Building): number {
  const base = (b.def.income ?? 0) + jailRate(b);
  if (!base || !b.done || b.dead || b.stun > 0) return 0;
  return base * (lowPower(w, b.team) ? 0.5 : 1) * incomeFactor(w, b.team) * (w.upgrades[b.team].includes('nachschub') ? UPGRADE_FACTORS.income : 1);
}

/** Der Handel zahlt alle paar Sekunden aus, statt unbemerkt zu tröpfeln. */
export function stepTrade(w: World, dt: number): void {
  for (const b of w.buildings) {
    if (!b.def.income && !b.inmates?.length) continue;
    const rate = tradeRate(w, b);
    if (!rate) continue;
    b.till = (b.till ?? 0) + rate * dt;
    b.tillFor = (b.tillFor ?? 0) + dt;
    if (b.tillFor < TRADE.every) continue;
    earn(w, b.team, b.till, b);
    w.emit({ type: 'income', building: b, amount: b.till });
    b.till = b.tillFor = 0;
  }
}
