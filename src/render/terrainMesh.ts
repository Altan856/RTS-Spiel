/** Geländemodell mit Farben, Bodentextur und Wasser. */
import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { CELL, fbm, grain, HEIGHT_SEGMENTS, heightAt, lakeField, rockField, WORLD } from '../map/terrain';
import { FOG_FRAGMENT, fogUniform, withFog } from './fog';

const color = (hex: string): THREE.Color => new THREE.Color(hex);

export class TerrainMesh {
  private readonly waterTime = { value: 0 };

  constructor(scene: THREE.Scene) {
    scene.add(createGround(), this.createWater());
  }

  update(dt: number): void {
    this.waterTime.value += dt;
  }

  private createWater(): THREE.Mesh {
    const material = new THREE.ShaderMaterial({
      uniforms: { fogMap: fogUniform, time: this.waterTime },
      transparent: true,
      vertexShader: `
        varying vec2 vWorldXZ;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.);
          vWorldXZ = p.xz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D fogMap;
        uniform float time;
        varying vec2 vWorldXZ;
        void main() {
          vec2 q = vWorldXZ;
          float a = sin(q.x * 1.3 + time * 1.1 + sin(q.y * .9 + time * .7) * 1.5)
                  * sin(q.y * 1.7 - time * .9 + sin(q.x * .7) * 1.4);
          float b = sin(q.x * 3.1 - time * 1.6 + a * 2.) * sin(q.y * 3.7 + time * 1.3);
          vec3 c = mix(vec3(.05, .33, .36), vec3(.16, .55, .54), a * .5 + .5);
          c += vec3(1., .8, .55) * smoothstep(.72, 1., a * .5 + b * .55) * .55;
          gl_FragColor = vec4(c, .86);
          ${FOG_FRAGMENT}
        }`,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(36, 30).rotateX(-Math.PI / 2), material);
    water.position.set(WORLD / 2, -0.75, WORLD / 2);
    return water;
  }
}

function createGround(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(WORLD, WORLD, HEIGHT_SEGMENTS, HEIGHT_SEGMENTS);
  g.rotateX(-Math.PI / 2);
  g.translate(WORLD / 2, 0, WORLD / 2);
  const p = g.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const layer = new THREE.Color();
  const sand = color('#c98f58');
  const lightSand = color('#e2b57c');
  const dirt = color('#a5683f');
  const grass = color('#6f7d3c');
  const wet = color('#7a5a3a');
  const strata = ['#a94f30', '#d8895a', '#8f4129', '#e6ad7c', '#b8603a'].map(color);
  const stratum = (k: number): THREE.Color => strata[((k % 5) + 5) % 5]!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const y = heightAt(x, z);
    p.setY(i, y);
    const n = fbm(x * 0.09 + 3, z * 0.09);
    const lake = lakeField(x / CELL, z / CELL);
    const rock = rockField(x / CELL, z / CELL);
    c.copy(sand)
      .lerp(lightSand, smoothstep(-0.4, 0.6, n))
      .lerp(dirt, smoothstep(0.15, 0.7, fbm(x * 0.035 + 20, z * 0.035)) * 0.7);
    if (lake > -1.1) c.lerp(grass, smoothstep(-0.95, -0.2, lake + n * 0.35) * 0.85);
    if (lake > -0.12) c.lerp(wet, smoothstep(-0.12, 0.1, lake));
    if (rock > -0.15) {
      // Gesteinsschichten nach Höhe
      const band = y * 1.05 + n * 1.2;
      const k = Math.floor(band);
      layer.copy(stratum(k)).lerp(stratum(k + 1), smoothstep(0.6, 1, band - k));
      c.lerp(layer, smoothstep(-0.1, 0.06, rock));
      if (rock > 0.55) c.lerp(lightSand, smoothstep(0.6, 0.85, rock) * 0.75);
    }
    c.multiplyScalar(0.93 + 0.14 * grain(i));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(p.count), 1));
  g.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: createGrainTexture(), roughness: 0.96 });
  const ground = new THREE.Mesh(g, withFog(material));
  ground.receiveShadow = ground.castShadow = true;
  return ground;
}

/** Feine Körnung mit kleinen Steinen. */
function createGrainTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) {
    const v = 222 + Math.random() * 33 - (Math.random() < 0.02 ? 45 : 0);
    image.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(90,60,40,${0.08 + Math.random() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * 256, Math.random() * 256, 1 + Math.random() * 4, 1 + Math.random() * 2, Math.random() * 3, 0, 7,
    );
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 16);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
