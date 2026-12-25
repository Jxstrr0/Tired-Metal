// Breaking the plane: a skin is cut in two along its triangles, and torn metal covers the holes.
import * as T from 'three';
import { lerp, loft } from './geo.js';

// Splits a mesh where `keep` changes its mind about a triangle's middle. The mesh keeps one part; you get the other.
export function split(mesh, keep) {
  const g = mesh.geometry, p = g.attributes.position, ix = g.index.array, mine = [], rest = [], v = new T.Vector3();
  for (let i = 0; i < ix.length; i += 3) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) { v.x += p.getX(ix[i + k]) / 3; v.y += p.getY(ix[i + k]) / 3; v.z += p.getZ(ix[i + k]) / 3; }
    (keep(v) ? mine : rest).push(ix[i], ix[i + 1], ix[i + 2]);
  }
  const other = new T.BufferGeometry();
  for (const k in g.attributes) other.setAttribute(k, g.attributes[k]);        // the points themselves are shared
  other.setIndex(rest);
  g.setIndex(mine);
  return other;
}

const RAW = { color: '#c9ced4', metal: .9, rough: .34 }, DARK = { color: '#1a1c1f', rough: .9 }, PRIMER = { color: '#8a9a5b', rough: .7 };   // bare metal inside is painted green
let k = 3; const dice = () => (k = (k * 16807) % 2147483647) / 2147483647;

// Torn metal round a hole. ring: points on the edge; out: which way the broken end faces.
export function tear(kit, ring, out, size) {
  const n = ring.length, c = [0, 1, 2].map(a => ring.reduce((s, p) => s + p[a], 0) / n), o = out.toArray(), at = (p, q, d) => p.map((v, a) => lerp(v, c[a], q) + o[a] * d);
  // the dark inside, set back a little, seen from both sides
  const deep = ring.map(p => at(p, .03, -size * .5)), flat = [deep, deep.map(() => c.map((v, a) => v - o[a] * size * .5))];
  for (const flip of [false, true]) kit.add(loft(flat, { flip }), DARK);
  // the raw inner edge
  for (const flip of [false, true]) kit.add(loft([ring.map(p => at(p, .015, size * .1)), ring.map(p => at(p, .06, -size * .5))], { flip }), PRIMER);
  // peeled strips of skin
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], len = size * (.25 + dice() * 1.1), curl = (dice() - .35) * .35, tip = at(a.map((v, j) => lerp(v, b[j], .2 + dice() * .6)), curl, len), A = at(a, 0, -size * .12), B = at(b, 0, -size * .12), g = new T.BufferGeometry();
    const mid = at(a.map((v, j) => lerp(v, b[j], .5)), curl * .3, len * .5);
    g.setAttribute('position', new T.Float32BufferAttribute([...A, ...B, ...mid, ...mid, ...B, ...tip, ...A, ...mid, ...tip, ...B, ...A, ...mid, ...B, ...mid, ...tip, ...mid, ...A, ...tip], 3));
    g.computeVertexNormals();
    kit.add(g, RAW);
  }
}

// Beams and wires left sticking out of a broken wing.
export function innards(kit, from, out, size, high) {
  for (const x of [-1, 1]) {
    const a = from.clone().add(new T.Vector3(x * size * 1.6, 0, 0)), len = size * (1 + dice() * 1.4), b = a.clone().addScaledVector(out, len).add(new T.Vector3((dice() - .5) * size * .5, (dice() - .2) * size * .7, 0));
    kit.rod(a.clone().addScaledVector(out, -size).toArray(), b.toArray(), high * .28, PRIMER, 4, high * .16);
  }
  for (let i = 0; i < 6; i++) {
    let p = from.clone().add(new T.Vector3((dice() - .5) * size * 4, (dice() - .5) * high, 0)).addScaledVector(out, -size * .4), col = ['#d9352b', '#1c5fb8', '#f2c230', '#20242a'][i % 4];
    for (let j = 0; j < 4; j++) { const q = p.clone().addScaledVector(out, size * (.35 + dice() * .3)).add(new T.Vector3((dice() - .5) * size * .7, -j * size * .12 + (dice() - .5) * size * .4, 0)); kit.rod(p.toArray(), q.toArray(), .014, { color: col, rough: .5 }, 4); p = q; }
  }
}

// A few rows of seats, for when the body opens up.
export function seats(kit, r, x, dir, rows) {
  for (let i = 0; i < rows; i++) for (const z of [-.62, -.3, .3, .62]) {
    const w = r * .27, y = -r * .42, px = x + dir * (i * .8 + .1), col = { color: '#2d5f8f', rough: .85 };
    kit.add(new T.BoxGeometry(.42, .12, w), { ...col, at: [px, y, z * r] });
    kit.add(new T.BoxGeometry(.1, .62, w), { ...col, at: [px - .24, y + .32, z * r], rot: [0, 0, .16] });
    kit.add(new T.BoxGeometry(.105, .16, w * .8), { color: '#f1efe6', rough: .8, at: [px - .27, y + .55, z * r], rot: [0, 0, .16] });
  }
  for (const flip of [false, true]) kit.add(loft([[[x - dir * .8, -r * .52, -r * .82], [x - dir * .8, -r * .52, r * .82]], [[x + dir * (rows * .8 + .2), -r * .52, -r * .82], [x + dir * (rows * .8 + .2), -r * .52, r * .82]]], { closed: false, flip }), { color: '#6b7178', rough: .9 });
}
