/** Gelände aus Fototexturen: Sand, Geröll, Klippen und Gras gehen nach Höhe und Hang ineinander über. Dazu Wasser. */
import * as THREE from 'three';
import { lerp, smoothstep } from '../core/math';
import { SEA_LEVEL } from '../data/map';
import { CLIMATES } from '../data/climate';
import { SUN } from '../data/light';
import { SEA } from '../data/wakes';
import { SEA_WAVES, seaTime } from './sea';
import { CELL, computeHeight, fbm, GRID, groundAt, lakeField, MAP, rockField, WORLD } from '../map/terrain';
import type { ArenaAssets } from './arenaAssets';
import { FOG_FRAGMENT, FOG_PARS, fogUniforms, withFog } from './fog';
import { addDetailLevels, throwsShadow, useDetailLevels } from './models/detail';

/** Feinheit des Geländes und Kacheln je Seite. Nur sichtbare Kacheln werden gezeichnet. */
const SEGMENTS_PER_CELL = 4;
const CELLS_PER_TILE = 18;
let segments = 0;
let tiles = 0;
const WATER_LEVEL = SEA_LEVEL;

export class TerrainMesh {
  private readonly meshes: THREE.Mesh[];
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(private readonly scene: THREE.Scene, arena: ArenaAssets) {
    tiles = Math.ceil(GRID / CELLS_PER_TILE);
    segments = Math.round((GRID * SEGMENTS_PER_CELL) / tiles) * tiles;
    this.water = createWater();
    this.meshes = [...createGround(arena), this.water];
    scene.add(...this.meshes);
  }

  /** Gibt den Grafikspeicher frei, wenn eine andere Karte geladen wird. */
  dispose(): void {
    this.scene.remove(...this.meshes);
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }

  update(dt: number): void {
    seaTime.value += dt;
  }

  /** Farbe des Himmels im Wasser. */
  setSky(tone: THREE.Color): void {
    this.water.material.uniforms.skyTone!.value.copy(tone);
  }

  /** Das Wellengitter folgt der Kamera in ganzen Feldern, damit die Wellen nicht mitschwimmen. `fine`: kleine Kräusel zeichnen. */
  follow(look: { x: number; z: number }, distance: number, fine: boolean): void {
    // Größe in Stufen, sonst zittert das Gitter beim Zoomen
    const step = (2 ** (Math.ceil(Math.log2((distance * SEA.size) / SEA.grid) * 2) / 2));
    this.water.material.uniforms.grid!.value.set(Math.round(look.x / step) * step, Math.round((look.z - distance * 0.35) / step) * step, step);
    this.water.material.uniforms.fine!.value = fine ? 1 : 0;
  }
}

/** Sichtbare Höhe: Felsen bekommen Stufen und Risse, das begehbare Gelände bleibt genau wie in der Simulation. */
export function visibleHeight(x: number, z: number): number {
  const rock = rockField(x / CELL, z / CELL);
  if (rock <= 0) return groundAt(x, z);
  const h = computeHeight(x, z);
  const share = smoothstep(0, 0.34, rock);
  const band = 1.5;
  const t = h / band + fbm(x * 0.12 + 7, z * 0.12) * 0.7;
  const k = Math.floor(t);
  const stepped = h + (k + smoothstep(0.18, 0.82, t - k) - t) * band * 0.75;
  const crack = 1 - Math.abs(fbm(x * 0.55 + 30, z * 0.55)) * 3.2;
  return lerp(h, stepped - Math.max(0, crack) * 0.55 + fbm(x * 0.9, z * 0.9) * 0.4, share);
}

function createGround(arena: ArenaAssets): THREE.Mesh[] {
  const climate = CLIMATES[MAP.climate];
  const g = new THREE.PlaneGeometry(WORLD, WORLD, segments, segments);
  g.rotateX(-Math.PI / 2);
  g.translate(WORLD / 2, 0, WORLD / 2);
  const p = g.getAttribute('position');
  // Anteil von Geröll, Klippe, Gras und Nässe je Eckpunkt, der Rest ist Sand
  const splat = new Float32Array(p.count * 4);
  const tint = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    p.setY(i, visibleHeight(x, z));
    const lake = lakeField(x / CELL, z / CELL);
    const rock = rockField(x / CELL, z / CELL);
    const n = fbm(x * 0.09 + 3, z * 0.09);
    const patches = smoothstep(0.1, 0.55, fbm(x * 0.045 + 20, z * 0.045) + n * 0.25);
    splat[i * 4] = climate.gravel * Math.max(patches * 0.85, smoothstep(-0.55, -0.1, rock + n * 0.25) * 0.9);
    splat[i * 4 + 1] = smoothstep(-0.06, 0.05, rock);
    splat[i * 4 + 2] = lake > -1.3 ? smoothstep(-1.05, -0.35, lake + n * 0.45) * (1 - smoothstep(-0.14, -0.02, lake)) : 0;
    // Tropen: Gras überall, am Strand und auf ausgetretenen Stellen bleibt Sand
    if (climate.lush) splat[i * 4 + 2] = Math.max(splat[i * 4 + 2]! * 0.4, climate.lush * smoothstep(-0.28, 0.12, fbm(x * 0.05 + 60, z * 0.05) + n * 0.4 + 0.12 + (climate.cover ?? 0)) * (1 - smoothstep(-0.42, -0.16, lake)) * (1 - smoothstep(-0.1, 0.1, rock) * 0.6));
    splat[i * 4 + 3] = smoothstep(-0.22, -0.04, lake);
    tint[i] = 1 + fbm(x * 0.03 + 11, z * 0.03 + 4) * 0.16 + n * 0.06;
  }
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 1));
  followSlopes(g);
  g.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  const shaded = withFog(material, undefined, {
    key: 'gelaende',
    patch: (shader) => {
      Object.assign(shader.uniforms, { groundColor: { value: arena.groundColor }, groundRelief: { value: arena.groundRelief }, climateTint: { value: new THREE.Vector3(...climate.tint) }, snowAmount: { value: climate.snow }, rockGrey: { value: climate.grey } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 splat;
          attribute float tint;
          varying vec4 vSplat;
          varying float vTint;
          varying vec3 vPlace;
          varying vec3 vSlope;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vSplat = splat; vTint = tint; vPlace = position; vSlope = normal;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${LAYERS}`)
        .replace('#include <map_fragment>', BLEND)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(groundRough, .22, wet * .8);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.)).xyz);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= groundCavity; reflectedLight.directDiffuse *= mix(1., groundCavity, .35);');
    },
  });
  return cutTiles(g).map((tile) => {
    const ground = new THREE.Mesh(tile, shaded);
    ground.receiveShadow = ground.castShadow = true;
    ground.name = 'gelaende';
    // Zuletzt gezeichnet: Was unter Panzern liegt, muss die Grafikkarte dann gar nicht erst berechnen.
    ground.renderOrder = 0.5;
    // Aus der Höhe und für den Schatten der Berge reicht eine gröbere Form. Die Ränder bleiben, sonst klaffen Ritzen.
    void addDetailLevels(tile, { keepEdges: true, ground: true }).then(() => {
      useDetailLevels(ground, tile);
      ground.castShadow = throwsShadow(tile);
    });
    ground.matrixAutoUpdate = false;
    return ground;
  });
}

/** Zerlegt das Gelände in quadratische Kacheln mit eigenen Eckpunkten. */
function cutTiles(g: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const n = segments / tiles;
  const row = segments + 1;
  const index = g.getIndex()!.array;
  const pieces: THREE.BufferGeometry[] = [];
  for (let tz = 0; tz < tiles; tz++) {
    for (let tx = 0; tx < tiles; tx++) {
      const tile = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) {
        if (name === 'uv') continue;
        const size = a.itemSize;
        const values = new Float32Array((n + 1) ** 2 * size);
        for (let z = 0; z <= n; z++) {
          const from = ((tz * n + z) * row + tx * n) * size;
          values.set((a.array as Float32Array).subarray(from, from + (n + 1) * size), z * (n + 1) * size);
        }
        tile.setAttribute(name, new THREE.BufferAttribute(values, size));
      }
      const cells = new Uint16Array(n * n * 6);
      for (let z = 0; z < n; z++) {
        for (let x = 0; x < n; x++) {
          const from = ((tz * n + z) * segments + tx * n + x) * 6;
          for (let k = 0; k < 6; k++) {
            const v = index[from + k]!;
            cells[(z * n + x) * 6 + k] = (Math.floor(v / row) - tz * n) * (n + 1) + (v % row) - tx * n;
          }
        }
      }
      tile.setIndex(new THREE.BufferAttribute(cells, 1));
      tile.computeBoundingSphere();
      pieces.push(tile);
    }
  }
  return pieces;
}

/** Teilt jedes Feld entlang der flacheren Diagonale, sonst bekommen schräge Klippen Zacken. */
function followSlopes(g: THREE.PlaneGeometry): void {
  const p = g.getAttribute('position');
  const row = segments + 1;
  const index = new Uint32Array(segments * segments * 6);
  let i = 0;
  for (let z = 0; z < segments; z++) {
    for (let x = 0; x < segments; x++) {
      const a = z * row + x;
      const [b, c, d] = [a + row, a + row + 1, a + 1];
      const flat = Math.abs(p.getY(a) - p.getY(c)) < Math.abs(p.getY(b) - p.getY(d));
      index.set(flat ? [a, b, c, a, c, d] : [a, b, d, b, c, d], i);
      i += 6;
    }
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
}

const LAYERS = `
  precision highp sampler2DArray;
  uniform sampler2DArray groundColor;
  uniform sampler2DArray groundRelief;
  uniform vec3 climateTint;
  uniform float snowAmount;
  uniform float rockGrey;
  varying vec4 vSplat;
  varying float vTint;
  varying vec3 vPlace;
  varying vec3 vSlope;
  struct Layer { vec4 color; vec4 relief; };
  Layer layerAt(float index, vec2 uv) {
    return Layer(texture(groundColor, vec3(uv, index)), texture(groundRelief, vec3(uv, index)));
  }
`;

const BLEND = `
  vec3 slope = normalize(vSlope);
  vec2 q = vPlace.xz;
  // Zwei verschieden gedrehte Lagen gegen sichtbare Wiederholung, berechnet wird nur die nötige
  const mat2 TURN = mat2(.62, .78, -.78, .62);
  float swap = smoothstep(.35, .65, .5 + .5 * sin(q.x * .21 + sin(q.y * .17) * 2.) * sin(q.y * .19 + sin(q.x * .13) * 2.));
  Layer ground;
  if (swap < .99) ground = layerAt(0., q * .115);
  if (swap > .01) {
    Layer other = layerAt(0., TURN * q * .083 + .21);
    if (swap >= .99) ground = other;
    else ground = Layer(mix(ground.color, other.color, swap), mix(ground.relief, other.relief, swap));
  }
  vec2 bump = ground.relief.xy * 2. - 1.;
  float groundRough = ground.relief.z;
  float groundCavity = ground.relief.w;
  vec3 groundTone = ground.color.rgb;
  float wet = vSplat.w;
  // Übergänge folgen der Höhe der Steine statt einer weichen Kante
  float gravel = clamp(vSplat.x + smoothstep(.96, .8, slope.y) * .5, 0., 1.);
  if (gravel > .05) {
    Layer l = layerAt(1., q * .125 + .37);
    float k = smoothstep(.35, .65, gravel + (l.color.a - ground.color.a) * .45);
    groundTone = mix(groundTone, l.color.rgb, k);
    bump = mix(bump, (l.relief.xy * 2. - 1.) * 1.2, k);
    groundRough = mix(groundRough, l.relief.z, k);
    groundCavity = mix(groundCavity, l.relief.w, k);
  }
  if (vSplat.z > .05) {
    Layer l = layerAt(3., q * .09);
    float k = smoothstep(.3, .6, vSplat.z + (l.color.a - .5) * .5);
    groundTone = mix(groundTone, l.color.rgb, k);
    bump = mix(bump, l.relief.xy * 2. - 1., k);
    groundRough = mix(groundRough, l.relief.z, k);
    groundCavity = mix(groundCavity, l.relief.w, k);
  }
  vec3 groundNormal = normalize(vec3(slope.x + bump.x * .85, slope.y, slope.z - bump.y * .85));
  float cliff = vSplat.y * smoothstep(.93, .74, slope.y);
  if (cliff > .01) {
    // Klippen von der Seite aufgetragen, damit nichts verzerrt
    vec2 side = pow(abs(slope.xz), vec2(4.));
    side /= side.x + side.y + 1e-4;
    Layer lx = layerAt(2., vec2(vPlace.z, -vPlace.y) * .1);
    Layer lz = layerAt(2., vec2(vPlace.x, -vPlace.y) * .1 + .5);
    vec2 bx = lx.relief.xy * 2. - 1.;
    vec2 bz = lz.relief.xy * 2. - 1.;
    float height = lx.color.a * side.x + lz.color.a * side.y;
    float k = smoothstep(.35, .6, cliff + (height - .5) * .35);
    groundTone = mix(groundTone, lx.color.rgb * side.x + lz.color.rgb * side.y, k);
    vec3 n = normalize(vec3(slope.x + bz.x * side.y * 1.3, slope.y + (bx.y * side.x + bz.y * side.y) * 1.3, slope.z + bx.x * side.x * 1.3));
    groundNormal = normalize(mix(groundNormal, n, k));
    groundRough = mix(groundRough, lx.relief.z * side.x + lz.relief.z * side.y, k);
    groundCavity = mix(groundCavity, lx.relief.w * side.x + lz.relief.w * side.y, k);
  }
  groundTone = mix(groundTone, vec3(dot(groundTone, vec3(.4, .45, .15))) * vec3(.92, .98, 1.08), rockGrey * max(cliff, max(gravel * .8, wet * .6)));
  groundTone *= vTint * mix(1., .5, wet) * climateTint;
  if (snowAmount > 0.) {
    // Schnee liegt auf flachen Stellen, auf Steinen und Kanten bleibt er dünn, an Steilwänden fällt er ab
    float drift = .5 + .5 * sin(q.x * .13 + sin(q.y * .1) * 2.2) * sin(q.y * .12 + sin(q.x * .08) * 1.7);
    float cover = snowAmount * smoothstep(.72, .93, slope.y + (ground.color.a - .5) * .1) * (1. - wet) * smoothstep(.02, .3, drift + .42 - ground.color.a * .55 - gravel * .12);
    vec3 snow = mix(vec3(.62, .7, .83), vec3(.86, .89, .94), .5 + .5 * drift + bump.y * .3);
    groundTone = mix(groundTone, snow, cover * .94);
    groundNormal = normalize(mix(groundNormal, slope, cover * .62));
    groundRough = mix(groundRough, .62, cover);
    groundCavity = mix(groundCavity, 1., cover * .7);
  }
  diffuseColor.rgb *= groundTone;
`;

/* ---------- Wasser ---------- */

function createWater(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const climate = CLIMATES[MAP.climate];
  // Wassertiefe der ganzen Karte als kleine Textur, für Uferfarbe und Schaum
  const size = 432;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const h = groundAt((((i % size) + 0.5) / size) * WORLD, ((Math.floor(i / size) + 0.5) / size) * WORLD);
    data[i * 4] = Math.max(0, Math.min(255, (WATER_LEVEL - h + 0.3) * 120));
  }
  const depths = new THREE.DataTexture(data, size, size);
  depths.magFilter = depths.minFilter = THREE.LinearFilter;
  depths.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms, time: seaTime, depths: { value: depths }, grid: { value: new THREE.Vector3(0, 0, 1) }, fine: { value: 1 }, skyTone: { value: new THREE.Color(1, 1, 1) },
      bounds: { value: MAP.islands ? new THREE.Vector2(-WORLD / 2, WORLD * 1.5) : new THREE.Vector2(0, WORLD) },
      shallowTone: { value: new THREE.Vector3(...climate.shallow) }, deepTone: { value: new THREE.Vector3(...climate.deep) },
      toSun: { value: new THREE.Vector3(...SUN.from).normalize() },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float mapSize;
      uniform sampler2D depths;
      uniform vec3 grid;
      uniform vec2 bounds;
      uniform float time;
      varying vec2 vWorldXZ;
      varying vec2 vUv;
      varying vec3 vPlace;
      varying float vAmount;
      ${SEA_WAVES}
      void main() {
        vec3 p = vec3(clamp(grid.xy + position.xz * grid.z, bounds.x, bounds.y), ${WATER_LEVEL.toFixed(3)}).xzy;
        vUv = p.xz / mapSize;
        float deep = texture2D(depths, vUv).r * 2.125 - .3;
        float amount = mix(${SEA.atShore.toFixed(3)}, 1., smoothstep(${SEA.shallow.toFixed(3)}, ${SEA.deep.toFixed(3)}, deep));
        // Wo das Gitter gröber wird als die Wellen, werden sie flacher
        amount *= smoothstep(7., 3.5, grid.z);
        vAmount = amount;
        vWorldXZ = p.xz;
        seaWave(p, amount, time);
        vPlace = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      #define FIRE_ALBEDO (c * .5 + vec3(.05))
      ${FOG_PARS}
      uniform sampler2D depths;
      uniform float fine;
      uniform vec3 skyTone;
      varying float vAmount;
      ${SEA_WAVES}
      uniform float time;
      uniform vec3 toSun;
      uniform vec3 shallowTone;
      uniform vec3 deepTone;
      varying vec2 vUv;
      varying vec3 vPlace;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
      }
      float waves(vec2 p) {
        // Die großen Wellen stecken in der Form, hier nur noch die Kräusel darauf
        float h = noise(p * 1.7 + vec2(-time * .5, time * .4)) * .4 + noise(p * 5.2 + vec2(time * .8, -time * .6)) * .17;
        return fine > .5 ? h + noise(p * 12. + vec2(-time * 1.1, time * .9)) * .05 : h;
      }
      void main() {
        float deep = texture2D(depths, vUv).r * 2.125 - .3;
        if (deep < -.05) discard;
        // Je Bildpunkt gerechnet, sonst flimmern die kurzen Wellen im groben Gitter
        vec3 crestAt = vec3(vWorldXZ.x, 0., vWorldXZ.y);
        vec3 swellNormal = seaWave(crestAt, vAmount, time);
        float lift = crestAt.y;
        vec2 e = vec2(.06, 0.);
        float h = waves(vWorldXZ);
        vec3 ripple = vec3(h - waves(vWorldXZ + e.xy), 0., h - waves(vWorldXZ + e.yx)) / .17;
        vec3 n = normalize(swellNormal * vec3(2.1, 1., 2.1) + ripple);
        vec3 view = normalize(cameraPosition - vPlace);
        float fresnel = .03 + .97 * pow(1. - max(0., dot(n, view)), 5.);
        vec3 bounce = reflect(-view, n);
        // Himmel: hell am Horizont, tiefblau oben, dazwischen ziehen Wolken als helle Flecken durch die Spiegelung
        float clouds = smoothstep(.45, .8, noise(vWorldXZ * .035 + bounce.xz * 1.4 + time * .015));
        vec3 sky = mix(vec3(.6, .63, .64), vec3(.15, .22, .3), smoothstep(0., .8, bounce.y)) + clouds * vec3(.13, .14, .15);
        sky *= skyTone;
        vec3 body = mix(shallowTone, deepTone, smoothstep(0., 1.05, deep));
        // Dünung: große, langsame Wellen auf offener See
        float swell = noise(vWorldXZ * .09 + vec2(time * .12, -time * .07));
        // Das Wasser selbst wird abends und nachts nur dunkler, die Farbe des Himmels liegt in der Spiegelung
        vec3 waterTone = mix(vec3(dot(skyTone, vec3(.3, .5, .2))), skyTone, .3);
        body *= (.7 + swell * .5) * waterTone;
        // Durch die Kämme scheint das Licht, in den Tälern ist das Wasser dunkler
        float crestLight = smoothstep(-.3, .38, lift);
        body = mix(body * .72, body * 1.25 + shallowTone * waterTone * .16, crestLight);
        vec3 c = mix(body, sky, fresnel + .1);
        c += skyTone * vec3(1., .88, .68) * pow(max(0., dot(bounce, toSun)), 260.) * 3.;
        // Brandung: Wellenkämme laufen zum Strand, werden heller und zerfallen, am Ufer bleibt ein weißer Saum
        float ragged = noise(vWorldXZ * 2.6 + time * .25) * .65 + noise(vWorldXZ * 7.5 - time * .4) * .35;
        float roll = fract(deep * 1.9 + time * .085 + noise(vWorldXZ * .16) * 1.3);
        float crest = smoothstep(.0, .05, roll) * smoothstep(.3, .05, roll) * smoothstep(.75, .1, deep) * smoothstep(.02, .1, deep);
        float rim = smoothstep(.2, .02, deep + (ragged - .5) * .2) * smoothstep(-.06, .02, deep);
        // Schaumkronen auf den höchsten Kämmen
        // als Streifen quer zur Laufrichtung, nur in Böen und nicht auf jeder Welle
        vec2 crestwise = vec2(dot(vWorldXZ, vec2(-.51, .86)) * .55, dot(vWorldXZ, vec2(.86, .51)) * 2.1 - time * 1.6);
        float gust = smoothstep(.5, .72, noise(vWorldXZ * .055 - time * .05));
        float cap = smoothstep(.16, .33, lift) * smoothstep(.56, .8, noise(crestwise) * .65 + noise(crestwise * 2.7 + 3.) * .35) * gust * .7;
        float foam = clamp(rim * .85 + crest * smoothstep(.3, .62, ragged) * .8 + cap, 0., 1.);
        c = mix(c, vec3(.8, .8, .76) * skyTone, foam * .78);
        float opacity = max(mix(.35, .97, smoothstep(0., .8, deep)), foam * .8) * smoothstep(-.05, .06, deep);
        gl_FragColor = vec4(c, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${FOG_FRAGMENT}
      }`,
  });
  // Gitter in Einheitsgröße, der Shader legt es unter die Kamera
  const water = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(new THREE.PlaneGeometry(SEA.grid, SEA.grid, SEA.grid, SEA.grid).rotateX(-Math.PI / 2), material);
  water.frustumCulled = false;
  water.name = 'gelaende';
  return water;
}
