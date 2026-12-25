/** Himmel und Wüstenboden als Umgebungslicht. Lack, Glas und Metall spiegeln diese Umgebung. */
import * as THREE from 'three';

export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 up = mix(vec3(.95, .78, .56), vec3(.3, .47, .72), smoothstep(.0, .55, d.y));
          vec3 down = mix(vec3(.62, .4, .22), vec3(.3, .18, .1), smoothstep(.0, -.7, d.y));
          vec3 c = mix(down, up, smoothstep(-.04, .05, d.y));
          float sun = max(0., dot(d, normalize(vec3(-46., 62., 26.))));
          c += vec3(1., .82, .55) * (pow(sun, 90.) * 9. + pow(sun, 8.) * .5);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  const scene = new THREE.Scene().add(sky);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, 0.02);
  generator.dispose();
  return texture;
}
