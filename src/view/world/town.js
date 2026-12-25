// Pieces that make a town: a grid of streets full of buildings, rows of homes, bridges, a terminal.
// They all take the Builder first, so a whole town is one mesh.
import * as T from 'three';
import { between, pick, rnd } from '../kit.js';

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
export function downtown(b, g, tall, { empty = 0.08, styles = STYLES, skip = [] } = {}) {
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
