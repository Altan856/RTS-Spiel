/**
 * Ausrüstungskammer: Dinge, die nur das Aussehen ändern. Nichts davon wirkt auf Werte, Tempo, Sicht oder Kosten.
 * Alles ist mit Orden zu haben, die es fürs Spielen gibt. Ein Kauf mit Geld wäre nur eine Abkürzung und kommt erst mit den App-Stores.
 */
export type ShopSlot = 'lack' | 'spur' | 'schirm';

export interface ShopItem {
  slot: ShopSlot;
  name: string;
  text: string;
  /** Preis in Orden, 0 = von Anfang an da. */
  price: number;
  /** Farben für das Bild in der Kammer. */
  look: readonly [string, string];
}

export const SHOP_SLOTS: Record<ShopSlot, string> = { lack: 'Lackierung', spur: 'Raketenspur', schirm: 'Fallschirm' };

/** Reihenfolge der Lackierungen gehört zum Shader in `surface.ts` (`finish`). */
export const FINISHES = ['lack-glatt', 'lack-streifen', 'lack-karo', 'lack-digital', 'lack-gold', 'lack-eis'] as const;

export const SHOP: Record<string, ShopItem> = {
  'lack-glatt': { slot: 'lack', name: 'Einfarbig', text: 'Die Teamfarbe, wie sie ist.', price: 0, look: ['#1f6fd0', '#1f6fd0'] },
  'lack-streifen': { slot: 'lack', name: 'Rennstreifen', text: 'Helle Streifen über der Teamfarbe.', price: 60, look: ['#1f6fd0', '#e8edf2'] },
  'lack-karo': { slot: 'lack', name: 'Karo', text: 'Schachmuster wie auf alten Jägern.', price: 90, look: ['#1f6fd0', '#101820'] },
  'lack-digital': { slot: 'lack', name: 'Digital', text: 'Tarnmuster aus kleinen Kacheln.', price: 120, look: ['#1f6fd0', '#123a63'] },
  'lack-gold': { slot: 'lack', name: 'Gold', text: 'Goldene Kanten für alte Hasen.', price: 260, look: ['#1f6fd0', '#e2b33c'] },
  'lack-eis': { slot: 'lack', name: 'Eis', text: 'Raureif auf der Teamfarbe.', price: 160, look: ['#1f6fd0', '#d7f1ff'] },
  'spur-weiss': { slot: 'spur', name: 'Weiß', text: 'Normaler Raketenrauch.', price: 0, look: ['#f0ece2', '#b9b4a8'] },
  'spur-rot': { slot: 'spur', name: 'Rot', text: 'Roter Rauch hinter jeder eigenen Rakete.', price: 70, look: ['#e0523f', '#7a1f16'] },
  'spur-blau': { slot: 'spur', name: 'Blau', text: 'Kalter blauer Rauch.', price: 70, look: ['#5fb4ff', '#1d4f86'] },
  'spur-gold': { slot: 'spur', name: 'Gold', text: 'Goldener Schweif.', price: 180, look: ['#ffd36a', '#a8741c'] },
  'spur-nacht': { slot: 'spur', name: 'Schwarz', text: 'Pechschwarzer Rauch.', price: 120, look: ['#3a3734', '#0c0b0a'] },
  'schirm-team': { slot: 'schirm', name: 'Teamfarbe', text: 'Der übliche Schirm.', price: 0, look: ['#1f6fd0', '#e8edf2'] },
  'schirm-sonne': { slot: 'schirm', name: 'Sonne', text: 'Leuchtend gelb, nicht zu übersehen.', price: 60, look: ['#ffc531', '#fff1b8'] },
  'schirm-rosa': { slot: 'schirm', name: 'Rosa', text: 'Weil es geht.', price: 60, look: ['#ff6fae', '#ffd9ea'] },
  'schirm-nacht': { slot: 'schirm', name: 'Nacht', text: 'Schwarz mit Stil.', price: 90, look: ['#1a1d22', '#565d68'] },
};
export type ShopId = keyof typeof SHOP;

/** Orden: fürs Beenden einer Partie, dazu für den Sieg, für eine Mission und je Minute, höchstens so viele Minuten zählen. */
export const MEDALS = { played: 8, won: 25, mission: 20, perMinute: 1, mostMinutes: 30, /** Kürzere Partien zählen nicht. */ leastMinutes: 2 };
