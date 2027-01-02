/**
 * Mehrspieler: Der Server gibt den Takt vor. Ein Zug ist so viele Simulationsschritte lang, zu jedem Zug verteilt er die Befehle beider Spieler.
 * Kein Gerät wartet auf das andere, nur auf den Server.
 */
export const NET = {
  turn: 3,
  /** So viele Züge liegen beim Spieler bereit, damit eine schwankende Leitung nicht ruckelt. Bei schlechtem Netz wächst der Vorrat von selbst. */
  buffer: 2, mostBuffer: 8,
  /** Ab diesem Rückstand in Zügen wird im Schnelldurchlauf aufgeholt, und so viele Millisekunden je Bild darf das rechnen. */
  rush: 25, rushMs: 22,
  /** Alle so viele Züge geht eine Prüfsumme mit. */
  checkEvery: 20,
  /** Alle so viele Sekunden legt ein Gerät ein Abbild der Partie beim Server ab. Wer zurückkommt, rechnet ab dort. */
  photoEvery: 80,
  /** So viele Sekunden ohne Nachricht vom Server, bis der Hinweis erscheint. */
  waitNote: 1.6,
  /** So lange wartet der Server höchstens auf ein langsames Gerät, bevor die Partie beginnt. */
  startWait: 45,
  /** Nach so vielen Sekunden Abwesenheit spielt der Computer weiter, bis der Mitspieler zurück ist. */
  standIn: 40,
  /** Ohne Lebenszeichen gilt ein Gerät nach so vielen Sekunden als weg, und so oft schickt es eines. */
  silent: 12, pulse: 3,
  /** So viele Minuten bleibt eine Partie liegen, wenn niemand mehr da ist, und ein leerer Warteraum. */
  keepMatch: 45, keepRoom: 2,
  /** Adresse des Vermittlers auf derselben Seite. In der App steht hier die volle Adresse, siehe `serverUrl`. */
  path: '/netz/',
  codeLetters: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  codeLength: 5,
  /** Größte Nachricht in Zeichen oder Bytes. Ein ganzes Abbild der Partie passt hinein. */
  largest: 950_000,
};
