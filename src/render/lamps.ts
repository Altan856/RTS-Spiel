/** Licht am Abend und in der Nacht: Laternen, Scheinwerfer und Hoflicht als leuchtende Flächen am Boden. Kostet keine echten Lichtquellen. */
import * as THREE from 'three';
import { DAYTIMES, type Daytime, LAMPS } from '../data/light';
import { cellAt, heightAt } from '../map/terrain';
import type { World } from '../sim/types';
import { isSeen } from '../sim/world';
import { InstanceBatch, pose } from './instances';

const FALLOFF = `
  float r = length(vUv * 2. - 1.);
  float light = pow(max(0., 1. - r), 1.7);`;
/** Breiter, weicher Schein rund um Gebäude und Truppen. */
const SOFT = `
  float r = length(vUv * 2. - 1.);
  float light = pow(max(0., 1. - r), 1.15);`;
/** Kegel: schmal am Fahrzeug, breit und schwächer nach vorn. */
const BEAM = `
  float along = vUv.y;
  float side = abs(vUv.x * 2. - 1.) / mix(.32, 1., along);
  float light = smoothstep(1., .25, side) * smoothstep(0., .1, along) * pow(1. - along, 1.3) * 1.4;`;

function lightMaterial(color: string, shape: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: 1 } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec2 vUv;\nvoid main() {${shape}\n  gl_FragColor = vec4(color * light * strength, 1.); }`,
    // Hellt auf, was darunter liegt, statt eine Farbe darüberzulegen: Ergebnis = Boden × (1 + Licht)
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
}

export class Lamps {
  private readonly pools: InstanceBatch;
  private readonly yards: InstanceBatch;
  private readonly beams: InstanceBatch;
  private readonly bulbs: InstanceBatch;
  private readonly materials: [THREE.ShaderMaterial, number][];
  private power = 0;

  constructor(scene: THREE.Scene) {
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const ahead = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    const [street, yard, beam] = [lightMaterial(LAMPS.street.color, FALLOFF), lightMaterial(LAMPS.yard.color, SOFT), lightMaterial(LAMPS.beam.color, BEAM)];
    beam.side = THREE.DoubleSide;
    this.materials = [[street, LAMPS.street.strength], [yard, LAMPS.yard.strength], [beam, LAMPS.beam.strength]];
    this.pools = new InstanceBatch(scene, flat, street, { renderOrder: 3 }, 32);
    this.yards = new InstanceBatch(scene, flat, yard, { renderOrder: 3 }, 32);
    this.beams = new InstanceBatch(scene, ahead, beam, { renderOrder: 3 }, 32);
    // Heller als Weiß, damit das Leuchten der Nachbearbeitung anspringt
    this.bulbs = new InstanceBatch(scene, new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 1.9), toneMapped: false }), {}, 32);
  }

  setDaytime(t: Daytime): void {
    this.power = DAYTIMES[t].lamps;
    for (const [m, strength] of this.materials) m.uniforms.strength!.value = strength * this.power;
  }

  /** `lanterns` und `cars` liefert die Straße: Standort und Blickrichtung. */
  draw(w: World, alpha: number, inView: (x: number, z: number) => boolean, lanterns: Iterable<readonly [number, number, number]>, cars: Iterable<readonly [number, number, number]>): void {
    const all = [this.pools, this.yards, this.beams, this.bulbs];
    for (const b of all) b.begin();
    if (this.power > 0) {
      const known = (x: number, z: number): boolean => inView(x, z) && (w.revealAll || w.vision[cellAt(x, z)]! > 0);
      const { radius, height, reach } = LAMPS.street;
      for (const [x, z, turn] of lanterns) {
        if (!known(x, z)) continue;
        const [hx, hz] = [x + Math.sin(turn) * reach, z + Math.cos(turn) * reach];
        this.pools.push(pose(hx, heightAt(hx, hz) + 0.14, hz, radius, 1, radius));
        this.bulbs.push(pose(hx, heightAt(x, z) + height, hz, 1, 1, 1));
      }
      const beam = (x: number, y: number, z: number, turn: number, front: number, size: number): void => {
        const [bx, bz] = [x + Math.sin(turn) * front, z + Math.cos(turn) * front];
        this.beams.push(pose(bx, y + 0.16, bz, LAMPS.beam.width * size, 1, LAMPS.beam.length * size, 0, turn));
      };
      for (const [x, z, turn] of cars) if (known(x, z)) beam(x, heightAt(x, z), z, turn, 1.7, 0.75);
      for (const u of w.units) {
        if (u.def.armor !== 'vehicle' || u.dead || !inView(u.x, u.z) || !isSeen(w, u)) continue;
        const [x, z] = [u.prevX + (u.x - u.prevX) * alpha, u.prevZ + (u.z - u.prevZ) * alpha];
        beam(x, heightAt(x, z), z, u.heading, u.def.body.length * 0.45, 1);
      }
      for (const u of w.units) {
        if (u.dead || u.def.armor === 'air' || u.def.armor === 'ship' || !inView(u.x, u.z) || !isSeen(w, u)) continue;
        const [x, z] = [u.prevX + (u.x - u.prevX) * alpha, u.prevZ + (u.z - u.prevZ) * alpha];
        const r = LAMPS.troop.radius * (u.def.armor === 'infantry' ? 0.7 : 1);
        this.yards.push(pose(x, heightAt(x, z) + 0.12, z, r, 1, r));
      }
      for (const b of [...w.buildings, ...w.houses]) {
        if (b.type === 'mauer') continue;
        if (b.dead || !b.done || !known(b.x, b.z)) continue;
        const r = b.radius * LAMPS.yard.spread + LAMPS.yard.edge;
        this.yards.push(pose(b.x, b.y + 0.2, b.z, r, 1, r));
      }
    }
    for (const b of all) b.end();
  }
}
