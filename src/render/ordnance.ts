/** Bilder der Jet-Bestückung für die Karten: Raketen, Bomben, Lenkbomben und Torpedos, aus einfachen Körpern gebaut und beleuchtet. */
import * as THREE from 'three';
import type { LoadType } from '../data/loadouts';

const paint = (color: string, roughness = 0.45, metalness = 0.15): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const WHITE = paint('#e7e5dc');
const GREY = paint('#8d969a', 0.4, 0.5);
const DARK = paint('#2b3033', 0.5, 0.4);
const OLIVE = paint('#5d6a45');
const YELLOW = paint('#e6b52c');
const RED = paint('#c0392b');
const GLASS = paint('#17455c', 0.08, 0.7);
const BRASS = paint('#c79a4a', 0.3, 0.8);

/** Drehkörper entlang +z, `profile`: Radius und Länge. */
const spun = (profile: [number, number][], material: THREE.Material): THREE.Mesh => new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 36).rotateX(Math.PI / 2), material);
const band = (z: number, r: number, width: number, material: THREE.Material): THREE.Mesh => spun([[r, z - width / 2], [r, z + width / 2]], material);

function fins(group: THREE.Group, z: number, from: number, span: number, chord: number, material: THREE.Material, turn = Math.PI / 4): void {
  const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(chord, 0), new THREE.Vector2(chord * 0.55, span), new THREE.Vector2(0, span)]);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015).rotateY(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(geometry, material);
    fin.position.z = z;
    fin.rotation.z = turn + (i * Math.PI) / 2;
    fin.translateY(from);
    group.add(fin);
  }
}

function rocket(): THREE.Group {
  const g = new THREE.Group();
  g.add(spun([[0, -1.75], [0.12, -1.75], [0.17, -1.6], [0.17, 1.25]], WHITE), spun([[0.17, 1.25], [0.15, 1.5], [0.09, 1.72], [0, 1.82]], GLASS), band(0.95, 0.174, 0.09, YELLOW), band(-0.7, 0.174, 0.09, RED), spun([[0, -1.8], [0.11, -1.8], [0.13, -1.7]], DARK));
  fins(g, -1.6, 0.15, 0.4, 0.55, GREY);
  fins(g, 0.45, 0.15, 0.26, 0.3, GREY);
  return g;
}

function bomb(): THREE.Group {
  const g = new THREE.Group();
  g.add(spun([[0.1, -1.25], [0.2, -0.95], [0.36, -0.35], [0.4, 0.15], [0.35, 0.65], [0.2, 1.02], [0.07, 1.16]], OLIVE), spun([[0.07, 1.16], [0.07, 1.26], [0, 1.28]], BRASS), band(0.62, 0.365, 0.08, YELLOW));
  fins(g, -1.35, 0.08, 0.36, 0.62, OLIVE);
  g.add(spun([[0.42, -1.36], [0.42, -1.12], [0.4, -1.12], [0.4, -1.36], [0.42, -1.36]], OLIVE));
  return g;
}

function guidedBomb(): THREE.Group {
  const g = new THREE.Group();
  g.add(spun([[0.16, -1.5], [0.3, -1.2], [0.36, -0.5], [0.36, 0.7], [0.27, 1.05], [0.2, 1.15]], GREY), spun([[0.2, 1.15], [0.2, 1.42], [0.13, 1.58], [0, 1.63]], GLASS), band(0.72, 0.366, 0.09, YELLOW), band(-0.55, 0.366, 0.09, RED));
  fins(g, 0.95, 0.2, 0.34, 0.34, DARK);
  fins(g, -1.45, 0.2, 0.62, 0.66, DARK);
  return g;
}

/** Schlanke, lange Rakete mit großen Flügeln in der Mitte und dunklem Suchkopf. */
function radarRocket(): THREE.Group {
  const g = new THREE.Group();
  g.add(spun([[0.12, -1.75], [0.17, -1.6], [0.17, 1.1], [0.12, 1.45]], GREY), spun([[0.12, 1.45], [0.06, 1.75], [0, 1.86]], DARK), band(0.75, 0.176, 0.08, YELLOW), band(-0.95, 0.176, 0.08, RED));
  fins(g, 0.05, 0.14, 0.5, 0.6, DARK);
  fins(g, -1.5, 0.14, 0.3, 0.34, DARK);
  return g;
}

function torpedo(): THREE.Group {
  const g = new THREE.Group();
  g.add(spun([[0.1, -1.72], [0.17, -1.55], [0.3, -1.05], [0.32, -0.8], [0.32, 1.25]], GREY), spun([[0.32, 1.25], [0.3, 1.48], [0.2, 1.68], [0, 1.76]], RED), band(1.18, 0.326, 0.07, DARK), band(-0.55, 0.326, 0.05, DARK), band(0.25, 0.326, 0.05, DARK));
  fins(g, -1.6, 0.14, 0.3, 0.42, GREY, 0);
  // Schraube
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8).scale(0.5, 1, 0.14), BRASS);
    blade.rotation.z = (i / 5) * Math.PI * 2;
    blade.position.z = -1.78;
    blade.translateY(0.17);
    blade.rotateY(0.6);
    g.add(blade);
  }
  g.add(spun([[0, -1.9], [0.07, -1.86], [0.08, -1.7]], BRASS));
  return g;
}

/** Anordnung im Bild: wie viele Stück und wie weit auseinander. */
const SCENES: Record<LoadType, { make: () => THREE.Group; count: number; gap: number; sea?: boolean }> = {
  raketen: { make: rocket, count: 3, gap: 0.62 }, radarraketen: { make: radarRocket, count: 2, gap: 0.9 }, bomben: { make: bomb, count: 3, gap: 0.92 }, lenkbomben: { make: guidedBomb, count: 2, gap: 1.05 }, torpedos: { make: torpedo, count: 2, gap: 0.86, sea: true },
};

export const LOAD_SCENES = Object.keys(SCENES) as LoadType[];
export const isSeaLoad = (type: LoadType): boolean => SCENES[type].sea === true;

export function loadModelOf(type: LoadType): THREE.Group {
  const { make, count, gap } = SCENES[type];
  const all = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const one = make();
    one.position.set((i - (count - 1) / 2) * gap, (i % 2) * 0.08, (i - (count - 1) / 2) * -0.42);
    all.add(one);
  }
  return all;
}
