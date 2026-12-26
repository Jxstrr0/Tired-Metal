// Pieces that make a town: a grid of streets full of buildings, rows of homes, bridges, a terminal.
// They all take the Builder first, so a whole town is one mesh.
import * as T from 'three';
import { between, pick, rnd } from '../kit.js';
import { skyscraper } from './towers.js';

const BAY = 3.2; // windows are this far apart, and storeys this tall

// ---- downtown ----
// A grid: { x, z } is the middle of its first block, then how many each way, how big a block is and how wide the streets are.
const blockAt = ({ x, z, lot = [88, 60], street = 14 }, c, r) => [x + c * (lot[0] + street), z + r * (lot[1] + street)];
// Its streets, as lines for a place's `streets`
export function streetsOf(g) {
  const { cols, rows, lot = [88, 60], street = 14 } = g,
    [x0, z0] = blockAt(g, -0.5, -0.5),
    [x1, z1] = blockAt(g, cols - 0.5, rows - 0.5),
    out = [];
  for (let c = 0; c <= cols; c++) out.push([street - 4, x0 + c * (lot[0] + street), z0, x0 + c * (lot[0] + street), z1]);
  for (let r = 0; r <= rows; r++) out.push([street - 4, x0, z0 + r * (lot[1] + street), x1, z0 + r * (lot[1] + street)]);
  return out;
}
// And the ground it covers, for `lots`: [x, z, half along, half across]
export function lotOf(g) {
  const [a, b] = blockAt(g, 0, 0),
    [c, d] = blockAt(g, g.cols - 1, g.rows - 1),
    { lot = [88, 60], street = 14 } = g;
  return [(a + c) / 2, (b + d) / 2, (c - a + lot[0] + street) / 2, (d - b + lot[1] + street) / 2];
}
const STYLES = [
  { row: 'brickWindows', first: 'glass', walls: ['#a5583f', '#8f4c38', '#b27a58', '#7d4a3c'], most: 7 },
  { row: 'stoneWindows', first: 'glass', walls: ['#cfc0a0', '#b9a98c', '#d9cfba', '#a88f78'], most: 14 },
  { row: 'office', first: 'glass', walls: ['#ece7d8', '#cfd8dc', '#dcbf9b', '#c08468'], most: 40, least: 5 },
  { row: 'glass', first: 'glass', walls: ['#7da3b8', '#8fb0ac', '#5f86a0', '#b09a6c'], most: 60, least: 7 },
];
// tall(x, z): about how many storeys buildings have there. empty: the share of lots left as car parks. skip: blocks to leave out, 'c,r'.
// towers: buildings this many storeys or taller are office towers.   glass: the colours of theirs.   shade: metres up it takes to get into the light.
export function downtown(b, g, tall, { empty = 0.08, styles = STYLES, skip = [], towers = 99, glass, shade = 0 } = {}) {
  b.deep = shade;
  const { cols, rows, lot = [88, 60] } = g;
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      if (skip.includes(`${c},${r}`)) continue;
      const [X, Z] = blockAt(g, c, r);
      for (const side of [-1, 1])
        for (let at = -lot[0] / 2 + 2; at < lot[0] / 2 - 14; ) {
          const wide = Math.min(Math.round(between(5, 10)) * BAY, Math.floor((lot[0] / 2 - 2 - at) / BAY) * BAY),
            x = X + at + wide / 2,
            floors = Math.max(1, Math.round(tall(x, Z) * between(0.55, 1.3)));
          at += wide + (rnd() < 0.3 ? 3 : 0.4);
          if (rnd() < empty) continue;
          if (floors >= towers) {
            const deep = Math.min(lot[1] / 2 - 3, 27);
            skyscraper(b, x, Z + side * (lot[1] / 2 - 1 - deep / 2), Math.max(wide - 1.5, 16), deep, floors, glass);
            continue;
          }
          const s = pick(styles.filter((s) => floors <= s.most && floors >= (s.least || 0))),
            deep = Math.min(lot[1] / 2 - 3, floors > 9 ? 26 : between(15, 24)),
            z = Z + side * (lot[1] / 2 - 1 - deep / 2),
            colour = pick(s.walls),
            h = floors * BAY + 0.8;
          b.block(wide, h, deep, colour, x, z, { row: s.row, first: s.first, start: Math.floor(rnd() * 8), roof: pick(['#8b8d8c', '#6f7274', '#a09c92']), parapet: 0.7 });
          // what stands on roofs: lift houses, air conditioners
          if (floors > 3) b.block(wide * between(0.25, 0.45), 3.4, deep * 0.4, '#a3a5a2', x + between(-3, 3), z, { y: h, row: 'metal', roof: '#7a7d7d' });
          else if (rnd() < 0.5) b.box(3, 1.6, 2.4, '#b4b6b2', x + between(-4, 4), z, h);
          if (floors > 13 && rnd() < 0.5) b.bar([x, h + 3, z], [x, h + 3 + floors * 0.9, z], 0.5, '#c9ccc9', [x, 0, z]);
        }
    }
  b.deep = 0;
}

// ---- homes ----
// Houses on both sides of a street from (x0, z0) to (x1, z1).
export function homes(b, x0, z0, x1, z1, { every = 21, back = 13, walls, roofs, size = [9.6, 3, 7.4], sides = [-1, 1], up = 0, gap = 0.08, chimney = 0.9, ...more } = {}) {
  const long = Math.hypot(x1 - x0, z1 - z0),
    ux = (x1 - x0) / long,
    uz = (z1 - z0) / long,
    turn = Math.atan2(-uz, ux);
  for (let d = every / 2; d < long; d += every)
    for (const k of sides) {
      if (rnd() < gap) continue;
      const off = k * (back + between(-1, 1.5)),
        x = x0 + ux * d - uz * off,
        z = z0 + uz * d + ux * off,
        two = !up && rnd() < 0.3;
      if (up) for (const i of [-0.38, 0, 0.38]) b.box(0.4, up + 1, size[2] * 0.9, '#5b4a3b', x + ux * i * size[0], z + uz * i * size[0], -1, turn);
      b.gabled(size[0] * between(0.9, 1.2), size[1] * (two ? 1.9 : 1), size[2], pick(walls), pick(roofs), x, z, {
        turn: turn + (k > 0 ? Math.PI : 0) + between(-0.03, 0.03), start: Math.floor(rnd() * 8), y: up, chimney: rnd() < 0.6 ? chimney : 0, ...more,
      });
    }
}

// An old city's street: tall narrow houses shoulder to shoulder on both sides, some with their gable to the street.
export function terrace(b, x0, z0, x1, z1, { walls, roofs, back = 11, floors = [3, 5], sides = [-1, 1] }) {
  const long = Math.hypot(x1 - x0, z1 - z0),
    ux = (x1 - x0) / long,
    uz = (z1 - z0) / long,
    turn = Math.atan2(-uz, ux);
  for (const k of sides)
    for (let d = 0; d < long - 8; ) {
      const w = pick([9.6, 9.6, 12.8, 12.8, 16]),
        n = Math.round(between(...floors)),
        off = k * (back + between(-0.4, 0.4)),
        x = x0 + ux * (d + w / 2) - uz * off,
        z = z0 + uz * (d + w / 2) + ux * off,
        face = turn + (k > 0 ? Math.PI : 0),
        gable = w < 12 && rnd() < 0.55,
        wall = pick(walls);
      d += w + 0.15;
      if (rnd() < 0.045) continue; // a lane
      const row = rnd() < 0.4 ? 'brickWindows' : 'stoneWindows';
      if (gable) b.gabled(12, n * BAY, w, wall, pick(roofs), x, z, { turn: face + Math.PI / 2, row, first: row, gable: 'plaster', roofRow: 'tiles', pitch: 1.1, over: 0.15, start: Math.floor(rnd() * 8) });
      else b.gabled(w, n * BAY, 12, wall, pick(roofs), x, z, { turn: face, row, first: rnd() < 0.4 ? 'glass' : row, gable: 'plaster', roofRow: 'tiles', pitch: 0.85, over: 0.15, start: Math.floor(rnd() * 8), chimney: rnd() < 0.3 ? 1 : 0 });
    }
}

// ---- bridges ----
// A steel bridge from (x0, z0) to (x1, z1), its road `high` over height 0. arches: how many bows it hangs from, or 0 for a plain one.
export function bridge(b, x0, z0, x1, z1, { high = 5, wide = 12, arches = 1, colour = '#4f6a63' } = {}) {
  const flat = b.height;
  b.height = () => 0; // it stands on its own legs, not on the bank
  const long = Math.hypot(x1 - x0, z1 - z0),
    ux = (x1 - x0) / long,
    uz = (z1 - z0) / long,
    turn = Math.atan2(-uz, ux),
    at = (d, side, y) => [x0 + ux * d - uz * side, y, z0 + uz * d + ux * side],
    mid = at(long / 2, 0, 0);
  b.box(long, 1.1, wide, '#8f8e89', mid[0], mid[2], high - 1.1, turn);
  b.box(long, 0.12, wide - 3, '#54575a', mid[0], mid[2], high, turn);
  for (const k of [-1, 1]) {
    const s = (k * wide) / 2;
    b.bar(at(0, s, high + 1.1), at(long, s, high + 1.1), 0.22, colour);
    b.bar(at(0, s, high + 0.55), at(long, s, high + 0.55), 0.16, colour);
  }
  const spans = arches || Math.max(2, Math.round(long / 34)),
    step = long / spans;
  for (let i = 0; i <= spans; i++) {
    const [px, , pz] = at(Math.min(long - 2, Math.max(2, i * step)), 0, 0);
    b.box(3, high + 9, wide * 0.8, '#a7a398', px, pz, -10.1, turn);
  }
  for (let i = 0; i < arches; i++)
    for (const k of [-1, 1]) {
      const s = (k * (wide + 0.8)) / 2,
        n = 10,
        rise = step * 0.19,
        p = (j) => at(i * step + (j / n) * step, s, high + 0.4 + rise * 4 * (j / n) * (1 - j / n));
      for (let j = 0; j < n; j++) {
        b.bar(p(j), p(j + 1), 1, colour);
        if (j) b.bar(p(j), [p(j)[0], high, p(j)[2]], 0.28, colour);
        if (k > 0 && j > 1 && j < n - 1) b.bar(p(j), [p(j)[0] + uz * (wide + 0.8), p(j)[1], p(j)[2] - ux * (wide + 0.8)], 0.5, colour);
      }
    }
  b.height = flat;
}

// ---- the airport ----
// A small terminal with a glass front, facing the strip
export function terminal(b, x, z, long, trim, { floors = 2 } = {}) {
  const h = floors * BAY + 0.6;
  b.block(long, h, 16, '#dfe0da', x, z, { row: 'office', first: 'glass', roof: '#85898a', parapet: 0.8 });
  b.box(long + 5, 0.7, 21, trim, x, z + 1.6, h + 0.5);
  b.block(long * 0.3, h + 3.6, 19, '#c9ccc8', x - long * 0.12, z, { row: 'glass', roof: '#85898a', parapet: 0.4 });
  for (let i = 0; i < 6; i++) b.box(0.5, h + 0.5, 0.5, '#c4c7c5', x - long / 2 + 2 + (i * (long - 4)) / 5, z + 11.3);
}
export function cars(b, x, z, cols, rows, { every = 2.9, gap = 7.5, empty = 0.25 } = {}) {
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      if (rnd() < empty) continue;
      const c = pick(['#a32d25', '#1c4f86', '#e7e6e0', '#2a2e33', '#9aa1a6', '#b9a04a', '#3d6b52']),
        X = x + i * every,
        Z = z + j * gap;
      b.box(1.8, 0.75, 4.3, c, X, Z, 0.3);
      b.box(1.6, 0.6, 2.2, '#20272c', X, Z - 0.2, 1.05);
    }
}
// A round storage tank with a low cone on top
export function tank(b, x, z, r, h, colour = '#e6e5de') {
  b.add(new T.CylinderGeometry(r, r, h, 20, 1, true).translate(0, h / 2, 0), colour, x, 0, z, 0, 'metal');
  b.add(new T.ConeGeometry(r * 1.02, r * 0.18, 20).translate(0, h + r * 0.09, 0), '#cfcfc8', x, 0, z);
}

// ---- things a town is known by ----
export function church(b, x, z, wall, roof, turn = 0) {
  const at = b.spot(x, z, turn),
    [sx, , sz] = at(-11, 0);
  b.gabled(20, 6.4, 9, wall, roof, x, z, { turn, row: 'stoneWindows', first: 'stoneWindows', gable: 'plaster', pitch: 1.25, over: 0.4 });
  b.block(5.2, 15, 5.2, wall, sx, sz, { turn, row: 'plaster', first: 'doors', roof });
  b.add(new T.ConeGeometry(3.9, 13, 4).rotateY(Math.PI / 4).translate(0, 21.4, 0), roof, sx, 0, sz, turn, 'metalRoof');
  b.bar([sx, 27, sz], [sx, 30, sz], 0.2, '#d9b64a', [sx, 0, sz]);
}
// A parliament: steps, columns and a copper dome
export function dome(b, x, z) {
  const stone = '#d8cfb8',
    copper = '#6fa58f';
  b.block(92, 16, 30, stone, x, z, { row: 'stoneWindows', first: 'stoneWindows', roof: '#9a958a', parapet: 1 });
  b.block(34, 20, 38, stone, x, z, { row: 'stoneWindows', first: 'stoneWindows', roof: '#9a958a', parapet: 1 });
  for (let i = 0; i < 8; i++) b.add(new T.CylinderGeometry(0.9, 1, 15, 8, 1, true).translate(0, 8.5, 0), '#e9e2d0', x - 14 + i * 4, 0, z + 22.5);
  b.box(33, 3.4, 5, stone, x, z + 21.6, 16);
  for (let i = 0; i < 3; i++) b.box(36, 0.5, 4 - i, '#c9c1ac', x, z + 25.4 - i * 0.7, i * 0.5);
  b.add(new T.CylinderGeometry(12, 12, 11, 20, 1, true).translate(0, 25.5, 0), stone, x, 0, z, 0, 'stoneWindows');
  b.add(new T.SphereGeometry(12.6, 20, 7, 0, 6.2832, 0, Math.PI / 2).scale(1, 1.05, 1).translate(0, 31, 0), copper, x, 0, z, 0, 'metalRoof');
  b.add(new T.CylinderGeometry(2, 2.2, 5, 10).translate(0, 46, 0), stone, x, 0, z);
  b.bar([x, 48, z], [x, 58, z], 0.5, '#d9b64a', [x, 0, z]);
}

// ---- ships ----
// A cargo ship, `long` metres, its bow toward +x before turning. sunk: how far its waterline sits below height 0.
export function freighter(b, x, z, turn, long, { hull = '#2f5f86', keel = '#a33a2c', deck = '#8a5a45', house = '#efede4', sunk = 0, boxes = 0 } = {}) {
  const at = b.spot(x, z, turn, -sunk),
    L = long / 2,
    W = long * 0.078,
    H = long * 0.085;
  // the outline of the deck, bow to stern, one side
  const line = [[L, 0], [L * 0.9, W * 0.42], [L * 0.74, W * 0.86], [L * 0.55, W], [-L * 0.86, W], [-L * 0.97, W * 0.8], [-L, W * 0.55]],
    rise = (a) => H + Math.max(0, a / L - 0.55) ** 2 * long * 0.16,
    tuck = (a) => (a > 0 ? 1 - 0.09 * (a / L) ** 3 : 1);
  for (const k of [-1, 1])
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, c] = line[i],
        [d, e] = line[i + 1],
        low = H * 0.3,
        side = (p, q, r, s) => (k > 0 ? b.quad(q, p, s, r, ...paint) : b.quad(p, q, r, s, ...paint));
      let paint = [keel, 'plaster', 0, 4];
      side(at(a * tuck(a), c * k * 0.93, -2), at(d * tuck(d), e * k * 0.93, -2), at(d * tuck(d), e * k * 0.96, low), at(a * tuck(a), c * k * 0.96, low));
      paint = [hull, 'metal', 0, Math.hypot(a - d, c - e)];
      side(at(a * tuck(a), c * k * 0.96, low), at(d * tuck(d), e * k * 0.96, low), at(d, e * k, rise(d)), at(a, c * k, rise(a)));
      const mid = [at(a, 0, rise(a) - 0.9), at(d, 0, rise(d) - 0.9), at(d, e * k, rise(d) - 0.9), at(a, c * k, rise(a) - 0.9)];
      b.quad(...(k > 0 ? [mid[1], mid[0], mid[3], mid[2]] : mid), deck, 'plaster', 0, 6);
    }
  const back = [at(-L, -W * 0.55, -2), at(-L, W * 0.55, -2), at(-L, W * 0.55, H), at(-L, -W * 0.55, H)];
  b.quad(...back, hull, 'metal', 0, W);
  // the wheelhouse at the stern, its funnel, and cranes or containers in front of it
  const put = (w, h, d, colour, a, y, row = 'sidingWindows') => {
    const [X, , Z] = at(a, 0);
    b.block(w, h, d, colour, X, Z, { y: y - sunk, turn, row, first: row, roof: '#b9bdb8' });
  };
  put(long * 0.13, long * 0.1, W * 1.7, house, -L * 0.72, H - 0.9);
  put(long * 0.1, long * 0.035, W * 2.1, house, -L * 0.7, H + long * 0.098, 'glass');
  put(long * 0.05, long * 0.075, W * 0.6, hull, -L * 0.86, H + long * 0.07, 'metal');
  const f = [x, 0, z],
    bar = (p, q, t, c) => b.bar([p[0], p[1] - b.height(x, z), p[2]], [q[0], q[1] - b.height(x, z), q[2]], t, c, f);
  if (boxes)
    for (let i = 0; i < boxes; i++)
      for (let j = -1; j < 2; j++) {
        const n = 1 + Math.floor(rnd() * 3),
          [X, , Z] = at(-L * 0.46 + (i * L * 1.02) / boxes, j * W * 0.6);
        for (let q = 0; q < n; q++) b.box((L * 0.95) / boxes, 2.6, W * 0.54, pick(['#a8382c', '#2f6d9c', '#c98a2b', '#4f7f63', '#d9d5c8', '#7a4a6a']), X, Z, H - 0.9 + q * 2.7 - sunk, turn);
      }
  else
    for (const a of [-0.32, 0.05, 0.4]) {
      bar(at(L * a, 0, H - 1), at(L * a, 0, H + long * 0.13), long * 0.011, '#d9a53a');
      bar(at(L * a, 0, H + 2), at(L * a + long * 0.12, 0, H + long * 0.1), long * 0.007, '#d9a53a');
      const [X, , Z] = at(L * a + long * 0.075, 0);
      b.box(long * 0.1, 1.6, W * 1.2, '#8f9a9f', X, Z, H - 0.9 - sunk, turn);
    }
  bar(at(L * 0.88, 0, H), at(L * 0.88, 0, H + long * 0.09), 0.5, '#e9e6de');
}
// `tied`: sails down, along a jetty
export function sailboat(b, x, z, s, hull, turn, tied = false) {
  const at = b.spot(x, z, turn),
    f = [x, 0, z],
    up = (a, y, c = 0) => {
      const p = at(a, c);
      return [p[0], y, p[2]];
    };
  hullOf(b, x, z, turn, s, s * 0.15, s * 0.09, hull);
  b.bar(up(s * 0.05, 0), up(s * 0.05, s * 1.25), s * 0.012 + 0.05, '#e9e6de', f);
  b.bar(up(s * 0.05, s * 0.2), up(-s * 0.38, s * 0.2), s * 0.02 + 0.05, tied ? '#3f6f93' : '#e9e6de', f);
  if (tied) return;
  const y = at(0, 0)[1],
    P = (a, h, c = 0) => {
      const p = at(a, c);
      return [p[0], y + h, p[2]];
    };
  for (const [a, h, c, d] of [[P(s * 0.03, s * 0.22), P(-s * 0.38, s * 0.22, s * 0.05), P(s * 0.03, s * 1.2), P(s * 0.03, s * 1.2)], [P(s * 0.48, s * 0.12), P(s * 0.08, s * 0.16, s * 0.05), P(s * 0.06, s * 1.05), P(s * 0.06, s * 1.05)]])
    b.quad(a, h, c, d, '#f7f5ee', 'plaster', 0, 1);
}
// A small hull, pointed in front
function hullOf(b, x, z, turn, long, half, high, colour) {
  const at = b.spot(x, z, turn),
    L = long / 2,
    line = [[L, 0], [L * 0.45, half * 0.85], [-L * 0.4, half], [-L, half * 0.75]];
  for (const k of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [a, c] = line[i],
        [d, e] = line[i + 1],
        p = [at(a * 0.92, c * k * 0.7, -0.5), at(d * 0.96, e * k * 0.7, -0.5), at(d, e * k, high), at(a, c * k, high * (i ? 1 : 1.25))];
      b.quad(...(k > 0 ? [p[1], p[0], p[3], p[2]] : p), colour, 'plaster', 0, 2);
      const q = [at(a, 0, high * 0.8), at(d, 0, high * 0.8), at(d, e * k, high * 0.8), at(a, c * k, high * 0.8)];
      b.quad(...(k > 0 ? [q[1], q[0], q[3], q[2]] : q), '#b08a5a', 'planks', 0, 2);
    }
  b.quad(at(-L, -half * 0.75, -0.5), at(-L, half * 0.75, -0.5), at(-L, half * 0.75, high), at(-L, -half * 0.75, high), colour, 'plaster', 0, 2);
}
// A fishing boat: wheelhouse forward, a boom over the deck
export function fisher(b, x, z, s, hull, turn) {
  const at = b.spot(x, z, turn),
    f = [x, 0, z],
    up = (a, y) => {
      const p = at(a, 0);
      return [p[0], y, p[2]];
    };
  hullOf(b, x, z, turn, s, s * 0.17, s * 0.13, hull);
  const [X, , Z] = at(s * 0.14, 0);
  b.box(s * 0.22, s * 0.17, s * 0.2, '#f2efe6', X, Z, s * 0.1, turn);
  b.box(s * 0.225, s * 0.055, s * 0.205, '#23303a', X, Z, s * 0.19, turn);
  b.bar(up(-s * 0.02, 0), up(-s * 0.02, s * 0.62), 0.16, '#d9d5c8', f);
  b.bar(up(-s * 0.02, s * 0.2), up(-s * 0.42, s * 0.48), 0.13, '#d9d5c8', f);
}
export function lighthouse(b, x, z) {
  for (let i = 0; i < 5; i++) b.add(new T.CylinderGeometry(4.3 - i * 0.42, 4.72 - i * 0.42, 6.4, 16, 1, true).translate(0, 3.2 + i * 6.4, 0), i % 2 ? '#f6f3ea' : '#c4342a', x, 0, z);
  b.add(new T.CylinderGeometry(3.7, 3.7, 0.5, 16).translate(0, 32.2, 0), '#2b343b', x, 0, z);
  for (let i = 0; i < 8; i++) b.bar([x + Math.cos(i * 0.785) * 3.5, 32.4, z + Math.sin(i * 0.785) * 3.5], [x + Math.cos(i * 0.785) * 3.5, 33.6, z + Math.sin(i * 0.785) * 3.5], 0.1, '#2b343b', [x, 0, z]);
  b.add(new T.CylinderGeometry(2, 2, 3.2, 10).translate(0, 34, 0), '#ffe7a0', x, 0, z);
  b.add(new T.ConeGeometry(2.8, 2.4, 10).translate(0, 36.8, 0), '#c4342a', x, 0, z);
  b.gabled(13, 3.4, 8, '#f6f3ea', '#c4342a', x - 13, z + 3, { row: 'plaster', first: 'sidingWindows', gable: 'plaster', chimney: 1 });
}
export function cathedral(b, x, z, high) {
  const stone = '#cdbd9d',
    copper = '#5d9683',
    body = { row: 'stoneWindows', first: 'stoneWindows', gable: 'plaster', roofRow: 'metalRoof', over: 0.3 };
  b.gabled(58, 21, 17, stone, copper, x, z, { ...body, pitch: 1.3 });
  b.gabled(38, 21, 15, stone, copper, x + 8, z, { ...body, pitch: 1.3, turn: Math.PI / 2 });
  for (const k of [-1, 1]) {
    b.block(9.6, high * 0.62, 9.6, stone, x - 31, z + k * 7, { row: 'stoneWindows', first: 'doors', roof: copper, parapet: 1 });
    b.add(new T.ConeGeometry(6.4, high * 0.42, 8).translate(0, high * 0.83, 0), copper, x - 31, 0, z + k * 7, 0, 'metalRoof');
  }
  b.add(new T.ConeGeometry(3, 20, 8).translate(0, 43, 0), copper, x + 8, 0, z, 0, 'metalRoof');
}
export function clockTower(b, x, z) {
  b.block(46, 13, 16, '#c98a5e', x, z, { row: 'brickWindows', first: 'stoneWindows', roof: '#8b8d8c', parapet: 1.2 });
  b.block(9.6, 46, 9.6, '#b87350', x, z, { row: 'brick', first: 'stoneWindows', roof: '#8b8d8c' });
  b.box(11, 1.2, 11, '#e2d6bf', x, z, 46);
  for (const [dx, dz, t] of [[0, 5, 0], [0, -5, 0], [5, 0, Math.PI / 2], [-5, 0, Math.PI / 2]]) {
    b.add(new T.CylinderGeometry(3.5, 3.5, 0.5, 20).rotateX(Math.PI / 2), '#f7f3e6', x + dx, 40, z + dz, t);
    b.box(0.4, 2.6, 0.7, '#1d2124', x + dx, z + dz, 40, t);
  }
  b.add(new T.ConeGeometry(7, 16, 4).rotateY(Math.PI / 4).translate(0, 55.2, 0), '#5d9683', x, 0, z, 0, 'metalRoof');
}
// A dockside crane, its jib over the water toward -z
export function crane(b, x, z) {
  const c = '#c98a2b',
    f = [x, 0, z];
  for (const i of [-1, 1]) for (const j of [-1, 1]) b.bar([x + i * 5, 0, z + j * 5], [x + i * 4, 22, z + j * 4], 1, c, f);
  b.box(10, 5, 11, c, x, z, 22);
  b.box(5, 3, 3, '#26343c', x, z - 7, 22.6);
  b.bar([x, 26, z + 9], [x, 34, z - 46], 1.4, c, f);
  b.bar([x, 27, z], [x, 40, z], 1.1, c, f);
  for (const q of [9, -24, -46]) b.bar([x, 40, z], [x, q > 0 ? 26 : 26 + (9 - q) * 0.145, z + q], 0.3, '#3a4248', f);
  b.bar([x, 33.6, z - 44], [x, 12, z - 44], 0.2, '#23282c', f);
}
export function waterTower(b, x, z, colour, band) {
  const f = [x, 0, z];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.bar([x + Math.cos(a) * 7.4, 0, z + Math.sin(a) * 7.4], [x + Math.cos(a) * 5.6, 27, z + Math.sin(a) * 5.6], 0.6, colour, f);
  }
  b.add(new T.CylinderGeometry(1, 1, 27, 8, 1, true).translate(0, 13.5, 0), colour, x, 0, z);
  b.add(new T.SphereGeometry(8.6, 18, 8).scale(1, 0.72, 1).translate(0, 31.5, 0), colour, x, 0, z);
  b.add(new T.CylinderGeometry(8.75, 8.75, 2.2, 18, 1, true).translate(0, 31.5, 0), band, x, 0, z);
}
export function farm(b, x, z, turn) {
  const at = b.spot(x, z, turn),
    put = (a, c) => {
      const p = at(a, c);
      return [p[0], p[2]];
    };
  b.gabled(26, 6.5, 13, '#a33a2c', '#6a6f70', x, z, { turn, row: 'planks', first: 'planks', gable: 'planks', roofRow: 'metalRoof', pitch: 1 });
  b.gabled(12, 5.6, 9, '#ece6d8', '#5d5148', ...put(34, 14), { turn, chimney: 1 });
  for (const k of [0, 1]) {
    const [X, Z] = put(-20, -4 + k * 8);
    b.add(new T.CylinderGeometry(3, 3, 14, 14, 1, true).translate(0, 7, 0), '#c9ccc8', X, 0, Z, 0, 'metalRoof');
    b.add(new T.SphereGeometry(3.05, 14, 4, 0, 6.2832, 0, Math.PI / 2).translate(0, 14, 0), '#8f9a9f', X, 0, Z);
  }
}
