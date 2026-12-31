import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '../src/data/countries';

describe('Kartenbilder der Soldaten', () => {
  it('jedes Land hat sein eigenes Bild je Soldat', () => {
    for (const { look } of Object.values(COUNTRIES)) {
      for (const type of ['schuetze', 'rakete', 'scharfschuetze', 'moerser', 'sanitaeter', 'offizier']) {
        const file = `src/assets/soldaten/${look || 'syndikat'}-${type}.webp`;
        expect(existsSync(file), file).toBe(true);
      }
    }
  });
});
