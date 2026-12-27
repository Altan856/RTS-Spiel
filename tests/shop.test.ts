import { beforeEach, expect, it, vi } from 'vitest';
import { FINISHES, MEDALS, SHOP } from '../src/data/shop';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const { earn, grant, medals, owns, unlock, wear, worn } = await import('../src/app/wardrobe');

beforeEach(() => store.clear());

it('Orden gibt es fürs Spielen, für Siege mehr, für Abbrecher keine', () => {
  expect(earn(1, true, false)).toBe(0);
  const lost = earn(10, false, false);
  const won = earn(10, true, false);
  expect(lost).toBe(MEDALS.played + 10);
  expect(won).toBe(lost + MEDALS.won);
  expect(medals()).toBe(lost + won);
  expect(earn(500, false, false)).toBe(MEDALS.played + MEDALS.mostMinutes);
});

it('freischalten kostet Orden, anlegen geht nur mit dem, was man hat', () => {
  expect(unlock('lack-gold')).toBe(false);
  wear('lack-gold');
  expect(worn('lack')).toBe('lack-glatt');
  while (medals() < SHOP['lack-gold']!.price) earn(30, true, true);
  const before = medals();
  expect(unlock('lack-gold')).toBe(true);
  expect(medals()).toBe(before - SHOP['lack-gold']!.price);
  expect([owns('lack-gold'), worn('lack')]).toEqual([true, 'lack-gold']);
  wear('lack-glatt');
  expect(worn('lack')).toBe('lack-glatt');
  grant('spur-blau');
  expect(worn('spur')).toBe('spur-blau');
});

it('kaputte Daten schaden nicht, und jede Sache hat ein kostenloses Gegenstück', () => {
  store.set('rts-kammer', '{"medals":"viele","owned":["gibtsnicht"],"worn":{"lack":"lack-gold"}}');
  expect([medals(), worn('lack')]).toEqual([0, 'lack-glatt']);
  for (const slot of ['lack', 'spur', 'schirm']) expect(Object.values(SHOP).some((i) => i.slot === slot && i.price === 0)).toBe(true);
  for (const id of FINISHES) expect(SHOP[id]!.slot).toBe('lack');
});
