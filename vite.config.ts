import { defineConfig } from 'vitest/config';
import { smallTextures } from './tools/build/smallTextures.ts';
import { GAME_GENRE, GAME_NAME, GAME_SLOGAN, GAME_VERSION } from './src/data/game.ts';
import { BENCHMARK } from './src/data/graphics.ts';

/** Beschreibung für „Zum Startbildschirm hinzufügen“. Der Name kommt aus `game.ts`. */
const MANIFEST = JSON.stringify({
  name: GAME_NAME, short_name: GAME_NAME, lang: 'de', start_url: '.', scope: '.', display: 'fullscreen', orientation: 'any',
  background_color: '#060d11', theme_color: '#060d11', categories: ['games'],
  icons: [192, 512].flatMap((s) => ['any', 'maskable'].map((purpose) => ({ src: `symbol-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose }))),
});

const PLACEHOLDERS: Record<string, string> = {
  '%GAME_NAME%': GAME_NAME, '%GAME_GENRE%': GAME_GENRE, '%GAME_SLOGAN%': GAME_SLOGAN, '%GAME_VERSION%': String(GAME_VERSION),
  '%UNITS%': String(BENCHMARK.presets.gemischt.units),
  '%SECONDS%': String(BENCHMARK.seconds),
};

export default defineConfig({
  plugins: [
    smallTextures(),
    {
      // Werte aus src/data in index.html einsetzen, damit sie nur an einer Stelle stehen.
      name: 'platzhalter',
      configureServer(server) {
        server.middlewares.use('/app.webmanifest', (_, res) => {
          res.setHeader('Content-Type', 'application/manifest+json');
          res.end(MANIFEST);
        });
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'app.webmanifest', source: MANIFEST });
      },
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => Object.entries(PLACEHOLDERS).reduce((h, [key, value]) => h.replaceAll(key, value), html),
      },
    },
  ],
  // Mehrspieler beim Entwickeln: Der Vermittler läuft daneben mit `npx wrangler dev --port 8799`
  server: { proxy: { '/netz': { target: 'ws://127.0.0.1:8799', ws: true } } },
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
