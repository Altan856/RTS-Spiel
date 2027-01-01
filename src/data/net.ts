/** Mehrspieler: So lang ist ein Zug in Simulationsschritten, so viele Züge im Voraus werden Befehle verschickt, und so oft wird verglichen, ob beide dasselbe sehen. */
export const NET = {
  turn: 3,
  ahead: 3,
  /** Alle so viele Züge geht eine Prüfsumme mit. */
  checkEvery: 20,
  /** So viele Sekunden ohne den anderen, bis der Hinweis erscheint, und bis er als weg gilt. */
  waitNote: 1.2,
  giveUp: 45,
  /** Adresse des Vermittlers auf derselben Seite. In der App steht hier die volle Adresse, siehe `serverUrl`. */
  path: '/netz/',
  codeLetters: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  codeLength: 5,
  /** Größte Nachricht in Zeichen. Ein ganzer Spielstand zum Angleichen passt hinein. */
  largest: 900_000,
};
