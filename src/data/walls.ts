/** Mauern: gezogen von Feld zu Feld. Kosten, Leben und Bauzeit je Stück stehen bei den Gebäuden unter `mauer`. */
export const WALLS = {
  /** Längste Mauer in einem Zug, in Stücken. */
  longest: 45,
  /** Abstand der Kamera beim Zeichnen: weit genug weg, um die ganze Basis zu sehen. */
  view: 96,
  /** Beginnt oder endet der Zug so nah an einer eigenen Mauer, schließt er dort an. In Einheiten. */
  snap: 3.2,
  /** Soldaten so nah hinter einer Mauer bekommen nur diesen Anteil des Schadens, wenn der Schuss von der anderen Seite kommt. */
  cover: { reach: 3.1, share: 0.4 },
  /** Abstand der Schützen von der Mitte der Mauer und zur Seite. */
  stand: 1.55,
  side: 0.52,
} as const;
