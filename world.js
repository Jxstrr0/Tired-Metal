// The two places: the airstrip (design, test flight, storms) and the little map where the fleet works.
import * as T from 'three';
import { ROUTES } from './sim.js';
let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, std = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .95, flatShading: true, ...o });
function sky(top, low) {
  const m = new T.ShaderMaterial({ side: 1, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color(top) }, b: { value: new T.Color(low) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.,.55,p.y)),1.);\n#include <colorspace_fragment>\n}' });
  const s = new T.Mesh(new T.SphereGeometry(4500, 20, 12), m); s.frustumCulled = false; return s;
}
function lights(scene, size) {
  const h = new T.HemisphereLight('#dcefff', '#6d7a55', 1.7), s = new T.DirectionalLight('#fff0d2', 2.9); s.position.set(-40, 70, 45); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); Object.assign(s.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 400 }); s.shadow.bias = -.0006; s.shadow.normalBias = .05; scene.add(h, s, s.target); return { h, s };
}
const treeGeo = () => { const g = new T.ConeGeometry(1, 1, 6); g.translate(0, .5, 0); return g; };
export function makeStrip() {
  const scene = new T.Scene(), dome = sky('#2f86cf', '#d6ecf5'); scene.add(dome); scene.fog = new T.Fog('#cfe6ef', 350, 2300);
  const L = lights(scene, 26), ground = new T.Mesh(new T.CircleGeometry(4400, 48), std('#7f9a52')); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const dyn = new T.Group(); scene.add(dyn);
  // hills far away
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, h = new T.Mesh(new T.ConeGeometry(420 + rnd() * 320, 90 + rnd() * 170, 7), std(i % 2 ? '#5f8a72' : '#6f98a0')); h.position.set(Math.cos(a) * 2300, 0, Math.sin(a) * 2300); scene.add(h); }
  const cl = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: '#fff', roughness: 1, flatShading: true, emissive: '#9fb6c6', emissiveIntensity: .35 }), 90), o = new T.Object3D();
  for (let i = 0; i < 18; i++) { const x = (rnd() - .4) * 3200, z = (rnd() - .5) * 2800, y = 260 + rnd() * 200; for (let j = 0; j < 5; j++) { o.position.set(x + (j - 2) * 34, y + rnd() * 10, z + rnd() * 30); o.scale.set(34 + rnd() * 26, 13 + rnd() * 12, 26 + rnd() * 16); o.updateMatrix(); cl.setMatrixAt(i * 5 + j, o.matrix); } } scene.add(cl);
  const api = { scene, len: 800, end: 0, sun: L.s, trees: [],
    set(r) {
      dyn.traverse(m => m.geometry?.dispose()); dyn.clear(); sd = 11 + ROUTES.indexOf(r) * 91; api.len = r.strip; const len = r.strip;
      ground.material.color.set(r.id === 'point' ? '#a9b48e' : r.id === 'river' ? '#8aa654' : '#7f9a52');
      const flat = (w, h, c, x, z, y) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), std(c, { polygonOffset: true, polygonOffsetFactor: -y * 40 })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; dyn.add(m); return m; };
      flat(len + 90, 64, r.soft ? '#9aa35f' : '#93ad5c', len / 2 - 25, 0, .02); flat(len + 60, 30, r.soft ? '#c0a27c' : '#4b5058', len / 2 - 30, 0, .05);
      if (r.soft) for (let i = 0; i < 90; i++) flat(2 + rnd() * 7, 1 + rnd() * 2, rnd() < .5 ? '#ad8f69' : '#d0b590', rnd() * len - 20, (rnd() - .5) * 26, .07);
      else for (let x = 0; x < len; x += 40) flat(18, .9, '#f4f4ee', x, 0, .08);
      flat(5, 30, '#d9352b', len - 3, 0, .1); flat(5, 30, '#fff', len - 9, 0, .1);
      // a post every 100 m, both sides
      const n = Math.floor(len / 100) * 2, posts = new T.InstancedMesh(new T.BoxGeometry(.8, 2.2, .8), std('#f28a1e'), n); for (let i = 0; i < n; i++) { o.position.set((Math.floor(i / 2) + 1) * 100, 1.1, i % 2 ? 17 : -17); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); posts.setMatrixAt(i, o.matrix); } dyn.add(posts);
      // trees: beside the strip, and a wall of them past the end
      const N = 1500, tr = new T.InstancedMesh(treeGeo(), std('#fff'), N), C = new T.Color(); api.trees = [];
      for (let i = 0; i < N; i++) { let x, z; if (i < 170) { x = len + 75 + rnd() * 130; z = (rnd() - .5) * 230; if (z > 7 && z < 45 && x < len + 150) z += 45; } else if (i < 700) { x = rnd() * (len + 700) - 350; z = (rnd() < .5 ? -1 : 1) * (52 + rnd() ** 1.6 * 300); if (z > 0 && x < 170 && x > -150) z += 45; } else { const a = rnd() * 6.283, d = 420 + rnd() * 1500; x = len / 2 + Math.cos(a) * d; z = Math.sin(a) * d; if (Math.abs(z) < 60) z += 130; }
        const h = 9 + rnd() * 11; o.position.set(x, 0, z); o.scale.set(h * .27, h, h * .27); o.updateMatrix(); tr.setMatrixAt(i, o.matrix); tr.setColorAt(i, C.setHSL(.36 + rnd() * .05, .34, r.id === 'point' ? .3 + rnd() * .1 : .2 + rnd() * .09)); }
      dyn.add(tr); api.tr = tr;
      for (let i = 0; i < 12; i++) { const w = new T.Mesh(new T.CircleGeometry(60 + rnd() * 170, 14), new T.MeshStandardMaterial({ color: '#4c9cc4', roughness: .25, polygonOffset: true, polygonOffsetFactor: -2 })); w.rotation.x = -Math.PI / 2; w.scale.y = .5; const a = rnd() * 6.28, d = 800 + rnd() * 900; w.position.set(len / 2 + Math.cos(a) * d, .04, Math.sin(a) * d); dyn.add(w); }
      const box = (w, h, d, c, x, z, y = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), std(c)); m.position.set(x, y + h / 2, z); m.receiveShadow = true; dyn.add(m); return m; };
      // hangar behind the plane
      const hg = new T.Mesh(new T.CylinderGeometry(19, 19, 38, 20, 1, false, 0, Math.PI), std('#c9d2d6', { side: 2 })); hg.rotation.set(0, 0, Math.PI / 2); hg.rotation.order = 'YXZ'; hg.position.set(4, 0, -58); hg.rotation.y = Math.PI / 2; dyn.add(hg); box(24, 13, 1, '#33424f', 4, -38.6); box(26, 2, 1.4, '#d9352b', 4, -38.4, 13);
      box(9, 5, 7, '#f1efe6', 44, -40); box(9.6, 1.2, 7.6, '#1c5fb8', 44, -40, 5); box(4, 11, 4, '#f1efe6', 60, -42); box(6, 3, 6, '#294b66', 60, -42, 11);
      if (r.id === 'river') for (let i = 0; i < 40; i++) box(16 + rnd() * 14, 14 + rnd() * 60, 16 + rnd() * 12, ['#d8d3c7', '#b7c4cd', '#c98f6b', '#e8e6df'][i % 4], 250 + rnd() * 700, -330 - rnd() * 260);
      if (r.id === 'gravel') { box(12, 34, 12, '#8d4a35', 330, -190); box(50, 14, 22, '#a9623f', 360, -200); }
    },
    weather(bad) { const c = bad ? ['#39434f', '#8b98a3'] : ['#2f86cf', '#d6ecf5']; dome.material.uniforms.a.value.set(c[0]); dome.material.uniforms.b.value.set(c[1]); scene.fog.color.set(bad ? '#83909b' : '#cfe6ef'); scene.fog.near = bad ? 120 : 350; scene.fog.far = bad ? 1200 : 2300; L.s.intensity = bad ? 1 : 2.9; L.h.intensity = bad ? 1.3 : 1.7; cl.material.color.set(bad ? '#6d7883' : '#fff'); cl.material.emissiveIntensity = bad ? .05 : .35; } };
  return api;
}
export const SITES = [[-10, .8], [10, 1.5], [3.5, -16.5]], HOME = [-1.5, 10];
export function makeMap() {
  sd = 77; const scene = new T.Scene(); scene.background = new T.Color('#4a9cc6'); scene.fog = new T.Fog('#a5d0e0', 50, 95); const L = lights(scene, 24); L.s.shadow.camera.updateProjectionMatrix();
  const all = [...SITES, HOME], g = new T.PlaneGeometry(74, 74, 64, 64); g.rotateX(-Math.PI / 2); const p = g.attributes.position, C = new T.Color(), hAt = (x, z) => { let h = Math.sin(x * .42 + 1) * Math.cos(z * .37) * .8 + Math.sin(x * .93 + z * .71) * .4 + Math.sin(z * .21 - x * .13 + 2) * .7; h += z < -10 ? (-10 - z) * .06 : 0; let k = 1; for (const [a, b] of all) k = Math.min(k, Math.max(0, (Math.hypot((x - a) * .8, z - b) - 2.2) / 2.4)); return h * k + .35 * (1 - k); };
  for (let i = 0; i < p.count; i++) p.setY(i, hAt(p.getX(i), p.getZ(i))); const n = g.toNonIndexed(), q = n.attributes.position, col = [];
  for (let i = 0; i < q.count; i += 3) { const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3, z = q.getZ(i); C.set(y < -.12 ? '#cdb98c' : z < -13 - y ? '#eef3f2' : z < -9 ? '#a8b78f' : y > 1 ? '#6c9150' : '#83a859'); C.offsetHSL(0, 0, (rnd() - .5) * .035); for (let k = 0; k < 3; k++) col.push(C.r, C.g, C.b); }
  n.setAttribute('color', new T.Float32BufferAttribute(col, 3)); n.computeVertexNormals(); const land = new T.Mesh(n, std('#fff', { vertexColors: true })); land.receiveShadow = true; scene.add(land);
  const sea = new T.Mesh(new T.PlaneGeometry(300, 300), new T.MeshStandardMaterial({ color: '#4596bf', roughness: .3 })); sea.rotation.x = -Math.PI / 2; sea.position.y = -.3; scene.add(sea);
  const o = new T.Object3D(), N = 620, tr = new T.InstancedMesh(treeGeo(), std('#fff'), N); let c = 0; for (let t = 0; c < N && t < 9000; t++) { const x = (rnd() - .5) * 46, z = (rnd() - .5) * 46, y = hAt(x, z); if (y < 0 || Math.sin(x * .6) + Math.cos(z * .5 + 1) < -.2 || all.some(([a, b]) => Math.abs(x - a) < 3.4 && Math.abs(z - b) < 2)) continue; const h = .55 + rnd() * .6; o.position.set(x, y, z); o.scale.set(h * .32, h, h * .32); o.updateMatrix(); tr.setMatrixAt(c, o.matrix); tr.setColorAt(c++, C.setHSL(.38, .32, z < -11 ? .36 + rnd() * .1 : .22 + rnd() * .08)); } tr.castShadow = true; scene.add(tr);
  const box = (w, h, d, c, x, z, y = .35) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), std(c)); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
  all.forEach(([x, z], i) => { box(5, .04, .75, i === 0 ? '#c4a47b' : '#4b5058', x, z); if (i) for (let k = -2; k < 3; k++) box(.4, .02, .07, '#fff', x + k, z, .39); });
  box(1.5, .7, 1, '#d5dbde', HOME[0] - 1, HOME[1] - 1.4); box(1.5, .12, 1.05, '#d9352b', HOME[0] - 1, HOME[1] - 1.4, 1.05); box(.35, 1.2, .35, '#f1efe6', HOME[0] + .5, HOME[1] - 1.3); box(.5, .3, .5, '#294b66', HOME[0] + .5, HOME[1] - 1.3, 1.55);
  for (let i = 0; i < 26; i++) box(.4 + rnd() * .3, .4 + rnd() * 1.7, .4 + rnd() * .3, ['#d8d3c7', '#b7c4cd', '#c98f6b', '#f0eee6'][i % 4], SITES[1][0] + (rnd() - .4) * 4, SITES[1][1] - 1.2 - rnd() * 2);
  box(.6, 1.7, .6, '#8d4a35', SITES[0][0] - .8, SITES[0][1] - 1.5); box(1.6, .6, .8, '#a9623f', SITES[0][0] + .3, SITES[0][1] - 1.5); const pit = new T.Mesh(new T.CylinderGeometry(1.5, .8, .5, 10), std('#b08a63')); pit.position.set(SITES[0][0] - 3.4, .3, SITES[0][1] - 2); scene.add(pit);
  for (let i = 0; i < 5; i++) box(.5, .4, .4, ['#d9352b', '#f2c14e', '#3a78a8'][i % 3], SITES[2][0] - 1.6 + i * .8, SITES[2][1] - 1.2);
  // dotted lines for the routes
  SITES.forEach(([x, z]) => { const a = new T.Vector3(HOME[0], .6, HOME[1]), b = new T.Vector3(x, .6, z), len = a.distanceTo(b), k = Math.floor(len / .8), im = new T.InstancedMesh(new T.BoxGeometry(.36, .03, .09), new T.MeshBasicMaterial({ color: '#fff' }), k); for (let i = 0; i < k; i++) { const t = (i + .5) / k; o.position.lerpVectors(a, b, t); o.position.y = .7 + Math.sin(t * Math.PI) * len * .14; o.scale.set(1, 1, 1); o.rotation.set(0, Math.atan2(-(b.z - a.z), b.x - a.x), 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } scene.add(im); });
  return { scene };
}
