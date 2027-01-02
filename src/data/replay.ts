/**
 * Schlacht im Zeitraffer nach der Partie. Alle `every` Sekunden ein Bild, höchstens `frames`, danach wird jedes zweite verworfen und seltener aufgenommen.
 * `seconds`: So lange dauert das Abspielen, kurze Partien höchstens mit `fastest`-facher Geschwindigkeit verkürzt. `shown`: So viele Spielsekunden bleibt ein Abschuss sichtbar.
 * `clash`: Verluste innerhalb dieser Zeit und Entfernung gehören zum selben Gefecht, die `top` größten stehen zur Auswahl, ab `least` Verlusten. `lead`: so viel früher beginnt die Wiedergabe.
 */
export const REPLAY = { every: 1.5, frames: 1200, seconds: 50, slowest: 6, shown: 12, clash: { seconds: 40, reach: 55, top: 4, least: 4, lead: 12 } } as const;
