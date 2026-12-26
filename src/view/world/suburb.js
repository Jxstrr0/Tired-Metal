// A suburb: streets that bend, and along them homes of a few kinds, each with its own drive, trees and back fence.
// The places these stand in are all in the same mesh, so a home may cost about 150 triangles.
import { between, pick, rnd } from '../kit.js';
import { offLine } from './land.js';

// A smooth line through some points, for a place's `streets`: [x, z, x, z...] in, and out again with more of them
export function curve(points, step = 14) {
  const at = (i) => points[Math.max(0, Math.min(points.length / 2 - 1, i)) * 2 + 0],
    up = (i) => points[Math.max(0, Math.min(points.length / 2 - 1, i)) * 2 + 1],
    out = [];
  for (let i = 0; i + 1 < points.length / 2; i++) {
    const n = Math.max(1, Math.round(Math.hypot(at(i + 1) - at(i), up(i + 1) - up(i)) / step)),
      bend = (f, t) => 0.5 * (2 * f(i) + (f(i + 1) - f(i - 1)) * t + (2 * f(i - 1) - 5 * f(i) + 4 * f(i + 1) - f(i + 2)) * t * t + (3 * f(i) - f(i - 1) - 3 * f(i + 1) + f(i + 2)) * t ** 3);
    for (let j = 0; j < n; j++) out.push(+bend(at, j / n).toFixed(1), +bend(up, j / n).toFixed(1));
  }
  return [...out, ...points.slice(-2)];
}
// The round end of a street that goes nowhere, with some grass in its middle
export const bulb = (x, z, r = 11) => Array.from({ length: 13 }, (_, i) => [x + Math.cos((i / 12) * 6.2832) * r, z + Math.sin((i / 12) * 6.2832) * r].map((v) => +v.toFixed(1))).flat();

const CARS = ['#a32d25', '#1c4f86', '#e7e6e0', '#2a2e33', '#9aa1a6', '#b9a04a', '#3d6b52', '#7c4a3a'];
// Homes along every one of `streets`, wherever there's room between the others.
// all: every road there is, so nobody builds on one.   avoid: [x, z, how far around] spots to stay out of.   card: garden trees.
export function suburb(b, streets, { all = streets, avoid = [], walls, roofs, every = 21, cards = [0, 1] }) {
  const homes = [],
    road = (x, z) => all.reduce((near, p) => Math.min(near, offLine(p, x, z, 40) - p[0] / 2), 40),
    far = (x, z, X, Z, r) => (x - X) ** 2 + (z - Z) ** 2 > r * r,
    free = (x, z, r) => homes.every(([X, Z]) => far(x, z, X, Z, r)) && avoid.every(([X, Z, q]) => far(x, z, X, Z, q));
  const plots = [];
  for (const [wide, ...p] of streets) {
    let left = every / 2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i],
        dz = p[i + 3] - p[i + 1],
        long = Math.hypot(dx, dz);
      for (; left < long; left += every)
        for (const k of [-1, 1]) {
          const set = wide / 2 + 13.5 + between(-1.2, 2),
            nx = (-dz / long) * k,
            nz = (dx / long) * k,
            x = p[i] + (dx * left) / long + nx * set,
            z = p[i + 1] + (dz * left) / long + nz * set;
          if (road(x, z) < 9.5 || !free(x, z, 18.5)) continue;
          homes.push([x, z]);
          plots.push([x, z, Math.atan2(nx, nz) + Math.PI, set - wide / 2]); // turned so its front (+z) looks at the street
        }
      left -= long;
    }
  }
  for (const [x, z, turn, set] of plots) home(b, x, z, turn + between(-0.05, 0.05), set, pick(walls), pick(roofs));
  // trees: on the lawn in front, and more of them behind
  for (const [x, z, turn] of plots) {
    const at = b.spot(x, z, turn);
    for (const [a, c, chance] of [[-9, 10, 0.55], [8, -11, 0.7], [-5, -14, 0.6], [1, -16, 0.35]]) {
      if (rnd() > chance) continue;
      const [X, , Z] = at(a + between(-1.5, 1.5), c + between(-1.5, 1.5));
      if (road(X, Z) > 1.5 && free(X, Z, 7.5)) b.tree(X, Z, between(5, 11.5), pick(cards), between(0.85, 1.15));
    }
  }
  return homes.length;
}
// One home, its front toward +z and the street `set` metres away
function home(b, x, z, turn, set, wall, roof) {
  const at = b.spot(x, z, turn),
    put = (a, c) => {
      const p = at(a, c);
      return [p[0], p[2]];
    },
    kind = Math.floor(rnd() * 4),
    flip = rnd() < 0.5 ? -1 : 1, // which side the garage is on
    opt = { turn, start: Math.floor(rnd() * 8), chimney: rnd() < 0.5 ? 0.9 : 0 },
    brick = rnd() < 0.3,
    low = { ...opt, row: brick ? 'brickWindows' : 'sidingWindows', first: brick ? 'brickWindows' : 'sidingWindows' },
    side = { turn, chimney: 0, row: brick ? 'brick' : 'siding', first: brick ? 'brick' : 'siding' };
  let drive = 0,
    door = 4; // how far in front of the middle the garage door is
  if (kind === 0) {
    // long and low, the garage under the same roof
    b.gabled(16, 3, 8, wall, roof, x, z, { ...low, pitch: 0.55 });
    drive = 5.4;
  } else if (kind === 1) {
    // two storeys, with a lower garage beside it and a porch
    b.gabled(9.6, 6, 8, wall, roof, x, z, { ...low, pitch: 0.75 });
    b.gabled(6.4, 2.9, 7, wall, roof, ...put(flip * 7.9, 0.4), { ...side, pitch: 0.6 });
    b.box(5, 0.25, 2, '#e9e6de', ...put(-flip * 1.4, 4.9), 2.7, turn);
    drive = 8;
    door = 3.9;
  } else if (kind === 2) {
    // an L: the garage comes forward, its gable to the street
    b.gabled(12.8, 3, 7.4, wall, roof, x, z, { ...low, pitch: 0.65 });
    b.gabled(8, 3, 6.4, wall, roof, ...put(flip * 5, 4), { ...side, turn: turn + Math.PI / 2, pitch: 0.75 });
    drive = 5;
    door = 8;
  } else {
    // one and a half storeys, steep, its gable to the street
    b.gabled(9.6, 3.2, 8, wall, roof, x, z, { ...low, turn: turn + Math.PI / 2, pitch: 1.05, gable: brick ? 'brick' : 'siding' });
    b.gabled(4.8, 2.6, 6.4, wall, roof, ...put(flip * 9.5, -3), { ...side, pitch: 0.7 });
    drive = 9.5;
    door = 0.2;
  }
  const a = drive * flip,
    slab = (p, q, c, d, colour) => {
      const y = (P) => {
        const t = at(...P);
        return [t[0], b.height(t[0], t[2]) + 0.1, t[2]];
      };
      b.quad(y([p, d]), y([q, d]), y([q, c]), y([p, c]), colour, 'plaster', 0, 3);
    };
  const [gx, gz] = put(a, door + 0.06);
  b.box(4, 2.2, 0.12, pick(['#efece2', '#d9d5c8', '#8a5f45', '#7d8a90']), gx, gz, 0, turn);
  slab(a - 2.2, a + 2.2, door, set + 0.4, pick(['#a9a69c', '#9c9a92', '#8f8d88']));
  if (rnd() < 0.75) {
    const [X, Z] = put(a + between(-0.4, 0.4), door + 4 + rnd() * 2),
      colour = pick(CARS);
    b.box(1.8, 0.8, 4.4, colour, X, Z, 0.35, turn);
    b.box(1.6, 0.6, 2.3, '#20272c', X, Z, 1.12, turn);
  }
  if (kind !== 0) slab(-flip * 2 - 0.6, -flip * 2 + 0.6, 4, set, '#b3afa4');
  // behind: a board fence, and now and then a shed or a pool
  const wood = pick(['#a38a68', '#8f7a5e', '#b5a07c', '#d9d5c8']),
    y = (p, c, up) => {
      const t = at(p, c);
      return [t[0], b.height(t[0], t[2]) + up, t[2]];
    };
  if (rnd() < 0.7) for (const [p, c, q, d] of [[-10, -4, -10, -15], [-10, -15, 10, -15], [10, -15, 10, -4]]) b.quad(y(p, c, -0.3), y(q, d, -0.3), y(q, d, 1.7), y(p, c, 1.7), wood, 'planks', 0, Math.hypot(p - q, c - d), { v1: 0.62, low: 0.75 });
  const extra = rnd();
  if (extra < 0.3) b.gabled(3.2, 2.1, 2.6, pick(['#a33a2c', '#8f8b83', '#5d7f6a', '#b5a07c']), roof, ...put(-flip * 7, -12), { turn, row: 'planks', first: 'planks', gable: 'planks', over: 0.2 });
  else if (extra < 0.42) {
    slab(-4.5, 4.5, -13.5, -7.5, '#c9c4b6');
    const p = [[-3.4, -8.4], [3.4, -8.4], [3.4, -12.6], [-3.4, -12.6]].map(([q, c]) => y(q, c, 0.2));
    b.quad(...p, '#4fb3c4', 'plaster', 0, 4);
  }
}
