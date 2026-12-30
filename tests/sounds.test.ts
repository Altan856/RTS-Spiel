import { readdirSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LOOPS, type SoundDef, SOUNDS } from '../src/data/sounds';

const DIR = 'src/assets/ton/';
const files = readdirSync(DIR);
const takes = (clip: string): string[] => files.filter((f) => new RegExp(`^${clip}-\\d+\\.mp3$`).test(f));

it('zu jedem Klang und jeder Schleife gibt es Aufnahmen', () => {
  for (const def of Object.values(SOUNDS) as SoundDef[]) for (const l of def.layers) expect(takes(l.clip).length, l.clip).toBeGreaterThan(0);
  for (const loop of Object.keys(LOOPS)) expect(takes(loop), loop).toHaveLength(1);
});

it('häufige Waffen haben genug Varianten, und alles zusammen bleibt klein', () => {
  for (const s of ['mg', 'gatling', 'cannon', 'cannonHeavy', 'boom', 'pop', 'bigboom'] as const) expect(takes(SOUNDS[s].layers[0]!.clip).length, s).toBeGreaterThanOrEqual(4);
  expect(files.reduce((n, f) => n + statSync(DIR + f).size, 0)).toBeLessThan(4.5e6);
});

it('eine Explosion ist lauter und trägt weiter als ein Gewehr, nur schwere Schläge drücken alles andere weg', () => {
  const { boom, bigboom, mg, nuke } = SOUNDS as Record<string, SoundDef>;
  expect(boom!.carry!).toBeGreaterThan(mg!.carry ?? 1);
  expect(bigboom!.carry!).toBeGreaterThan(boom!.carry!);
  expect(mg!.duck).toBeUndefined();
  expect(nuke!.duck!).toBeGreaterThan(bigboom!.duck!);
  for (const def of Object.values(SOUNDS) as SoundDef[]) expect(def.duck ?? 0).toBeLessThan(0.95);
});
