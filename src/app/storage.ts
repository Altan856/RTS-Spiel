/** Speichern auf dem Gerät. Im privaten Modus kann das fehlschlagen, das Spiel läuft trotzdem weiter. */
import { mapType, useMap } from '../map/terrain';
import { loadWorld, saveWorld } from '../sim/save';
import type { World } from '../sim/types';

const SAVE_KEY = 'rts-save';

export function loadText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveText(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Kein Speicherplatz oder gesperrt.
  }
}

export function storeGame(w: World): void {
  // Eine Sandbox überschreibt nie die angefangene echte Partie
  if (w.creative) return;
  saveText(SAVE_KEY, JSON.stringify(saveWorld(w)));
}

/** Gespeicherte Partie, oder null, wenn keine da ist oder sie beschädigt ist. */
export function restoreGame(): World | null {
  const text = loadText(SAVE_KEY);
  if (!text) return null;
  // Das Laden wechselt die Karte. Bis die Partie wirklich beginnt, gilt weiter die alte.
  const before = mapType;
  try {
    return loadWorld(JSON.parse(text));
  } catch {
    return null;
  } finally {
    useMap(before);
  }
}

export function deleteSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nichts gespeichert.
  }
}
