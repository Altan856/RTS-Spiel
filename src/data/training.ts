/** Einführung: kurze Übung, in der jeder Schritt sagt, was zu tun ist, und den passenden Knopf zeigt. */
import type { Session } from '../app/session';
import { hasBuilding } from '../sim/world';

export interface TrainingStep {
  title: string;
  mouse: string;
  touch: string;
  /** Hervorzuhebender Knopf, je nachdem wie weit man ist. Leer: nichts. */
  point?: (s: Session) => string;
  /** Pfeil auf der Karte. */
  place?: 'kupfer' | 'gegner';
  done: (s: Session, moved: number, zoomed: number) => boolean;
}

const mine = (s: Session): Session['world']['units'] => s.world.units.filter((u) => u.team === 0);
/** Erst den Reiter zeigen, dann die Karte, beim Platzieren den Bestätigungsknopf. */
const card = (type: string, tab: string) => (s: Session): string => (s.world.buildings.some((b) => b.team === 0 && b.type === type) ? '' : s.ghost ? '#pOk' : document.querySelector(`[data-card="${type}"]`) ? `[data-card="${type}"]` : `#tabs [data-t="${tab}"]`);

export const TRAINING = {
  map: 'duenen', country: 'usa', general: 'panzer', money: 14000,
  /** Kleiner Vorposten des Gegners, von der eigenen Basis aus in Zellen. */
  outpost: { away: 30, guards: 3, health: 0.45 },
  /** So viele Sekunden gleitet die Kamera zum gezeigten Ort. */
  glide: 1.4,
  name: 'Einführung',
  praise: 'Geschafft! Du kennst jetzt alles, was du brauchst. Viel Spaß im Gefecht.',
} as const;

export const TRAINING_STEPS: TrainingStep[] = [
  {
    title: 'Umsehen', mouse: 'Bewege die Karte mit den Pfeiltasten oder dem Mauszeiger am Rand. Mit dem Mausrad zoomst du.', touch: 'Wische über die Karte, um sie zu bewegen. Mit zwei Fingern zoomst du.',
    done: (_, moved, zoomed) => moved > 12 && zoomed > 3,
  },
  {
    title: 'Strom', mouse: 'Dein Bulldozer baut alles. Klicke auf den leuchtenden Knopf und dann auf freien Boden neben deinem Hauptquartier.', touch: 'Dein Bulldozer baut alles. Tippe auf den leuchtenden Knopf, dann auf freien Boden neben deinem Hauptquartier und auf „Hier bauen“.',
    point: card('kraftwerk', 'b'), done: (s) => hasBuilding(s.world, 0, 'kraftwerk'),
  },
  {
    title: 'Geld', mouse: 'Baue ein Depot nah an den Vorräten, dort wo der Pfeil steht. Sein Sammler bringt dir von selbst Geld.', touch: 'Baue ein Depot nah an den Vorräten, dort wo der Pfeil steht. Sein Sammler bringt dir von selbst Geld.',
    point: card('raffinerie', 'b'), place: 'kupfer', done: (s) => hasBuilding(s.world, 0, 'raffinerie'),
  },
  {
    title: 'Soldaten', mouse: 'Jetzt eine Kaserne. Der Bulldozer arbeitet deine Aufträge der Reihe nach ab.', touch: 'Jetzt eine Kaserne. Der Bulldozer arbeitet deine Aufträge der Reihe nach ab.',
    point: card('kaserne', 'b'), done: (s) => hasBuilding(s.world, 0, 'kaserne'),
  },
  {
    title: 'Trupp', mouse: 'Bestelle einen Sturmtrupp: ein Commander, Schützen, Raketentrupps und ein Sanitäter, die zusammenbleiben.', touch: 'Bestelle einen Sturmtrupp: ein Commander, Schützen, Raketentrupps und ein Sanitäter, die zusammenbleiben.',
    point: (s) => (s.world.buildings.some((b) => b.team === 0 && b.queue.length) ? '' : card('sturm', 'u')(s)), done: (s) => mine(s).filter((u) => u.squad).length >= 8,
  },
  {
    title: 'Auswählen', mouse: 'Unten links wählst du alle Truppen auf einmal. Oder ziehe mit der linken Maustaste einen Rahmen.', touch: 'Unten links wählst du alle Truppen auf einmal. Oder halte den Finger gedrückt und ziehe einen Rahmen.',
    point: () => '#squads [data-k="alle"]', done: (s) => s.selectedUnits().filter((u) => u.def.weapon).length >= 8,
  },
  {
    title: 'Formation', mouse: 'Drücke auf Formation und wähle die Linie: Panzer fahren vorn, Soldaten dahinter. Kolonne ist gut für Straßen, Karree schützt nach allen Seiten.', touch: 'Drücke auf Formation und wähle die Linie: Panzer fahren vorn, Soldaten dahinter. Kolonne ist gut für Straßen, Karree schützt nach allen Seiten.',
    point: () => ((document.getElementById('shapes') as HTMLElement).hidden ? '#cForm' : '#shapes [data-f="linie"]'), done: (s) => s.selectedUnits().length > 1 && s.selectedUnits().filter((u) => u.def.weapon).every((u) => u.formation),
  },
  {
    title: 'Angriff', mouse: 'Der Pfeil zeigt den Vorposten des Gegners. Klicke ihn mit der rechten Maustaste an und zerstöre ihn.', touch: 'Der Pfeil zeigt den Vorposten des Gegners. Tippe ihn an und zerstöre ihn.',
    place: 'gegner', done: (s) => s.world.result === 1,
  },
];
