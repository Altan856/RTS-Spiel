/** Laden der Spieldateien: so viele zugleich, so viele Klänge nebenher, nach so vielen Millisekunden ohne neue Daten gilt eine Datei als hängen geblieben, und so lange wird vor jedem weiteren Versuch gewartet. */
export const LOADING = { atOnce: 8, aside: 2, stall: 15_000, waits: [500, 1000, 2000, 4000, 8000, 12_000, 20_000] } as const;
