/** Läuft im Headless-Browser: berechnet einen Feuerball aus Rauschwolken, Bild für Bild aus Sicht der Spielkamera. */
import * as THREE from 'three';
import { CAMERA_PITCH, SUN } from '../../src/data/light';
import type { BlastLook } from './blast.ts';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
const toSun = new THREE.Vector3(...SUN.from).normalize();
const material = new THREE.ShaderMaterial({
  blending: THREE.NoBlending,
  uniforms: { time: { value: 0 }, toSun: { value: toSun }, part: { value: 0 },
    grow: { value: new THREE.Vector3() }, rise: { value: 0 }, stem: { value: 0 }, spikes: { value: 0 }, heat: { value: new THREE.Vector3() },
    dark: { value: new THREE.Vector3() }, pale: { value: new THREE.Vector3() }, seed: { value: 0 }, fadeFrom: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }',
  fragmentShader: `
    varying vec2 vUv;
    uniform float time;
    uniform float part;
    uniform vec3 toSun;
    uniform vec3 grow;
    uniform float rise;
    uniform float stem;
    uniform float spikes;
    uniform vec3 heat;
    uniform vec3 dark;
    uniform vec3 pale;
    uniform float seed;
    uniform float fadeFrom;
    float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x);
      f = f * f * (3. - 2. * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) {
      float v = 0., a = .5;
      for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat3(.0, 1.6, 1.2, -1.6, .72, -.96, -1.2, -.96, 1.28) * p + 3.1; a *= .5; }
      return v;
    }
    // Wolke: dehnt sich erst schlagartig, dann langsam aus, steigt auf und rollt sich ein
    float radius() { return .08 + grow.x * (1. - exp(-grow.y * time)) + grow.z * time; }
    vec3 middle() { return vec3(0., .12 + rise * pow(time, .75), 0.); }
    float cloud(vec3 p, out float inside) {
      vec3 q = p - middle();
      float R = radius();
      float roll = fbm(vec3(q.x, q.y - time * .7, q.z) * (5.4 - time * 1.4) + 5. + seed);
      float bumps = fbm(q * 9. + seed - vec3(0., time * 2.2, 0.));
      // Stiel, der den Pilz mit dem Boden verbindet
      float trunk = R * stem - length(q.xz) - max(0., q.y) * 2.;
      // Strahlen aus Erde und Splittern, die vom Zentrum wegschießen
      float ray = pow(noise(normalize(q + 1e-4) * 6.5 + seed), 2.5) * spikes * smoothstep(-.12, .12, q.y + .1);
      float ball = R * (1. + ray) - length(q * vec3(1., 1.12 - stem * .3, 1.));
      float d = max(ball, min(trunk, .12)) + (roll - .5) * .62 * (.45 + time * .7) + (bumps - .5) * .2;
      inside = d;
      return smoothstep(0., .07 + time * .1, d) * smoothstep(-.02, .05, p.y);
    }
    vec3 glow(float h) {
      vec3 c = mix(vec3(.35, .02, .0), vec3(1., .28, .03), smoothstep(0., .45, h));
      c = mix(c, vec3(1., .72, .3), smoothstep(.5, 1., h));
      return mix(c, vec3(1., .95, .8), smoothstep(.95, 1.45, h));
    }
    void main() {
      float p = ${CAMERA_PITCH.toFixed(3)};
      vec3 view = vec3(0., -sin(p), -cos(p));
      vec3 up = vec3(0., cos(p), -sin(p));
      // Bildausschnitt 1,35 breit, Standpunkt bei 28 % der Höhe
      vec3 o = vec3((vUv.x - .5) * 1.35, 0., 0.) + up * (vUv.y - .28) * 1.35 - view * 1.2;
      vec3 c = vec3(0.);
      float open = 1.;
      const int STEPS = 56;
      float ds = 2.2 / float(STEPS);
      float fade = 1. - smoothstep(fadeFrom, 1., time);
      float jitter = hash(vec3(gl_FragCoord.xy, time * 91.));
      for (int i = 0; i < STEPS; i++) {
        vec3 at = o + view * (float(i) + jitter) * ds;
        if (at.y < 0. || open < .02) break;
        if (length(at - middle()) > .95) continue;
        float inside;
        float d = cloud(at, inside) * fade;
        if (d < .01) continue;
        float shade = 0.;
        for (int k = 1; k <= 4; k++) { float unused; shade += cloud(at + toSun * float(k) * .075, unused); }
        float light = exp(-shade * .85);
        float ash = fbm(at * 5. + 20.);
        vec3 smoke = mix(dark, pale, smoothstep(.3, 1.1, time + (ash - .5) * .5));
        vec3 lit = smoke * (vec3(1.9, 1.65, 1.35) * light + vec3(.3, .34, .4));
        // Glut sitzt in den Falten und erlischt von außen nach innen
        float folds = fbm(vec3(at.x, at.y - time * 1.1, at.z) * 6.5 + 11. + seed);
        float h = heat.x - time * heat.y + (folds - .5) * 2.1 + min(inside, .25) * 1.6;
        lit += glow(h) * smoothstep(.05, .9, h) * heat.z;
        float a = 1. - exp(-d * ds * 26.);
        c += open * a * lit;
        open *= 1. - a;
      }
      float alpha = 1. - open;
      // Farbe und Deckkraft getrennt ausgeben, Farbe ist mit der Deckkraft verrechnet
      gl_FragColor = part < .5 ? vec4(pow(c / 3., vec3(1. / 2.2)), 1.) : vec4(vec3(alpha), 1.);
    }`,
});
const scene = new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material));
const camera = new THREE.Camera();

function renderBlast(time: number, size: number, look: BlastLook): [color: string, alpha: string] {
  for (const [name, value] of Object.entries(look)) {
    const u = material.uniforms[name]!;
    if (typeof value === 'number') u.value = value;
    else (u.value as THREE.Vector3).fromArray(value as number[]);
  }
  renderer.setSize(size, size, false);
  material.uniforms.time!.value = time;
  const shot = (part: number): string => {
    material.uniforms.part!.value = part;
    renderer.render(scene, camera);
    return canvas.toDataURL('image/png');
  };
  return [shot(0), shot(1)];
}
declare global {
  interface Window {
    renderBlast?: typeof renderBlast;
  }
}
window.renderBlast = renderBlast;
