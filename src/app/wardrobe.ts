/** Orden, freigeschaltete Dinge und was gerade getragen wird. Liegt auf dem Gerät. */
import { MEDALS, SHOP, type ShopSlot } from '../data/shop';
import { loadText, saveText } from './storage';

const KEY = 'rts-kammer';

interface Stored { medals: number; owned: string[]; worn: Record<ShopSlot, string> }

const FREE: Record<ShopSlot, string> = { lack: 'lack-glatt', spur: 'spur-weiss', schirm: 'schirm-team' };

function read(): Stored {
  const base: Stored = { medals: 0, owned: Object.values(FREE), worn: { ...FREE } };
  try {
    const s = JSON.parse(loadText(KEY) ?? '{}') as Partial<Stored>;
    const owned = [...new Set([...base.owned, ...(Array.isArray(s.owned) ? s.owned.filter((id) => id in SHOP) : [])])];
    const worn = { ...FREE };
    for (const slot of Object.keys(FREE) as ShopSlot[]) {
      const id = s.worn?.[slot];
      if (id && owned.includes(id) && SHOP[id]!.slot === slot) worn[slot] = id;
    }
    return { medals: Math.max(0, Math.floor(Number(s.medals) || 0)), owned, worn };
  } catch {
    return base;
  }
}
const write = (s: Stored): void => saveText(KEY, JSON.stringify(s));

export const medals = (): number => read().medals;
export const owns = (id: string): boolean => read().owned.includes(id);
export const worn = (slot: ShopSlot): string => read().worn[slot];

/** Orden für eine beendete Partie. Gibt zurück, wie viele es waren. */
export function earn(minutes: number, won: boolean, mission: boolean): number {
  if (minutes < MEDALS.leastMinutes) return 0;
  const n = MEDALS.played + Math.min(MEDALS.mostMinutes, Math.floor(minutes)) * MEDALS.perMinute + (won ? MEDALS.won : 0) + (won && mission ? MEDALS.mission : 0);
  const s = read();
  write({ ...s, medals: s.medals + n });
  return n;
}

/** Mit Orden freischalten. false = zu wenige. */
export function unlock(id: string): boolean {
  const s = read();
  const item = SHOP[id];
  if (!item || s.owned.includes(id)) return true;
  if (s.medals < item.price) return false;
  write({ medals: s.medals - item.price, owned: [...s.owned, id], worn: { ...s.worn, [item.slot]: id } });
  return true;
}

export function wear(id: string): void {
  const s = read();
  if (s.owned.includes(id)) write({ ...s, worn: { ...s.worn, [SHOP[id]!.slot]: id } });
}

/**
 * Kauf mit Geld. Die Android- und iOS-App sowie Steam hängen hier ihren Laden ein.
 * Solange keiner da ist, gibt es im Spiel keinen Kaufknopf.
 */
export interface MoneyStore {
  price(id: string): string | null;
  buy(id: string): Promise<boolean>;
}
let store: MoneyStore | null = null;
export const moneyStore = (): MoneyStore | null => store;
export function useMoneyStore(s: MoneyStore): void {
  store = s;
}
/** Nach einem bestätigten Kauf. */
export function grant(id: string): void {
  const s = read();
  if (!s.owned.includes(id)) write({ ...s, owned: [...s.owned, id], worn: { ...s.worn, [SHOP[id]!.slot]: id } });
}
