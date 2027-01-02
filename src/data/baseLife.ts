/** Leben in der Basis, nur fürs Auge: Wachen, Frühsport, Schweißer und Tankwagen. Abstände in Spieleinheiten ab der Gebäudemitte. */
export const BASE_LIFE = {
  /** Nur bei dieser Kamerahöhe oder näher, und bei Alarm verschwinden alle im Haus. */
  closer: 64,
  guard: { at: ['hq', 'kaserne'] as readonly string[], from: 1.6, to: 4.8, before: 1.5, pace: 1.25, rest: 2.8 },
  /** Frühsport vor der Kaserne: Reihen und Spalten, Abstand, Dauer von Hampelmann und Liegestütz. */
  drill: { rows: 2, columns: 3, gap: 1.7, aside: 3.6, jacks: 7, pushups: 6, beat: 1.15, most: 2 },
  welder: { at: 'fabrik', reach: 17, below: 0.95, most: 3 },
  /** Tankwagen am Flughafen: Parkplatz, Tempo, Dauer je Flugzeug. */
  tanker: { home: [10.6, 1.6], pace: 4.2, turn: 2.4, fuel: 5, aside: 3 },
} as const;
