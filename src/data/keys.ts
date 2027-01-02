/** Tastenbelegung. Gespeichert wird die Lage der Taste (`code`), nicht der Buchstabe, damit sie auf jeder Tastatur gleich liegt. */
/**
 * Die linke Hand wählt und befiehlt, wie man es von klassischen Strategiespielen kennt:
 * oben Q bis Z die Auswahl, darunter A, S, D, F, G die Befehle. Die Reiter liegen nebeneinander ab U, die Karten in der untersten Reihe.
 */
export const KEY_ACTIONS = {
  army: { label: 'Alle Bodentruppen wählen', group: 'Auswahl', code: 'KeyQ' },
  airforce: { label: 'Alle Flugzeuge wählen', group: 'Auswahl', code: 'KeyW' },
  same: { label: 'Alle der gleichen Art wählen (zweimal: ganze Karte)', group: 'Auswahl', code: 'KeyE' },
  soldiers: { label: 'Alle Soldaten wählen', group: 'Auswahl', code: 'KeyR' },
  tanks: { label: 'Alle Panzer wählen', group: 'Auswahl', code: 'KeyT' },
  navy: { label: 'Alle Schiffe wählen', group: 'Auswahl', code: 'KeyY' },
  carriers: { label: 'Alle Flugzeugträger wählen', group: 'Auswahl', code: 'IntlBackslash' },
  boats: { label: 'Alle Landungsboote wählen', group: 'Auswahl', code: 'Equal' },
  box: { label: 'Auswahlrahmen', group: 'Auswahl', code: 'Quote' },
  focus: { label: 'Kamera zur Auswahl', group: 'Auswahl', code: 'Enter' },
  attackMove: { label: 'Angriffsmarsch', group: 'Truppen', code: 'KeyA' },
  stop: { label: 'Stopp', group: 'Truppen', code: 'KeyS' },
  stance: { label: 'Haltung wechseln', group: 'Truppen', code: 'KeyD' },
  formation: { label: 'Formation ein oder aus', group: 'Truppen', code: 'KeyF' },
  guard: { label: 'Bereich sichern', group: 'Truppen', code: 'KeyG' },
  special: { label: 'Soldaten eingraben, Panzer einnebeln', group: 'Truppen', code: 'Digit0' },
  sail: { label: 'Träger: Schiff fahren', group: 'Truppen', code: 'Semicolon' },
  deck: { label: 'Träger: zwischen Schiff und Jets wechseln', group: 'Truppen', code: 'Minus' },
  builder: { label: 'Nächster Bulldozer', group: 'Bauen', code: 'Tab' },
  turn: { label: 'Gebäude drehen (beim Platzieren)', group: 'Bauen', code: 'KeyK' },
  repair: { label: 'Reparieren', group: 'Bauen', code: 'KeyL' },
  sell: { label: 'Verkaufen oder Bau abbrechen', group: 'Bauen', code: 'Delete' },
  tabBuildings: { label: 'Leiste: Gebäude', group: 'Leiste', code: 'KeyU' },
  tabDefence: { label: 'Leiste: Abwehr', group: 'Leiste', code: 'KeyI' },
  tabSoldiers: { label: 'Leiste: Soldaten', group: 'Leiste', code: 'KeyO' },
  tabUnits: { label: 'Leiste: Fahrzeuge', group: 'Leiste', code: 'KeyP' },
  tabAir: { label: 'Leiste: Luft', group: 'Leiste', code: 'BracketLeft' },
  tabSea: { label: 'Leiste: See', group: 'Leiste', code: 'BracketRight' },
  tabPowers: { label: 'Leiste: General (zweimal: Rangtafel)', group: 'Leiste', code: 'Backslash' },
  card1: { label: 'Karte 1', group: 'Leiste', code: 'KeyZ' },
  card2: { label: 'Karte 2', group: 'Leiste', code: 'KeyX' },
  card3: { label: 'Karte 3', group: 'Leiste', code: 'KeyC' },
  card4: { label: 'Karte 4', group: 'Leiste', code: 'KeyV' },
  card5: { label: 'Karte 5', group: 'Leiste', code: 'KeyB' },
  card6: { label: 'Karte 6', group: 'Leiste', code: 'KeyN' },
  card7: { label: 'Karte 7', group: 'Leiste', code: 'KeyM' },
  card8: { label: 'Karte 8', group: 'Leiste', code: 'Comma' },
  card9: { label: 'Karte 9', group: 'Leiste', code: 'Period' },
  card10: { label: 'Karte 10', group: 'Leiste', code: 'Slash' },
  base: { label: 'Zur Basis', group: 'Ansicht', code: 'KeyH' },
  alarm: { label: 'Zum letzten Alarm', group: 'Ansicht', code: 'Space' },
  perf: { label: 'Bildrate anzeigen', group: 'Ansicht', code: 'KeyJ' },
  pause: { label: 'Pause (auch Escape)', group: 'Ansicht', code: 'Backquote' },
} as const;

export type KeyAction = keyof typeof KEY_ACTIONS;
export const KEY_ACTION_NAMES = Object.keys(KEY_ACTIONS) as KeyAction[];
/** Karten in der Leiste, der Reihe nach. */
export const CARD_KEYS = KEY_ACTION_NAMES.filter((a) => a.startsWith('card'));

/** Fest vergeben: abbrechen, Karte verschieben und Gruppen. */
export const RESERVED_CODES: ReadonlySet<string> = new Set([
  'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
  'MetaLeft', 'MetaRight', 'F5', 'F11', 'F12', ...Array.from({ length: 9 }, (_, i) => `Digit${i + 1}`),
]);
