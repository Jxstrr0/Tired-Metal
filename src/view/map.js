// The little map where the fleet works.
import * as T from 'three';
import { HOME as home, ROUTES } from '../sim/places.js';
import { lights, rnd, seed, std, treeGeo } from './kit.js';
export function makeMap() {
  seed(77); const SITES = ROUTES.map(r => r.map), HOME = home.map, scene = new T.Scene(); scene.background = new T.Color('#4a9cc6'); scene.fog = new T.Fog('#a5d0e0', 50, 95); const L = lights(scene, 24); L.s.shadow.camera.updateProjectionMatrix();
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
