/**
 * Großes Transportflugzeug nach Art echter Militärfrachter: runder Rumpf mit Scheibenkanzel, Schulterflügel mit Klappen und Vorflügeln,
 * Radkästen am Rumpf, hochgezogenes Heck mit Rampe, T-Leitwerk. Je nach Land mit vier Propellerturbinen oder zwei oder vier Strahltriebwerken.
 * Der Boden liegt bei y = 0, vorn ist +z. Lagen von Rampe und Laderaum stehen in `src/data/airlift.ts`.
 */
import { AIRLIFT } from '../../src/data/airlift.ts';
import type { Look } from '../../src/data/construction.ts';
import { DARK, FORWARD, GLASS, STEEL } from './armour.ts';
import type { Part } from './glb.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal } from './surface.ts';
import { vehicleSurface } from './vehicles.ts';

const { PI } = Math;
const SIDES = [-1, 1] as const;
const along = { rot: FORWARD };
const { deck, hinge } = AIRLIFT.plane;
/** Halbe Breite, Unterkante und Oberkante des Rumpfs. */
const [WIDE, LOW, TOP] = [1.5, 0.42, 3.36];

interface Look2 { hull: string; belly: string; dark: string; engine: 'propeller' | 'jet4' | 'jet2'; glassNose?: boolean; patches?: string }
const LOOKS: Record<Look, Look2> = {
  '': { hull: '#7c8784', belly: '#a3aca7', dark: '#5e6966', engine: 'propeller' },
  usa: { hull: '#87909a', belly: '#a9b1b8', dark: '#646d77', engine: 'jet4' },
  china: { hull: '#8b9793', belly: '#b3bbb5', dark: '#687470', engine: 'jet4' },
  grf: { hull: '#8f8468', belly: '#a99f82', dark: '#6b6149', engine: 'propeller', patches: '#7a4e34' },
  tuerkei: { hull: '#6f7c78', belly: '#99a5a0', dark: '#525e5a', engine: 'propeller', patches: '#5a6a5c' },
  russland: { hull: '#93a0a8', belly: '#c3cbce', dark: '#6d7a82', engine: 'jet4', glassNose: true },
  europa: { hull: '#767f82', belly: '#9ca4a5', dark: '#596164', engine: 'propeller' },
  arabien: { hull: '#b9a57f', belly: '#cfc2a4', dark: '#93815f', engine: 'jet4', patches: '#a58c62' },
  indien: { hull: '#7f8b93', belly: '#a7b1b7', dark: '#5f6b73', engine: 'jet4' },
  pakistan: { hull: '#6f7a62', belly: '#9aa38d', dark: '#525c47', engine: 'propeller', patches: '#5a5f42' },
  japan: { hull: '#6d8296', belly: '#96a8b6', dark: '#516577', engine: 'jet2' },
  afrika: { hull: '#7a7a58', belly: '#a3a283', dark: '#5b5b3f', engine: 'propeller', patches: '#8f7c52' },
  suedamerika: { hull: '#5f7360', belly: '#93a18f', dark: '#475947', engine: 'jet2', patches: '#7d7a52' },
};

/** Waagerechter Flügel aus Grundriss (x nach außen, z nach vorn), Höhen je Punkt nach Abstand. */
function wing(m: Mesh, s: number, plan: P2[], y0: number, y1: number, h0: number, h1: number): void {
  const far = Math.max(...plan.map(([x]) => x));
  const ring = (s > 0 ? plan : [...plan].reverse()).map(([x, z]): P2 => [x * s, z]);
  const k = ring.map(([x]) => Math.abs(x) / far);
  const y = k.map((v) => y0 + v * (y1 - y0));
  m.loft(ring, y, ring, y.map((v, i) => v + h0 + (h1 - h0) * k[i]!), { bevel: 0.02 });
}

export function freighter(look: Look = ''): ModelSource {
  const L = LOOKS[look];
  const jet = L.engine !== 'propeller';
  const m = new Mesh();
  body(m, L);
  const engines = wings(m, L);
  tail(m, L, jet);
  const parts: Part[] = [{ name: 'hull', mesh: m }];
  const place: Record<string, P3> = {};
  // Propeller drehen sich, bei Düsen die Schaufelräder
  engines.forEach((at, i) => {
    const r = new Mesh();
    if (jet) fan(r, L.engine === 'jet2' ? 0.6 : 0.46);
    else propeller(r);
    const name = i ? `rotor${i + 1}` : 'rotor';
    parts.push({ name, mesh: r, at });
    place[name] = at;
  });
  const ramp: P3 = [0, deck - 0.05, hinge];
  parts.push({ name: 'klappe', mesh: rampDoor(L), at: ramp }, { name: 'gear', mesh: gear(), at: [0, 0, 0] });
  Object.assign(place, { klappe: ramp, gear: [0, -8, 0] as P3 });
  const wingY = (x: number): number => TOP + 0.02 + 0.3 + x * 0.004;
  return {
    name: look ? `${look}-frachter` : 'frachter', parts,
    surface: vehicleSurface({
      resolution: look ? 1024 : 768, dustHeight: 0.8, dustAmount: 0.25, place, alone: Object.keys(place),
      soot: engines.map(([x, y, z]) => ({ part: 'hull', at: [x, y + (jet ? 0.3 : 0.2), z - (jet ? 2.1 : 2.0)] as P3, radius: 0.75, strength: 0.6 })),
      decals: [
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 5.2, wingY(5.2), 0.05], normal: [0, 1, 0], up: [0, 0, 1], size: [0.55, 0.9], shape: 'streifen', color: 'team' })),
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 0.1, 4.7, -5.35], normal: [s, 0, 0], up: [0, 1, 0], size: [1.1, 0.42], shape: 'streifen', color: 'team' })),
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * WIDE, 2.2, -2.2], normal: [s, 0, 0], up: [0, 1, 0], size: [0.34, 1.5], shape: 'streifen', color: 'team' })),
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * WIDE, 2.35, 2.5], normal: [s, 0, 0], up: [0, 1, 0], size: [0.6, 0.34], shape: 'zahl', text: '07', color: '#e6e3d6' })),
        ...(L.patches ? ([[0.5, TOP, 1.8], [-0.6, TOP, -1.7], [0.4, TOP, -3.9]] as P3[]).map((at): Decal => ({ part: 'hull', at, normal: [0, 1, 0], up: [0, 0, 1], size: [1.5, 1.2], shape: 'raute', color: L.patches! })) : []),
      ],
      seams: [-2.6, -1.7, -0.8, 0.9, 1.8, 2.7, 3.5].map((z) => ({ part: 'hull', normal: [0, 0, 1] as P3, offset: z, min: [-1.6, 0.3, -4] as P3, max: [1.6, 3.5, 4.4] as P3 })),
    }),
  };
}

/** Rumpf, Kanzel, Türen, Radkästen und der offene Laderaum am Heck. */
function body(m: Mesh, L: Look2): void {
  // Vorn stumpf und rund, die Unterseite steigt zur Nase leicht an
  const ring = (z: number, low: number, top: number, wide: number): [number, number, number, number, number] => [0, z, -(low + top) / 2, wide, (top - low) / 2];
  m.use('lack', L.hull).tube([ring(hinge, LOW, TOP, WIDE), ring(-1.5, LOW, TOP, WIDE), ring(2.4, LOW, TOP, WIDE), ring(3.4, 0.46, TOP - 0.02, 1.46), ring(4.2, 0.6, 3.1, 1.3), ring(4.8, 0.86, 2.56, 1.02), ring(5.25, 1.12, 2.1, 0.62), ring(5.5, 1.4, 1.78, 0.2)], 32, { ...along, boxy: 2.35 });
  // Radarnase abgesetzt
  m.use('lack', L.glassNose ? L.hull : '#3d4445').lathe([[0.64, 0], [0.52, 0.16], [0.3, 0.27], [0, 0.32]], 20, { at: [0, 1.6, 5.24], ...along });
  if (L.glassNose) for (let i = 0; i < 5; i++) m.use('glas', GLASS).box(0.3, 0.26, 0.05, { at: [(i - 2) * 0.32, 1.0, 5.02 - Math.abs(i - 2) * 0.12], rot: [0.62, (i - 2) * 0.22, 0], bevel: 0 });
  // Bauch heller, darüber laufen Kratzer und Ölspuren aus der Textur
  m.use('lack', L.belly).tube([[0, hinge, -(LOW + 0.18), 0.9, 0.24], [0, 3.2, -(LOW + 0.2), 0.9, 0.24], [0, 4.2, -(LOW + 0.42), 0.6, 0.2]], 18, along);
  // Kanzel: zwei Reihen einzelner Scheiben mit Rahmen, dazu die unteren Eckfenster
  for (let i = -2; i <= 2; i++) {
    // Punkt und Richtung auf der Rundung des Bugs
    const a = i * 0.43;
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    const spot: P3 = [Math.sign(sin) * Math.abs(sin) ** 0.85 * 1.15, 1.76 + cos ** 0.85 * 1.07, 4.4];
    m.group({ at: spot, rot: [0, Math.atan2(sin * 0.75, 0.69), 0] }, () => {
      const tilt = -Math.asin(cos * 0.72);
      m.use('metall', DARK).box(0.5, 0.56, 0.07, { at: [0, -0.28 * Math.cos(tilt), 0.28 * Math.sin(-tilt)], rot: [tilt, 0, 0], bevel: 0.01 });
      m.use('glas', GLASS, 1, 0.12).box(0.42, 0.47, 0.1, { at: [0, -0.235 * Math.cos(tilt), 0.235 * Math.sin(-tilt)], rot: [tilt, 0, 0], bevel: 0.01 }).set({ glow: 0 });
    });
  }
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.05, 0.36, 0.46, { at: [s * 1.33, 2.28, 3.72], rot: [0, -s * 0.2, s * 0.24], bevel: 0.01 }).box(0.05, 0.22, 0.34, { at: [s * 1.17, 1.62, 4.42], rot: [0, -s * 0.5, 0], bevel: 0.01 });
    // Einstiegstür mit Treppe, Bullaugen, Notausgänge
    m.use('lack', L.dark).box(0.04, 1.3, 0.62, { at: [s * (WIDE - 0.02), 0.95, 3.02], rot: [0, -s * 0.03, 0], bevel: 0.02 });
    m.use('glas', GLASS).cylinder(0.09, 0.09, 0.05, 12, { at: [s * (WIDE - 0.02), 1.95, 3.02], rot: [0, 0, (-s * PI) / 2], bevel: 0 });
    for (const z of [-2.4, -1.5, -0.6, 0.9, 1.7]) m.use('glas', GLASS).cylinder(0.1, 0.1, 0.05, 12, { at: [s * (WIDE - 0.03), 2.24, z], rot: [0, 0, (-s * PI) / 2], bevel: 0 });
    m.use('lack', L.dark).box(0.035, 1.1, 0.72, { at: [s * (WIDE - 0.012), 1.0, -2.45], bevel: 0.02 });
    // Radkästen unten am Rumpf
    m.use('lack', L.hull, 0.96).tube([[s * 1.42, -2.2, -0.86, 0.1, 0.16], [s * 1.5, -1.6, -0.84, 0.38, 0.42], [s * 1.52, 0.9, -0.84, 0.4, 0.44], [s * 1.48, 1.7, -0.86, 0.3, 0.34], [s * 1.4, 2.2, -0.9, 0.08, 0.1]], 18, { ...along, boxy: 2.8 });
    m.use('metall', '#15181a').box(0.05, 0.2, 0.34, { at: [s * 1.9, 0.92, 1.0], bevel: 0 });
    // Antennen, Scheinwerfer, Staurohre
    m.use('metall', STEEL).rod([s * 0.62, 1.5, 5.2], [s * 0.7, 1.5, 5.7], 0.022, 5);
    m.use('licht', '#fff4d6', 1, 1.1).box(0.16, 0.12, 0.06, { at: [s * 1.5, 0.92, 1.96], bevel: 0.01 }).set({ glow: 0 });
  }
  m.use('lack', L.dark).box(0.06, 0.4, 0.55, { at: [0, TOP - 0.03, 2.5], top: [0.7, 0.5], shift: [0, -0.1], bevel: 0.01 }).box(0.06, 0.34, 0.42, { at: [0, TOP - 0.03, -1.8], top: [0.7, 0.5], shift: [0, -0.08], bevel: 0.01 });
  m.use('lack', L.belly).lathe([[0.42, 0], [0.38, 0.12], [0.2, 0.2], [0, 0.23]], 18, { at: [0, TOP - 0.03, 3.2] });
  // Laderaum: Blick durch das offene Heck auf Boden mit Rollen, Seitenwände und Lampen
  const open = hinge - 0.02;
  m.use('metall', '#0b0d0e').box(2.5, 1.95, 0.05, { at: [0, deck, open - 0.02], top: [0.86, 1], bevel: 0 });
  for (const s of SIDES) {
    m.use('metall', '#23292b').box(0.12, 1.75, 0.07, { at: [s * 1.18, deck, open - 0.05], bevel: 0 });
    m.use('stoff', '#8c3a26').box(0.3, 0.42, 0.05, { at: [s * 0.86, deck + 0.35, open - 0.06], bevel: 0 });
  }
  m.use('metall', '#3a4143').box(2.4, 0.08, 0.06, { at: [0, deck, open - 0.06], bevel: 0 });
  m.use('licht', '#ffcf8a', 1, 1.2).box(1.5, 0.07, 0.05, { at: [0, deck + 1.72, open - 0.06], bevel: 0 });
  m.use('licht', '#ff4a30', 1, 1.5).box(0.13, 0.13, 0.06, { at: [1.24, deck + 1.55, open - 0.08], bevel: 0 }).use('licht', '#46e07a', 1, 1.5).box(0.13, 0.13, 0.06, { at: [1.24, deck + 1.35, open - 0.08], bevel: 0 }).set({ glow: 0 });
  // Oberschale des Hecks, darunter bleibt die Öffnung frei
  const roof = (z: number, low: number, top: number, wide: number): [number, number, number, number, number] => [0, z, -(low + top) / 2, wide, (top - low) / 2];
  m.use('lack', L.hull).tube([roof(-6.3, 2.92, 3.24, 0.3), roof(-5.7, 2.66, 3.28, 0.7), roof(-5.0, 2.44, 3.31, 1.08), roof(-4.0, 2.52, 3.34, 1.36), roof(hinge, 2.6, TOP, WIDE)], 28, { ...along, boxy: 2.5 });
  // Seitenwände des Hecks, unten schräg wie die geschlossene Rampe
  for (const s of SIDES) {
    m.use('lack', L.hull);
    const wall = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, top: number): void => {
      const [a, b] = [Math.min(s * x0, s * (x0 - 0.09)), Math.max(s * x0, s * (x0 - 0.09))];
      const [c, d] = [Math.min(s * x1, s * (x1 - 0.09)), Math.max(s * x1, s * (x1 - 0.09))];
      const plan: P2[] = [[a, z0], [b, z0], [d, z1], [c, z1]];
      m.loft(plan, [y0, y0, y1, y1], plan, [top, top, top - 0.02, top - 0.02], { bevel: 0 });
    };
    wall(1.47, 1.42, hinge, hinge - 0.7, deck - 0.1, deck + 0.5, 2.9);
    wall(1.42, 1.34, hinge - 0.7, hinge - 1.4, deck + 0.5, deck + 1.1, 2.86);
    wall(1.34, 1.16, hinge - 1.4, hinge - 2.05, deck + 1.1, deck + 1.66, 2.8);
    // Hydraulik der Rampe
    m.use('metall', '#c3c8c8').rod([s * 1.32, 2.3, hinge - 0.35], [s * 1.3, 1.0, hinge - 0.9], 0.035, 7);
  }
}

/** Schulterflügel mit Klappen, Vorflügeln, Klappenschienen. Liefert die Naben der Triebwerke. */
function wings(m: Mesh, L: Look2): P3[] {
  const jet = L.engine !== 'propeller';
  const engines: P3[] = [];
  const Y = TOP - 0.12;
  // Mittelstück über dem Rumpf
  m.use('lack', L.hull).tube([[0, -1.7, -(TOP - 0.02), 0.7, 0.1], [0, -1.2, -TOP, 1.25, 0.32], [0, 0.9, -TOP, 1.25, 0.34], [0, 1.7, -(TOP - 0.06), 0.8, 0.12]], 22, { ...along, boxy: 3 });
  // Düsenflugzeuge haben gepfeilte Flügel, die leicht nach unten hängen
  const plan: P2[] = jet ? [[0.4, -1.45], [0.4, 1.35], [6.05, -0.95], [6.05, -1.95]] : [[0.4, -1.15], [0.4, 1.2], [6.1, 0.62], [6.1, -0.5]];
  const tip = jet ? Y - 0.1 : Y + 0.14;
  const back = (x: number): number => plan[0]![1] + ((x - 0.4) / 5.65) * (plan[3]![1] - plan[0]![1]);
  const front = (x: number): number => plan[1]![1] + ((x - 0.4) / 5.65) * (plan[2]![1] - plan[1]![1]);
  const high = (x: number): number => Y + ((x - 0.4) / 5.65) * (tip - Y);
  for (const s of SIDES) {
    m.use('lack', L.hull);
    wing(m, s, plan, Y, tip, 0.34, 0.13);
    const sweep = Math.atan2(plan[3]![1] - plan[0]![1], 5.65);
    const lead = Math.atan2(plan[2]![1] - plan[1]![1], 5.65);
    // Klappen innen, Querruder außen, Störklappen, Vorflügel, Schienen
    for (const [x, w, shade] of [[1.95, 1.9, 0.98], [3.75, 1.5, 0.93], [5.2, 1.3, 1.02]] as const) m.use('lack', L.dark, shade).box(w, 0.09, 0.42, { at: [s * x, high(x) + 0.02, back(x) - 0.12], rot: [0.1, -s * sweep, 0], bevel: 0.015 });
    for (const x of [2.1, 3.6]) m.use('lack', L.dark, 1.08).box(1.0, 0.03, 0.3, { at: [s * x, high(x) + 0.33 - x * 0.03, back(x) + 0.42], rot: [0, -s * sweep, 0], bevel: 0 });
    m.use('metall', '#a5abab').box(4.7, 0.1, 0.12, { at: [s * 3.5, high(3.5) + 0.03, front(3.5)], rot: [0, -s * lead, s * Math.atan2(tip - Y, 5.65)], bevel: 0.02 });
    for (const x of [1.7, 3.0, 4.6]) m.use('lack', L.hull, 0.92).tube([[s * x, back(x) - 0.62, -(high(x) - 0.02), 0.03, 0.04], [s * x, back(x) - 0.1, -(high(x) - 0.06), 0.09, 0.12], [s * x, back(x) + 0.7, -(high(x) - 0.03), 0.05, 0.05]], 10, along);
    if (jet) {
      // Flügelspitze hochgebogen
      m.use('lack', L.hull).box(0.07, 0.62, 0.7, { at: [s * 6.06, tip, -1.5], top: [0.7, 0.45], shift: [s * 0.1, -0.2], bevel: 0.015 });
    }
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1.3).box(0.1, 0.08, 0.18, { at: [s * 6.1, tip + 0.03, jet ? -1.1 : 0.35], bevel: 0 }).set({ glow: 0 });
    m.use('licht', '#fff4d6', 1, 0.9).box(0.24, 0.09, 0.05, { at: [s * 1.75, high(1.75) + 0.05, front(1.75) + 0.06], bevel: 0 }).set({ glow: 0 });
    for (const x of L.engine === 'jet2' ? [2.55] : jet ? [2.35, 4.35] : [2.3, 4.25]) {
      if (jet) {
        const r = L.engine === 'jet2' ? 0.68 : 0.53;
        const [ez, ey] = [front(x) + 0.95, high(x) - r - 0.16];
        // Gondel mit hellem Einlaufring, Kerndüse und Pylon
        m.use('lack', L.hull, 0.97).lathe([[r * 0.86, 0], [r * 0.98, 0.35], [r, 0.95], [r * 0.92, 1.35], [r * 0.82, 1.42]], 26, { at: [s * x, ey, ez - 1.42], ...along });
        m.use('metall', '#c9cdcd').lathe([[r * 0.82, 0], [r * 0.93, 0.03], [r * 0.9, 0.12], [r * 0.8, 0.15]], 26, { at: [s * x, ey, ez - 0.06], ...along });
        m.use('metall', '#0f1112').cylinder(r * 0.8, r * 0.8, 0.04, 24, { at: [s * x, ey, ez - 0.2], ...along, bevel: 0 });
        m.use('metall', '#4b4641').lathe([[0.05, 0], [r * 0.34, 0.28], [r * 0.52, 0.62], [r * 0.6, 0.7]], 20, { at: [s * x, ey, ez - 2.05], ...along });
        m.use('lack', L.hull, 0.94).box(0.14, r * 0.7 + 0.3, 1.5, { at: [s * x, ey + r * 0.72, ez - 1.25], top: [0.9, 0.9], shift: [0, -0.35], bevel: 0.02 });
        engines.push([s * x, ey, ez - 0.14]);
      } else {
        const [ez, ey] = [front(x) + 1.05, high(x) + 0.02];
        // Gondel der Propellerturbine: Lufteinlass unten, Abgasrohr seitlich, Verkleidung bis hinter den Flügel
        m.use('lack', L.hull, 0.97).tube([[s * x, back(x) - 0.5, -(ey + 0.02), 0.05, 0.06], [s * x, back(x) + 0.35, -(ey - 0.02), 0.28, 0.3], [s * x, front(x) - 0.1, -(ey - 0.04), 0.37, 0.43], [s * x, ez - 0.25, -ey, 0.34, 0.38], [s * x, ez, -ey, 0.25, 0.26]], 20, along);
        m.use('metall', '#101213').box(0.36, 0.17, 0.06, { at: [s * x, ey - 0.42, ez - 0.16], bevel: 0.02 });
        m.use('metall', '#4d4038').cylinder(0.12, 0.1, 0.5, 12, { at: [s * (x + 0.3), ey + 0.06, front(x) - 0.1], rot: [-PI / 2, 0, -s * 0.35], bevel: 0 });
        m.use('lack', L.dark).box(0.5, 0.025, 0.5, { at: [s * x, ey + 0.35, ez - 0.62], bevel: 0 });
        engines.push([s * x, ey, ez + 0.02]);
      }
    }
  }
  // Reihenfolge wie im Spiel gedreht: benachbarte gegenläufig
  return engines;
}

/** Hohes Seitenleitwerk mit Ruder und aufgesetztem Höhenleitwerk. */
function tail(m: Mesh, L: Look2, jet: boolean): void {
  m.use('lack', L.hull).box(0.26, 2.7, 2.35, { at: [0, 3.05, -4.75], top: [0.62, 0.62], shift: [0, -0.75], bevel: 0.04 });
  m.box(0.22, 0.55, 1.6, { at: [0, 3.0, -3.25], top: [0.5, 0.1], shift: [0, -0.75], bevel: 0.02 });
  m.use('lack', L.dark).box(0.2, 2.35, 0.5, { at: [0, 3.2, -5.95], rot: [-0.24, 0, 0], top: [0.8, 0.8], bevel: 0.015 });
  // Leitwerk oben als T
  m.use('lack', L.hull).tube([[0, -6.75, -5.76, 0.05, 0.05], [0, -6.2, -5.74, 0.2, 0.17], [0, -5.2, -5.72, 0.2, 0.17], [0, -4.75, -5.72, 0.06, 0.06]], 14, along);
  for (const s of SIDES) {
    const plan: P2[] = jet ? [[0.05, -6.25], [0.05, -5.05], [2.35, -6.2], [2.35, -6.75]] : [[0.05, -6.3], [0.05, -5.15], [2.45, -5.6], [2.45, -6.25]];
    m.use('lack', L.hull);
    wing(m, s, plan, 5.68, 5.72, 0.14, 0.07);
    m.use('lack', L.dark).box(1.95, 0.06, 0.26, { at: [s * 1.25, 5.71, (plan[0]![1] + plan[3]![1]) / 2 - 0.03], rot: [0, -s * Math.atan2(plan[3]![1] - plan[0]![1], 2.3), 0], bevel: 0.01 });
  }
  m.use('licht', '#ffffff', 1, 1.4).box(0.09, 0.09, 0.09, { at: [0, 5.76, -6.8], bevel: 0 }).use('licht', '#ff4030', 1, 1.6).box(0.12, 0.1, 0.12, { at: [0, 5.9, -5.6], bevel: 0 }).set({ glow: 0 });
}

/** Rampe: hängt am Scharnier (0) nach hinten. Oben Rollbahn, unten Rumpffarbe. */
function rampDoor(L: Look2): Mesh {
  const m = new Mesh();
  const long = 2.72;
  m.use('lack', L.belly).box(2.66, 0.13, long, { at: [0, -0.15, -long / 2], bevel: 0.03 });
  m.use('metall', '#4d5456').box(2.5, 0.04, long - 0.08, { at: [0, -0.03, -long / 2], bevel: 0.01 });
  for (let i = 0; i < 9; i++) m.use('metall', '#72797a').box(2.36, 0.035, 0.06, { at: [0, 0.0, -0.2 - i * 0.29], bevel: 0 });
  for (const s of SIDES) {
    for (const x of [0.42, 0.95]) m.use('metall', '#8c9394').box(0.1, 0.03, long - 0.3, { at: [s * x, 0.005, -long / 2], bevel: 0 });
    m.use('lack', '#d8a92c').box(0.08, 0.03, long - 0.1, { at: [s * 1.24, 0.0, -long / 2], bevel: 0 });
    m.use('metall', STEEL).box(0.5, 0.05, 0.36, { at: [s * 0.8, -0.06, -long - 0.12], rot: [0.12, 0, 0], bevel: 0.01 });
  }
  return m;
}

/** Fahrwerk: je zwei Räder in drei Reihen seitlich, Doppelrad vorn. In der Luft eingefahren. */
function gear(): Mesh {
  const m = new Mesh();
  const wheel = (x: number, z: number, r: number, w: number): void => {
    m.share(`rad ${r}`, () => {
      m.use('gummi', '#191a1a').cylinder(r, r, w, 18, { at: [x - w / 2, r, z], rot: [0, 0, -PI / 2], bevel: 0.05 });
      m.use('metall', '#9ba1a1').cylinder(r * 0.52, r * 0.52, w + 0.03, 12, { at: [x - w / 2 - 0.015, r, z], rot: [0, 0, -PI / 2], bevel: 0.01 });
    });
  };
  for (const s of SIDES) {
    for (const z of [-1.1, -0.25, 0.6]) {
      wheel(s * 1.5, z, 0.36, 0.3);
      m.use('metall', STEEL).rod([s * 1.5, 0.36, z], [s * 1.4, 0.95, z], 0.06, 7);
    }
    wheel(s * 0.22, 3.75, 0.3, 0.2);
  }
  m.use('metall', STEEL).rod([0, 0.3, 3.75], [0, 1.0, 3.6], 0.07, 8).rod([0, 0.5, 3.8], [0, 0.95, 4.3], 0.04, 6);
  return m;
}

/** Sechs Säbelblätter mit gelben Spitzen. */
function propeller(r: Mesh): void {
  r.use('metall', '#33383a').lathe([[0.25, 0], [0.22, 0.16], [0.12, 0.34], [0, 0.42]], 18, along);
  for (let b = 0; b < 6; b++) r.group({ rot: [0, 0, (b * PI) / 3] }, () => {
    r.use('metall', '#25282a').box(0.2, 0.62, 0.05, { at: [0, 0.16, 0.12], rot: [0, 0.5, 0.05], top: [1.15, 1], bevel: 0.01 });
    r.box(0.23, 0.42, 0.04, { at: [-0.03, 0.76, 0.12], rot: [0, 0.34, 0.2], top: [0.55, 1], bevel: 0.01 });
    r.use('lack', '#d9b23a').box(0.12, 0.09, 0.045, { at: [-0.11, 1.15, 0.12], rot: [0, 0.34, 0.2], bevel: 0 });
  });
}

/** Schaufelrad einer Strahlturbine mit weißer Spirale auf der Nabe. */
function fan(r: Mesh, size: number): void {
  for (let b = 0; b < 18; b++) r.group({ rot: [0, 0, (b * PI) / 9] }, () => {
    r.use('metall', b % 2 ? '#565d60' : '#6b7275').box(size * 0.24, size * 0.86, 0.02, { at: [0, size * 0.2, 0], rot: [0, 0.62, 0], top: [1.2, 1], bevel: 0 });
  });
  r.use('metall', '#25292b').lathe([[size * 0.3, 0], [size * 0.24, 0.1], [0, 0.24]], 16, along);
  r.use('lack', '#e9e7de').box(size * 0.1, size * 0.22, 0.02, { at: [size * 0.08, 0, 0.13], rot: [-0.6, 0, 0.7], bevel: 0 });
}
