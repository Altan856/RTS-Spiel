import { defineConfig } from 'vitest/config';
import { GAME_NAME } from './src/data/game.ts';
import { BENCHMARK } from './src/data/graphics.ts';

const PLACEHOLDERS: Record<string, string> = {
  '%GAME_NAME%': GAME_NAME,
  '%UNITS%': String(BENCHMARK.presets.gemischt.units),
  '%SECONDS%': String(BENCHMARK.seconds),
};

export default defineConfig({
  plugins: [
    {
      // Werte aus src/data in index.html einsetzen, damit sie nur an einer Stelle stehen.
      name: 'platzhalter',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => Object.entries(PLACEHOLDERS).reduce((h, [key, value]) => h.replaceAll(key, value), html),
      },
    },
  ],
  build: {
    target: 'es2022',
    // Three.js allein ist größer als die Standard-Warnschwelle von 500 kB.
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
