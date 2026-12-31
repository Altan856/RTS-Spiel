/** Hilfen nur zum Testen. Vor der Veröffentlichung hier auf `false` stellen: Dann verschwinden die Knöpfe, und der Befehl wird abgelehnt. */
export const TEST_TOOLS = { layouts: true, sandbox: true };

/** Sandbox: so viel Geld liegt immer in der Kasse, so viele Generalspunkte gibt es. */
export const SANDBOX = { money: 999999, points: 99 } as const;

/** Gespeicherte Basis: So viel schneller baut ein Bulldozer daran, und so viele Zellen weit weicht ein Gebäude aus, wenn sein Platz belegt ist. */
export const LAYOUT = { pace: 3, search: 14 } as const;
