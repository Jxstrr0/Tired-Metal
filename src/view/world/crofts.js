// What people build on a small windy island: stone walls, crofts, fish racks, turbines, a ferry.
import * as T from 'three';
import { between, pick, rnd } from '../kit.js';

const ROCKS = ['#96918a', '#87827b', '#a19c93'];
// A dry-stone wall that follows the ground: [x, z] corners
export function dyke(b, corners, high = 1.25) {
  for (let i = 0; i + 1 < corners.length; i++) {
    const [x0, z0] = corners[i],
      [x1, z1] = corners[i + 1],
      long = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(long / 9)),
      sx = ((z0 - z1) / long) * 0.35,
      sz = ((x1 - x0) / long) * 0.35;
    for (let j = 0; j < n; j++) {
      const at = (k, side, up) => {
          const x = x0 + ((x1 - x0) * k) / n,
            z = z0 + ((z1 - z0) * k) / n;
          return [x + sx * side, b.height(x, z) + up, z + sz * side];
        },
        colour = pick(ROCKS);
      for (const s of [1, -1]) {
        const [p, q] = s > 0 ? [j, j + 1] : [j + 1, j];
        b.quad(at(p, s, -0.5), at(q, s, -0.5), at(q, s * 0.7, high), at(p, s * 0.7, high), colour, 'castle', 0, long / n, { v1: 0.55, low: 0.7 });
      }
      b.quad(at(j, 0.7, high), at(j + 1, 0.7, high), at(j + 1, -0.7, high), at(j, -0.7, high), colour, 'castle', 0, long / n, { v1: 0.2 });
    }
  }
}
// The corners of a field, for dyke() and for a place's `fields`: [x, z, half along, half across, turn]
const ringOf = ([x, z, w, d, turn = 0]) => {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return [[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]].map(([p, q]) => [x + p * c + q * s, z - p * s + q * c]);
};
// A small farm: a white cottage, a red byre, its walled fields, and sheep in the green ones
export function croft(b, x, z, turn, fields = []) {
  const at = b.spot(x, z, turn),
    put = (a, c) => {
      const p = at(a, c);
      return [p[0], p[2]];
    };
  b.gabled(12.8, 3, 6.4, '#f1eee6', pick(['#4b5058', '#5b5f60', '#4a4f45']), x, z, { turn, row: 'sidingWindows', gable: 'plaster', pitch: 1, over: 0.2, chimney: 1 });
  b.gabled(9.6, 2.7, 6, pick(['#a33a2c', '#8f3a2c', '#7a7d78']), '#4b5058', ...put(17, 4), { turn: turn + 0.2, row: 'planks', first: 'planks', gable: 'planks', roofRow: 'metalRoof', pitch: 0.8 });
  if (rnd() < 0.7) b.gabled(5, 2.2, 3.4, '#8f8b83', '#5b5f60', ...put(-13, 6), { turn: turn - 0.3, row: 'castle', first: 'castle', gable: 'castle', pitch: 0.9 });
  for (const f of fields) {
    dyke(b, ringOf(f));
    if (f[5]?.graze) flock(b, f[0], f[1], Math.min(f[2], f[3]) * 0.8, f[5].graze);
  }
}
export function flock(b, x, z, r, many) {
  for (let i = 0; i < many; i++) {
    const X = x + between(-r, r),
      Z = z + between(-r, r),
      turn = rnd() * 6.28,
      [hx, , hz] = b.spot(X, Z, turn)(0.75, 0),
      black = rnd() < 0.12;
    b.box(1.35, 0.75, 0.7, black ? '#3a3532' : '#ebe6d8', X, Z, 0.4, turn);
    b.box(0.4, 0.4, 0.34, '#2e2a28', hx, hz, 0.75, turn);
  }
}
// Rows of racks where fish hang to dry
export function racks(b, x, z, turn, many) {
  const at = b.spot(x, z, turn),
    f = [x, 0, z],
    P = (a, c, y) => {
      const p = at(a, c);
      return [p[0], y + b.height(p[0], p[2]) - b.height(x, z), p[2]];
    };
  for (let i = 0; i < many; i++) {
    const c = i * 6;
    for (let a = 0; a <= 18; a += 6) for (const k of [-1, 1]) b.bar(P(a, c + k * 2, 0), P(a, c - k * 0.3, 4.4), 0.16, '#8f7f68', f);
    for (const [q, y] of [[0, 4], [-1, 2.1], [1, 2.1]]) b.bar(P(-0.6, c + q, y), P(18.6, c + q, y), 0.12, '#8f7f68', f);
    for (const q of [-0.9, 0.9]) b.quad(P(0.5, c + q, 1.2), P(17.5, c + q, 1.2), P(17.5, c + q, 2.1), P(0.5, c + q, 2.1), '#b9a98c', 'planks', 0, 17, { v1: 0.3 });
  }
}
export function turbine(b, x, z, high, spin = 0) {
  const f = [x, 0, z],
    white = '#eceeec';
  b.add(new T.CylinderGeometry(0.8, 1.5, high, 10, 1, true).translate(0, high / 2, 0), white, x, 0, z);
  b.box(4.4, 1.7, 1.7, white, x - 0.6, z, high - 0.6);
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3,
      r = high * 0.5,
      y = Math.cos(a),
      s = Math.sin(a),
      hub = high + 0.3,
      p = (d, w) => [x - 3.1, b.height(x, z) + hub + y * d - s * w, z + s * d + y * w];
    b.quad(p(0.4, -0.5), p(0.4, 0.7), p(r, 0.15), p(r, -0.15), white, 'plaster', 0, 1);
  }
  b.bar([x - 3.4, high + 0.3, z], [x - 2.4, high + 0.3, z], 1.2, white, f);
}
// The ferry: white, with a blue belly, its bow toward +x before turning
export function ferry(b, x, z, turn, long) {
  const L = long / 2,
    W = long * 0.13,
    plan = (k, w = 1, bow = 1) => [[-L * k, W * w], [L * 0.5 * k, W * w], [L * 0.8 * k * bow, W * w * 0.6], [L * k * bow, 0], [L * 0.8 * k * bow, -W * w * 0.6], [L * 0.5 * k, -W * w], [-L * k, -W * w]],
    put = (k, w, bow, h, y, colour, more = {}) => b.prism(plan(k, w, bow), h, colour, x, z, { y, turn, row: 'plaster', cap: '#8f9a96', ...more });
  put(1, 1, 1, 4.4, -1, '#24557d', { ground: false });
  put(1.005, 1.01, 1, 3, 3.4, '#f1f1ec');
  put(0.86, 0.86, 0.82, 3, 6.4, '#f1f1ec', { row: 'office' });
  put(0.62, 0.78, 0.86, 2.8, 9.4, '#f1f1ec', { row: 'office' });
  const at = b.spot(x, z, turn),
    [bx, , bz] = at(L * 0.34, 0),
    [fx, , fz] = at(-L * 0.38, 0);
  b.block(4.6, 2.6, W * 1.8, '#f1f1ec', bx, bz, { y: 12.2, turn, row: 'glass', first: 'glass', roof: '#e6e7e2' });
  b.block(4.4, 5, 3, '#c23a2c', fx, fz, { y: 12, turn, roof: '#23282c' });
  b.bar([bx, 14.6, bz], [bx, 20, bz], 0.25, '#e9e6de', [bx, 0, bz]);
}
