/** Höfe der Gebäude: Pflaster mit ausgefranstem Rand, Farbstreifen der Seite und ein aufgemaltes Zeichen auf dem Vorplatz. Alles in zwei Zeichenaufrufen. */
import * as THREE from 'three';
import { at, facingAngle } from '../core/facing';
import type { Look } from '../data/construction';
import { YARD, YARD_SIGNS, YARD_TONE, YARD_TONES, type YardSign, YARDS } from '../data/yards';
import { CELL, heightAt } from '../map/terrain';
import type { Building, World } from '../sim/types';
import { isSeen } from '../sim/world';
import { roadTextures } from './arenaAssets';
import { withFog } from './fog';
import { InstanceBatch, paintFor, pose } from './instances';
import { teamPaintPatch } from './surface';

const COLUMNS = 4;
const ROWS = 3;
const TILE = 128;

/** Einfache Zeichen in Weiß, wie mit einer Schablone auf den Boden gesprüht. */
const PAINT: Record<YardSign, (c: CanvasRenderingContext2D) => void> = {
  stern: (c) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const [a, r] = [(i * Math.PI) / 5 - Math.PI / 2, i % 2 ? 0.17 : 0.42];
      c.lineTo(0.5 + Math.cos(a) * r, 0.52 + Math.sin(a) * r);
    }
    c.fill();
  },
  blitz: (c) => c.fill(new Path2D('M.58 .08 L.26 .56 L.46 .56 L.4 .92 L.74 .42 L.53 .42 Z')),
  kiste: (c) => {
    c.strokeRect(0.18, 0.2, 0.64, 0.6);
    c.stroke(new Path2D('M.18 .4 L.82 .4 M.18 .6 L.82 .6 M.5 .2 L.5 .4 M.5 .6 L.5 .8'));
  },
  helm: (c) => {
    c.fill(new Path2D('M.16 .56 C.16 .26 .32 .16 .5 .16 C.7 .16 .84 .28 .84 .56 L.92 .62 L.92 .68 L.12 .68 L.12 .6 Z'));
    c.stroke(new Path2D('M.28 .7 C.3 .84 .4 .88 .5 .88 C.6 .88 .7 .84 .72 .7'));
  },
  zahnrad: (c) => {
    c.beginPath();
    for (let i = 0; i < 32; i++) {
      const [a, r] = [(i * Math.PI) / 16 + 0.1, i % 4 < 2 ? 0.42 : 0.31];
      c.lineTo(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r);
    }
    c.closePath();
    c.moveTo(0.64, 0.5);
    c.arc(0.5, 0.5, 0.14, 0, 7, true);
    c.fill('evenodd');
  },
  atom: (c) => {
    for (const turn of [0, 1, 2]) {
      c.beginPath();
      c.ellipse(0.5, 0.5, 0.4, 0.15, (turn * Math.PI) / 3, 0, 7);
      c.stroke();
    }
    c.beginPath();
    c.arc(0.5, 0.5, 0.08, 0, 7);
    c.fill();
  },
  muenze: (c) => {
    for (const [x, y] of [[0.4, 0.62], [0.6, 0.38]] as const) {
      c.beginPath();
      c.arc(x, y, 0.24, 0, 7);
      c.stroke();
      c.beginPath();
      c.arc(x, y, 0.1, 0, 7);
      c.fill();
    }
  },
  rakete: (c) => c.fill(new Path2D('M.5 .06 C.62 .18 .62 .3 .62 .66 L.76 .84 L.76 .92 L.58 .84 L.42 .84 L.24 .92 L.24 .84 L.38 .66 C.38 .3 .38 .18 .5 .06 Z')),
  schild: (c) => c.fill(new Path2D('M.5 .08 L.84 .2 L.84 .5 C.84 .72 .66 .86 .5 .94 C.34 .86 .16 .72 .16 .5 L.16 .2 Z M.5 .22 L.28 .3 L.28 .5 L.5 .5 Z'), 'evenodd'),
  faden: (c) => {
    c.beginPath();
    c.arc(0.5, 0.5, 0.28, 0, 7);
    c.stroke();
    c.stroke(new Path2D('M.5 .06 L.5 .38 M.5 .62 L.5 .94 M.06 .5 L.38 .5 M.62 .5 L.94 .5'));
  },
  welle: (c) => {
    c.beginPath();
    c.arc(0.5, 0.74, 0.09, 0, 7);
    c.fill();
    for (const r of [0.24, 0.4, 0.56]) {
      c.beginPath();
      c.arc(0.5, 0.74, r, -Math.PI * 0.78, -Math.PI * 0.22);
      c.stroke();
    }
  },
  flugabwehr: (c) => {
    c.fill(new Path2D('M.5 .1 L.56 .34 L.88 .52 L.88 .6 L.56 .52 L.54 .74 L.66 .82 L.66 .88 L.5 .84 L.34 .88 L.34 .82 L.46 .74 L.44 .52 L.12 .6 L.12 .52 L.44 .34 Z'));
    c.stroke(new Path2D('M.12 .9 L.88 .1'));
  },
};

function signs(): THREE.Texture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [COLUMNS * TILE, ROWS * TILE];
  const c = canvas.getContext('2d')!;
  c.fillStyle = c.strokeStyle = '#fff';
  c.lineWidth = 0.075;
  YARD_SIGNS.forEach((sign, i) => {
    c.setTransform(TILE * 0.84, 0, 0, TILE * 0.84, ((i % COLUMNS) + 0.08) * TILE, (Math.floor(i / COLUMNS) + 0.08) * TILE);
    PAINT[sign](c);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

/** Fläche, deren vier Ecken dem Gelände folgen. */
const CORNERS = `
  attribute vec4 iCorners;
  float yardY(vec3 p) { return mix(mix(iCorners.x, iCorners.y, p.x + .5), mix(iCorners.z, iCorners.w, p.x + .5), p.z + .5); }`;
const NOISE = `
  float yardHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float yardNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(yardHash(i), yardHash(i + vec2(1., 0.)), f.x), mix(yardHash(i + vec2(0., 1.)), yardHash(i + 1.), f.x), f.y);
  }`;

const flat = (layer: number): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ roughness: 0.94, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 - layer, polygonOffsetUnits: -2 - layer });

function pavingMaterial(): THREE.Material {
  const material = flat(0);
  material.userData.teamPaint = true;
  return withFog(material, undefined, {
    key: 'hof',
    patch: (shader) => {
      teamPaintPatch(shader);
      shader.uniforms.paving = roadTextures().paving!;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${CORNERS}\nattribute vec3 iTone;\nvarying vec3 vTone;\nvarying vec4 vYard;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTone = iTone;
          vec2 yardSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
          vYard = vec4(position.xz * yardSize, yardSize * .5);
          transformed.y = yardY(position);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D paving;\nvarying vec3 vTone;\nvarying vec4 vYard;${NOISE}`)
        .replace('#include <map_fragment>', `
          vec2 rim = vYard.zw - abs(vYard.xy);
          float edge = min(rim.x, rim.y);
          float grain = yardNoise(vWorldXZ * 1.4) * .6 + yardNoise(vWorldXZ * 4.3) * .4;
          // Große Betonplatten mit Fugen
          vec2 slab = fract(vYard.xy / 2.05 + .5);
          float joint = min(min(slab.x, 1. - slab.x), min(slab.y, 1. - slab.y));
          vec3 stone = texture2D(paving, vYard.xy * .19).rgb;
          diffuseColor.rgb = mix(vec3(dot(stone, vec3(.33))), stone, .5) * vTone * 1.75 * mix(.82, 1.1, grain) * mix(.62, 1., smoothstep(.0, .022, joint));
          diffuseColor.rgb *= mix(.93, 1.05, yardHash(floor(vYard.xy / 2.05 + .5)));
          // Farbrand, an Ecken und Fahrspuren abgenutzt
          float band = smoothstep(${YARD.line.toFixed(2)} - .17, ${YARD.line.toFixed(2)} - .13, edge) * (1. - smoothstep(${YARD.line.toFixed(2)} + .13, ${YARD.line.toFixed(2)} + .17, edge));
          // Vor dem Tor bleibt die Linie offen, die Ecken sind breiter gemalt
          float gate = step(0., vYard.y) * step(rim.y, 1.2) * step(abs(vYard.x), vYard.z * .52);
          float corner = step(rim.x, 1.5) * step(rim.y, 1.5) * step(${YARD.line.toFixed(2)} - .15, edge) * step(edge, ${YARD.line.toFixed(2)} + .42);
          band = max(band * (1. - gate) * .8, corner);
          diffuseColor.rgb = mix(diffuseColor.rgb, teamPaint * .8, band * smoothstep(.3, .56, grain + .12) * .92);
          diffuseColor.a = smoothstep(.02, .3, edge + (grain - .5) * .55);`);
    },
  });
}

function signMaterial(): THREE.Material {
  const material = flat(1);
  const map = { value: signs() };
  return withFog(material, undefined, {
    key: 'hofzeichen',
    patch: (shader) => {
      shader.uniforms.signs = map;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${CORNERS}\nattribute float iSign;\nvarying vec2 vSign;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.y = yardY(position);
          vec2 q = position.xz + .5;
          vSign = vec2((mod(iSign, ${COLUMNS}.) + q.x) / ${COLUMNS}., 1. - (floor(iSign / ${COLUMNS}. + .001) + q.y) / ${ROWS}.);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D signs;\nvarying vec2 vSign;${NOISE}`)
        .replace('#include <map_fragment>', `
          float grain = yardNoise(vWorldXZ * 3.1) * .55 + yardNoise(vWorldXZ * 9.) * .45;
          diffuseColor.rgb = vec3(.93, .9, .8);
          diffuseColor.a = texture2D(signs, vSign).a * smoothstep(.16, .5, grain + .1) * .92;`);
    },
  });
}

export class Yards {
  private readonly paving: InstanceBatch;
  private readonly signs: InstanceBatch;
  private readonly tones = new Map<Look, THREE.Color>();
  /** Eckhöhen je Gebäude. Es bewegt sich nicht, also genügt einmal rechnen. */
  private readonly corners = new WeakMap<Building, { yard: number[]; sign: number[] }>();

  constructor(scene: THREE.Scene) {
    const plane = new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2);
    const options = { receiveShadow: true, renderOrder: 0.8 };
    this.paving = new InstanceBatch(scene, plane, pavingMaterial(), { ...options, attributes: { iCorners: 4, iTone: 3 } }, 32);
    this.signs = new InstanceBatch(scene, plane, signMaterial(), { ...options, renderOrder: 0.85, attributes: { iCorners: 4, iSign: 1 } }, 32);
  }

  draw(w: World, looks: readonly Look[], inView: (x: number, z: number) => boolean): void {
    this.paving.begin();
    this.signs.begin();
    for (const b of w.buildings) {
      const def = YARDS[b.type];
      if (!def || b.progress < 0.03 || !inView(b.x, b.z) || !isSeen(w, b)) continue;
      const half = (b.def.size * CELL) / 2;
      const [width, depth] = [(half + YARD.margin) * 2, half * 2 + YARD.margin + def.ahead];
      const size = def.ahead * YARD.sign;
      const middle = (def.ahead - YARD.margin) / 2;
      const signAt = half + def.ahead * 0.47;
      let c = this.corners.get(b);
      if (!c) {
        const around = (z: number, sx: number, sz: number): number[] =>
          [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, k]) => heightAt(...at(b, (i! * sx) / 2, z + (k! * sz) / 2)) - b.y);
        this.corners.set(b, (c = { yard: around(middle, width, depth), sign: around(signAt, size, size) }));
      }
      const look = looks[b.team]!;
      let tone = this.tones.get(look);
      if (!tone) this.tones.set(look, (tone = new THREE.Color(YARD_TONES[look] ?? YARD_TONE)));
      const turn = facingAngle(b.facing);
      const [x, z] = at(b, 0, middle);
      paintFor(b.team);
      this.paving.push(pose(x, b.y + 0.09, z, width, 1, depth, 0, turn), ...c.yard, tone.r, tone.g, tone.b);
      if (b.progress < 0.9) continue;
      const [sx, sz] = at(b, 0, signAt);
      this.signs.push(pose(sx, b.y + 0.11, sz, size, 1, size, 0, turn), ...c.sign, YARD_SIGNS.indexOf(def.sign));
    }
    this.paving.end();
    this.signs.end();
  }
}
