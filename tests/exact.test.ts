import { expect, it } from 'vitest';
import * as X from '../src/core/exact';

it('die eigenen Rechenfunktionen stimmen mit denen des Browsers überein', () => {
  const near = (a: number, b: number, what: string): void => {
    if (Object.is(a, b)) return;
    expect(Math.abs(a - b) / Math.max(1, Math.abs(b)), what).toBeLessThan(4e-15);
  };
  for (let i = 0; i < 40000; i++) {
    const x = (Math.random() - 0.5) * (i % 3 ? 14 : 4000);
    const y = (Math.random() - 0.5) * (i % 2 ? 2 : 600);
    near(X.sin(x), Math.sin(x), `sin ${x}`);
    near(X.cos(x), Math.cos(x), `cos ${x}`);
    near(X.atan2(y, x), Math.atan2(y, x), `atan2 ${y} ${x}`);
    near(X.hypot(x, y), Math.hypot(x, y), `hypot ${x} ${y}`);
    const small = x / 200;
    near(X.exp(small) / Math.exp(small), 1, `exp ${small}`);
    near(X.log(Math.abs(x) + 1e-9), Math.log(Math.abs(x) + 1e-9), `log ${x}`);
    near(X.pow(Math.abs(x) + 0.01, 1.7) / Math.pow(Math.abs(x) + 0.01, 1.7), 1, `pow ${x}`);
  }
  for (const [y, x] of [[0, 1], [0, -1], [-0, -1], [1, 0], [-1, 0], [0, 0], [-0, 0]] as const) expect(X.atan2(y, x)).toBe(Math.atan2(y, x));
  expect(X.pow(3, 4)).toBe(81);
});
