// The country on the route map: its shape, its woods and fields, and a small town at every place.
// Nothing is drawn in here, so tools/world/map.mjs can ask for it too, to bake the map's one big picture (map.py).
import * as T from 'three';
import { HOME as home, PLACES } from '../../sim/places.js';
import { TAU, between, boat, peak, pick, reseed, rnd } from '../kit.js';
import { Builder } from './buildings.js';
import { bumps, crests, offLine, rough, smooth } from './land.js';
import { airfield, mine, railwayHotel } from './places.js';
import { bridge, downtown, homes, tank, terminal } from './town.js';

export const HOME = home.map;
export const FLOOR = 0.35; // how high the flat ground at a place sits
export const SEA = -0.3;
export const LAND = { x: [-43, 57], z: [-34, 58] }; // what the picture covers
const METRE = 1 / 34; // towns are built in metres and shrunk by this. The country between them is squeezed much smaller.

const spots = [...PLACES.map((p) => p.map), HOME],
  at = (id) => PLACES.find((p) => p.id === id).map;
const near = (id, x, z, r) => {
  const [a, b] = at(id);
  return 1 - smooth(r * 0.5, r, Math.hypot(x - a, z - b));
};
// How far inland a point is. Below zero is sea.
function inland(x, z) {
  const west = -25.5 + 9.5 * smooth(11, 17, z) + 1.1 * Math.sin(z * 0.55) - 3 * smooth(26, 33, z),
    east = 28 + 1.6 * Math.sin(z * 0.4 + 1),
    north = z + 25 + 1.5 * Math.sin(x * 0.3),
    south = 40.5 + 1.3 * Math.sin(x * 0.5) - 5 * smooth(13, 20, x);
  const [ix, iz] = at('isle'),
    [sx, sz] = at('shore'),
    [bx, bz] = at('sandbar');
  return (
    Math.max(
      Math.min(x - west, east - x, south - z, north),
      3.3 - Math.hypot((x - ix) * 0.8, (z - iz) * 1.15),
      3 - Math.hypot((x - bx) * 0.55, (z - bz) * 1.1),
      9 + Math.sin(z * 0.6) - Math.hypot((x - sx - 4) * 0.95, (z - sz) * 0.5),
    ) +
    (0.35 + 0.65 * flat(x, z)) * 3.4 * rough(x / 5.5 + 3, z / 5.5, 5) // bays and headlands, but never through a strip
  );
}
// Rivers: [width, x, z, x, z...]. The big one runs past Gravel Lake and Home to Rivertown and out to the east.
// They're rounded off below, and thin where they start.
const RIVERS = [
  [0.95, -19, -2, -15.5, -2.6, -13, -3.4, -8.5, -3.6, -5, -2.2, -2, 2.6, 2.5, 4.2, 5.5, 2.4, 7.5, 0.35, 12.5, 0.35, 16, 1.8, 20, 0.6, 24, 1.4, 30, 0.8],
  [0.6, -17, 6, -13, 8.6, -9.5, 7.4, -7, 5.2, -4.4, 4.6, -2.6, 2.6],
  [0.75, -6, 33, -2, 28.5, 2.6, 26.6, 6, 27.6, 10, 25.4, 15, 26.4, 20, 24.6, 30, 25.4],
].map(([w, ...p]) => {
  const pts = [];
  for (let i = 0; i < p.length; i += 2) pts.push(new T.Vector3(p[i], 0, p[i + 1]));
  const line = new T.CatmullRomCurve3(pts).getPoints(pts.length * 5);
  const zs = line.map((q) => q.z);
  return { w, line: [1, ...line.flatMap((q) => [q.x, q.z])], from: pts[0], north: Math.min(...zs) - 1.6, south: Math.max(...zs) + 1.6 };
});
// How far from the middle of a river, counted in half widths, or more than 5 if it's nowhere near
const river = (r, x, z) => {
  if (z < r.north || z > r.south) return 9;
  const d = offLine(r.line, x, z, 1.6);
  if (d >= 1.6) return 9;
  return (d + 0.2 * bumps(x * 1.6, z * 1.6) + 0.07 * bumps(x * 4, z * 4)) / (r.w * 0.5 * (0.3 + 0.7 * smooth(0, 9, Math.hypot(x - r.from.x, z - r.from.z))));
};
const flat = (x, z) => {
  let k = 1;
  for (const [a, b] of spots) k = Math.min(k, smooth(2.6, 5, Math.hypot((x - a) * 0.75, z - b)));
  return k;
};
export function height(x, z, fine = 0) {
  const inn = inland(x, z);
  if (inn < -3) return -1.6;
  let h = 0.75 + 1.1 * rough(x / 7, z / 7, 4 + fine) + (z < -10 ? (-10 - z) * 0.05 : 0);
  // the western mountains, and a lower range in the north-east
  const west = Math.exp(-(((x + 20.5 + 1.2 * Math.sin(z * 0.6)) / 3.6) ** 2)) * smooth(-13, -5, z) * (1 - smooth(9, 14.5, z)),
    east = 0.42 * Math.exp(-(((x - 21) / 4) ** 2) - ((z + 12) / 6) ** 2);
  if (west + east > 0.02) h += (west + east) * (1.1 + 6.2 * crests(x / 5.2 + 2, z / 5.2, 5 + fine));
  // lakes, left behind all over the north by the ice
  const wet = bumps(x / 3.1 + 40, z / 2.6) + 0.5 * bumps(x / 1.3, z / 1.1 + 9) + 0.25 * bumps(x / 0.6, z / 0.5);
  h -= 2.4 * smooth(0.42, 0.62, wet) * (1 - smooth(9, 17, z)) * (1 - west);
  // red country with flat-topped hills
  const dry = near('mesa', x, z, 13);
  if (dry) {
    const m = 0.5 + 0.9 * rough(x / 3.4 + 7, z / 3.4, 4 + fine) + 0.3 * bumps(x / 6, z / 6 + 2);
    h = h * (1 - dry) + dry * (0.45 + 0.95 * smooth(0.6, 0.66, m) + 0.75 * smooth(0.82, 0.87, m) + 0.25 * m);
  }
  const k = flat(x, z);
  h = h * k + FLOOR * (1 - k);
  for (const r of RIVERS) {
    const q = river(r, x, z);
    if (q < 6) h = Math.min(h, SEA - 0.3 + 0.3 * Math.max(0, q - 0.1) * r.w + 0.35 * Math.max(0, q - 1) ** 2);
  }
  return inn > 1.4 ? h : -1.6 + (Math.max(h, 0.1) + 1.6) * smooth(-1.3, 1.3, inn);
}
// Farmland, 0 to 1: the open middle of the country
export function farms(x, z) {
  const k = smooth(4, 10, z) * (1 - smooth(28, 35, z)) * smooth(-13, -8, x) * (1 - near('mesa', x, z, 17));
  return k && k * smooth(-0.28, -0.05, bumps(x / 9 + 2, z / 8) + 0.35 * bumps(x / 3, z / 3) + 0.12);
}
// How thick the woods are, 0 to 1. Anything thinner than `least` counts as nothing, which saves working out the rest.
export function woods(x, z, least = 0) {
  const k =
    smooth(-0.35, 0.05, bumps(x / 5 + 11, z / 5) + 0.6 * bumps(x / 1.9, z / 1.9)) *
    smooth(-15.5, -9, z + 2 * bumps(x / 4, z / 4)) *
    (1 - 0.75 * smooth(24, 32, z)) *
    (1 - near('mesa', x, z, 16)) *
    (1 - near('ice', x, z, 8));
  if (k <= least) return 0;
  let clear = 1; // room for the strip and its town
  for (const [a, b] of spots) clear = Math.min(clear, smooth(0.8, 1.15, Math.hypot((x - a) / 4.6, (z - b + 1.5) / 3.3) + 0.3 * bumps(x * 0.9, z * 0.9)));
  const thick = k * clear * (1 - 0.92 * farms(x, z));
  if (thick <= least || inland(x, z) < 1.1) return 0;
  const h = height(x, z);
  return h < 0.12 || h > 2.7 ? 0 : thick * smooth(0.5, 0.9, Math.min(...RIVERS.map((r) => river(r, x, z) * r.w * 0.5)));
}
// What else map.py paints by: how icy and how red the ground is
export const ice = (x, z) => near('ice', x, z, 6.4);
export const red = (x, z) => near('mesa', x, z, 13.5);

// ---- a small town at each place. Metres, with the strip along the x axis and the town behind it ----
const SMALL = { roofs: ['#5a4d44', '#6b4a3b', '#565c60'], walls: ['#e3ddcc', '#a9bcc4', '#b5705a', '#c9b98f', '#d8d3c7'], every: 17, back: 11, gap: 0.12, chimney: 0 };
const STONE = [{ row: 'stoneWindows', first: 'stoneWindows', walls: ['#c9785a', '#d8b48a', '#e2d6bf', '#b76049'], most: 60 }];
const GLASS = [{ row: 'glass', first: 'glass', walls: ['#7da3b8', '#5f86a0', '#c0a05c', '#a9c4d2'], most: 90 }];
const spire = (b, x, z, w, h, colour, roof) => {
  b.block(w, h, w, colour, x, z, { row: 'stoneWindows' });
  b.add(new T.ConeGeometry(w * 0.72, h * 0.75, 4).rotateY(Math.PI / 4).translate(0, h * 1.375, 0), roof, x, 0, z);
};
const TOWNS = {
  gravel(b) {
    mine(b, -48, -62);
    homes(b, 52, -46, 100, -46, SMALL);
  },
  river(b) {
    bridge(b, 24, -24, 24, -58, { arches: 1, wide: 9 });
    downtown(b, { x: -46, z: -78, cols: 3, rows: 2, lot: [44, 36], street: 9 }, (x) => 4 + 13 * Math.exp(-((x / 34) ** 2)));
    railwayHotel(b, -92, -72);
  },
  point(b) {
    homes(b, -70, -44, 34, -44, { ...SMALL, walls: ['#a8443a', '#c79a4b', '#3f6f93', '#5c8a72'], roofRow: 'metalRoof', roofs: ['#9aa4a8'] });
    for (const [x, z, r] of [[66, -48, 12], [88, -56, 8]]) b.add(new T.IcosahedronGeometry(r, 1).translate(0, r * 0.8, 0), '#f3f4f1', x, 0, z);
    for (let i = 0; i < 3; i++) tank(b, -60 + i * 22, -78, 9, 9);
  },
  ice(b) {
    ship(b, 52, -70, 0.3);
    homes(b, -84, -46, 4, -46, { ...SMALL, walls: ['#a8443a', '#3f6f93', '#c79a4b'], roofs: ['#eef3f5'] });
  },
  ridge(b) {
    homes(b, -80, -44, 60, -44, { ...SMALL, walls: ['#efe5cf', '#e3d2b0', '#d9c3a0'], roofs: ['#8a4b32', '#6f3c2a'] });
    spire(b, -20, -74, 8, 22, '#f1efe6', '#8a4b32');
  },
  capital(b) {
    terminal(b, -40, -34, 90, '#2f5f86', { floors: 3 });
    b.block(6, 34, 6, '#eef0ee', 40, -38, { row: 'plaster' });
    b.add(new T.CylinderGeometry(7, 5, 7, 8).translate(0, 37, 0), '#294b66', 40, 0, -38);
    downtown(b, { x: -62, z: -78, cols: 4, rows: 2, lot: [38, 36], street: 8 }, (x) => 6 + 24 * Math.exp(-(((x + 4) / 40) ** 2)));
  },
  isle(b) {
    homes(b, -76, -40, 40, -40, { ...SMALL, walls: ['#fbfaf6', '#a8443a', '#3f6f93', '#c79a4b'], roofs: ['#4b5058'] });
    for (let i = 0; i < 5; i++) b.add(new T.CylinderGeometry(5.4 - i * 0.6, 6 - i * 0.6, 9, 10).translate(0, 4.5 + i * 9, 0), i % 2 ? '#fbfaf6' : '#c23a2c', 78, 0, -36);
  },
  harbour(b) {
    downtown(b, { x: -62, z: -48, cols: 4, rows: 2, lot: [36, 30], street: 7 }, () => 4, { styles: STONE });
    spire(b, 14, -96, 14, 44, '#d8c8a6', '#4f8d7c');
  },
  commons(b) {
    for (const z of [-42, -72, -100]) homes(b, -92, z, 92, z, SMALL);
  },
  money(b) {
    downtown(b, { x: -52, z: -54, cols: 3, rows: 2, lot: [44, 36], street: 8 }, (x) => 9 + 26 * Math.exp(-(((x - 8) / 34) ** 2)), { styles: GLASS });
    b.block(20, 150, 20, '#c9a45c', 10, -100, { row: 'glass' });
    b.block(13, 18, 13, '#e6cf95', 10, -100, { y: 150, row: 'glass' });
    b.bar([10, 168, -100], [10, 200, -100], 2, '#e6cf95');
  },
  sandbar(b) {
    for (let i = 0; i < 7; i++) b.block(20, between(6, 15) * 3.2, 12, pick(['#fbfaf6', '#f6cdb8', '#f3e3b5', '#bfe0dc']), -84 + i * 28, -46, { row: 'office' });
    for (let i = 0; i < 16; i++) b.add(new T.ConeGeometry(4, 3, 6).translate(0, 5, 0), pick(['#c23a2c', '#e0b040', '#fff', '#2a8fb0']), -84 + i * 11, 0, 36 + (i % 2) * 9);
  },
  mesa(b) {
    b.gabled(56, 14, 24, '#8f9aa0', '#6f7a80', -30, -50, { row: 'metalWindows', gable: 'metal', roofRow: 'metalRoof', pitch: 0.4 });
    for (let i = 0; i < 5; i++) b.add(new T.CylinderGeometry(3.4 - i * 0.3, 3.7 - i * 0.3, 12, 10).translate(0, 6 + i * 12, 0), i === 4 ? '#c23a2c' : '#d9cdb8', 20, 0, -50);
    homes(b, 44, -44, 100, -44, { ...SMALL, walls: ['#e6c39a', '#dcb487', '#f0d6b2'], roofs: ['#b98a60'] });
  },
  shore(b) {
    for (const z of [-42, -72]) homes(b, -92, z, 50, z, { ...SMALL, walls: ['#d8cdb8', '#c9bda6', '#e6dfd0'], roofs: ['#8a4b32', '#5d6670', '#9a5a3c'], roofRow: 'tiles' });
    spire(b, 74, -52, 15, 38, '#cfc3ac', '#5d6670');
    b.gabled(40, 16, 15, '#cfc3ac', '#5d6670', 96, -52, { row: 'stoneWindows', gable: 'stoneWindows', roofRow: 'metalRoof' });
  },
  home(b) {
    airfield(b, { roof: '#c8372b' }, {});
    homes(b, -86, -46, -30, -46, SMALL);
    homes(b, -86, -78, -30, -78, SMALL);
  },
};
function ship(b, x, z, turn) {
  const s = Math.sin(turn),
    c = Math.cos(turn);
  b.box(74, 8, 13, '#a33a2c', x, z, 0, turn);
  b.box(13, 11, 11, '#efede4', x - 27 * c, z + 27 * s, 8, turn);
  b.box(5, 6, 5, '#c9912f', x - 28 * c, z + 28 * s, 19, turn);
}

// Everything that stands on the map: buildings as one Builder, trees as treeCards() wants them
export function country() {
  reseed(77);
  const all = new Builder(height);
  for (const p of [...PLACES, home]) {
    const b = new Builder(),
      [x, z] = p.map;
    TOWNS[p.id]?.(b);
    for (let i = 0; i < b.pos.length; i += 3) all.pos.push(b.pos[i] * METRE + x, b.pos[i + 1] * METRE + FLOOR, b.pos[i + 2] * METRE + z);
    for (const v of b.uv) all.uv.push(v);
    for (const v of b.row) all.row.push(v);
    for (const v of b.col) all.col.push(v);
  }
  const trees = [];
  for (let x = -27; x < 48; x += 0.42)
    for (let z = -22; z < 42; z += 0.42) {
      const X = x + rnd() * 0.42,
        Z = z + rnd() * 0.42,
        luck = rnd() * 1.6;
      if (luck > 1) continue;
      if (luck < woods(X, Z, luck)) trees.push(X, height(X, Z) - 0.02, Z, between(0.42, 0.85), pick([0, 0, 1, 1, 2, 3, 4]), between(0.8, 1.15));
    }
  return { b: all, trees };
}
// In the shape mark() (plan.js) wants, to tell when the picture is out of date
export const asPlan = (c = country()) => ({ ...c, len: 0, height: (x, z) => height(x / 100, z / 100) });
