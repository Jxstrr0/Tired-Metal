// Far Shore's castle: walls that follow the edge of its rock, towers of every age, and the houses inside.
import * as T from 'three';
import { TAU } from '../kit.js';

const STONE = '#c6b594',
  PALE = '#d6c8aa',
  SLATE = '#59616e',
  CLAY = '#9a5038';
// The corners of the outer wall, from the middle of the rock: [x, z, how thick the tower there is, how tall, roof]
const RING = [
  [-60, 22, 6.5, 25, 1],
  [-34, 46, 5.5, 21, 0],
  [8, 50, 7.5, 27, 0],
  [48, 38, 6, 23, 1],
  [66, 4, 8, 30, 1],
  [50, -34, 6, 23, 0],
  [10, -50, 7, 26, 1],
  [-36, -42, 5.5, 22, 0],
  [-62, -14, 6.5, 25, 1],
];
const HIGH = 14; // the outer wall

export function castle(b, x, z) {
  const base = b.height(x, z),
    up = (X, Z, y) => base + y - b.height(X, Z); // everything is measured from the middle of the rock
  const put = { row: 'castle', first: 'castle', ground: false, foot: 0 };
  // Teeth along the top of a wall, from (x0, z0) to (x1, z1)
  const teeth = (x0, z0, x1, z1, y, colour = PALE) => {
    const long = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(long / 3)),
      turn = Math.atan2(z0 - z1, x1 - x0);
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n,
        X = x0 + (x1 - x0) * s,
        Z = z0 + (z1 - z0) * s;
      b.box(1.7, 1.7, 0.9, colour, X, Z, up(X, Z, y), turn);
    }
  };
  // A round tower: wider at the foot, a parapet that hangs over near the top, then teeth or a pointed roof
  const tower = (X, Z, r, tall, roof, colour = STONE) => {
    const y = up(X, Z, 0);
    b.drum(r * 1.16, 11, colour, X, Z, { ...put, y: y - 9, lean: 1 / 1.16, cap: null });
    b.drum(r, tall, colour, X, Z, { ...put, y, cap: null });
    b.drum(r * 1.14, 3.4, PALE, X, Z, { ...put, y: y + tall - 2, cap: '#9d917b' });
    const n = Math.round((TAU * r) / 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      b.box(1.5, 1.7, 0.9, PALE, X + Math.cos(a) * r * 1.08, Z + Math.sin(a) * r * 1.08, y + tall + 1.4, Math.PI / 2 - a);
    }
    if (roof) {
      b.drum(r * 0.92, 3.6, colour, X, Z, { ...put, y: y + tall + 1.4, cap: null });
      cone(X, Z, r * 1.06, r * 2.1, y + tall + 5);
    }
    // arrow slits
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r;
      b.box(0.5, 2.2, 0.3, '#22252a', X + Math.cos(a) * r, Z + Math.sin(a) * r, y + 6 + (i % 3) * 5, Math.PI / 2 - a);
    }
  };
  const cone = (X, Z, r, tall, y, colour = SLATE) => {
    const from = b.pos.length / 3;
    b.add(new T.ConeGeometry(r, tall, 14, 1, true).translate(0, tall / 2, 0), colour, X, y, Z, 0, 'shingles');
    b.round.push([from, b.pos.length / 3, X, Z]);
    b.bar([X, y + tall - 0.5, Z], [X, y + tall + 3, Z], 0.22, '#d9b64a', [X, 0, Z]);
  };

  // the outer wall, as thick as a room, with a walk on top
  RING.forEach(([a, c], i) => {
    const [p, q] = RING[(i + 1) % RING.length],
      long = Math.hypot(p - a, q - c),
      ox = ((q - c) / long) * 1.6,
      oz = ((a - p) / long) * 1.6;
    const W = [x + a, z + c, x + p, z + q];
    for (const k of [-1, 1]) {
      const [x0, z0, x1, z1] = [W[0] + ox * k, W[1] + oz * k, W[2] + ox * k, W[3] + oz * k];
      if (k > 0) b.wall(x1, z1, x0, z0, base - 10, base + HIGH, STONE, 'castle', { ground: false });
      else b.wall(x0, z0, x1, z1, base - 4, base + HIGH, STONE, 'castle', { ground: false });
      teeth(x0, z0, x1, z1, HIGH);
    }
    const top = base + HIGH;
    b.quad([W[0] + ox, top, W[1] + oz], [W[2] + ox, top, W[3] + oz], [W[2] - ox, top, W[3] - oz], [W[0] - ox, top, W[1] - oz], '#a99d86', 'plaster', 0, long);
  });
  for (const [a, c, r, tall, roof] of RING) tower(x + a, z + c, r, tall, roof);

  // the gatehouse, looking down at the town
  const gx = x - 63,
    gz = z + 4;
  for (const k of [-1, 1]) tower(gx - 5, gz + k * 8, 4.6, 24, 1);
  b.block(12, 21, 13, STONE, gx - 2, gz, { ...put, y: up(gx - 2, gz, 0), roof: '#a99d86' });
  b.box(0.6, 8.5, 5.4, '#1d1a18', gx - 8.1, gz, up(gx - 8, gz, -1));
  b.add(new T.CylinderGeometry(2.7, 2.7, 0.6, 12).rotateZ(Math.PI / 2), '#1d1a18', gx - 8.1, up(gx - 8, gz, 7.5), gz);
  teeth(gx - 8, gz - 6, gx - 8, gz + 6, 21);

  // the keep: the oldest and tallest, a square with a turret on every corner
  const kx = x + 14,
    kz = z - 10,
    ky = up(kx, kz, 0),
    KH = 40;
  b.block(27, KH, 23, PALE, kx, kz, { ...put, y: ky, roof: '#8f846f' });
  for (const [a, c, k] of [[-1, 1, 3], [1, 1, 0], [1, -1, 0], [-1, -1, 0]]) {
    const [X, Z] = [kx + a * 13.5, kz + c * 11.5];
    b.drum(3.6, KH + 7 + k * 3, STONE, X, Z, { ...put, y: up(X, Z, 0), sides: 10, cap: null });
    b.drum(4.2, 2.6, PALE, X, Z, { ...put, y: up(X, Z, KH + 5 + k * 3), sides: 10, cap: '#8f846f' });
    cone(X, Z, 4.3, 9, up(X, Z, KH + 7.6 + k * 3));
  }
  for (const [a, c, p, q] of [[-10, 11, 10, 11], [-10, -11, 10, -11], [13, -8, 13, 8], [-13, -8, -13, 8]]) teeth(kx + a, kz + c, kx + p, kz + q, KH);
  // tall windows, in pairs
  for (let f = 0; f < 4; f++)
    for (const a of [-7, 0, 7]) {
      for (const k of [-1, 1]) for (const s of [-0.8, 0.8]) b.box(1, 3.2, 0.3, '#262b33', kx + a + s, kz + k * 11.6, up(kx + a, kz + k * 11.6, 11 + f * 7));
      if (a) for (const k of [-1, 1]) for (const s of [-0.8, 0.8]) b.box(0.3, 3.2, 1, '#262b33', kx + k * 13.6, kz + a * 0.8 + s, up(kx + k * 13.6, kz + a * 0.8, 11 + f * 7));
    }

  // the palace along the south wall, a chapel, stables, and the great round tower
  const range = (w, h, d, X, Z, turn, wall, roof, more = {}) =>
    b.gabled(w, h, d, wall, roof, X, Z, { y: up(X, Z, 0), turn, row: 'stoneWindows', first: 'castle', gable: 'plaster', pitch: 1.35, over: 0.4, chimney: 2, ...more });
  range(44, 16, 12, x + 22, z + 31, 0.24, '#e2d3b2', CLAY);
  range(14, 16, 10, x + 8, z + 27, 0.24 + Math.PI / 2, '#e2d3b2', CLAY);
  range(14, 16, 10, x + 36, z + 21, 0.24 + Math.PI / 2, '#e2d3b2', CLAY);
  range(26, 10, 10, x - 30, z - 24, 0.75, '#d9c8a4', SLATE);
  range(22, 8, 9, x + 30, z - 34, -0.4, '#d9c8a4', CLAY);
  range(24, 11, 9, x - 22, z + 22, -0.5, PALE, SLATE, { gable: 'castle', chimney: 0 });
  const [sx, sz] = [x - 32, z + 17];
  b.block(5.5, 20, 5.5, PALE, sx, sz, { ...put, y: up(sx, sz, 0), turn: -0.5 });
  b.add(new T.ConeGeometry(4.2, 15, 4, 1, true).rotateY(Math.PI / 4).translate(0, 7.5, 0), SLATE, sx, up(sx, sz, 20), sz, -0.5, 'shingles');
  tower(x - 14, z - 20, 9, 34, 1, PALE);

  // the flag, big enough to see from the runway
  const fy = up(x - 14, z - 20, 34 + 5 + 19);
  b.bar([x - 14, fy, z - 20], [x - 14, fy + 12, z - 20], 0.35, '#e9e9e2', [x - 14, 0, z - 20]);
  b.box(8, 4.4, 0.25, '#c23a2c', x - 9.9, z - 20, fy + 7.4 + b.height(x - 14, z - 20) - b.height(x - 9.9, z - 20));
}
