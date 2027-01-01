import { describe, expect, it } from 'vitest';
import { describeProbe, Probe } from '../src/app/probe';
import { PROBE } from '../src/data/graphics';

describe('Genaue Analyse', () => {
  it('geht alle Abschnitte durch, misst erst nach dem Einschwingen und nennt den größten Bremser', () => {
    const p = new Probe();
    let state = 'weiter';
    for (let i = 0; i < 1e5 && state !== 'fertig'; i++) {
      const slow = p.phase.scale ? 1 / 60 : p.phase.blank ? 1 / 144 : 1 / 30;
      p.gpuSink()(slow * 900);
      state = p.frame(slow, 4, 6);
    }
    expect(state).toBe('fertig');
    const { rows } = p;
    expect(rows.map((r) => r.name)).toEqual(PROBE.phases.map((f) => f.name));
    expect(rows[0]!.fps).toBeCloseTo(30, 1);
    expect(rows[0]!.gpu).toBeCloseTo(30, 0);
    expect(rows[1]!.fps).toBeCloseTo(60, 1);
    expect(rows[1]!.sim).toBeCloseTo(4);
    const text = describeProbe(rows, 'Testgerät');
    expect(text).toContain('Bringt am meisten: Halbe Auflösung (30,0 → 60,0)');
  });
});
