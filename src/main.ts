import './core/exactNow';
import '@fontsource/saira-semi-condensed/latin-400.css';
import '@fontsource/saira-semi-condensed/latin-500.css';
import '@fontsource/saira-semi-condensed/latin-600.css';
import '@fontsource/saira-semi-condensed/latin-700.css';
import './style.css';
import './setup.css';
import './themes.css';
import { Game } from './app/game';
import { onShakyNetwork } from './core/fetching';
import { loadModels } from './render/models/assets';
import { Intro } from './ui/intro';

declare global {
  interface Window {
    /** Zugriff für die automatischen Browsertests. */
    game?: Game;
  }
}

// Das Programm selbst ist da: Der Zähler für Neustarts bei schlechtem Netz beginnt von vorn
try {
  sessionStorage.removeItem('rts-neustart');
} catch {
  // Im privaten Modus gesperrt
}

const intro = new Intro();

onShakyNetwork((shaky) => intro.shaky(shaky));
for (;;) {
  try {
    window.game = new Game(await loadModels((share) => intro.progress(share)));
    window.game.run();
    await intro.finish();
    break;
  } catch (error) {
    // Kein Netz, kein WebGL oder kein Speicher. Ohne Meldung bliebe die Anzeige ewig auf „Lädt …“
    console.error(error);
    await intro.fail(error);
  }
}
