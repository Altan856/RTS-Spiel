import './core/exactNow';
import '@fontsource/saira-semi-condensed/latin-400.css';
import '@fontsource/saira-semi-condensed/latin-500.css';
import '@fontsource/saira-semi-condensed/latin-600.css';
import '@fontsource/saira-semi-condensed/latin-700.css';
import './style.css';
import './setup.css';
import './themes.css';
import { Game } from './app/game';
import { loadModels } from './render/models/assets';
import { Intro } from './ui/intro';

declare global {
  interface Window {
    /** Zugriff für die automatischen Browsertests. */
    game?: Game;
  }
}

const intro = new Intro();

try {
  window.game = new Game(await loadModels((share) => intro.progress(share)));
  window.game.run();
  await intro.finish();
} catch (error) {
  // Kein WebGL oder Modelle nicht geladen. Ohne Meldung bliebe die Anzeige ewig auf „Lädt …“.
  intro.fail();
  throw error;
}
