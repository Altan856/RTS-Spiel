/** Material für alle Modelle mit gebackenen Texturen: Farbe, Verdeckung, Relief, Rauheit und Metall. */
import * as THREE from 'three';
import { TEAM_COLOR_TYPES, TEAM_COLORS, type TeamColor } from '../data/teamColors';
import { MAX_TEAMS } from '../sim/types';
import { type Deform, withFog } from './fog';

/** Lackfarbe jeder Seite. Alle Materialien teilen sich diese Werte, ein Wechsel wirkt sofort überall. */
export const TEAM_PAINT: readonly { value: THREE.Color }[] = TEAM_COLOR_TYPES.slice(0, MAX_TEAMS).map((c) => ({ value: new THREE.Color(TEAM_COLORS[c].paint) }));
const teamPaints = { value: TEAM_PAINT.map((p) => p.value) };
/** Lackierung je Seite, Nummer aus `FINISHES` in `src/data/shop.ts`. */
const teamFinish = { value: TEAM_PAINT.map(() => 0) };
export function setFinish(team: number, finish: number): void {
  teamFinish.value.fill(0);
  teamFinish.value[team] = Math.max(0, finish);
}

export function setTeamColors(colors: readonly TeamColor[]): void {
  colors.forEach((c, i) => TEAM_PAINT[i]!.value.set(TEAM_COLORS[c].paint));
}

export interface SurfaceMaps {
  /** RGB Farbe, A Verdeckung (Schatten in Ecken). */
  color: THREE.Texture;
  /** RG Relief, B Rauheit, A Metall. */
  relief: THREE.Texture;
}

export interface SurfaceOptions {
  deform?: Deform;
  /** Zeigt Brandspuren und Löcher nach dem Wert `vDamage` (0 bis 1), den die Bewegung im Shader liefert. */
  damage?: boolean;
  /** Ausgebranntes Wrack. */
  burnt?: boolean;
  /** Helle Wände nehmen die Farbe `vWall` an (rgb und Deckkraft), die die Bewegung im Shader liefert. */
  walls?: boolean;
  /** Bruchstück eines einstürzenden Gebäudes: Gezeigt wird nur der Teil, den `vShard` nennt, mit gezackten Kanten. */
  shards?: boolean;
}

/** Wird beim Start einmal gesetzt, vor dem ersten Material. */
let environment: THREE.Texture | null = null;
export function setEnvironment(texture: THREE.Texture): void {
  environment = texture;
}

/** Reicht die Farbe der Seite aus dem Stapel an den Shader weiter, dort heißt sie `teamPaint`. */
export function teamPaintPatch(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }): void {
  shader.uniforms.teamPaints = teamPaints;
  shader.vertexShader = `uniform vec3 teamPaints[${MAX_TEAMS}];\nattribute float iTeam;\nflat varying vec3 teamPaint;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nteamPaint = teamPaints[int(iTeam + .5)];')}`;
  shader.fragmentShader = `flat varying vec3 teamPaint;\n${shader.fragmentShader}`;
}

export function surfaceMaterial(maps: SurfaceMaps, o: SurfaceOptions = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map: maps.color, normalMap: maps.relief, roughness: 1, metalness: 1, envMap: environment, envMapIntensity: 0.55,
    // Verdeckte Unterseiten fehlen im Modell, deshalb müssen für den Schatten beide Seiten zählen.
    shadowSide: THREE.DoubleSide,
  });
  material.userData.teamPaint = true;
  return withFog(material, o.deform, {
    key: o.burnt ? 'oberflaeche-verbrannt' : o.shards ? (o.walls ? 'oberflaeche-bruch-haus' : 'oberflaeche-bruch') : o.walls ? 'oberflaeche-haus' : o.damage ? 'oberflaeche-schaden' : 'oberflaeche',
    patch: (shader) => {
      shader.uniforms.teamPaints = teamPaints;
      shader.uniforms.teamFinish = teamFinish;
      // Ohne Stapel (Vorschaubilder) fehlt iTeam, dann gilt die erste Seite
      shader.vertexShader = `uniform vec3 teamPaints[${MAX_TEAMS}];\nattribute float iTeam;\nuniform float teamFinish[${MAX_TEAMS}];\nflat varying vec3 teamPaint;\nflat varying float vFinish;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nteamPaint = teamPaints[int(iTeam + .5)]; vFinish = teamFinish[int(iTeam + .5)];').replace('vec3 transformed = deformed;', 'vec3 transformed = deformed;\nteamPaint = teamPaints[int(iTeam + .5)]; vFinish = teamFinish[int(iTeam + .5)];')}`;
      shader.fragmentShader = `flat varying vec3 teamPaint;\nflat varying float vFinish;\n${FINISH}${shader.fragmentShader}`;
      if (o.damage) shader.fragmentShader = DAMAGE_NOISE + shader.fragmentShader;
      if (o.shards) shader.fragmentShader = `flat varying vec4 vShard;\n${DAMAGE_NOISE.replace('varying float vDamage;', '')}${shader.fragmentShader}`;
      if (o.walls) shader.fragmentShader = `flat varying vec4 vWall;\n${shader.fragmentShader}`;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `${o.shards ? SHARD_CUT : ''}
          vec4 baseSample = texture2D(map, vMapUv);
          vec4 reliefSample = texture2D(normalMap, vNormalMapUv);
          float cavity = baseSample.a;
          // Magenta in der Textur steht für die Teamfarbe (TEAM_KEY in tools/models/surface.ts).
          float key = max(0., min(baseSample.r, baseSample.b) - baseSample.g - .004);
          baseSample.rgb = max(baseSample.rgb - vec3(key, 0., key), 0.) * (1. - min(key * 1.5, .8)) + painted(teamPaint, vMapUv, vFinish) * key * 1.45;
          ${o.walls ? WALLS : ''}
          ${o.burnt ? BURNT : 'diffuseColor.rgb *= baseSample.rgb;'}
          ${o.damage ? DAMAGED : ''}${o.shards ? SHARD_EDGE : ''}`,
        )
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${o.burnt ? 'mix(.8, 1., reliefSample.b)' : o.damage ? 'mix(reliefSample.b, 1., burn)' : 'reliefSample.b'};`)
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = reliefSample.a${o.burnt ? ' * .35' : o.damage ? ' * (1. - burn * .8)' : ''};`)
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 reliefNormal = vec3(reliefSample.xy * 2. - 1., 0.);
          reliefNormal.z = sqrt(max(0., 1. - dot(reliefNormal.xy, reliefNormal.xy)));
          normal = normalize(tbn * reliefNormal);`,
        )
        .replace(
          '#include <aomap_fragment>',
          `reflectedLight.indirectDiffuse *= cavity;
          reflectedLight.indirectSpecular *= cavity * cavity;
          reflectedLight.directDiffuse *= mix(1., cavity, .4);
          reflectedLight.directSpecular *= cavity;`,
        );
    },
  });
}

/** Muster auf der Teamfarbe, Reihenfolge wie `FINISHES`. Rechnet in Texturlagen, damit es am Fahrzeug klebt. */
const FINISH = `
vec3 painted(vec3 paint, vec2 uv, float finish) {
  if (finish < .5) return paint;
  vec2 q = uv * 150.;
  if (finish < 1.5) return mix(paint, vec3(.82, .85, .88), step(.62, fract(q.x * .8 + q.y * .8)));
  if (finish < 2.5) return mix(paint, vec3(.03, .035, .045), mod(floor(q.x * 1.2) + floor(q.y * 1.2), 2.));
  if (finish < 3.5) {
    vec2 c = floor(q * 2.2);
    float n = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
    return paint * (n < .33 ? .32 : n < .66 ? .7 : 1.18);
  }
  if (finish < 4.5) return mix(paint, vec3(.78, .5, .1), step(.72, fract(q.x * .5)) + step(.72, fract(q.y * .5)) * .6);
  float frost = fract(sin(dot(floor(q * 5.), vec2(39.34, 11.13))) * 24634.63);
  return mix(paint, vec3(.7, .86, .95), .35 + .5 * frost);
}
`;

/** Nur helle, wenig gesättigte Flächen sind Wand: Glas, Ziegel, Markisen und Holz behalten ihre Farbe. */
const WALLS = `
  float wallLight = dot(baseSample.rgb, vec3(.3, .55, .15));
  float wallGrey = (max(baseSample.r, max(baseSample.g, baseSample.b)) - min(baseSample.r, min(baseSample.g, baseSample.b))) / max(.02, max(baseSample.r, max(baseSample.g, baseSample.b)));
  float isWall = smoothstep(.14, .32, wallLight) * (1. - smoothstep(.42, .62, wallGrey)) * vWall.a;
  baseSample.rgb = mix(baseSample.rgb, vWall.rgb * wallLight * 1.75, isWall);`;

/** Verrußt, mit hellerer Asche auf manchen Flächen. */
const BURNT = `
  float ash = dot(baseSample.rgb, vec3(.33));
  diffuseColor.rgb *= mix(vec3(.018, .015, .013), vec3(.13, .105, .085), smoothstep(.12, .5, ash) * cavity);`;

const DAMAGE_NOISE = `
varying float vDamage;
varying vec3 vLocal;
float hash13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

/** Bei Schiffen (vierter Wert negativ) teilt eine Querebene den Rumpf: Hälfte (-1 Heck, 1 Bug) und Lage des Bruchs.
 * `vShard`: Seite in x und z (-1 oder 1), Stockwerk und Zahl der Stockwerke (Einer und Zehner), Höhe eines Stockwerks. */
const SHARD_CUT = `
  vec3 jag = vec3(noise3(vLocal * 1.6), noise3(vLocal * 1.6 + 19.), noise3(vLocal * 1.6 + 43.)) - .5;
  vec3 cut = vLocal + jag * 1.5;
  float floors = floor(vShard.z / 10. + .01);
  float level = clamp(floor(cut.y / vShard.w), 0., floors - 1.);
  bool hullCut = vShard.w < 0.;
  if (hullCut) { if ((cut.z - vShard.z) * vShard.x < 0.) discard; }
  else if (cut.x * vShard.x < 0. || cut.z * vShard.y < 0. || abs(level - mod(vShard.z, 10.)) > .5) discard;`;
/** Bruchkanten und das Innere sind dunkel und staubig, der Rest ist verrußt. */
const SHARD_EDGE = `
  float near = hullCut ? abs(cut.z - vShard.z) * .5 : min(min(abs(cut.x), abs(cut.z)), abs(fract(cut.y / vShard.w + .5) - .5) * vShard.w + step(floors, 1.5) * 9.);
  diffuseColor.rgb *= mix(vec3(.42, .38, .34), vec3(.95), smoothstep(.25, .7, noise3(vLocal * 1.1 + 5.)));
  diffuseColor.rgb = mix(vec3(.2, .175, .15), diffuseColor.rgb, smoothstep(.02, .16, near));
  if (!gl_FrontFacing) diffuseColor.rgb = vec3(.075, .065, .058);`;

/** Ruß, der sich mit dem Schaden ausbreitet, darin durchschlagene Stellen mit glimmendem Rand. */
const DAMAGED = `
  float burn = 0.;
  if (vDamage > .01) {
    float n = noise3(vLocal * .95 + 7.) * .56 + noise3(vLocal * 2.6) * .29 + noise3(vLocal * 7.) * .15;
    float edge = mix(.86, .5, vDamage);
    burn = smoothstep(edge - .1, edge + .1, n);
    float hole = smoothstep(edge + .13, edge + .15, n);
    float ember = smoothstep(edge + .1, edge + .135, n) * (1. - hole);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.17, .15, .135), burn * .92);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .01, .009), hole);
    totalEmissiveRadiance += vec3(1., .28, .05) * ember * smoothstep(.5, 1., vDamage) * noise3(vLocal * 1.7 + 3.) * .55;
  }`;
