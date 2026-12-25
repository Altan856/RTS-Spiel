/** Felsbrocken und Kupfererz aus Fotoscans: stark vereinfachte Formen mit gemeinsamer Textur. */
import { Document, NodeIO, type Primitive } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { fbm } from '../models/noise.ts';
import { BOULDERS, RAW } from './sources.ts';

const OUT = new URL('../../src/assets/arena/', import.meta.url).pathname;
const CELL = 512;
const [COLUMNS, ROWS] = [3, 2];
const TRIANGLES = 700;

interface Shape {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
}

/** Vereinfacht den Scan und stellt ihn mit Kantenlänge 2 auf den Boden. */
async function loadShape(id: string): Promise<Shape> {
  const doc = await new NodeIO().read(`${RAW}${id}/${id}.gltf`);
  const prim = doc.getRoot().listMeshes()[0]!.listPrimitives()[0] as Primitive;
  const position = new Float32Array(prim.getAttribute('POSITION')!.getArray()!);
  const uv = new Float32Array(prim.getAttribute('TEXCOORD_0')!.getArray()!);
  const all = new Uint32Array(prim.getIndices()!.getArray()!);
  await MeshoptSimplifier.ready;
  const [low] = MeshoptSimplifier.simplifyWithAttributes(all, position, 3, uv, 2, [0.4, 0.4], null, TRIANGLES * 3, 1, ['Prune']);
  const used = new Map<number, number>();
  for (const i of low) if (!used.has(i)) used.set(i, used.size);
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const i of used.keys()) box.expandByPoint(p.fromArray(position, i * 3));
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const k = 2 / Math.max(size.x, size.z);
  const out: Shape = { position: new Float32Array(used.size * 3), normal: new Float32Array(used.size * 3), uv: new Float32Array(used.size * 2), index: Uint32Array.from(low, (i) => used.get(i)!) };
  for (const [from, to] of used) {
    // Etwas im Boden versenkt, damit keine Kante schwebt
    out.position.set([(position[from * 3]! - middle.x) * k, (position[from * 3 + 1]! - box.min.y) * k - 0.12, (position[from * 3 + 2]! - middle.z) * k], to * 3);
    out.uv.set([uv[from * 2]!, uv[from * 2 + 1]!], to * 2);
  }
  smoothNormals(out);
  return out;
}

/** Weiche Normalen über Texturnähte hinweg. */
function smoothNormals(s: Shape): void {
  const sum = new Map<string, THREE.Vector3>();
  const at = (i: number): THREE.Vector3 => new THREE.Vector3().fromArray(s.position, i * 3);
  const key = (v: THREE.Vector3): string => v.toArray().map((x) => x.toFixed(4)).join();
  for (let i = 0; i < s.index.length; i += 3) {
    const [a, b, c] = [at(s.index[i]!), at(s.index[i + 1]!), at(s.index[i + 2]!)];
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    for (const v of [a, b, c]) sum.set(key(v), (sum.get(key(v)) ?? new THREE.Vector3()).add(n));
  }
  for (let i = 0; i < s.position.length / 3; i++) sum.get(key(at(i)))!.clone().normalize().toArray(s.normal, i * 3);
}

/** Lage jedes Texturpunkts auf dem Fels, damit Erzadern über Nähte hinweg passen. */
function positionMap(s: Shape): Float32Array {
  const map = new Float32Array(CELL * CELL * 3).fill(NaN);
  const wrap = (v: number): number => v - Math.floor(v);
  for (let i = 0; i < s.index.length; i += 3) {
    const v = [0, 1, 2].map((k) => s.index[i + k]!);
    const t = v.map((j) => [wrap(s.uv[j * 2]!) * CELL, wrap(s.uv[j * 2 + 1]!) * CELL] as const);
    const [[x0, y0], [x1, y1], [x2, y2]] = t as [readonly [number, number], readonly [number, number], readonly [number, number]];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1); y <= Math.min(CELL - 1, Math.max(y0, y1, y2) + 1); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1); x <= Math.min(CELL - 1, Math.max(x0, x1, x2) + 1); x++) {
        const b = ((x + 0.5 - x0) * (y2 - y0) - (x2 - x0) * (y + 0.5 - y0)) / area;
        const c = ((x1 - x0) * (y + 0.5 - y0) - (x + 0.5 - x0) * (y1 - y0)) / area;
        if (b < -0.15 || c < -0.15 || b + c > 1.15) continue;
        for (let k = 0; k < 3; k++) map[(y * CELL + x) * 3 + k] = s.position[v[0]! * 3 + k]! * (1 - b - c) + s.position[v[1]! * 3 + k]! * b + s.position[v[2]! * 3 + k]! * c;
      }
    }
  }
  return map;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export async function buildRocks(): Promise<void> {
  const shapes = await Promise.all(BOULDERS.map(loadShape));
  /** Felder der Textur: vier Felsen, dann zwei davon als Kupfererz. */
  const cells: { shape: number; ore: boolean }[] = [0, 1, 2, 3].map((shape) => ({ shape, ore: false }));
  cells.push({ shape: 1, ore: true }, { shape: 2, ore: true });
  const [width, height] = [CELL * COLUMNS, CELL * ROWS];
  const color = Buffer.alloc(width * height * 4);
  const relief = Buffer.alloc(width * height * 4);
  await Promise.all(cells.map(async ({ shape, ore }, i) => {
    const id = BOULDERS[shape]!;
    const read = (map: string): Promise<Buffer> => sharp(`${RAW}${id}/textures/${id}_${map}_1k.jpg`).resize(CELL, CELL).removeAlpha().raw().toBuffer();
    const [diff, nor, arm] = await Promise.all([read('diff'), read('nor_gl'), read('arm')]) as [Buffer, Buffer, Buffer];
    const at = ore ? positionMap(shapes[shape]!) : null;
    const [ox, oy] = [(i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * CELL];
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const s = (y * CELL + x) * 3;
        const d = ((oy + y) * width + ox + x) * 4;
        // Etwas dunkler und rötlicher, passend zu den Klippen
        let c = [diff[s]! * 0.95, diff[s + 1]! * 0.8, diff[s + 2]! * 0.66];
        let [rough, metal] = [arm[s + 1]!, 0];
        if (at && Number.isFinite(at[s]!)) {
          const p = [at[s]!, at[s + 1]!, at[s + 2]!] as const;
          c = [diff[s]!, diff[s + 1]! * 0.95, diff[s + 2]! * 0.9];
          const light = (diff[s]! + diff[s + 1]! + diff[s + 2]!) / 330;
          const n = fbm(p[0] * 2.1 + 5, p[1] * 2.1, p[2] * 2.1, 4);
          const vein = 1 - Math.abs(fbm(p[0] * 1.7, p[1] * 1.7 + 9, p[2] * 1.7, 4)) * 9;
          // Malachit-Kruste, türkis bis tiefgrün, dazwischen Adern aus gediegenem Kupfer
          const crust = smooth(-0.02, 0.14, n);
          const shade = 0.55 + 0.6 * light;
          const green = [22 + 60 * light, 132 + 40 * fbm(p[0] * 9, p[1] * 9, p[2] * 9, 2), 118];
          c = c.map((v, k) => v * 0.72 * (1 - crust) + green[k]! * shade * crust);
          const copper = smooth(0.15, 0.6, vein) * (1 - crust * 0.6);
          c = c.map((v, k) => v * (1 - copper) + [214, 122, 74][k]! * (0.6 + 0.5 * light) * copper);
          rough = rough * (1 - copper) + 95 * copper - 45 * crust * (1 - copper);
          metal = 225 * copper;
        }
        color.set([...c.map((v) => Math.min(255, Math.max(0, v))), arm[s]!], d);
        relief.set([nor[s]!, nor[s + 1]!, Math.max(0, rough), metal], d);
      }
    }
  }));
  for (const [data, file] of [[color, 'felsen'], [relief, 'felsen-relief']] as const) {
    const info = await sharp(data, { raw: { width, height, channels: 4 } }).webp({ quality: 80, alphaQuality: 80, exact: true, effort: 5 }).toFile(`${OUT}${file}.webp`);
    console.log(`${file}.webp ${(info.size / 1024).toFixed(0)} kB`);
  }

  const place = (cell: number, o: { at?: [number, number, number]; scale?: number; turn?: number; tilt?: number } = {}): Shape => {
    const s = shapes[cells[cell]!.shape]!;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.tilt ?? 0, o.turn ?? 0, 0)).scale(new THREE.Vector3().setScalar(o.scale ?? 1)).setPosition(...(o.at ?? [0, 0, 0]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(s.position.slice(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(s.normal.slice(), 3));
    g.applyMatrix4(m);
    const [cx, cy] = [cell % COLUMNS, Math.floor(cell / COLUMNS)];
    const margin = 2 / CELL;
    const wrap = (v: number): number => Math.min(1 - margin, Math.max(margin, v - Math.floor(v)));
    const uv = s.uv.map((v, i) => (i % 2 ? (cy + wrap(v)) / ROWS : (cx + wrap(v)) / COLUMNS));
    return { position: g.getAttribute('position').array as Float32Array, normal: g.getAttribute('normal').array as Float32Array, uv, index: s.index };
  };
  const parts: Record<string, Shape> = { fels0: place(0), fels1: place(1), fels2: place(2), fels3: place(3) };
  parts.erz = merge([
    place(4, { scale: 0.78, turn: 0.4 }), place(5, { at: [0.85, -0.08, 0.35], scale: 0.52, turn: 2.2 }),
    place(5, { at: [-0.72, -0.05, 0.5], scale: 0.46, turn: 4.1, tilt: 0.2 }), place(4, { at: [0.1, -0.08, -0.85], scale: 0.42, turn: 1.3, tilt: -0.3 }),
  ]);
  await write(parts);
}

function merge(list: Shape[]): Shape {
  let base = 0;
  const index: number[] = [];
  for (const s of list) {
    for (const i of s.index) index.push(i + base);
    base += s.position.length / 3;
  }
  const join = (key: 'position' | 'normal' | 'uv'): Float32Array => Float32Array.from(list.flatMap((s) => [...s[key]]));
  return { position: join('position'), normal: join('normal'), uv: join('uv'), index: Uint32Array.from(index) };
}

async function write(parts: Record<string, Shape>): Promise<void> {
  await MeshoptEncoder.ready;
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  for (const [name, s] of Object.entries(parts)) {
    const attribute = (type: 'VEC2' | 'VEC3', array: Float32Array) => doc.createAccessor().setType(type).setArray(array as never).setBuffer(buffer);
    const prim = doc.createPrimitive()
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(s.index)).setBuffer(buffer))
      .setAttribute('POSITION', attribute('VEC3', s.position)).setAttribute('NORMAL', attribute('VEC3', s.normal)).setAttribute('TEXCOORD_0', attribute('VEC2', s.uv));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
    console.log(`${name}: ${s.index.length / 3} Dreiecke`);
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(`${OUT}felsen.glb`, doc);
}
