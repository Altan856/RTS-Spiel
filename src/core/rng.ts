/**
 * Zufallszahlen mit Startwert. Die Simulation benutzt nur diese Klasse, nie Math.random():
 * Gleicher Startwert und gleiche Befehle ergeben immer dieselbe Partie.
 */
export class Rng {
  constructor(public state: number) {}

  /** Zahl von 0 (einschließlich) bis 1 (ausschließlich). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Zahl von -0,5 bis 0,5. */
  centered(): number {
    return this.next() - 0.5;
  }
}

/** Zufallsfolge des Prototyps für die Karte. Muss so bleiben, sonst sieht die Karte anders aus. */
export class MapRng {
  constructor(public state: number) {}

  next(): number {
    this.state = (this.state * 16807) % 2147483647;
    return this.state / 2147483647;
  }
}
