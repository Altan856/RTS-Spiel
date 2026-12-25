import '@fontsource/saira-semi-condensed/latin-400.css';
import '@fontsource/saira-semi-condensed/latin-500.css';
import '@fontsource/saira-semi-condensed/latin-600.css';
import '@fontsource/saira-semi-condensed/latin-700.css';
import './style.css';
import { Game } from './app/game';
import { byId } from './ui/dom';

declare global {
  interface Window {
    /** Zugriff für die automatischen Browsertests. */
    game?: Game;
  }
}

try {
  window.game = new Game();
  window.game.run();
} catch (error) {
  // Meistens fehlt WebGL. Ohne Meldung bliebe der Knopf ewig auf „Lädt …“.
  byId('go').textContent = '3D-Grafik nicht verfügbar';
  throw error;
}
