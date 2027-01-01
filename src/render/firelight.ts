/** Explosionen, Mündungsfeuer und Brände als Licht auf Boden, Fahrzeugen und Häusern. */
import { FIRELIGHT } from '../data/light';
import { fireAt } from './fog';

interface Light { x: number; z: number; radius: number; strength: number; life: number; age: number }

/** Mehr merkt sich niemand, gezeigt werden ohnehin nur die stärksten. */
const MOST = 80;

export class Firelight {
  private readonly list: Light[] = [];

  /** `radius`: Reichweite in Spieleinheiten, `life`: Sekunden bis verglüht. */
  add(x: number, z: number, radius: number, life: number, strength = 1): void {
    if (this.list.length < MOST) this.list.push({ x, z, radius, strength, life, age: 0 });
  }

  clear(): void {
    this.list.length = 0;
    fireAt.value[0]!.w = 0;
  }

  /** Wählt die Lichter, die im Bild am meisten ausmachen. */
  update(dt: number, look: { x: number; z: number }): void {
    const shown: { l: Light; now: number; weight: number }[] = [];
    let n = 0;
    for (const l of this.list) {
      l.age += dt;
      if (l.age >= l.life) continue;
      this.list[n++] = l;
      const now = l.strength * (1 - l.age / l.life) ** 1.4;
      shown.push({ l, now, weight: (now * l.radius * l.radius) / (1 + ((l.x - look.x) ** 2 + (l.z - look.z) ** 2) / 1800) });
    }
    this.list.length = n;
    shown.sort((a, b) => b.weight - a.weight);
    for (let i = 0; i < FIRELIGHT.most; i++) {
      const s = shown[i];
      if (s) fireAt.value[i]!.set(s.l.x, s.l.z, s.l.radius, s.now * FIRELIGHT.strength * (1 - Math.random() * FIRELIGHT.flicker));
      else fireAt.value[i]!.w = 0;
    }
  }
}
