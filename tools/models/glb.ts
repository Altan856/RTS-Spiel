/** Schreibt Modelle als GLB mit Meshopt-Kompression. */
import { Accessor, Document, NodeIO, type Node } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import type { Mesh, Vertex } from './mesh.ts';

export interface Part {
  name: string;
  mesh: Mesh;
  /** Lage des Drehpunkts im Modell. Die Eckpunkte sind relativ dazu. */
  at?: [number, number, number];
  extras?: Record<string, unknown>;
}

export interface Rig {
  bones: { name: string; parent: number; position: THREE.Vector3 }[];
  clips: { name: string; times: number[]; rotations: THREE.Quaternion[][]; positions: THREE.Vector3[][]; extras?: Record<string, unknown> }[];
}

const round = (x: number, step: number): number => Math.round(x / step) * step;

export async function writeGlb(path: string, parts: Part[], rig?: Rig): Promise<string> {
  await MeshoptEncoder.ready;
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  let triangles = 0;
  const accessor = (type: Parameters<Accessor['setType']>[0], array: Float32Array | Uint8Array | Uint16Array, normalized = false): Accessor =>
    doc.createAccessor().setType(type).setArray(array as never).setNormalized(normalized).setBuffer(buffer);

  const joints: Node[] = [];
  let skin: ReturnType<Document['createSkin']> | null = null;
  if (rig) {
    skin = doc.createSkin();
    const inverse: number[] = [];
    for (const b of rig.bones) {
      const parent = b.parent >= 0 ? rig.bones[b.parent]!.position : new THREE.Vector3();
      const node = doc.createNode(b.name).setTranslation(b.position.clone().sub(parent).toArray());
      if (b.parent >= 0) joints[b.parent]!.addChild(node);
      else scene.addChild(node);
      joints.push(node);
      skin.addJoint(node);
      inverse.push(...new THREE.Matrix4().makeTranslation(b.position.clone().negate()).toArray());
    }
    skin.setInverseBindMatrices(accessor('MAT4', new Float32Array(inverse)));
    for (const clip of rig.clips) {
      const animation = doc.createAnimation(clip.name);
      if (clip.extras) animation.setExtras(clip.extras);
      const input = accessor('SCALAR', new Float32Array(clip.times));
      rig.bones.forEach((_, i) => {
        const channels = [
          ['rotation', 'VEC4', clip.rotations.map((f) => f[i]!.toArray())],
          ['translation', 'VEC3', clip.positions.map((f) => f[i]!.toArray())],
        ] as const;
        for (const [target, type, frames] of channels) {
          const sampler = doc.createAnimationSampler().setInput(input).setOutput(accessor(type, new Float32Array(frames.flat())));
          animation.addSampler(sampler);
          animation.addChannel(doc.createAnimationChannel().setTargetNode(joints[i]!).setTargetPath(target).setSampler(sampler));
        }
      });
    }
  }

  for (const part of parts) {
    const { vertices, indices } = weld(part.mesh.v);
    triangles += indices.length / 3;
    const f32 = (get: (v: Vertex) => number[]): Float32Array => new Float32Array(vertices.flatMap(get));
    const u8 = (get: (v: Vertex) => number[]): Uint8Array =>
      new Uint8Array(vertices.flatMap((v) => get(v).map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255))));
    const prim = doc.createPrimitive()
      .setIndices(accessor('SCALAR', new Uint16Array(indices)))
      .setAttribute('POSITION', accessor('VEC3', f32((v) => v.p.toArray().map((x) => round(x, 1 / 4096)))))
      .setAttribute('NORMAL', accessor('VEC3', f32((v) => v.n.toArray().map((x) => round(x, 1 / 512)))))
      // Helligkeit über 1 ist nötig (aufgehellte Kanten), deshalb halbiert gespeichert.
      .setAttribute('_TINT', accessor('VEC4', u8((v) => [v.c.r / 2, v.c.g / 2, v.c.b / 2, 1]), true))
      .setAttribute('_MARK', accessor('VEC4', u8((v) => [v.palette / 255, v.glow, v.dust, 0])));
    if (vertices.length > 65535) throw new Error(`${part.name}: zu viele Eckpunkte`);
    for (const key of ['a', 'b'] as const) {
      const size = vertices[0]![key].length;
      if (size) prim.setAttribute(`_${key.toUpperCase()}`, accessor(`VEC${size}` as 'VEC4', f32((v) => v[key])));
    }
    if (rig) {
      prim.setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(vertices.flatMap((v) => [...v.joints, 0, 0]))));
      prim.setAttribute('WEIGHTS_0', accessor('VEC4', f32((v) => [v.weight, 1 - v.weight, 0, 0])));
    }
    const mesh = doc.createMesh(part.name).addPrimitive(prim).setExtras(part.extras ?? {});
    const node = doc.createNode(part.name).setMesh(mesh).setTranslation(part.at ?? [0, 0, 0]);
    if (skin) node.setSkin(skin);
    scene.addChild(node);
  }

  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const bytes = await io.writeBinary(doc);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(path, bytes);
  return `${path.split('/').at(-1)}: ${triangles} Dreiecke, ${(bytes.length / 1024).toFixed(0)} kB`;
}

/** Gleiche Eckpunkte zusammenfassen. */
function weld(source: Vertex[]): { vertices: Vertex[]; indices: number[] } {
  const index = new Map<string, number>();
  const vertices: Vertex[] = [];
  const indices = source.map((v) => {
    const key = [
      ...v.p.toArray().map((x) => x.toFixed(4)), ...v.n.toArray().map((x) => x.toFixed(2)), ...v.c.toArray().map((x) => x.toFixed(2)),
      v.palette, v.glow.toFixed(2), v.dust.toFixed(2), ...v.joints, v.weight.toFixed(2), ...v.a, '|', ...v.b,
    ].join();
    let i = index.get(key);
    if (i === undefined) {
      i = vertices.length;
      vertices.push(v);
      index.set(key, i);
    }
    return i;
  });
  return { vertices, indices };
}
