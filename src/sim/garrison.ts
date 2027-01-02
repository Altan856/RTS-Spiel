/** Einsteigen und Besetzen: gilt für den Befehl von Mensch und KI und für neue Truppen mit Sammelpunkt in einem Gebäude. */
import { GARRISON } from '../data/rules';
import { UNITS } from '../data/units';
import { cellAt, cellX, cellZ } from '../map/terrain';
import { boardPlanes, hubOf, isHauler, isHub } from './airlift';
import { canBoard, capacityOf, findShelter, freeRoom, isHouse, orderEnter, ownerOf, placesOf, whoFits } from './houses';
import { fetchTroops, isLandingCraft } from './landing';
import { orderMove, orderStop } from './orders';
import { freeCellNear } from './pathing';
import type { Building, Entity, Team, Unit, World } from './types';
import { allied } from './world';

/** Schickt Einheiten hinein. Liefert den Grund, wenn es nicht geht, sonst einen leeren Text. */
export function garrison(w: World, team: Team, units: Unit[], house: number): string {
  const shelter = findShelter(w, house);
  // Am Transportflugplatz verteilen sie sich auf alle Flugzeuge
  const hub = shelter && (isHub(shelter) ? (shelter as Building) : shelter.kind === 'unit' && isHauler(shelter) ? hubOf(w, shelter.team) : undefined);
  if (shelter && hub) {
    if (shelter.team !== team) return 'Das gehört dem Gegner';
    if (!hub.done) return 'Der Bau ist noch nicht fertig';
    return boardPlanes(w, hub, units, shelter.kind === 'unit' ? shelter : undefined);
  }
  const soldiers = shelter ? units.filter((u) => canBoard(u, shelter)) : [];
  if (!shelter || !capacityOf(shelter) || !soldiers.length) return 'Nur Soldaten können hier einsteigen';
  const civil = shelter.kind === 'building' && isHouse(shelter);
  if (!civil && shelter.team !== team) return 'Das gehört dem Gegner';
  if (shelter.kind === 'building' && !shelter.done) return 'Der Bau ist noch nicht fertig';
  const owner = civil ? ownerOf(shelter) : null;
  if (owner !== null && owner !== team && allied(w, owner, team)) return 'Das Haus hält schon dein Verbündeter';
  const storming = civil && owner !== team;
  // Zum Stürmen kommen mehr mit, als hineinpassen. Wer übrig bleibt, sichert draußen
  const room = storming ? capacityOf(shelter) + Math.ceil(shelter.occupants.length * GARRISON.storm.extra) : freeRoom(shelter);
  if (room <= 0) return 'Hier ist kein Platz mehr';
  const boarding = whoFits(soldiers, shelter, room);
  if (!boarding.length) return 'Hier ist kein Platz mehr';
  // Das Landungsboot sucht sich einen Strand und kommt ihnen entgegen
  if (shelter.kind === 'unit' && isLandingCraft(shelter) && !fetchTroops(w, shelter, boarding)) return 'Dorthin kommt das Boot nicht';
  orderEnter(boarding, shelter);
  // Der Hubschrauber kommt herunter. Über Dächern und Fels sucht er sich erst eine freie Stelle
  if (shelter.kind === 'unit' && shelter.def.armor === 'air') {
    const cell = freeCellNear(w, cellAt(shelter.x, shelter.z));
    if (cell === cellAt(shelter.x, shelter.z)) orderStop([shelter]);
    else orderMove(w, [shelter], 'move', cellX(cell), cellZ(cell));
  }
  return '';
}

/** Kann etwas, das dieses Gebäude herstellt, dort hineingehen? */
export const takesFrom = (maker: Building, shelter: Entity): boolean =>
  shelter !== maker && !shelter.dead && capacityOf(shelter) > 0
  && (shelter.kind === 'building' && isHouse(shelter) ? ownerOf(shelter) === null || shelter.team === maker.team : shelter.team === maker.team && (shelter.kind === 'unit' || shelter.done))
  && Object.entries(UNITS).some(([type, def]) => def.builtAt === maker.type && (def.armor === 'infantry' || def.armor === 'vehicle') && placesOf(shelter, type as Unit['type']) <= capacityOf(shelter));

/** Neue Truppen gehen in das Gebäude, auf dem der Sammelpunkt liegt. Wer keinen Platz findet, wartet davor. */
export function enterRally(w: World, b: Building, units: Unit[]): void {
  if (b.rallyInto === null) return;
  const shelter = findShelter(w, b.rallyInto);
  if (!shelter || !takesFrom(b, shelter)) {
    // Ein besetztes Haus kann wieder frei werden, ein zerstörtes nicht
    if (!shelter) b.rallyInto = null;
    return;
  }
  // Plätze derer, die schon unterwegs sind, zählen mit
  const coming = isHub(shelter) ? 0 : w.units.reduce((n, u) => (!u.dead && u.order === 'enter' && u.houseId === shelter.id ? n + placesOf(shelter, u.type) : n), 0);
  const going = isHub(shelter) ? units : whoFits(units.filter((u) => canBoard(u, shelter)), shelter, freeRoom(shelter) - coming);
  if (going.length) garrison(w, b.team, going, shelter.id);
}
