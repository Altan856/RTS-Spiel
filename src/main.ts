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

function showProgress(share: number): void {
  const bar = byId('load');
  bar.style.setProperty('--anteil', `${share * 100}%`);
  bar.querySelector('span')!.textContent = `Lädt … ${Math.round(share * 100)} %`;
}

try {
  window.game = new Game(await loadModels(showProgress));
  window.game.run();
} catch (error) {
  // Kein WebGL oder Modelle nicht geladen. Ohne Meldung bliebe die Anzeige ewig auf „Lädt …“.
  byId('load').querySelector('span')!.textContent = 'Laden fehlgeschlagen';
  throw error;
}
