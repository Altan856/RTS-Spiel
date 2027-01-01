/**
 * Erdfontänen: Wo eine Granate einschlägt, schießen Strahlen aus Erdballen hoch, hängen kurz und fallen zurück, am Boden rollt Staub nach außen.
 * Jede Fontäne besteht aus denselben Ballen, nur anders gedreht und gestreut. Flug und Größe rechnet der Vertex-Shader.
 */
import * as THREE from 'three';
import { FOUNTAINS } from '../data/animation';
import { spriteTexture } from './particles';

export class Fountains {
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  private readonly waiting: { at: number; x: number; y: number; z: number; size: number; tint: THREE.Color }[] = [];
  private next = 0;
  private time = 0;

  constructor(scene: THREE.Scene) {
    const n = FOUNTAINS.most;
    // Ballen: Ecke, Strahl, Stelle im Strahl (−1 = Bodenstaub), Zufall
    const { jets, puffs, dust } = FOUNTAINS;
    const corner: number[] = [], kind: number[] = [], index: number[] = [];
    const ball = (jet: number, along: number): void => {
      const [first, r] = [corner.length / 3, Math.random()];
      for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
        corner.push(x, y, 0);
        kind.push(jet, along, r);
      }
      index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    };
    for (let i = 0; i < dust; i++) ball(i / dust, -1);
    // Von unten nach oben, so liegen die hellen Spitzen vorn
    for (let k = 0; k < puffs; k++) for (let j = 0; j < jets; j++) ball(j, (k + 1) / puffs);
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(corner, 3));
    this.geometry.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 3));
    this.geometry.setIndex(index);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-999), 4).setUsage(THREE.DynamicDrawUsage);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('iPlace', this.place);
    this.geometry.setAttribute('iLook', this.look);
    this.geometry.setAttribute('iTint', this.tint);
    this.geometry.instanceCount = n;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time: { value: 0 }, daylight: { value: new THREE.Color(1, 1, 1) }, sprites: { value: spriteTexture() } },
      vertexShader: `
        attribute vec3 kind;
        attribute vec4 iPlace; // Ort und Zeitpunkt
        attribute vec2 iLook;  // Größe, Zufall
        attribute vec3 iTint;
        uniform float time;
        varying vec2 vQ;
        varying vec4 vLook; // Bild, Cosinus, Sinus, Deckkraft
        varying vec3 vTint;
        varying float vGlow;
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() {
          float t = (time - iPlace.w) / ${FOUNTAINS.seconds.toFixed(2)};
          if (t < 0. || t > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float s = iLook.x, seed = iLook.y, r = kind.z;
          float r2 = fract(r * 17.3 + seed), r3 = fract(r * 41.7 + seed * 3.1);
          vec3 p;
          float size, alpha, tone;
          if (kind.y < 0.) {
            // Staub rollt flach nach außen und bleibt am längsten
            float a = kind.x * 6.283 + r * 1.2 + seed;
            float far = (.12 + .62 * sqrt(t)) * (.55 + .6 * r2);
            p = vec3(cos(a) * far, .05 + .1 * t * r3, sin(a) * far) * s;
            size = s * (.16 + .42 * sqrt(t));
            alpha = .5 * smoothstep(0., .05, t) * (1. - smoothstep(.35, 1., t));
            tone = 1.45;
          } else {
            float j = kind.x, k = kind.y;
            float h1 = hash(vec2(j + 1.3, seed * 9.1)), h2 = hash(vec2(seed * 7.7, j + 5.1)), h3 = hash(vec2(j * 3.1, seed * 4.3));
            float a = j / ${FOUNTAINS.jets.toFixed(1)} * 6.283 + h1 * 1.1 + seed;
            // Der mittlere Strahl steigt am höchsten, die äußeren neigen sich
            float lean = j < .5 ? .05 : .16 + .42 * h2;
            float force = (j < .5 ? 1.1 : .62 + .45 * h3) * (.22 + .78 * k) * (.93 + .14 * r2);
            float up = force * (3.5 * t - 3.5 * t * t * (1.12 - .2 * k)) * 1.5;
            float out_ = lean * force * (1. - exp(-3.2 * t)) * 1.45;
            p = vec3(cos(a) * out_ + (r3 - .5) * .07 * (1. + 3. * t), max(up, .02), sin(a) * out_ + (r2 - .5) * .07 * (1. + 3. * t)) * s;
            size = s * (.05 + .07 * r3 + (.07 + .2 * k * k) * sqrt(t));
            alpha = .96 * smoothstep(0., .03, t) * (1. - smoothstep(.42 + .3 * r, .8 + .2 * r, t)) * smoothstep(-.12, .04, up);
            tone = mix(.62, 1.22, k) * (.75 + .5 * r2);
          }
          float turn = r * 40. + seed * 5. + (r2 - .5) * t * 2.5;
          vLook = vec4(1. + step(.5, r3), cos(turn), sin(turn), alpha);
          vTint = iTint * tone;
          vGlow = smoothstep(.13, .0, t) * (kind.y < 0. ? .5 : 1.2 - kind.y * .8);
          vQ = position.xy;
          vec4 v = viewMatrix * vec4(iPlace.xyz + p, 1.);
          v.xy += position.xy * size;
          // Etwas zur Kamera, damit Ballen nicht im Boden abgeschnitten werden
          v.z += size * .45;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        uniform vec3 daylight;
        uniform sampler2D sprites;
        varying vec2 vQ;
        varying vec4 vLook;
        varying vec3 vTint;
        varying float vGlow;
        void main() {
          vec2 q = vec2(vQ.x, -vQ.y);
          vec2 r = mat2(vLook.y, vLook.z, -vLook.z, vLook.y) * q;
          if (max(abs(r.x), abs(r.y)) > .5) discard;
          vec4 s = texture2D(sprites, vec2((r.x + .5 + floor(vLook.x + .5)) / 4., r.y + .5));
          float a = min(1., s.r * 1.35) * vLook.w;
          if (a < .01) discard;
          vec2 n = mat2(vLook.y, -vLook.z, vLook.z, vLook.y) * (s.gb * 2. - 1.);
          float sun = clamp(.42 + dot(n, vec2(-.5, -.62)) + dot(q, vec2(-.35, -.6)), 0., 1.3);
          vec3 c = vTint * mix(vec3(.4, .44, .52), vec3(2.1, 1.95, 1.7), sun);
          gl_FragColor = vec4(c * daylight + vec3(3.2, 1.25, .3) * vGlow * s.r, a);
        }`,
    });
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
  }

  setDaylight(color: THREE.Color): void {
    this.material.uniforms.daylight!.value.copy(color);
  }

  /** `size`: Höhe in Einheiten. `delay`: Sekunden bis dahin. */
  add(x: number, y: number, z: number, size: number, tint: THREE.Color, delay = 0): void {
    if (delay > 0) {
      this.waiting.push({ at: this.time + delay, x, y, z, size, tint });
      return;
    }
    const i = this.next;
    this.next = (this.next + 1) % FOUNTAINS.most;
    this.place.setXYZW(i, x, y, z, this.time);
    this.look.setXY(i, size, Math.random() * 10);
    this.tint.setXYZ(i, tint.r, tint.g, tint.b);
    this.place.needsUpdate = this.look.needsUpdate = this.tint.needsUpdate = true;
  }

  update(dt: number): void {
    this.time += dt;
    this.material.uniforms.time!.value = this.time;
    for (let i = this.waiting.length; i--; ) {
      const e = this.waiting[i]!;
      if (e.at > this.time) continue;
      this.waiting.splice(i, 1);
      this.add(e.x, e.y, e.z, e.size, e.tint);
    }
  }

  clear(): void {
    for (let i = 0; i < FOUNTAINS.most; i++) this.place.setW(i, -999);
    this.place.needsUpdate = true;
    this.waiting.length = 0;
  }
}
