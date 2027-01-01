/** Adresse der halb so großen Fassung einer Textur. Beim Bauen legt `tools/build/smallTextures.ts` sie an. */
export const smallName = (url: string): string => url.replace(/\.webp$/, '.klein.webp');
