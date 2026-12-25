// The airstrip: where you design, test and fly through storms.
import * as T from 'three';
import { ROUTES } from '../sim/places.js';
import { lights, rnd, seed, sky, std, treeGeo } from './kit.js';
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
      dyn.traverse(m => m.geometry?.dispose()); dyn.clear(); seed(11 + ROUTES.indexOf(r) * 91); api.len = r.strip; const len = r.strip;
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
