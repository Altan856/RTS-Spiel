/**
 * Nachbearbeitung: Die Szene wird mit vollem Helligkeitsumfang in eine Textur gezeichnet.
 * Danach kommen Leuchten um Feuer und Lampen, Filmkurve, Farbstimmung, Schärfe, Randabdunklung und feines Korn.
 */
import * as THREE from 'three';
import { BLOOM } from '../data/light';

export interface PostOptions {
  /** Kantenglättung: Messpunkte je Bildpunkt. */
  samples: number;
  bloom: boolean;
  sharpen: number;
}

const QUAD = new THREE.PlaneGeometry(2, 2);
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const LEVELS = 5;

function pass(fragment: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: fragment, uniforms, blending, depthTest: false, depthWrite: false, toneMapped: false });
}

export class PostProcess {
  private target: THREE.WebGLRenderTarget;
  private readonly chain: THREE.WebGLRenderTarget[] = [];
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>(QUAD);
  private readonly shrink: THREE.ShaderMaterial;
  private readonly grow: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private options: PostOptions = { samples: 4, bloom: true, sharpen: 0.25 };
  private readonly type: THREE.TextureDataType;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    // Drei Kanäle in 32 Bit: so schnell wie ein gewöhnliches Bild, aber mit echtem Helligkeitsumfang.
    this.type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.UnsignedInt101111Type : THREE.HalfFloatType;
    this.target = this.create(1, 1, 4, true);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.shrink = pass(`
      uniform sampler2D image; uniform vec2 texel; uniform float threshold; varying vec2 vUv;
      vec3 at(float x, float y) { return texture2D(image, vUv + vec2(x, y) * texel).rgb; }
      void main() {
        vec3 c = at(0., 0.) * .25 + (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .125
               + (at(-2., 0.) + at(2., 0.) + at(0., -2.) + at(0., 2.)) * .0625;
        if (threshold > 0.) {
          float peak = max(c.r, max(c.g, c.b));
          float soft = clamp(peak - threshold * .7, 0., threshold * .6);
          c *= max(soft * soft / (threshold * 1.2 + .0001), peak - threshold) / max(peak, .0001);
          c = min(c, vec3(12.));
        }
        gl_FragColor = vec4(c, 1.);
      }`, { image: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0 } });
    this.grow = pass(`
      uniform sampler2D image; uniform vec2 texel; uniform float amount; varying vec2 vUv;
      vec3 at(float x, float y) { return texture2D(image, vUv + vec2(x, y) * texel).rgb; }
      void main() {
        vec3 c = at(0., 0.) * 4. + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * 2. + at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.);
        gl_FragColor = vec4(c / 16. * amount, 1.);
      }`, { image: { value: null }, texel: { value: new THREE.Vector2() }, amount: { value: 1 } }, THREE.AdditiveBlending);
    this.finish = pass(`
      uniform sampler2D image; uniform sampler2D glow; uniform vec2 texel;
      uniform float bloom; uniform float sharpen; uniform float time;
      varying vec2 vUv;
      vec3 film(vec3 v) { vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      const mat3 TO = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
      const mat3 FROM = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
      void main() {
        vec3 c = texture2D(image, vUv).rgb;
        if (sharpen > 0.) {
          vec3 near = texture2D(image, vUv + vec2(texel.x, 0.)).rgb + texture2D(image, vUv - vec2(texel.x, 0.)).rgb
                    + texture2D(image, vUv + vec2(0., texel.y)).rgb + texture2D(image, vUv - vec2(0., texel.y)).rgb;
          vec3 detail = c - near * .25;
          c = max(vec3(0.), c + clamp(detail, -c * .5, c * .5) * sharpen);
        }
        if (bloom > 0.) c += texture2D(glow, vUv).rgb * bloom;
        c = clamp(FROM * film(TO * (c * 1.8)), 0., 1.);
        c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
        // Schatten etwas kühler, Lichter wärmer, sanfte S-Kurve
        float light = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(light), c, 1.07);
        c += mix(vec3(-.006, .002, .014), vec3(.012, .004, -.012), smoothstep(.1, .75, light));
        c = mix(c, c * c * (3. - 2. * c), .16);
        vec2 q = vUv - .5;
        c *= 1. - dot(q, q) * .34;
        float grain = fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5;
        gl_FragColor = vec4(c + grain * .016, 1.);
      }`, {
      image: { value: null }, glow: { value: null }, texel: { value: new THREE.Vector2() },
      bloom: { value: 0 }, sharpen: { value: 0 }, time: { value: 0 },
    });
  }

  /** Übersetzt alle Shader der Szene, ohne etwas zu zeichnen oder Texturen hochzuladen. */
  compile(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.setRenderTarget(this.target);
    this.renderer.compile(scene, camera);
    this.renderer.setRenderTarget(null);
  }

  private create(width: number, height: number, samples: number, depth: boolean): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(width, height, {
      type: this.type, format: this.type === THREE.HalfFloatType ? THREE.RGBAFormat : THREE.RGBFormat, samples, depthBuffer: depth, stencilBuffer: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    });
  }

  /** Größe in echten Bildpunkten. */
  resize(width: number, height: number, options: PostOptions): void {
    const changed = options.samples !== this.options.samples || options.bloom !== this.options.bloom;
    this.options = options;
    if (!changed && this.target.width === width && this.target.height === height && this.chain.length > 0 === options.bloom) return;
    this.target.dispose();
    this.target = this.create(width, height, options.samples, true);
    for (const t of this.chain) t.dispose();
    this.chain.length = 0;
    if (!options.bloom) return;
    for (let i = 0, [w, h] = [width, height]; i < LEVELS; i++) {
      [w, h] = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
      this.chain.push(this.create(w, h, 0, false));
    }
  }

  private run(material: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null): void {
    material.uniforms.image!.value = from.texture;
    material.uniforms.texel!.value.set(1 / from.width, 1 / from.height);
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    const { renderer, chain, finish } = this;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    chain.forEach((to, i) => {
      this.shrink.uniforms.threshold!.value = i ? 0 : BLOOM.from;
      this.run(this.shrink, i ? chain[i - 1]! : this.target, to);
    });
    for (let i = chain.length - 1; i > 0; i--) {
      this.grow.uniforms.amount!.value = BLOOM.spread;
      this.run(this.grow, chain[i]!, chain[i - 1]!);
    }
    finish.uniforms.glow!.value = chain[0]?.texture ?? null;
    finish.uniforms.bloom!.value = chain.length ? BLOOM.strength : 0;
    finish.uniforms.sharpen!.value = this.options.sharpen;
    finish.uniforms.time!.value = (finish.uniforms.time!.value + 1.37) % 97;
    this.run(finish, this.target, null);
    renderer.autoClear = clear;
  }
}
