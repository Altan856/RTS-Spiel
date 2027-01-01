import { expect, it } from 'vitest';
import { CARD_KEYS, KEY_ACTION_NAMES, KEY_ACTIONS, RESERVED_CODES } from '../src/data/keys';
import { KeyBindings } from '../src/input/keyBindings';

it('vergibt in der Vorgabe jede Taste nur einmal und keine reservierte', () => {
  const codes = KEY_ACTION_NAMES.map((a) => KEY_ACTIONS[a].code);
  expect(new Set(codes).size).toBe(codes.length);
  for (const c of codes) expect(RESERVED_CODES.has(c)).toBe(false);
  expect(CARD_KEYS.length).toBe(10);
});

it('tauscht belegte Tasten, statt sie doppelt zu vergeben', () => {
  const keys = new KeyBindings();
  expect(keys.set('stop', 'KeyA')).toBe('');
  expect(keys.actionFor('KeyA')).toBe('stop');
  expect(keys.actionFor('KeyS')).toBe('attackMove');
  expect(keys.set('stop', 'Escape')).not.toBe('');
  keys.reset();
  expect(keys.actionFor('KeyA')).toBe('attackMove');
  expect(keys.label('card1')).toBe('Y');
});

it('wählt mit Q, W und E wie in klassischen Strategiespielen', () => {
  const keys = new KeyBindings();
  expect([keys.actionFor('KeyQ'), keys.actionFor('KeyW'), keys.actionFor('KeyE'), keys.actionFor('KeyG')]).toEqual(['army', 'airforce', 'same', 'guard']);
});
