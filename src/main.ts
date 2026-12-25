import '@fontsource/saira-semi-condensed/latin-400.css';
import '@fontsource/saira-semi-condensed/latin-500.css';
import '@fontsource/saira-semi-condensed/latin-600.css';
import '@fontsource/saira-semi-condensed/latin-700.css';
import './style.css';
import { Game } from './app/game';
import { loadModels } from './render/models/assets';
import { byId } from './ui/dom';

declare global {
  interface Window {
    /** Zugriff für die automatischen Browsertests. */
    game?: Game;
  }
}

try {
  window.game = new Game(await loadModels((share) => (byId('go').textContent = `Lädt … ${Math.round(share * 100)} %`)));
  window.game.run();
} catch (error) {
  // Kein WebGL oder Modelle nicht geladen. Ohne Meldung bliebe der Knopf ewig auf „Lädt …“.
  byId('go').textContent = 'Laden fehlgeschlagen';
  throw error;
}
