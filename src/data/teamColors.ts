/** Wählbare Farben der Spieler. `paint` ist der Lack am Modell, `ui` die hellere Farbe für Karte und Anzeigen. */
export const TEAM_COLORS = {
  blau: { name: 'Blau', paint: '#1f6fd0', ui: '#4fc1ff' },
  rot: { name: 'Rot', paint: '#b8261a', ui: '#ff6b57' },
  gruen: { name: 'Grün', paint: '#2f9a3c', ui: '#6fe07a' },
  gelb: { name: 'Gelb', paint: '#d8a81a', ui: '#ffd84d' },
  orange: { name: 'Orange', paint: '#d9641a', ui: '#ff9d4a' },
  lila: { name: 'Lila', paint: '#7a3bb8', ui: '#c08bff' },
  tuerkis: { name: 'Türkis', paint: '#169a9a', ui: '#4fe3dc' },
  weiss: { name: 'Weiß', paint: '#d6d6d0', ui: '#f2f2ec' },
} as const;

export type TeamColor = keyof typeof TEAM_COLORS;
export const TEAM_COLOR_TYPES = Object.keys(TEAM_COLORS) as TeamColor[];
