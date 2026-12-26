// Tall buildings: office towers for a skyline, and hotels for a beach.
import { TAU, between, pick, rnd } from '../kit.js';

const STOREY = 3.2;

// ---- floor plans for prism(): corners of a building w by d, going around it ----
const plain = (w, d) => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
const chamfered = (w, d, n) => plain(w, d).flatMap(([a, b], i) => {
  const A = [a - Math.sign(a) * n, b],
    B = [a, b - Math.sign(b) * n];
  return i % 2 ? [A, B] : [B, A];
});
const notched = (w, d, n) => plain(w, d).flatMap(([a, b], i) => {
  const A = [a - Math.sign(a) * n, b],
    B = [a, b - Math.sign(b) * n],
    inner = [A[0], B[1]];
  return i % 2 ? [A, inner, B] : [B, inner, A];
});
const oval = (w, d, n = 16) => Array.from({ length: n }, (_, i) => [(Math.cos((i / n) * -TAU) * w) / 2, (Math.sin((i / n) * -TAU) * d) / 2]);

// Ribs up all four sides of a box, about `every` metres apart
function ribs(b, x, z, w, h, d, colour, { y = 0, every = 6.4, out = 0.7, thick = 0.7 } = {}) {
  const at = b.spot(x, z, 0, y);
  for (const [long, half, side] of [[w, d / 2, 0], [d, w / 2, 1]]) {
    const n = Math.max(1, Math.round(long / every));
    for (const k of [-1, 1])
      for (let i = 0; i <= n; i++) {
        const c = -long / 2 + (i / n) * long,
          p = (a, o, up) => (side ? at(k * (half + o), c - k * a, up) : at(c + k * a, k * (half + o), up)),
          t = thick / 2;
        for (const [a0, o0, a1, o1] of [[-t, 0, -t, out], [-t, out, t, out], [t, out, t, 0]])
          b.quad(p(a0, o0, 0), p(a1, o1, 0), p(a1, o1, h), p(a0, o0, h), colour, 'plaster', 0, thick, { v1: h / STOREY });
      }
  }
}

const GLASS = ['#9dbdd0', '#7396ae', '#86a9a9', '#b9cad2', '#567490', '#a99a86'],
  STONE = ['#d9d0bf', '#c7b9a2', '#cfd2cf', '#b8a692'],
  DARK = '#454d53';

// An office tower that fits in a lot w by d, `floors` tall. No two are the same.
export function skyscraper(b, x, z, w, d, floors, glass = GLASS) {
  const h = floors * STOREY,
    tint = pick(glass),
    stone = pick(STONE),
    skin = { row: 'mirror', first: 'glass', cap: '#6c7376' },
    W = w * 0.86,
    D = d * 0.86,
    kind = floors > 11 ? Math.floor(rnd() * 7) : 6;
  if (kind < 5) b.block(w, 2 * STOREY, d, stone, x, z, { row: 'glass', first: 'glass', roof: '#8b8f8e', parapet: 1 });
  const plant = (y, s = 0.5) => b.block(W * s, 4.2, D * s, '#8d9498', x, z, { y, row: 'metal', roof: '#6c7376' });
  const louvres = (corners, y) => b.prism(corners, STOREY * 1.4, DARK, x, z, { y, row: 'metal', cap: null, foot: 0 });
  if (kind === 0) {
    // cut-in corners, and a lantern on top
    const cut = Math.min(3.2, W / 6);
    b.prism(notched(W, D, cut), h, tint, x, z, skin);
    louvres(notched(W + 0.4, D + 0.4, cut), h * 0.52);
    b.prism(notched(W * 0.72, D * 0.72, cut * 0.7), 9.6, tint, x, z, { ...skin, first: 'mirror', y: h });
    if (floors > 24) mast(b, x, z, h + 9, floors * 0.8);
  } else if (kind === 1) {
    // eight-sided, narrower as it goes up
    const n = Math.min(W, D) * 0.2,
      low = h * 0.4;
    b.prism(chamfered(W, D, n), low, tint, x, z, { ...skin, cap: null });
    b.prism(chamfered(W, D, n), h - low, tint, x, z, { ...skin, y: low, lean: 0.78 });
    plant(h, 0.42);
    if (floors > 30) mast(b, x, z, h + 4, floors * 0.9);
  } else if (kind === 2) {
    // a roof like a blade
    b.prism(plain(W, D), h - 14, tint, x, z, { ...skin, cap: null });
    wedge(b, x, z, W, D, h - 14, 3, 22, tint);
  } else if (kind === 3) {
    // round-ended
    b.prism(oval(W * 1.06, D * 1.06), h, tint, x, z, { ...skin, smooth: true });
    louvres(oval(W * 1.08, D * 1.08), h - 6);
    b.prism(oval(W * 0.6, D * 0.6, 10), 5, '#8d9498', x, z, { y: h, row: 'metal', smooth: true });
  } else if (kind === 4) {
    // glass between two walls of stone that stand a bit taller
    b.prism(plain(W - 2, D), h, tint, x, z, skin);
    for (const k of [-1, 1]) b.block(2.4, h + 5, D + 1.6, stone, x + k * (W / 2 - 0.6), z, { row: 'plaster', roof: '#8b8f8e' });
    plant(h, 0.55);
  } else if (kind === 5) {
    // the old kind: stone ribs, steps near the top, and a copper hat
    let y = 0;
    for (const [s, part] of [[1, 0.62], [0.8, 0.24], [0.58, 0.14]]) {
      const tall = Math.round((h * part) / STOREY) * STOREY;
      b.block(w * s, tall, d * s, stone, x, z, { y, row: 'brickWindows', first: y ? 'brickWindows' : 'glass', roof: '#8b8f8e', parapet: 1.2 });
      ribs(b, x, z, w * s, tall + 1.6, d * s, stone, { y });
      y += tall;
    }
    const top = b.spot(x, z, 0, y),
      s = 0.4;
    b.prism(plain(w * s, d * s), Math.min(w, d) * 0.6, '#6f9c8c', x, z, { y, row: 'metal', lean: 0.04, cap: null });
    if (floors > 20) mast(b, x, z, top(0, 0, 0)[1] - b.height(x, z) + 6, floors * 0.6);
  } else {
    // plain offices, with bands of windows or ribs
    const wall = pick(STONE);
    b.block(w, h, d, wall, x, z, { row: pick(['office', 'office', 'glass']), first: 'glass', roof: '#8b8f8e', parapet: 1, start: Math.floor(rnd() * 8) });
    if (rnd() < 0.5) ribs(b, x, z, w, h + 1, d, wall, { out: 0.5, every: 6.4 });
    plant(h, 0.45);
  }
}
const mast = (b, x, z, y, tall) => b.bar([x, y, z], [x, y + tall, z], 0.6, '#cdd2d2', [x, 0, z]);

// The top of a tower, sloping from `low` metres at the back to `high` at the front
function wedge(b, x, z, w, d, y, low, high, tint) {
  const at = b.spot(x, z, 0, y),
    W = w / 2,
    D = d / 2,
    glass = (p, q, r, s, wide, v1) => b.quad(p, q, r, s, tint, 'mirror', 0, wide, { v1 });
  glass(at(-W, D, 0), at(W, D, 0), at(W, D, high), at(-W, D, high), w, high / STOREY);
  glass(at(W, -D, 0), at(-W, -D, 0), at(-W, -D, low), at(W, -D, low), w, low / STOREY);
  glass(at(W, D, 0), at(W, -D, 0), at(W, -D, low), at(W, D, high), d, high / STOREY);
  glass(at(-W, -D, 0), at(-W, D, 0), at(-W, D, high), at(-W, -D, low), d, high / STOREY);
  glass(at(-W, D, high), at(W, D, high), at(W, -D, low), at(-W, -D, low), w, d / STOREY);
}

// Exchange's own: the tallest thing anywhere, gold, with pale ribs, four steps and a crown
export function goldTower(b, x, z) {
  const gold = '#e3b45c',
    pale = '#efe3c4';
  b.block(74, 4 * STOREY, 66, pale, x, z, { row: 'glass', first: 'glass', roof: '#a99d80', parapet: 1.4 });
  ribs(b, x, z, 74, 4 * STOREY + 1.4, 66, pale, { every: 9.6, out: 1, thick: 1.4 });
  let y = 0;
  for (const [w, floors, cut] of [[52, 38, 6.4], [43, 34, 4.8], [33, 22, 3.2], [22, 10, 0]]) {
    const d = w * 0.88,
      h = floors * STOREY;
    b.prism(cut ? notched(w, d, cut) : plain(w, d), h, gold, x, z, { y, row: 'mirror', first: 'mirror', cap: '#8f7c4c', foot: 0, ground: false });
    ribs(b, x, z, w - 2 * cut, h + 3, d, pale, { y, every: 4.8, out: 0.8, thick: 0.9 });
    ribs(b, x, z, w, h + 1.5, d - 2 * cut, pale, { y, every: 4.8, out: 0.8, thick: 0.9 });
    b.prism(cut ? notched(w + 1.2, d + 1.2, cut) : plain(w + 1.2, d + 1.2), 2.4, pale, x, z, { y: y + h - 1.6, cap: null, foot: 0, ground: false });
    y += h;
  }
  b.prism(plain(17, 15), 9.6, pale, x, z, { y, row: 'glass', cap: null });
  b.prism(plain(19, 17), 26, gold, x, z, { y: y + 9.6, row: 'mirror', lean: 0.1, cap: null });
  mast(b, x, z, y + 34, 48);
}

// ---- hotels ----
// A line of balconies: a white edge with a pane of glass on it, past a wall that goes through `line` ([a, c] each, from
// the middle of the hotel). Walls behind are in shade.
function balconies(b, at, line, floors, { out = 1.9, colour = '#fbf8f1', every = 1 } = {}) {
  const past = line.map(([a, c], i) => {
    const [p, q] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]],
      long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [a - ((q[1] - p[1]) / long) * out, c + ((q[0] - p[0]) / long) * out];
  });
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q, P, Q] = [line[i], line[i + 1], past[i], past[i + 1]],
      wide = Math.hypot(P[0] - Q[0], P[1] - Q[1]);
    for (let f = 1; f < floors; f++) {
      const y = f * STOREY;
      b.quad(at(...P, y - 0.3), at(...Q, y - 0.3), at(...Q, y + 0.75), at(...P, y + 0.75), colour, 'plaster', 0, wide, { v1: 0.3 });
      b.quad(at(...p, y - 0.3), at(...q, y - 0.3), at(...Q, y - 0.3), at(...P, y - 0.3), '#8f8b86', 'plaster', 0, wide, { low: 0.5, high: 0.8 });
      b.quad(at(...P, y), at(...Q, y), at(...q, y), at(...p, y), '#d8d2c6', 'plaster', 0, wide, { high: 0.6 });
    }
    // a thin wall between every few rooms
    const n = Math.max(1, Math.round(wide / (6.4 * every)));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const s = k / n,
        inn = [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s],
        edge = [P[0] + (Q[0] - P[0]) * s, P[1] + (Q[1] - P[1]) * s];
      b.quad(at(...inn, 0), at(...edge, 0), at(...edge, floors * STOREY), at(...inn, floors * STOREY), colour, 'plaster', 0, out, { v1: floors });
    }
  }
}
// Its long side faces the sea (-z). kind: 0 to 4.
export function hotel(b, x, z, kind, floors, colour, trim) {
  const at = b.spot(x, z, 0),
    h = floors * STOREY,
    skin = { row: 'glass', first: 'glass', roof: '#dcd8cc' };
  if (kind === 0) {
    // a long curve, hollow toward the sea
    const n = 7,
      arc = (r) => Array.from({ length: n + 1 }, (_, i) => {
        const t = (i / n - 0.5) * 1.15;
        return [Math.sin(t) * r, 52 - Math.cos(t) * r];
      }),
      [back, front] = [arc(45), arc(60)]; // front is toward -z
    for (const [line, k] of [[front.slice().reverse(), 1], [back, -1]])
      for (let i = 0; i < n; i++) {
        const p = at(...line[i]),
          q = at(...line[i + 1]);
        b.wall(p[0], p[2], q[0], q[2], p[1], p[1] + h, k > 0 ? '#cfd6d6' : colour, k > 0 ? 'glass' : 'stoneWindows', { first: 'glass', start: i * 2, foot: 1 });
      }
    for (const i of [0, n]) {
      const [p, q] = i ? [back[i], front[i]] : [front[i], back[i]],
        [P, Q] = [at(...p), at(...q)];
      b.wall(P[0], P[2], Q[0], Q[2], P[1], P[1] + h + 4, trim, 'plaster', { foot: 1 });
    }
    for (let i = 0; i < n; i++) b.quad(at(...back[i], h), at(...back[i + 1], h), at(...front[i + 1], h), at(...front[i], h), '#dcd8cc', 'plaster', 0, 8, { v1: 4 });
    balconies(b, at, front.slice().reverse(), floors);
    b.block(16, 6, 9, trim, x, z - 1, { y: h, row: 'plaster', roof: '#dcd8cc' });
  } else if (kind === 1) {
    // a round tower with rings of balconies, and a restaurant on top
    const r = 13;
    b.drum(r, h, '#c9d3d4', x, z, { ...skin, cap: '#dcd8cc' });
    const ring = Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * -TAU) * r, Math.sin((i / 12) * -TAU) * r]);
    balconies(b, at, ring, floors, { colour });
    b.drum(r + 3, 1, '#fbf8f1', x, z, { y: h });
    b.drum(r + 1.5, 4, '#cfe0e4', x, z, { y: h + 1, row: 'glass' });
    b.drum(r + 3.5, 0.8, trim, x, z, { y: h + 5 });
    b.block(46, 7, 20, colour, x, z + 12, { row: 'glass', first: 'glass', roof: '#e9e4d6', parapet: 0.8 });
  } else if (kind === 2) {
    // steps down toward the beach, a garden on each
    const steps = 4,
      each = Math.max(2, Math.round(floors / steps));
    for (let i = 0; i < steps; i++) {
      const deep = 8,
        tall = (i + 1) * each,
        zz = -14 + i * deep;
      b.block(46, tall * STOREY, deep + 0.2, colour, x, z + zz, { ...skin, row: i === steps - 1 ? 'stoneWindows' : 'glass', parapet: 0.9 });
      const face = b.spot(x, z + zz, 0, i * each * STOREY);
      balconies(b, face, [[23, -deep / 2], [-23, -deep / 2]], each, { every: 1 });
      for (let k = -2; k < 3; k++) b.box(4, 1.2, 1.4, '#4f7a3a', x + k * 9, z + zz - 2.4, tall * STOREY + 0.2);
    }
    b.block(8, steps * each * STOREY + 6, 9, trim, x + 19, z + 11, { row: 'plaster', roof: '#dcd8cc' });
  } else if (kind === 3) {
    // two slabs at an angle, joined by the lifts
    for (const k of [-1, 1]) {
      const turn = k * 0.32,
        c = b.spot(x + k * 19, z + 2, turn);
      b.block(34, h, 13, k > 0 ? '#c9d3d4' : '#c9d3d4', x + k * 19, z + 2, { ...skin, turn, start: k + 2 });
      balconies(b, c, [[17, -6.5], [-17, -6.5]], floors, { colour });
      balconies(b, c, [[-17, 6.5], [17, 6.5]], floors, { colour });
      const e = c(k * 17.6, 0);
      b.block(1.4, h + 2, 17, colour, e[0], e[2], { turn, row: 'plaster', roof: '#dcd8cc' });
    }
    b.block(9, h + 8, 14, trim, x, z + 1, { row: 'plaster', roof: '#dcd8cc' });
    b.box(9.6, 3, 14.6, '#fbf8f1', x, z + 1, h + 3);
  } else {
    // an old seaside one from the thirties: low, round corners, stripes and a tall sign
    const low = Math.min(floors, 7),
      H = low * STOREY;
    b.block(30, H, 15, colour, x, z, { row: 'stoneWindows', first: 'glass', roof: '#dcd8cc', parapet: 1.2 });
    for (const k of [-1, 1]) {
      b.drum(7.5, H + 1.2, colour, x + k * 15, z, { row: 'stoneWindows', first: 'glass', cap: '#dcd8cc', sides: 16 });
      for (let f = 1; f <= low; f++) b.drum(7.9, 0.45, trim, x + k * 15, z, { y: f * STOREY - 0.3, sides: 16, cap: null });
    }
    for (let f = 1; f <= low; f++) b.box(30, 0.45, 15.8, trim, x, z, f * STOREY - 0.3);
    b.block(4.5, H + 11, 16.6, '#fbf8f1', x, z, { row: 'plaster', roof: '#dcd8cc' });
    b.box(1, 12, 5, trim, x, z - 9.4, H - 1);
  }
}
// A pool with loungers, in front of a hotel
export function pool(b, x, z, w, d) {
  b.box(w + 8, 0.5, d + 6, '#e9dfca', x, z, -0.1);
  b.box(w, 0.3, d, '#33b7cf', x, z, 0.2);
  for (let i = 0; i < 8; i++) b.box(0.8, 0.35, 2, '#ffffff', x - w / 2 + 1 + (i * (w - 2)) / 7, z - d / 2 - 1.8, 0.4);
}
