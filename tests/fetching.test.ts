import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { load, NoNetwork, onShakyNetwork } from '../src/core/fetching';
import { LOADING } from '../src/data/loading';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Laden bei schlechtem Netz', () => {
  it('versucht es nach Abbrüchen weiter und sagt Bescheid', async () => {
    let calls = 0;
    const notes: boolean[] = [];
    onShakyNetwork((s) => notes.push(s));
    vi.stubGlobal('fetch', () => (++calls < 4 ? Promise.reject(new TypeError('Load failed')) : Promise.resolve(new Response('da'))));
    const got = load('/a');
    await vi.runAllTimersAsync();
    expect(await (await got).text()).toBe('da');
    expect(calls).toBe(4);
    expect(notes).toEqual([true, true, true, false]);
  });

  it('holt eine hängen gebliebene Datei neu', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', (_: string, o: { signal: AbortSignal }) => (++calls > 1 ? Promise.resolve(new Response('da')) : new Promise((_r, fail) => o.signal.addEventListener('abort', () => fail(new Error('weg'))))));
    const got = load('/b');
    await vi.runAllTimersAsync();
    expect(await (await got).text()).toBe('da');
  });

  it('gibt erst nach allen Versuchen auf, fehlende Dateien meldet es sofort', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', () => (calls++, Promise.reject(new TypeError('Load failed'))));
    const got = load('/c').catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    expect(await got).toBeInstanceOf(NoNetwork);
    expect(calls).toBe(LOADING.waits.length + 1);
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 404 })));
    expect((await load('/d')).status).toBe(404);
  });

  it('holt nie zu viele Dateien zugleich', async () => {
    let [now, most] = [0, 0];
    vi.stubGlobal('fetch', async () => {
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r, 50));
      now--;
      return new Response('x');
    });
    const all = Promise.all(Array.from({ length: 60 }, (_, i) => load(`/e${i}`)));
    await vi.runAllTimersAsync();
    expect(await all).toHaveLength(60);
    expect(most).toBe(LOADING.atOnce);
  });
});
