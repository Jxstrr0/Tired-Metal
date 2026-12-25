// Shared pieces for the 3D places: the same dice every time, flat paint, sky, light and trees.
import * as T from 'three';
let sd = 5; export const seed = n => { sd = n; };
export const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
export const std = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .95, flatShading: true, ...o });
export function sky(top, low) {
  const m = new T.ShaderMaterial({ side: 1, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color(top) }, b: { value: new T.Color(low) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.,.55,p.y)),1.);\n#include <colorspace_fragment>\n}' });
  const s = new T.Mesh(new T.SphereGeometry(4500, 20, 12), m); s.frustumCulled = false; return s;
}
export function lights(scene, size) {
  const h = new T.HemisphereLight('#dcefff', '#6d7a55', 1.7), s = new T.DirectionalLight('#fff0d2', 2.9); s.position.set(-40, 70, 45); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); Object.assign(s.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 400 }); s.shadow.bias = -.0006; s.shadow.normalBias = .05; scene.add(h, s, s.target); return { h, s };
}
export const treeGeo = () => { const g = new T.ConeGeometry(1, 1, 6); g.translate(0, .5, 0); return g; };
