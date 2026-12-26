// How each place looks: its land, sky, trees and buildings. What it asks of a plane is in sim/places.js.
import * as T from 'three';
import { crests, rough, smooth } from './land.js';
import { bridge, cars, cathedral, church, clockTower, crane, dome, downtown, farm, fisher, freighter, homes, lighthouse, lotOf, sailboat, streetsOf, tank, terminal, terrace, waterTower } from './town.js';
import { castle } from './castle.js';
import { croft, ferry, racks, turbine } from './crofts.js';
import { bulb, curve, suburb } from './suburb.js';
import { goldTower, hotel, pool } from './towers.js';
import { airliner } from './airliner.js';
import { TAU, between, boat, peak, pick, rnd } from '../kit.js';

// ---- the places ----
// end: what's waiting past the strip: 'trees', 'rock', 'sea', 'ice' or 'open'. play/endings.js uses it when a take-off goes wrong.
// sea: how far below the strip the water is, for places standing in it.   edge: how far past the strip the land stops.
// build(b, len) adds what makes the place itself. paving(b, len) lays slabs and painted lines.
// kind: its colours, in KINDS in tools/world/ground.py.   photo: its sky.   storm: 'snow' or 'dust', if not rain.
// trees: { sheet, cards: which pictures in it (trees.js), many, tall, gaps, above, below, keep(x, z, len) }.   tidy: no weeds in the asphalt.
// streets, paths: [how wide, x, z, x, z...].   lots, yards, aprons: [x, z, half as long, half as wide].
// water: { deep, shallow } colours, for places by the sea.   wild: [x, z, how far around] where nobody farms.
// fields: [x, z, half along, half across, turn, { colour, rows: how plain its rows are }], painted.   lawns: how far gardens reach from a street.
// gulls: [x, y, z, how wide they circle, how many].
const NORTH = {
  haze: [350, 2300],
  sky: ['#4a86bf', '#cfdfe8'],
  fog: '#c3d3dc',
  ground: '#7f9a52',
  shoulder: '#93ad5c',
  land: { rise: 12, hills: [60, 230] },
  trees: {},
  roof: '#d9352b',
};
// Capital City's middle
const CAPITAL = { x: 800, z: -1160, cols: 7, rows: 5, lot: [88, 62], street: 16 };
// Exchange's towers, on the far bank
const WALL = { x: 392, z: -712, cols: 9, rows: 4, lot: [88, 62], street: 14 };
// Twin Forks' streets of homes: two loops on each side of the strip, and short ends off them
const SUBURB = [
  curve([180, -92, 166, -170, 205, -265, 330, -318, 500, -326, 650, -326, 780, -308, 842, -236, 838, -92]),
  curve([500, -92, 512, -160, 494, -240, 500, -326]),
  curve([300, -92, 262, -150, 280, -222, 380, -250, 494, -240]),
  curve([494, -240, 620, -252, 730, -226, 762, -160, 742, -92]),
  curve([392, -92, 384, -130, 390, -164]),
  bulb(391, -175),
  curve([628, -92, 636, -130, 630, -164]),
  bulb(629, -175),
  curve([1012, 132, 900, 140, 760, 162, 600, 142, 420, 160, 260, 136, 165, 190, 176, 285, 280, 334, 420, 322, 560, 340, 720, 318, 880, 336, 1003, 326]),
  curve([420, 160, 436, 240, 420, 322]),
  curve([700, 154, 684, 240, 720, 318]),
  curve([560, 145, 552, 190, 560, 226]),
  bulb(561, 237),
  curve([280, 334, 296, 290, 288, 246]),
  bulb(287, 235),
  curve([850, 332, 836, 280, 830, 240]),
  bulb(829, 229),
].map((p) => [7, ...p]);
// Gull Island's small farms: [x, z, turn, fields], each field [x, z, half along, half across, turn, what grows there]
const HAY = { colour: '#a3a052', rows: 0.05 },
  OATS = { colour: '#b9a55a', rows: 0.07 },
  KALE = { colour: '#4f6b38', rows: 0.12 },
  GREEN = { colour: '#6f9145', graze: 9 };
const CROFTS = [
  [70, -236, 0.1, [[36, -284, 30, 22, 0.1, GREEN], [100, -290, 28, 20, 0.05, HAY], [22, -214, 20, 15, 0.12, KALE]]],
  [196, -238, -0.15, [[212, -308, 32, 20, -0.12, HAY], [150, -218, 18, 13, -0.1, GREEN]]],
  [470, -262, 0.2, [[456, -304, 34, 20, 0.15, GREEN], [524, -290, 24, 16, 0.2, OATS]]],
  [664, -262, -0.1, [[720, -278, 30, 18, -0.15, GREEN], [612, -260, 22, 14, 0, HAY]]],
  [-40, -180, 0.5, [[-90, -160, 26, 18, 0.45, GREEN], [-76, -222, 24, 16, 0.4, OATS]]],
  [812, -238, 0.35, [[850, -280, 26, 18, 0.3, HAY]]],
];
// Old Harbour's streets run along the water, on three sides of it
const OLD_STREETS = [
  [8, -130, -350, 1330, -350],
  [8, -130, -412, 1330, -412],
  [8, -60, -474, 1330, -474],
  [8, 1430, -330, 1430, 340],
  [8, 1492, -330, 1492, 340],
  [8, -10, 380, 1210, 380],
];
// Far Shore's old town
const OLD_TOWN = [
  ...[-342, -404, -466, -622].map((z) => [8, 110, z, 1170, z]),
  [8, 110, -546, 590, -546],
  [8, 760, -546, 970, -546],
  [8, 110, -342, 110, -690],
];
// Copper Mesa: [x, z, how long, how wide, how tall], and the pit: [x, z, half as long, half as wide]
const MESAS = [[250, -980, 330, 200, 150], [1420, -720, 300, 170, 185], [2050, -1050, 420, 260, 210], [-700, -760, 260, 210, 140], [520, 820, 340, 180, 165], [1650, 760, 270, 200, 150], [3050, -520, 230, 250, 190], [3300, 700, 300, 260, 160], [-1300, 500, 400, 260, 180]];
const PIT = [780, -590, 215, 185];
// Metres inside a box with round corners, measured from its middle: `a` and `b` are half its sides. Less than 0 is outside.
function inBox(x, z, a, b, r) {
  const p = Math.abs(x) - a + r,
    q = Math.abs(z) - b + r;
  return r - Math.hypot(Math.max(p, 0), Math.max(q, 0)) - Math.min(0, Math.max(p, q));
}
// Down to the sea, `d` metres out from the top of the bank. The slope is BANK in play/endings.js.
const cliff = (d, sea) => Math.max(-sea - 9, (sea * d) / 48);
// High Notch's ridge: it stands across the end of the strip, and falls away to a gap right where you're heading
function notch(x, z, h, len, fine) {
  const off = Math.abs(z),
    rise = smooth(46, 340, off),
    crest = 78 + 330 * rise * (0.62 + 0.75 * crests(z / 460 + 2, 0.4, 3)),
    wide = 220 + (crest - 78) * 0.75,
    from = Math.abs(x - len - 700 - 70 * rise * rough(z / 260, 3, 2)) / wide;
  // a valley behind the gap, so what you see through it is sky
  if (x > len + 500) h *= 1 - 0.9 * Math.exp(-((z / (x - len - 100) / 0.3) ** 2)) * smooth(500, 900, x - len);
  if (from >= 1) return h;
  const crags = rise * 46 * rough(x / 95, z / 95, 3 + fine) * smooth(0, 0.3, 1 - from);
  return Math.max(h, crest * (1 - from) + crags);
}
// Rivertown's middle: its streets are in the ground's picture and its buildings stand between them
const CITY = { x: 381, z: -666, cols: 6, rows: 4, lot: [88, 46], street: 14 };
const height = (b, x, z) => b.height(x, z);

export const LOOKS = {
  gravel: {
    ...NORTH,
    end: 'trees',
    pictures: true,
    ground: '#6f7a45',
    shoulder: '#8a8a55',
    land: { rise: 13, hills: [50, 210], seed: 1, lakes: [[330, 640, 620, 330], [-900, -760, 420, 260], [1500, -900, 520, 300], [-1500, 500, 420, 300]] },
    trees: { gaps: -0.16, keep: clearOf([[285, 455, -300, -190], [200, 285, -300, -245]]) },
    paths: [
      [7, 30, -36, 90, -52, 128, -84, 160, -84, 250, -90, 268, -150, 330, -196, 400, -206],
      [5, 160, -84, 158, -130, 168, -137, 262, -137],
      [5, 400, -206, 520, -230, 760, -420, 1300, -700, 1900, -760],
      [5, 268, -150, 262, -137],
    ],
    yards: [[8, -38, 36, 11], [52, -40, 30, 8], [345, -205, 34, 24], [402, -215, 50, 12]],
    build(b) {
      mine(b, 330, -215);
      // where the crew lives: long huts on blocks, and a few houses
      for (let i = 0; i < 6; i++)
        b.gabled(16, 2.7, 5.2, pick(['#d8d3c2', '#a9bcc4', '#c4a877', '#8fa58a']), '#59616a', 172 + (i % 3) * 23, -96 - Math.floor(i / 3) * 17, {
          roofRow: 'metalRoof', pitch: 0.35, over: 0.35, start: i, gable: 'siding',
        });
      for (let i = 0; i < 5; i++)
        b.gabled(9.6, 3, 7.2, pick(['#b5402f', '#e3ddcc', '#5f7f8c', '#c79a4b']), '#4a4640', 176 + i * 21, -146 - (i % 2) * 5, {
          turn: 0.1 * (i % 3) - 0.1, start: i * 2, chimney: 0.9,
        });
      pickup(b, 150, -80, '#c9a13a', 0.3);
      pickup(b, 157, -81, '#b9bdc0', 0.2);
      pickup(b, 232, -120, '#8f2f27', 1.4);
    },
  },
  river: {
    ...NORTH,
    field: { hall: 'gable', wall: '#d8ccaa', top: '#6d777a', trim: '#2f6b52', row: 'siding' },
    kind: 'town',
    pictures: true,
    photo: 'puffy',
    ground: '#6f7a49',
    shoulder: '#7a8049',
    end: 'trees',
    land: { rise: 7, hills: [40, 170], seed: 2, rivers: [[125, -4200, -1500, -2300, -1050, -1200, -520, -300, -345, 420, -330, 1000, -372, 1500, -470, 1980, -330, 2350, 60, 2700, 520, 3300, 760, 4600, 900]] },
    trees: { gaps: 0.02, many: 0.85, keep: clearOf([[60, 260, -110, -40]]) },
    streets: [
      ...streetsOf(CITY),
      [9, 90, -96, 330, -96, 330, -520], // from the airport over the first bridge
      [9, 330, -150, 1010, -150, 1010, -520], // along this shore, and back over the second
      [7, 330, -205, 1010, -205],
      [7, 500, -150, 500, -250],
      [7, 760, -150, 760, -250],
      [9, 1010, -150, 1700, -120, 2600, -300, 4000, -500],
      [9, -900, -760, 40, -560, 240, -520],
    ],
    lots: [lotOf(CITY), [150, -84, 62, 20]],
    build(b, len) {
      terminal(b, 128, -66, 62, '#2f5f86');
      cars(b, 102, -88, 22, 3);
      // downtown, tallest in the middle, across the river
      downtown(b, CITY, (x, z) => 2.2 + 13 * Math.exp(-(((x - 640) / 190) ** 2) - ((z + 590) / 120) ** 2), { skip: ['0,3'], shade: 45 });
      railwayHotel(b, 384, -466);
      bridge(b, 330, -255, 330, -418, { arches: 2 });
      bridge(b, 1010, -285, 1010, -455, { arches: 0, high: 6, colour: '#8d8f8c' });
      // this side of the river: streets of houses
      const paint = { walls: ['#e3ddcc', '#a9bcc4', '#b5705a', '#c9b98f', '#8fa58a', '#d8d3c7', '#7f8f9a'], roofs: ['#4a4640', '#5d5148', '#6b4a3b', '#565c60'] };
      homes(b, 345, -150, 1000, -150, paint);
      homes(b, 345, -205, 1000, -205, { ...paint, sides: [-1, 1], gap: 0.15 });
      homes(b, 1030, -148, 1500, -128, { ...paint, gap: 0.3 });
      homes(b, 1000, -545, 1260, -545, paint);
      homes(b, -60, -582, 200, -530, { ...paint, gap: 0.25 });
      for (let i = 0; i < 6; i++) boat(b, between(100, 1300), -340 + between(-14, 14), between(9, 15), pick(['#a33a2c', '#f0eee6', '#2f5f86']), 0, between(-0.3, 0.3));
      // grain elevators by the tracks: you can see them from an hour away
      for (let i = 0; i < 3; i++) {
        b.gabled(13, 21, 13, ['#9c3f2f', '#c9c4b4', '#5f7f6a'][i], '#59544c', 1330 + i * 34, -560, { row: 'planks', gable: 'planks', pitch: 0.5 });
        b.gabled(7, 7, 8, ['#9c3f2f', '#c9c4b4', '#5f7f6a'][i], '#59544c', 1330 + i * 34, -560, { row: 'planks', gable: 'planks', pitch: 0.6, y: 22 });
        b.gabled(12, 5, 9, ['#9c3f2f', '#c9c4b4', '#5f7f6a'][i], '#59544c', 1343 + i * 34, -560, { row: 'planks', gable: 'planks' });
      }
    },
    // they meet edge to edge: two pieces of paving at the same height would flicker
    paving(b) {
      b.flat(200, 27, '#8d9092', 80, -43);
      b.flat(22, 18.5, '#7d8184', 40, -20.25);
      b.flat(22, 18.5, '#7d8184', 150, -20.25);
    },
  },
  point: {
    storm: 'snow',
    ...NORTH,
    field: { hall: 'twin', top: '#b9c0c1', trim: '#e0a02c', office: '#d9dedd' },
    kind: 'tundra',
    pictures: true,
    photo: 'wispy',
    sky: ['#4f8fc6', '#dbe6ea'],
    fog: '#d3dfe4',
    ground: '#857d55',
    shoulder: '#968c66',
    end: 'trees',
    land: { rise: 9, hills: [50, 210], seed: 3, lakes: [[300, -2900, 9000, 2430, 6], [-150, 420, 210, 120], [560, 620, 260, 170], [1150, 330, 190, 130], [1500, 900, 420, 240], [-900, 700, 300, 260], [-1100, 200, 160, 90], [250, 1050, 380, 190]] },
    snowAt: 95,
    trees: { many: 0.22, tall: [3, 6], gaps: 0.2, tint: '#b9b7a0', keep: clearOf([[90, 520, -330, -80]]) },
    paths: [
      [8, 30, -36, 90, -52, 122, -100, 420, -100],
      [7, 122, -100, 122, -190, 420, -190],
      [6, 122, -145, 420, -145],
      [6, 420, -100, 420, -190, 470, -250, 640, -300],
      [6, 122, -190, 60, -260, -140, -330],
    ],
    yards: [[8, -38, 36, 11], [52, -40, 30, 8], [58, -268, 46, 26], [655, -305, 44, 26], [190, -225, 40, 9]],
    build(b, len) {
      // the village: bright houses on posts, so the frozen ground under them stays frozen
      const paint = {
        walls: ['#a8443a', '#c79a4b', '#3f6f93', '#5c8a72', '#d9d3c2', '#d9d3c2', '#8f8494'], roofs: ['#8d979c', '#a6adb0', '#7a5148'],
        up: 0.9, size: [11, 3, 7.4], every: 20, roofRow: 'metalRoof', pitch: 0.55, chimney: 0,
      };
      homes(b, 135, -100, 410, -100, { ...paint, back: 12 });
      homes(b, 135, -145, 410, -145, paint);
      homes(b, 135, -190, 410, -190, { ...paint, gap: 0.2 });
      // the clinic and the co-op store
      b.block(34, 4, 13, '#e6e1d3', 190, -224, { row: 'sidingWindows', first: 'sidingWindows', roof: '#7a8286', roofRow: 'metalRoof', parapet: 0.3 });
      b.box(34.6, 0.6, 13.6, '#2f6d9c', 190, -224, 4.2);
      b.gabled(26, 5, 14, '#c23a2c', '#8d979c', 238, -224, { row: 'metal', first: 'doors', gable: 'metal', roofRow: 'metalRoof', pitch: 0.35 });
      // a year's fuel comes by ship and waits in these
      for (let i = 0; i < 6; i++) tank(b, 28 + (i % 3) * 29, -254 - Math.floor(i / 3) * 27, 10.5, 9.5, i === 4 ? '#c9d2d4' : '#ecebe4');
      // the radar station: white domes that watch the top of the world
      for (const [x, z, r, h] of [[640, -300, 13, 9], [676, -312, 9, 6], [612, -318, 6.5, 5]]) {
        b.block(r * 1.5, h, r * 1.5, '#9aa3a6', x, z, { row: 'metal', roof: '#7a8286' });
        b.add(new T.IcosahedronGeometry(r, 2).translate(0, h + r * 0.78, 0), '#f3f4f1', x, 0, z);
      }
      b.block(46, 6.6, 11, '#b9bfbf', 652, -286, { row: 'sidingWindows', roof: '#7a8286', roofRow: 'metalRoof' });
      mast(b, 700, -292, 62);
      for (const [dx, dz] of [[30, 0], [-15, 26], [-15, -26]]) b.bar([700, 58, -292], [700 + dx, 0, -292 + dz], 0.18, '#cfd3d3', [700, 0, -292]);
      // drift ice on the sea, thick along the shore and thinner out
      for (let i = 0; i < 300; i++) {
        const out = rnd() ** 1.7,
          x = between(-1700, len + 1700),
          z = -505 - out * 1500,
          r = between(6, 17) * (1 + out * 2.2);
        if (height(b, x, z) > -1.39) continue;
        const g = new T.CylinderGeometry(r, r * 1.02, 1.5, 7);
        g.rotateY(rnd() * 3).scale(1, 1, between(0.45, 0.95));
        b.add(g, pick(['#f4f8f9', '#e6eff2', '#dbe8ed']), x, 0.15, z, rnd() * 3);
      }
      // a supply ship, and boats pulled up on the beach
      const at = [300, -640];
      b.box(74, 7, 13, '#2f5f86', ...at, 0, 0.16);
      b.box(74.6, 1.6, 13.4, '#a33a2c', ...at, -0.2, 0.16);
      b.box(13, 11, 11, '#efede4', at[0] - 27, at[1] + 4.4, 7, 0.16);
      b.box(5, 5, 5, '#c9912f', at[0] - 29, at[1] + 4.7, 18, 0.16);
      for (const k of [-2, 18]) b.bar([at[0] + k, 7, at[1] - k * 0.16], [at[0] + k + 9, 21, at[1] - k * 0.16], 0.7, '#d9a53a');
      for (let i = 0; i < 7; i++) boat(b, 150 + i * 26, -452 + (i % 3) * 7, 9, pick(['#c23a2c', '#e6e1d3', '#2f6d9c']), 0, between(0.8, 2));
    },
    paving(b) {
      b.flat(110, 25, '#8d9092', 34, -42);
      b.flat(20, 18.5, '#7d8184', 30, -20.25);
    },
  },
  ice: {
    storm: 'snow',
    ...NORTH,
    field: { top: '#c9d1d5', trim: '#e2672a', office: '#cfd8dc', tall: 2 },
    kind: 'ice',
    pictures: true,
    photo: 'clear',
    sky: ['#5b97c9', '#e3ecef'],
    fog: '#dfe9ed',
    haze: [450, 3400],
    ground: '#e4ebef',
    shoulder: '#eef3f5',
    strip: '#9cc9dd',
    end: 'ice',
    light: { bounce: '#c3d3dc' },
    land: { rise: 26, hills: [90, 330], start: 1000, seed: 4, frozen: [[0, 930, 3600, 1015, 3], [2300, 200, 1700, 900, 2]] },
    snowAt: -40,
    tile: 'snow',
    trees: { many: 0.3, tall: [5, 10], gaps: 0.02, tint: '#c2cfd0', keep: (x, z, len) => z < -235 || Math.abs(x - len / 2) > len / 2 + 900 },
    paths: [
      [7, 60, -96, 420, -100, 560, -150, 700, -260],
      [6, 90, -150, 420, -150],
      [6, 90, -96, 90, -210, 40, -260],
      [6, 420, -100, 420, -200],
      [5, 300, -100, 330, -40, 400, 60, 560, 190, 900, 420], // the ice road out to the fishing
    ],
    yards: [[4, -40, 42, 12], [150, -198, 60, 14]],
    build(b, len) {
      // ploughed snow along both sides, and the rough ice where the ploughing stops
      for (const k of [-1, 1])
        for (let x = -58; x < len + 30; x += 8.5) {
          if (k < 0 && x < 60) continue; // open to the hangar
          lump(b, x, k * between(19.5, 21.5), between(5, 7.5), between(1, 2.1), '#f6fafb');
        }
      // sheets of ice pushed up on end where the bay squeezes
      const slab = (x, z, s) =>
        b.add(new T.BoxGeometry(s, s * 0.16, s * between(0.5, 0.9)).rotateZ(between(0.35, 1.15) * (rnd() < 0.5 ? -1 : 1)).rotateX(between(-0.4, 0.4)), pick(['#bfe0ec', '#a5d0e1', '#d9edf3', '#eef7fa']), x, s * 0.26, z, rnd() * 3);
      for (let i = 0; i < 230; i++) slab(len + 74 + rnd() ** 1.6 * 210, between(-210, 210), between(2.5, 10));
      for (const [x0, z0, x1, z1, n] of [[-300, 210, 700, 330, 90], [700, 330, 1500, 240, 70], [-900, 560, 300, 700, 60], [500, 760, 1900, 620, 80]])
        for (let i = 0; i < n; i++) {
          const q = (i + rnd()) / n;
          slab(x0 + (x1 - x0) * q + between(-7, 7), z0 + (z1 - z0) * q + Math.sin(q * 11) * 26 + between(-7, 7), between(2, 7.5));
        }
      // a freighter the bay froze around
      freighter(b, 470, 128, 0.16, 118, { hull: '#9c3527', keel: '#1f2b33', deck: '#7d4a3a', sunk: 0 });
      for (let i = 0; i < 34; i++) slab(470 + between(-62, 62), 128 + pick([-1, 1]) * between(10, 14), between(2, 4.5));
      // the village on the shore
      const paint = { walls: ['#b23a2e', '#2f6d9c', '#d8a23c', '#e6e1d3', '#4f7f63', '#7a5a86'], roofs: ['#edf2f4', '#e4ebee', '#f3f6f7'], every: 23, back: 13, pitch: 0.95, roofRow: 'plaster', chimney: 1.1, up: 0.6 };
      homes(b, 105, -98, 415, -100, { ...paint, sides: [-1] });
      homes(b, 105, -150, 415, -150, paint);
      homes(b, 470, -112, 690, -245, { ...paint, gap: 0.25 });
      // the store, the church and the school
      b.gabled(26, 5, 13, '#2f6d9c', '#edf2f4', 128, -200, { row: 'metal', first: 'doors', gable: 'metal', roofRow: 'plaster', pitch: 0.4 });
      b.block(36, 4.2, 14, '#c9a24a', 176, -201, { row: 'sidingWindows', first: 'sidingWindows', roof: '#eef3f5', parapet: 0.3 });
      church(b, 372, -196, '#f0ede4', '#a8382c', 0);
      // fishing huts out on the ice, each with a hole and a sledge
      for (let i = 0; i < 13; i++) {
        const x = 560 + (i % 5) * 34 + between(-9, 9),
          z = 175 + Math.floor(i / 5) * 38 + between(-9, 9),
          turn = rnd() * 3;
        b.gabled(3.6, 2.3, 2.8, pick(['#b23a2e', '#2f6d9c', '#d8a23c', '#4f7f63', '#8a6b44']), '#eef3f5', x, z, { turn, row: 'planks', first: 'planks', gable: 'planks', roofRow: 'plaster', over: 0.2 });
        b.bar([x + 1, 2, z], [x + 1, 4.4, z], 0.16, '#2b3034', [x, 0, z]);
        b.box(2.6, 0.3, 0.8, '#7c5a38', x + 4, z + 2.5, 0.2, turn);
      }
      for (const [x, z, c, turn] of [[32, -34, '#a8382c', 0.3], [36, -33, '#2f5f86', 0.1], [330, -84, '#d0a52c', 1.2], [600, 160, '#a8382c', 2], [660, 205, '#2f5f86', 0.6]]) {
        b.box(2.4, 0.5, 0.75, c, x, z, 0.35, turn);
        b.box(0.8, 0.5, 0.7, '#23282c', x, z, 0.8, turn);
        b.box(2.8, 0.14, 1.1, '#23282c', x, z, 0.1, turn);
      }
      for (let i = 0; i < 5; i++) tank(b, 520 + (i % 3) * 22, -196 - Math.floor(i / 3) * 21, 8, 8, i === 1 ? '#c9d2d4' : '#ecebe4');
    },
  },
  ridge: {
    ...NORTH,
    field: { hall: 'gable', wall: '#8a6a48', top: '#4b6656', trim: '#e9e3d2', office: '#a07c55', row: 'planks' },
    kind: 'alpine',
    pictures: true,
    photo: 'fair',
    sky: ['#2c6db0', '#c3d8e6'],
    fog: '#b9cfdd',
    ground: '#66753f',
    shoulder: '#7d8a4c',
    haze: [700, 5600],
    end: 'rock',
    // The ridge past the end, with the one gap you can fly through. `climb` in sim/places.js is the slope to its floor, and
    // RIDGE in play/endings.js is where planes that can't make it meet it.
    land: { rise: 26, hills: [260, 1250], sharp: true, start: 760, seed: 5, shape: notch },
    snowAt: 285,
    trees: { below: 235, tall: [9, 19], gaps: -0.16, keep: (x, z, len) => (x < len + 90 || Math.abs(z) > 62) && (z < -262 || z > 74 || x > len + 60 || x < -90 || z > -92) },
    streets: [
      [8, 40, -94, 470, -94],
      [7, 90, -142, 430, -142],
      [7, 90, -94, 90, -190, 430, -190],
      [7, 260, -94, 260, -190],
      [7, 430, -94, 430, -190],
      [8, 470, -94, 700, -140, 860, -230],
      [8, 40, -94, -300, -130, -900, -90],
    ],
    lots: [[260, -142, 176, 58]],
    yards: [[62, -80, 26, 9]],
    build(b, len) {
      // a mountain town: steep roofs, balconies, a church
      const paint = { walls: ['#e9dcc0', '#dccaa6', '#cdb48a', '#efe8d8', '#b98f63'], roofs: ['#6f3c2a', '#7d4932', '#5b4436', '#4f4a46'], every: 24, back: 13, size: [11.5, 3.1, 9.6], pitch: 0.95, gable: 'planks', over: 1.3, chimney: 1 };
      homes(b, 100, -142, 420, -142, paint);
      homes(b, 280, -94, 460, -94, { ...paint, sides: [-1] });
      homes(b, 100, -190, 420, -190, { ...paint, sides: [-1], gap: 0.2 });
      homes(b, 480, -96, 690, -138, { ...paint, gap: 0.25 });
      church(b, 226, -118, '#f1ece0', '#6f3c2a', 0);
      // the grand lodge, looking down the valley
      const lodge = (w, h, d, x, z, turn = 0) => b.gabled(w, h, d, '#a87a4c', '#4b5a50', x, z, { turn, row: 'stoneWindows', first: 'stoneWindows', gable: 'planks', pitch: 1.05, over: 1.6, chimney: 2 });
      lodge(56, 13, 18, 330, -224);
      lodge(26, 16, 17, 330, -218, Math.PI / 2);
      lodge(20, 9.6, 15, 300, -214, Math.PI / 2);
      lodge(20, 9.6, 15, 360, -214, Math.PI / 2);
      // a cable car up to the ridge
      const top = [len + 560, 255],
        foot = [430, -232],
        n = 7,
        at = (i) => {
          const q = i / n;
          const x = foot[0] + (top[0] - foot[0]) * q,
            z = foot[1] - top[1] * q * 1.35;
          return [x, height(b, x, z), z];
        };
      b.gabled(17, 7, 12, '#c9c2b2', '#a8382c', ...[foot[0], foot[1]], { row: 'metal', first: 'glass', gable: 'metal', roofRow: 'metalRoof', pitch: 0.4 });
      for (let i = 1; i <= n; i++) {
        const [x, y, z] = at(i),
          [X, Y, Z] = at(i - 1),
          up = i === n ? 8 : 24;
        b.box(1.7, up, 1.7, '#8f9a9f', x, z, -2);
        b.box(0.8, 0.8, 8, '#8f9a9f', x, z, up - 2.4);
        for (const k of [-3.4, 3.4]) b.bar([X, Y + (i === 1 ? 8 : 22), Z + k], [x, y + up - 2, z + k], 0.22, '#23282c', [0, 0, 0]);
        if (i % 2 === 0) {
          const q = [(x + X) / 2, (y + Y) / 2 + 17.6, (z + Z) / 2 + (i % 4 ? 3.4 : -3.4)];
          b.bar([q[0], q[1], q[2]], [q[0], q[1] + 5, q[2]], 0.3, '#23282c', [0, 0, 0]);
          b.bar([q[0] - 2.6, q[1] - 1.6, q[2]], [q[0] + 2.6, q[1] - 1.6, q[2]], 3.2, '#c9301f', [0, 0, 0]);
        }
      }
      // boulders where the strip runs out, and more fallen off the ridge
      for (let i = 0; i < 90; i++) {
        const far = rnd() ** 1.5,
          r = between(1.2, 4.5) * (1 + far * 1.4);
        boulder(b, len + 78 + far * 330, between(-75, 75) * (1 + far), r, pick(['#8d8c86', '#7b7a75', '#9a978d']));
      }
    },
  },
  capital: {
    ...NORTH,
    kind: 'farms',
    pictures: true,
    photo: 'fair',
    sky: ['#4585bd', '#d5e2e8'],
    fog: '#c9d8df',
    ground: '#76804a',
    shoulder: '#7f8a4e',
    haze: [600, 4200],
    end: 'open',
    land: { rise: 5, hills: [30, 130], seed: 6, rivers: [[150, -4200, -620, -1900, -700, -700, -560, 300, -640, 1200, -560, 2100, -690, 3200, -560, 4600, -700, 6800, -620]] },
    trees: { many: 0.5, gaps: 0.16, keep: clearOf([[-80, 1000, -330, 60], [-80, 2700, 60, 300]]) },
    hangar: false,
    tidy: true,
    streets: [
      ...streetsOf(CAPITAL),
      [45, -60, 250, 2700, 250], // the second runway
      ...[120, 760, 1400, 2040, 2560].map((x) => [23, x, 0, x, 250]),
      [23, 30, 128, 2600, 128],
      [16, 60, -262, 760, -262, 1240, -330, 1500, -470, 1500, -800], // the road into town
      [12, 760, -262, 1700, -240, 2700, -330, 4200, -300],
      [16, -1500, -300, 60, -262],
      [16, 1130, -800, 1500, -800],
      [9, 1700, -240, 1700, -480],
      [9, 1560, -360, 2500, -400],
    ],
    lots: [lotOf(CAPITAL), [330, -292, 330, 24], [40, -200, 110, 50]],
    aprons: [[380, -92, 470, 62]],
    build(b, len) {
      // the terminal: one long hall under a curved roof, with piers full of planes
      b.block(420, 11, 34, '#dfe2e0', 400, -218, { row: 'office', first: 'glass', roof: '#9aa0a2', parapet: 0.8 });
      b.arch(27, 210, 400, -216, 0, '#c9d2d6', 'metalRoof', 0.82);
      for (const k of [-1, 1]) b.block(0.6, 17, 42, '#8fb0c0', 400 + k * 104.6, -216, { row: 'glass', first: 'glass' });
      for (const k of [-1, 1]) b.box(430, 0.9, 7, '#eceeec', 400, -218 + k * 20, 10.6);
      const airlines = ['#1c5fb8', '#2b7a55', '#d96f1e', '#7a1f3d', '#5c2f86', '#c23a2c'];
      [230, 400, 570].forEach((x, i) => {
        b.block(15, 7.6, 104, '#d9dcda', x, -150, { row: 'glass', first: 'metal', roof: '#a3a9ab', parapet: 0.4 });
        for (const z of [-178, -132])
          for (const k of [-1, 1]) {
            b.box(17, 2.8, 2.8, '#b9bfc0', x + k * 15, z + 7, 4, k * 0.35);
            airliner(b, x + k * 45, z, 38, airlines[(i * 4 + (z > -150 ? 2 : 0) + (k > 0 ? 1 : 0)) % 6], k * -0.12 + (k > 0 ? Math.PI : 0));
          }
        b.block(24, 9, 20, '#d9dcda', x, -94, { row: 'glass', first: 'metal', roof: '#a3a9ab', parapet: 0.4 });
      });
      // the tower everyone knows the airport by
      b.add(new T.CylinderGeometry(3.6, 5.4, 58, 14, 1, true).translate(0, 29, 0), '#e4e3dc', 668, 0, -214);
      b.add(new T.CylinderGeometry(8.4, 3.6, 6, 14, 1, true).translate(0, 61, 0), '#cfd1cc', 668, 0, -214);
      tower8(b, 668, 64, -214, 7.6, 9.4, 5, '#26343c');
      tower8(b, 668, 69, -214, 10, 9, 1, '#d9d5c8', 'metalRoof');
      b.bar([668, 70, -214], [668, 84, -214], 0.4, '#d9352b', [668, 0, -214]);
      // big hangars by the start of the strip, where your own plane stands
      for (const [x, c] of [[-22, '#2f5f86'], [62, '#d9352b']]) {
        b.block(74, 17, 52, '#c3c9cb', x, -96, { row: 'metal', first: 'metal', roof: '#8d9698', roofRow: 'metalRoof', parapet: 0.8 });
        b.box(74.6, 2.6, 0.6, c, x, -69.8, 14.6);
        b.box(56, 12.6, 0.4, '#141a1e', x, -69.9);
        for (const k of [-1, 1]) for (let i = 0; i < 2; i++) b.block(9.2, 12.6, 0.5, '#aeb7ba', x + k * (23.5 - i * 8.6), -69.2 + i * 0.7, { row: 'metal', first: 'metal', roof: '#8d9698' });
      }
      airliner(b, -22, -44, 34, '#2b7a55', Math.PI / 2 + 0.1);
      for (let i = 0; i < 6; i++) tank(b, 760 + (i % 3) * 34, -196 - Math.floor(i / 3) * 32, 13, 13, i === 4 ? '#d9d5c8' : '#efeee8');
      // cars, all day long
      cars(b, 60, -312, 110, 2, { every: 5.6, gap: 12 });
      b.block(110, 12.8, 34, '#b7b5ad', 730, -300, { row: 'stoneWindows', roof: '#8b8d8c', parapet: 1 });
      // downtown over the river
      downtown(b, CAPITAL, (x, z) => 2.4 + 40 * Math.exp(-(((x - 1130) / 170) ** 2) - ((z + 1000) / 120) ** 2) + 12 * Math.exp(-(((x - 1330) / 150) ** 2) - ((z + 880) / 110) ** 2), { empty: 0.1, towers: 16, shade: 45 });
      dome(b, 760, -790);
      bridge(b, 1500, -500, 1500, -700, { arches: 2, high: 6, wide: 16, colour: '#8a9aa3' });
      const paint = { walls: ['#e3ddcc', '#b9c4c8', '#b5705a', '#c9b98f', '#d8d3c7'], roofs: ['#4a4640', '#5d5148', '#6b4a3b', '#565c60'], every: 25 };
      homes(b, 1570, -360, 2490, -400, paint);
      homes(b, 1720, -243, 2650, -324, { ...paint, gap: 0.2 });
    },
    paving(b, len) {
      for (let x = 60; x < len; x += 60) b.flat(30, 1, '#dfe0d8', x, 250);
      b.flat(940, 1, '#c9a93a', 380, -36);
    },
  },
  isle: {
    ...NORTH,
    field: { hall: 'gable', wall: '#eeeadf', top: '#8d4a3e', trim: '#2f5f86', office: '#f2eee4', row: 'siding' },
    kind: 'island',
    pictures: true,
    photo: 'wispy',
    sky: ['#4a8bc0', '#d3e1e7'],
    fog: '#c4d6de',
    haze: [600, 4200],
    ground: '#6a7b43',
    sea: 16,
    water: { deep: '#164a60', shallow: '#4f9a92' },
    edge: 70,
    end: 'sea',
    shoulder: '#7f8a4c',
    // An island just big enough, with cliffs all around, and a few smaller ones where the gulls live
    land: {
      shape(x, z, h, len, fine) {
        const mid = len / 2,
          crag = rough(x / 105, z / 105, 4 + fine),
          d = inBox(x - mid + 60, z + 165, mid + 130, 285, 120) + 62 * crag * smooth(70, 190, Math.abs(z)),
          top = 50 * Math.exp(-(((x - 640) / 260) ** 2) - ((z + 345) / 78) ** 2) + 17 * Math.exp(-(((x - len + 10) / 90) ** 2) - ((z + 262) / 70) ** 2);
        let y = d < 0 ? cliff(d, 16) : top * smooth(0, 75, d) * smooth(60, 110, -z) * (0.85 + 0.6 * crag);
        for (const [X, Z, r, tall] of [[1500, -520, 95, 34], [1660, -330, 48, 22], [-420, -560, 80, 30], [-560, -380, 38, 16], [1250, 480, 60, 20], [-300, 470, 40, 13], [3300, -2300, 800, 210], [-2300, -2500, 700, 170], [2700, 1900, 500, 120]]) {
          const q = r - Math.hypot(x - X, z - Z) + r * 0.75 * crag;
          if (q > -90) y = Math.max(y, q < 0 ? cliff(q, 16) : tall * smooth(-r * 0.2, r * 0.85, q) * (0.8 + 0.5 * crag));
        }
        return y;
      },
    },
    trees: { many: 0.3, tall: [3, 7], gaps: 0.3, above: 3 },
    paths: [[5, 940, -236, 860, -170, 700, -128], [5, 402, -448, 392, -390, 330, -300, 372, -215, 400, -152], [4, 330, -300, 200, -268, 60, -262], [4, 372, -215, 540, -232, 700, -236, 860, -170]],
    fields: CROFTS.flatMap((c) => c[3]).concat([[800, -92, 34, 21, 0, { colour: '#5f8a3c' }]]),
    gulls: [[430, 8, -520, 120, 14], [940, 30, -330, 160, 14], [1500, 40, -520, 200, 16], [100, 20, 170, 140, 8]],
    streets: [[7, 60, -84, 170, -100, 620, -100, 700, -128], [6, 170, -100, 190, -152, 600, -152, 620, -100]],
    lots: [[110, -72, 40, 11]],
    build(b, len) {
      const paint = { walls: ['#f0ede4', '#b23a2e', '#3f7299', '#d9ae4a', '#5d8f78', '#e8e2d2', '#c9756a'], roofs: ['#4b5058', '#5d4a40', '#3f464d'], every: 22, back: 12, size: [9.6, 3, 7.4], pitch: 0.95 };
      homes(b, 180, -100, 620, -100, { ...paint, sides: [-1] });
      homes(b, 200, -152, 600, -152, paint);
      homes(b, 640, -108, 710, -130, { ...paint, gap: 0 });
      church(b, 420, -196, '#f3f1ea', '#4b5058', 0);
      lighthouse(b, len - 10, -262);
      for (const c of CROFTS) croft(b, ...c);
      for (const k of [-1, 1]) {
        // a goal: two posts and a bar
        for (const j of [-3.6, 3.6]) b.bar([800 + k * 32, 0, -92 + j], [800 + k * 32, 2.4, -92 + j], 0.14, '#f4f4ee');
        b.bar([800 + k * 32, 2.4, -95.6], [800 + k * 32, 2.4, -88.4], 0.14, '#f4f4ee');
      }
      for (let i = 0; i < 3; i++) turbine(b, 560 + i * 78, -338 - (i % 2) * 8, 34, i * 0.7);
      racks(b, 424, -412, 0.1, 4);
      // boathouses on legs along the harbour
      const red = { walls: ['#a8352a', '#b8432f', '#8f3a2c', '#e6e1d4', '#c98f3a'], roofs: ['#4b5058', '#5b5f60'], up: 3.4, every: 14, back: 0, size: [6.4, 3, 9.6], pitch: 1, gap: 0.06, chimney: 0, sides: [1], row: 'planks', first: 'doors', gable: 'planks' };
      homes(b, 196, -491, 384, -491, red);
      homes(b, 474, -482, 560, -482, red);
      ferry(b, 506, -526, 0.12, 52);
      // the fishing harbour at the foot of the slope: a breakwater, a pier, boats and drying sheds
      const quay = [400, -500];
      for (let i = 0; i < 46; i++) boulder(b, quay[0] - 130 + i * 5.6, quay[1] - 72 - 26 * Math.sin((i / 45) * Math.PI), between(3, 6), pick(['#8b8781', '#6f6c68', '#9b978f']));
      const pier = (x, z, w, d) => {
        b.box(w, 1, d, '#8a6d49', x, z, 2.2);
        for (let i = 0; i < 5; i++) for (const k of [-1, 1]) b.box(0.6, 7, 0.6, '#5a4632', x + (w > d ? -w / 2 + (i * w) / 4 : (k * w) / 2), z + (w > d ? (k * d) / 2 : -d / 2 + (i * d) / 4), -4.5);
      };
      pier(quay[0], quay[1] - 10, 7, 64);
      pier(quay[0] + 60, quay[1] - 8, 7, 58);
      for (let i = 0; i < 12; i++) fisher(b, quay[0] + (i % 2) * 60 + (Math.floor(i / 2) % 2 ? 9 : -9), quay[1] - 36 + Math.floor(i / 4) * 21, between(12, 17), pick(['#c23a2c', '#2f6d9c', '#3d7a5c', '#e0dccd', '#d98a2b']), Math.PI / 2 + between(-0.1, 0.1));
      for (let i = 0; i < 7; i++) fisher(b, between(-500, len + 700), between(330, 900) * (rnd() < 0.5 ? 1 : -1.1), between(14, 22), pick(['#c23a2c', '#2f6d9c', '#3d7a5c', '#e0dccd']), rnd() * 6);
      freighter(b, 1900, 700, 0.5, 130, { hull: '#2f5f86', boxes: 6 });
    },
    paving(b) {
      b.flat(150, 24, '#8d9092', 60, -42);
      b.flat(20, 19, '#7d8184', 40, -20.5);
    },
  },
  harbour: {
    ...NORTH,
    kind: 'island',
    pictures: true,
    photo: 'puffy',
    sky: ['#4a8bc0', '#dfe5e3'],
    fog: '#ced9dc',
    haze: [500, 3800],
    ground: '#6f7c47',
    sea: 6,
    water: { deep: '#1a4c5c', shallow: '#4c8a86' },
    edge: 58,
    end: 'sea',
    trees: { sheet: 'leafy', cards: [0, 1], many: 0.5, gaps: 0.12, tall: [7, 13], keep: (x, z, len) => z < -620 || z > 470 || x > len + 610 },
    hangar: false,
    tidy: true,
    // The strip is an island in the old harbour, and the city stands on three sides of it. The fourth is the open sea.
    land: {
      shape(x, z, h, len, fine) {
        const mid = len / 2,
          lumps = rough(x / 170 + 3, z / 170, 3 + fine),
          d = inBox(x - mid + 70, z + 22, mid + 128, 122, 60) + 10 * lumps * smooth(60, 110, Math.abs(z + 22)),
          coast = Math.min(Math.max(-302 - z, x - len - 232, z - 332), x + 1500 + 500 * rough(z / 700, 1, 2)) + 14 * lumps * smooth(0, 60, Math.max(-z - 330, z - 360, x - len - 260));
        const city = coast < 0 ? -17 * smooth(-4, 52, -coast) : 105 * smooth(30, 1300, coast) * (0.8 + 0.9 * rough(x / 520 + 8, z / 520, 4 + fine));
        return Math.max(d < 0 ? cliff(d, 6) : 0, city);
      },
    },
    streets: [
      ...OLD_STREETS,
      [10, -20, -78, 330, -78],
      [10, 330, -78, 330, -345],
    ],
    lots: [[600, -424, 760, 116], [1540, 0, 140, 420], [600, 395, 640, 56], [150, -82, 190, 34]],
    aprons: [[140, -58, 176, 22]],
    build(b, len) {
      const town = { walls: ['#c9785a', '#d8b48a', '#e2d6bf', '#b76049', '#a9b4b5', '#d99f5f', '#c98f86', '#8fa3a0', '#e9dfc9'], roofs: ['#9a4a33', '#8a4230', '#a5573c', '#5b5f63'] };
      for (const s of OLD_STREETS) for (let i = 1; i + 3 < s.length; i += 2) terrace(b, s[i], s[i + 1], s[i + 2], s[i + 3], town);
      cathedral(b, 250, -375, 78);
      cathedral(b, len + 350, -20, 62);
      clockTower(b, 700, -320);
      bridge(b, 330, -128, 330, -316, { arches: 0, high: 4, wide: 11, colour: '#6f7d78' });
      // the terminal: small, with gates only just wide enough
      b.block(110, 7, 15, '#e8e4d8', 74, -88, { row: 'office', first: 'glass', roof: '#8a8e8f', parapet: 0.8 });
      b.box(114, 0.7, 19, '#3f7f9c', 74, -87, 7.6);
      b.block(8, 21, 8, '#e8e4d8', 144, -90, { row: 'siding', roof: '#8a8e8f' });
      tower8(b, 144, 21, -90, 4.6, 5.4, 3.4, '#26343c');
      tower8(b, 144, 24.4, -90, 6, 5.4, 0.7, '#3f7f9c', 'metalRoof');
      for (let i = 0; i < 6; i++) {
        b.box(1.1, 4.4, 24, '#e8e4d8', -32 + i * 23, -65); // the walls between them are the 23 m
        b.box(1.3, 0.8, 24.2, '#f28a1e', -32 + i * 23, -65, 4.4);
      }
      // the noise meter by the strip
      for (const x of [86, 94]) b.box(0.6, 11, 0.6, '#4b5058', x, -26);
      b.box(11, 6.4, 1, '#14243a', 90, -26, 9);
      for (const [i, c] of [[0, '#58c06a'], [1, '#58c06a'], [2, '#58c06a'], [3, '#f2c14e'], [4, '#f2c14e'], [5, '#39424a'], [6, '#39424a']]) b.box(1, 1.2 + i * 0.55, 1.3, c, 86.2 + i * 1.3, -26, 10);
      // the working harbour
      for (let i = 0; i < 26; i++) sailboat(b, between(-160, len + 150), pick([-1, 1]) * between(178, 268), between(9, 16), pick(['#f4f2ea', '#2f5f86', '#a8382c', '#3d7a5c']), rnd() * 6);
      for (let i = 0; i < 16; i++) sailboat(b, 420 + i * 13, -292, between(8, 12), pick(['#f4f2ea', '#2f5f86', '#a8382c']), Math.PI / 2, true);
      freighter(b, 1040, 288, 0, 104, { hull: '#23465f', boxes: 6 });
      freighter(b, -640, -190, -0.5, 120, { hull: '#7a2f28', boxes: 6 });
      for (const x of [990, 1050, 1110]) crane(b, x, 344);
      for (let i = 0; i < 7; i++) fisher(b, 900 + i * 22, -288, 14, pick(['#c23a2c', '#2f6d9c', '#3d7a5c', '#d98a2b']), Math.PI / 2);
      for (let i = 0; i < 6; i++) b.gabled(34, 9, 17, pick(['#a5583f', '#8f4c38', '#7d5a4a']), '#5b5f63', 800 + i * 38, -322, { turn: Math.PI / 2, row: 'brickWindows', gable: 'brick', roofRow: 'metalRoof', pitch: 0.7, over: 0.2 });
    },
    paving(b) {
      for (let i = 0; i < 6; i++) b.flat(0.5, 40, '#e0a02a', -20 + i * 23, -46);
    },
  },
  commons: {
    ...NORTH,
    field: { hall: 'flat', wall: '#cfd4d2', top: '#8d9698', trim: '#2f5f86', tall: 4 },
    kind: 'farms',
    pictures: true,
    photo: 'puffy',
    sky: ['#4a8bc4', '#d9e6e8'],
    fog: '#c9d9dd',
    haze: [450, 3400],
    ground: '#758148',
    shoulder: '#7f8b4d',
    end: 'trees',
    land: {
      rise: 7, hills: [35, 140], seed: 7,
      rivers: [
        [120, -4200, -1500, -2300, -1000, -1100, -640, -200, -560, 500, -520, 1000, -455, 1420, -300, 1900, -120, 2700, 120, 4600, 260],
        [100, 420, -4200, 520, -2700, 860, -1700, 1180, -950, 1420, -300],
      ],
    },
    trees: { sheet: 'leafy', cards: [0, 1], tall: [7, 14], many: 0.6, gaps: 0.1, keep: clearOf([[40, 240, -110, -30], [130, 860, -400, -100], [130, 860, 90, 330]]) },
    streets: [
      [10, -1600, -96, 40, -92, 900, -92, 1240, -200],
      ...SUBURB,
      [10, 840, -92, 1010, 120, 1000, 1500, 1150, 4200],
      [10, 500, -326, 500, -700, 380, -1500],
    ],
    lawns: 34,
    fields: [[985, 262, 34, 30, 0, { colour: '#6f9145' }]],
    lots: [[118, -70, 62, 18]],
    aprons: [[118, -66, 60, 17]],
    build(b) {
      // street after street of homes, and a car park that fills up every morning
      suburb(b, SUBURB, {
        all: LOOKS.commons.streets,
        avoid: [[905, -250, 24], [905, -160, 26], [928, 190, 48], [985, 262, 46], [118, -70, 66], [206, -62, 36], [960, -70, 60]],
        walls: ['#e9e2d0', '#c9d0d1', '#d9c29c', '#b7c4ba', '#cbb0a0', '#a9b7c2', '#f0ede4', '#a5583f', '#8f9f8c'],
        roofs: ['#6b4a3b', '#565c60', '#5d5148', '#4a4640', '#7a6a5c'],
      });
      // a ball field in the park, with trees around it
      b.box(27, 0.6, 27, '#b8966c', 446, -166, -0.5, Math.PI / 4);
      b.box(17, 0.6, 17, '#6f8c45', 446, -166, -0.44, Math.PI / 4);
      for (const [x, z] of [[0, 13], [13, 0], [0, -13], [-13, 0]]) b.box(1, 0.1, 1, '#f4f2ea', 446 + x, -166 + z, 0.1, Math.PI / 4);
      for (let i = 0; i < 16; i++) b.tree(446 + 36 * Math.cos(i * 0.42 + 2.2), -166 + 44 * Math.sin(i * 0.42 + 2.2), between(7, 12), i % 2);
      for (const k of [-1, 1]) b.box(9, 1.6, 2, '#a9aeb0', 446 + k * 15, -139, 0, k * 0.785);
      cars(b, 62, -79, 38, 4, { gap: 8.2, empty: 0.06 });
      terminal(b, 206, -62, 34, '#2f7a5c', { floors: 1 });
      waterTower(b, 905, -250, '#d9e0df', '#a33a2c');
      church(b, 905, -160, '#ece6d8', '#565c60', Math.PI / 2);
      // the school, with its ball field, and the shops
      b.block(64, 7, 20, '#a5583f', 928, 190, { row: 'brickWindows', roof: '#8b8d8c', parapet: 0.8, turn: Math.PI / 2 });
      b.block(110, 5.4, 18, '#d8cdb6', 960, -70, { row: 'plaster', first: 'glass', roof: '#85898a', parapet: 1.6 });
      for (let i = 0; i < 6; i++) b.box(16, 1.5, 0.5, ['#c23a2c', '#2f6d9c', '#d9a53a', '#3d7a5c', '#7a4a6a', '#c98a2b'][i], 914 + i * 18.4, -60.6, 4);
      cars(b, 912, -50, 34, 1, { empty: 0.3 });
      // both rivers have a bridge, and boats
      bridge(b, 500, -468, 500, -580, { arches: 1, high: 5, wide: 11, colour: '#a8463a' });
      for (let i = 0; i < 9; i++) boat(b, 640 + i * 62, -505 + i * 5, between(6, 10), pick(['#f0eee6', '#c23a2c', '#2f5f86']), 0, 0.12);
      // farmyards out in the fields
      for (const [x, z, turn] of [[-480, 420, 0.3], [-700, -330, 1.2], [1500, 520, 0.2], [330, 700, 1.5], [1700, -620, 0.6]]) farm(b, x, z, turn);
    },
    paving(b) {
      b.flat(150, 24, '#8d9092', 60, -42);
      b.flat(20, 19, '#7d8184', 40, -20.5);
    },
  },
  money: {
    ...NORTH,
    field: { hall: 'flat', wall: '#b88a74', top: '#7d8486', trim: '#e0b23c', office: '#d8cdb6', row: 'brick', tall: 6 },
    kind: 'town',
    pictures: true,
    photo: 'wispy',
    sky: ['#3f83c0', '#e3e2d6'],
    fog: '#d3dadb',
    haze: [600, 4200],
    ground: '#77814c',
    shoulder: '#7f8a4e',
    end: 'open',
    tidy: true,
    land: { rise: 5, hills: [30, 110], seed: 8, rivers: [[190, -4200, -900, -2300, -560, -900, -360, 200, -345, 1100, -350, 1900, -390, 2700, -300, 3600, 100, 6000, 300]] },
    trees: { sheet: 'leafy', cards: [0, 1], tall: [7, 14], many: 0.45, gaps: 0.1, keep: clearOf([[-90, 460, -235, -30]]) },
    streets: [...streetsOf(WALL), [16, 480, -150, 480, -500], [14, -1500, -200, 60, -150, 480, -150, 2100, -170, 4200, -350], [9, 60, -150, 60, -90]],
    lots: [lotOf(WALL), [210, -120, 200, 26]],
    aprons: [[250, -56, 190, 26]],
    build(b) {
      // towers on the far bank, the tallest of them gold
      const tall = (x, z) => 6 + 44 * Math.exp(-(((x - 800) / 330) ** 2) - ((z + 640) / 170) ** 2);
      downtown(b, WALL, tall, { empty: 0.16, towers: 12, shade: 45, skip: ['4,1'] });
      goldTower(b, WALL.x + 4 * 102, WALL.z + 76);
      bridge(b, 480, -238, 480, -462, { arches: 2, high: 6, wide: 15, colour: '#8f9aa1' });
      // their own planes and the cars that brought them
      terminal(b, 128, -84, 78, '#23303c');
      for (let i = 0; i < 7; i++) airliner(b, 216 + i * 25, -58, 17, pick(['#23303c', '#a58a45', '#7a1f3d', '#2f5f86']), Math.PI / 2 + between(-0.05, 0.05));
      for (let i = 0; i < 9; i++) {
        b.box(6.4, 0.8, 1.9, '#15191d', 88 + i * 9, -66, 0.35);
        b.box(3.8, 0.6, 1.7, '#2a3238', 88 + i * 9, -66, 1.15);
      }
      for (const x of [420, 452]) {
        // somebody took the helicopter
        b.add(new T.SphereGeometry(1.5, 10, 6).scale(1.5, 1, 0.9), '#23303c', x, 1.9, -62);
        b.bar([x - 1, 2.3, -62], [x - 7.5, 2.9, -62], 0.4, '#23303c');
        b.box(0.3, 1.8, 0.8, '#a58a45', x - 7.4, -62, 2.4);
        for (const t of [0.5, 2.07]) b.box(11, 0.08, 0.34, '#3a4248', x, -62, 3.6, t);
        for (const k of [-1, 1]) b.box(3.6, 0.14, 0.14, '#3a4248', x, -62 + k, 0.1);
      }
      for (let i = 0; i < 9; i++) sailboat(b, between(-100, 1700), -352 + between(-40, 40), between(12, 26), pick(['#f4f2ea', '#23303c']), rnd() * 6);
    },
    paving(b, len) {
      b.flat(200, 24, '#8d9092', 60, -40);
      for (const x of [420, 452]) b.flat(1.2, 8, '#e9e9e2', x - 2.4, -62), b.flat(1.2, 8, '#e9e9e2', x + 2.4, -62), b.flat(4, 1.2, '#e9e9e2', x, -62);
    },
  },
  sandbar: {
    ...NORTH,
    field: { top: '#e4e6e2', wall: '#dfe3df', trim: '#2b8f94', office: '#fbf4e4', tall: 2 },
    kind: 'beach',
    pictures: true,
    light: { bounce: '#cdbf98' },
    photo: 'puffy',
    sky: ['#2f86c8', '#d8ecef'],
    fog: '#cfe4e8',
    haze: [700, 4600],
    ground: '#8a9a50',
    shoulder: '#8d9d50',
    sea: 4,
    end: 'open',
    tidy: true,
    water: { deep: '#0f6f8c', shallow: '#5fd0c4' },
    // One long bar of sand, with the ocean and its beach on the hotels' side and a lagoon on the other
    land: {
      shape(x, z, h, len, fine) {
        const mid = len / 2,
          bend = 190 * Math.sin((x - mid) / 1500) * smooth(200, 1500, Math.abs(x - mid) - mid),
          lumps = rough(x / 230, z / 230, 3 + fine);
        let d = inBox(x - mid, z + 118 + bend, mid + 1150, 285, 200) + 26 * lumps;
        for (const [X, Z, a, c] of [[500, 700, 260, 60], [1750, 620, 330, 75], [-700, 640, 200, 70], [3500, 900, 420, 130]]) d = Math.max(d, c * (1 - Math.hypot((x - X) / a, (z - Z) / c)) + 45 * lumps);
        if (d < 0) return Math.max(-19, -4 + d * 0.036);
        const dunes = 5 * Math.max(0, lumps + 0.15) * smooth(40, 90, d) * smooth(0, 120, Math.max(z - 60, -x - 200, x - len - 260));
        return Math.min(0, -4 + d * 0.05) + dunes;
      },
    },
    trees: { sheet: 'palm', cards: [0, 1], many: 0.55, gaps: 0.02, tall: [8, 14], above: -1.4, keep: clearOf([[60, 1620, -262, -150], [-60, 2300, -110, 50]]) },
    streets: [[12, -900, -132, 60, -140, 1640, -140, 2500, -120, 3300, -160], ...[180, 520, 860, 1200, 1540].map((x) => [8, x, -140, x, -236])],
    lots: [[850, -212, 770, 26]],
    aprons: [[150, -66, 150, 22]],
    build(b, len) {
      // hotels along the beach, no two the same
      const kinds = [1, 3, 0, 2, 4, 3, 1, 0, 4, 2, 3, 0, 1, 4, 2];
      for (let i = 0; i < 15; i++) {
        const x = 110 + i * 101 + between(-8, 8),
          z = -210 + between(-5, 5);
        hotel(b, x, z, kinds[i], Math.round(between(9, 23)), pick(['#fbf7ee', '#f7dccb', '#f8ebc9', '#d3e8e4', '#fbf7ee', '#f5dfdf']), pick(['#2f8fa8', '#e8825a', '#4fa9b8', '#e0a63a', '#c9587a']));
        pool(b, x + between(-6, 6), z - 34, between(16, 26), between(7, 11));
      }
      // the beach: rows of umbrellas, each with towels
      for (let i = 0; i < 260; i++) {
        const x = 70 + rnd() * 1540,
          z = -292 - rnd() * 80,
          c = pick(['#d9352b', '#f2c14e', '#ffffff', '#22a6c9', '#e5447a', '#2f8f6b']),
          y = b.height(x, z);
        b.add(new T.ConeGeometry(1.9, 0.8, 8, 1, true).translate(0, 2.5, 0), c, x, 0, z);
        b.bar([x, y, z], [x, y + 2.6, z], 0.1, '#ffffff', [x, 0, z]);
        if (rnd() < 0.7) b.box(1, 0.12, 2.1, pick(['#e5447a', '#22a6c9', '#f2c14e', '#ffffff']), x + 1.5, z, 0.05, rnd());
      }
      // the pier with its big wheel
      b.box(13, 1, 190, '#a98a60', 690, -390, 1.6);
      for (let i = 0; i < 17; i++) for (const k of [-1, 1]) b.bar([690 + k * 5, 2, -300 - i * 11.4], [690 + k * 5, -12, -300 - i * 11.4], 0.8, '#7a6142', [0, 0, 0]);
      b.block(30, 7, 26, '#fbf7ee', 690, -470, { y: 2.6, row: 'glass', first: 'glass', roof: '#d9574a' });
      wheel(b, 690, 2.6, -432, 22);
      // boats: sails on the sea, and a marina in the lagoon
      for (let i = 0; i < 16; i++) sailboat(b, between(-500, len + 600), between(-1100, -470), between(9, 18), pick(['#f4f2ea', '#d9574a', '#2f8fb0']), rnd() * 6);
      for (let i = 0; i < 8; i++) boat(b, between(-100, len), between(270, 480), between(7, 11), '#fbf7ee', rnd() * 6, 0.12);
      b.box(150, 0.7, 4, '#a98a60', 420, 222, -2.6);
      for (let i = 0; i < 16; i++) sailboat(b, 350 + i * 9.4, 222 + (i % 2 ? 10 : -10), between(8, 12), pick(['#fbf7ee', '#2f8fb0', '#d9574a']), Math.PI / 2, true);
      terminal(b, 150, -92, 66, '#2f8fb0');
      airliner(b, 226, -62, 40, '#f28a1e', Math.PI / 2 + 0.05);
      airliner(b, 272, -62, 40, '#22a6c9', Math.PI / 2 - 0.05);
    },
    paving(b) {
      b.flat(90, 24, '#a3a59f', 40, -40);
    },
  },
  mesa: {
    ...NORTH,
    field: { hall: 'flat', wall: '#d8ab80', top: '#c79a70', trim: '#8f3f2a', office: '#e0b78e', row: 'plaster' },
    storm: 'dust',
    kind: 'desert',
    pictures: true,
    photo: 'wispy',
    sky: ['#2f7ab8', '#ecdcc6'],
    fog: '#e6d2b8',
    ground: '#bd8a5e',
    haze: [900, 5600],
    shoulder: '#c29465',
    rock: '#b8683f',
    tile: 'sand',
    end: 'open',
    // Tables of red rock standing on the plain, and the pit the copper comes out of
    land: {
      rise: 9,
      hills: [40, 150],
      seed: 9,
      shape(x, z, h, len, fine) {
        const crag = rough(x / 85, z / 85, 4 + fine),
          flat = smooth(0, 160, Math.max(Math.abs(x - len / 2) - len / 2 - 60, z - 90, -z - 300));
        let y = h;
        for (const [X, Z, a, c, tall] of MESAS) {
          const q = Math.min(a, c) * (1 - Math.hypot((x - X) / a, (z - Z) / c)) + 42 * crag;
          if (q < -tall) continue;
          const skirt = tall * 0.42 * smooth(-tall, 0, q) ** 1.6,
            wall = tall * 0.4 * smooth(-14, 26, q) + tall * 0.18 * smooth(34, 62, q);
          y = Math.max(y, skirt + wall + 5 * crag * smooth(0, 30, q));
        }
        const p = 1 - Math.hypot((x - PIT[0]) / PIT[2], (z - PIT[1]) / PIT[3]) + 0.05 * crag;
        if (p > 0) {
          const step = p * 8;
          y = -Math.min(6, Math.floor(step) + smooth(0.55, 1, step % 1)) * 13;
        }
        return y * flat;
      },
    },
    trees: { sheet: 'desert', cards: [0, 1, 1, 1, 1], tint: '#ffe9b8', many: 0.55, gaps: -0.3, tall: [2, 6.5], above: -1, below: 30, keep: (x, z) => Math.hypot((x - PIT[0]) / PIT[2], (z - PIT[1]) / PIT[3]) > 1.12 },
    streets: [[9, -2600, 180, -500, 130, 60, -96, 480, -100, 900, -190, 1700, -170, 4200, -40], [7, 90, -150, 440, -150], [7, 90, -98, 90, -200, 440, -200]],
    paths: [[14, 480, -100, 560, -250, 640, -390], [10, 900, -190, 960, -300, 860, -400]],
    yards: [[560, -280, 120, 50]],
    lots: [[268, -150, 190, 24]],
    aprons: [[110, -62, 90, 16]],
    build(b, len) {
      // the smelter: one tall stack you steer by
      for (let i = 0; i < 6; i++) b.add(new T.CylinderGeometry(6.4 - i * 0.65, 7 - i * 0.65, 18, 14, 1, true).translate(0, 9 + i * 18, 0), i === 5 || i === 3 ? '#d9352b' : '#e4dac8', 600, 0, -300);
      b.gabled(92, 20, 30, '#9aa1a0', '#8a5a40', 545, -296, { row: 'metal', first: 'metal', gable: 'metal', roofRow: 'metalRoof', pitch: 0.5 });
      b.gabled(50, 13, 22, '#b3a894', '#7b5644', 500, -262, { row: 'metalWindows', first: 'metal', gable: 'metal', roofRow: 'metalRoof', pitch: 0.5 });
      b.bar([590, 3, -345], [560, 23, -305], 3, '#a87a3a', [0, 0, 0]);
      for (let i = 0; i < 4; i++) tank(b, 640 + (i % 2) * 24, -262 - Math.floor(i / 2) * 24, 9, 9, i % 2 ? '#c98a5e' : '#ddd5c4');
      // heaps of what's left over
      for (const [x, z, r, h] of [[1080, -420, 80, 34], [1150, -520, 70, 28], [520, -420, 46, 19]]) b.add(new T.CylinderGeometry(r * 0.55, r, h, 14, 1).translate(0, h / 2 - 1, 0), pick(['#c79a72', '#b98a66', '#a9b09a']), x, 0, z);
      // trucks as big as houses, on the way up from the pit
      for (const [x, z, t] of [[560, -236, 1.0], [604, -330, 1.05], [636, -384, 1.05], [900, -350, 2], [520, -190, 1.1]]) haul(b, x, z, t);
      // a town of mud brick, flat roofs and shade
      const mud = ['#d3a273', '#c98f63', '#e0b98d', '#d9ab80', '#efd8b4'];
      for (const z of [-124, -176, -222])
        for (let i = 0; i < 17; i++) {
          if (rnd() < 0.12) continue;
          const x = 108 + i * 20 + between(-2, 2),
            c = pick(mud),
            w = pick([9.6, 12.8]);
          b.block(w, 3.3, 9, c, x, z, { row: 'sidingWindows', first: 'doors', roof: '#cdb08a', parapet: 0.7, start: i });
          if (rnd() < 0.5) b.block(6.4, 6.3, 6, c, x + 1.6, z, { row: 'plaster', roof: '#cdb08a', parapet: 0.6 });
          if (rnd() < 0.4) b.box(w * 0.7, 0.25, 3, '#7a5a3c', x, z + 6, 2.6);
        }
      church(b, 474, -170, '#f0e2c8', '#a5532f', 0);
      waterTower(b, 60, -190, '#c9ccc4', '#a5532f');
      // a motel by the road, with the sign that brings people in
      b.block(60, 3.4, 9, '#e9c9a4', 520, -140, { row: 'doors', first: 'doors', roof: '#a5532f', parapet: 0.5 });
      for (const k of [-3, 3]) b.box(0.6, 13, 0.6, '#5b4636', 566 + k, -128);
      b.box(13, 5, 1, '#1f8f9a', 566, -128, 10);
      b.box(9, 1.4, 1.2, '#f7ead0', 566, -128, 12.4);
      b.box(16, 1.6, 1, '#d9352b', 566, -128, 15.2);
      // a dry pump: there's no fuel here
      b.add(new T.CylinderGeometry(2.4, 2.4, 9, 12).rotateZ(Math.PI / 2).translate(0, 3.4, 0), '#9c5a3a', 52, 0, -64);
      for (let i = 0; i < 26; i++) boulder(b, between(-500, len + 500), pick([-1, 1]) * between(95, 420), between(1.5, 5), pick(['#a9552f', '#c07a4e', '#8f4629']));
    },
    paving(b) {
      b.flat(60, 24, '#a08d78', 40, -40);
    },
  },
  shore: {
    ...NORTH,
    kind: 'coast',
    pictures: true,
    wild: [[1330, -620, 330], [650, -520, 760]],
    photo: 'fair',
    sky: ['#4a8abc', '#dfe7e6'],
    fog: '#d0dcde',
    haze: [600, 4400],
    ground: '#778549',
    shoulder: '#7f8d4c',
    end: 'open',
    tidy: true,
    hangar: false,
    sea: 5,
    water: { deep: '#14506a', shallow: '#4fa3a0' },
    // Another country: an old stone city between the airfield and the ocean, under a castle on its rock
    land: {
      rise: 8,
      hills: [70, 240],
      seed: 10,
      shape(x, z, h, len, fine) {
        const crag = rough(x / 90, z / 90, 4 + fine),
          d = z + 905 + 260 * rough(x / 1500 + 3, 0.5, 2) + 45 * crag - 230 * Math.exp(-(((x - 1330) / 300) ** 2));
        let y = d < 0 ? Math.max(-22, -5 + d * 0.07) : Math.min(0, -5 + d * 0.16) + h * smooth(0, 300, d);
        const rock = 120 - Math.hypot((x - 1330) * 0.85, z + 620) + 34 * crag;
        if (rock > -40) y = Math.max(y, 13 * smooth(-40, 0, rock) + 39 * smooth(-4, 34, rock));
        return y;
      },
    },
    trees: { sheet: 'leafy', cards: [0, 1], many: 0.7, gaps: 0.1, tall: [7, 14], keep: clearOf([[80, 1220, -760, -150], [1190, 1470, -760, -480], [-80, 3200, -330, 60]]) },
    streets: [...OLD_TOWN, [16, -1500, -330, 60, -262, 1500, -262, 3000, -330, 5200, -500], [23, 30, 128, 2900, 128], ...[60, 1000, 2000, 2860].map((x) => [23, x, 0, x, 128])],
    lots: [[640, -510, 560, 180], [430, -238, 380, 18]],
    aprons: [[430, -92, 470, 62]],
    build(b, len) {
      const town = { walls: ['#d9c7a2', '#cdb890', '#e6d8ba', '#c9ab86', '#dcc0a0', '#efe4cc', '#c4a184'], roofs: ['#a5573c', '#96492f', '#b0654a', '#6d6a68'], floors: [3, 5] };
      for (const s of OLD_TOWN) for (let i = 1; i + 3 < s.length; i += 2) terrace(b, s[i], s[i + 1], s[i + 2], s[i + 3], town);
      cathedral(b, 660, -546, 96);
      clockTower(b, 1010, -462);
      castle(b, 1330, -620);
      lighthouse(b, 250, -850);
      // the airport: flags of every country, and jets that crossed an ocean
      b.block(330, 12.8, 30, '#e3e0d6', 420, -190, { row: 'office', first: 'glass', roof: '#9aa0a2', parapet: 0.8 });
      for (let i = 0; i < 11; i++) b.arch(15, 34, 270 + i * 30, -188, Math.PI / 2, i % 2 ? '#dfe4e4' : '#cfd6d8', 'metalRoof', 0.55);
      for (let i = 0; i < 24; i++) {
        const x = 262 + i * 13.8;
        b.bar([x, 0, -160], [x, 12, -160], 0.18, '#e9e9e2', [x, 0, -160]);
        for (let k = 0; k < 3; k++) b.box(3.4, 0.72, 0.1, pick(['#c23a2c', '#1c5fb8', '#f2c14e', '#2b7a55', '#ffffff', '#23303c']), x + 1.8, -160, 9.7 + k * 0.72);
      }
      const airlines = ['#2b8a5b', '#6a2c91', '#1c5fb8', '#c23a2c', '#d98a2b', '#23303c'];
      airlines.forEach((c, i) => airliner(b, 190 + i * 84, -106, 62, c, Math.PI / 2 + between(-0.03, 0.03)));
      b.add(new T.CylinderGeometry(3.4, 5, 44, 14, 1, true).translate(0, 22, 0), '#e6dfcd', 110, 0, -190);
      tower8(b, 110, 44, -190, 5, 7.6, 5, '#26343c');
      tower8(b, 110, 49, -190, 8.2, 7.4, 1, '#a5573c', 'metalRoof');
      cars(b, 560, -236, 80, 1, { every: 3 });
      b.block(74, 17, 52, '#c3c9cb', 10, -96, { row: 'metal', first: 'metal', roof: '#8d9698', roofRow: 'metalRoof', parapet: 0.8 });
      b.box(74.6, 2.6, 0.6, '#1c5fb8', 10, -69.8, 14.6);
      b.box(56, 12.6, 0.4, '#141a1e', 10, -69.9);
      for (let i = 0; i < 14; i++) sailboat(b, between(100, 2000), between(-1500, -1090), between(10, 20), pick(['#f4f2ea', '#2f5f86', '#a8382c']), rnd() * 6);
      freighter(b, 1700, -1700, 0.2, 150, { hull: '#23465f', boxes: 6 });
      freighter(b, 200, -2100, -0.1, 170, { hull: '#7a2f28', boxes: 6 });
      for (const [x, z, t] of [[700, 520, 0.4], [1500, 640, 1], [2300, 480, 0.2], [2500, -620, 1.3]]) farm(b, x, z, t);
    },
    paving(b, len) {
      for (let x = 60; x < len - 60; x += 60) b.flat(30, 1, '#dfe0d8', x, 128);
      b.flat(900, 1, '#c9a93a', 420, -36);
    },
  },
};
// Trees stay out of these boxes: [x0, x1, z0, z1]
export function clearOf(boxes) {
  return (x, z) =>
    !boxes.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) && !(x > -45 && x < 115 && z < 0 && z > -92);
}

// Every small field: the hangar behind the plane, an office, the tower, fuel and a windsock.
// A look's `field` makes it that place's own: hall is the hangar's shape ('arch', 'twin', 'gable' or 'flat'), then its
// colours, and tall is how many metres to add to the tower.
export function airfield(b, look, r) {
  const { hall = 'arch', trim = look.roof, wall = '#98a3a8', top = '#aab3b7', office = '#e6e1d3', tall = 0, row = 'metal' } = look.field || {},
    dirt = r.soft;
  if (hall === 'twin') for (const x of [-7, 11]) hangar(b, { x, half: 8.6, high: 8.2, shape: 'arch', door: 5.4, lintel: 5.6, trim, wall, top, row });
  else hangar(b, { x: 2, half: 17, high: { arch: 13.26, gable: 13.4, flat: 11.2 }[hall], shape: hall, door: 12.2, lintel: hall === 'gable' ? 8.2 : 8.6, trim, wall, top, row });
  // the office, with the tower on its shoulder
  b.block(15, 3.4, 8, office, 38, -47, { row: 'doors', roof: '#5d6266', roofRow: 'metalRoof', start: 1, parapet: 0.35 });
  b.box(15.6, 0.35, 8.6, trim, 38, -47, 3.55);
  const up = 8.4 + tall; // where the tower's cab starts
  b.block(4.2, up, 4.2, office, 48.6, -48, { row: 'siding', roof: '#5d6266' });
  b.block(5.4, 0.3, 5.4, '#d9d5c8', 48.6, -48, { y: up });
  tower8(b, 48.6, up + 0.3, -48, 2.5, 2.9, 2.5, '#26343c');
  tower8(b, 48.6, up + 2.8, -48, 3.4, 3.2, 0.45, trim, 'metalRoof');
  b.bar([48.6, up + 3.2, -48], [48.6, up + 8.1, -48], 0.1, '#d8d8d2', [48.6, 0, -48]);
  b.bar([49.8, up + 3.2, -47], [49.8, up + 5, -47], 0.07, '#d8d8d2', [48.6, 0, -48]);
  for (const k of [-1, 1]) b.bar([48.6 + 2.6 * k, up + 1.2, -45.4], [48.6 - 2.6 * k, up + 1.2, -45.4], 0.07, '#e8e6de', [48.6, 0, -48]);
  if (!r.noFuel) {
    // fuel, where there is any
    const tank = new T.CylinderGeometry(1.5, 1.5, 7, 16).rotateZ(Math.PI / 2);
    b.add(tank, '#e9e7df', 66, 2.3, -46, 0, 'plaster');
    for (const k of [-2.4, 2.4]) b.box(0.4, 1.4, 2.4, '#5d6266', 66 + k, -46);
  } else
    for (let i = 0; i < 22; i++) {
      // or drums, brought in with the freight
      const drum = new T.CylinderGeometry(0.3, 0.3, 0.88, 10).translate(0, 0.44, 0);
      b.add(drum, i % 5 ? '#2f5f86' : '#a8382c', 63 + (i % 8) * 0.68, 0, -44 - Math.floor(i / 8) * 0.7);
    }
  // windsock
  b.bar([84, 0, -31], [84, 6.4, -31], 0.16, '#e8e6de');
  for (let i = 0; i < 5; i++) {
    const g = new T.CylinderGeometry(0.56 - i * 0.07, 0.5 - i * 0.07, 0.75, 10, 1, true).rotateZ(Math.PI / 2 - 0.12);
    b.add(g, i % 2 ? '#f2efe6' : '#e0551f', 84.5 + i * 0.74, 6.1 - i * 0.09, -31);
  }
  pickup(b, 27, -39.5, dirt ? '#d8d6cc' : '#dfe3e4', 0.15);
  // a baggage cart and some freight by the doors
  b.box(2.6, 0.5, 1.3, '#d0a52c', 20, -38, 0.35, 0.3);
  for (let i = 0; i < 5; i++) b.box(0.9, 0.8, 0.9, pick(['#8a6b44', '#9c7b50', '#6f7f86']), 16.5 + (i % 3) * 1.05, -40 + Math.floor(i / 3), 0, rnd() * 0.3);
}
// A hangar with its big doors half open. x: its middle, half: half as wide, high: how tall in the middle, door: half as wide
// as the doorway, lintel: how high the doors go
function hangar(b, { x: X, half, high, shape, door, lintel, trim, wall, top, row }) {
  const Z = -42.9,
    BACK = -77,
    eaves = high - half * 0.3; // of a pitched roof
  if (shape === 'arch') {
    b.arch(half, 34.2, X, -59.95, Math.PI / 2, top, 'metalRoof', high / half); // a finger past its end walls
    // the ends, cut to the very corners of that roof, with room for the door in front
    const corners = Array.from({ length: 15 }, (_, i) => [-Math.cos((i / 14) * Math.PI) * half, Math.sin((i / 14) * Math.PI) * high]);
    for (const x of [-door, door]) {
      const i = corners.findIndex((c) => c[0] > x),
        [[x0, y0], [x1, y1]] = [corners[i - 1], corners[i]];
      corners.splice(i, 0, [x, y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)]);
    }
    for (let i = 1; i < corners.length; i++) {
      const [[x0, y0], [x1, y1]] = [corners[i - 1], corners[i]],
        over = Math.abs(x0 + x1) / 2 < door ? lintel : 0;
      for (const [z, low] of [
        [Z, over],
        [BACK, 0],
      ])
        b.quad([X + x0, low, z], [X + x1, low, z], [X + x1, Math.max(low, y1), z], [X + x0, Math.max(low, y0), z], wall, row, x0 + half, x1 + half, { v1: Math.min(1, (13 - low) / 4) });
    }
  } else {
    const pitched = shape === 'gable',
      side = pitched ? eaves : high,
      windows = { siding: 'sidingWindows', metal: 'metalWindows', brick: 'brickWindows' }[row] || row; // up high, along the sides
    b.wall(X + half, Z, X + half, BACK, 0, side, wall, windows, { first: row, eaves: pitched });
    b.wall(X - half, BACK, X - half, Z, 0, side, wall, windows, { first: row, eaves: pitched });
    b.wall(X + half, BACK, X - half, BACK, 0, side, wall, row);
    for (const k of [-1, 1]) b.wall(X + (k < 0 ? -half : door), Z, X + (k < 0 ? -door : half), Z, 0, side, wall, row);
    if (side > lintel) b.quad([X - door, lintel, Z], [X + door, lintel, Z], [X + door, side, Z], [X - door, side, Z], wall, row, 0, door * 2, { v1: (side - lintel) / 3.2 });
    if (pitched) {
      const out = 0.7, // how far the roof sticks out
        ends = [Z + out, BACK - out];
      for (const z of [Z, BACK]) b.quad([X - half, eaves, z], [X + half, eaves, z], [X, high, z], [X, high, z], wall, row, 0, half * 2, { v1: (high - eaves) / 3.2 });
      for (const k of [-1, 1]) {
        const x = X + k * (half + out),
          y = eaves - out * 0.3 + 0.1,
          z = k > 0 ? ends : [...ends].reverse();
        b.quad([x, y, z[0]], [x, y, z[1]], [X, high + 0.1, z[1]], [X, high + 0.1, z[0]], top, 'metalRoof', 0, 34, { v1: 5.5, low: 0.94 });
        for (const e of ends) b.quad([x, y - 0.45, e], [X, high - 0.35, e], [X, high + 0.12, e], [x, y + 0.02, e], trim, 'plaster', 0, 2); // the edge of the roof
      }
    } else {
      b.quad([X - half, high, Z], [X + half, high, Z], [X + half, high, BACK], [X - half, high, BACK], top, 'metalRoof', 0, 34, { v1: 10 });
      b.box(half * 2 + 0.5, 1.5, 0.5, trim, X, Z + 0.15, high - 0.7); // a painted band along the top
    }
  }
  const leaf = door / 3;
  for (let i = 0; i < 6; i++) {
    // door leaves, slid open to the sides
    const open = i === 2 || i === 3;
    if (open) continue;
    b.block(leaf - 0.02, lintel, 0.25, trim, X + (i - 2.5) * leaf, Z - 0.35 - (i % 2) * 0.3, { row: 'metal', roof: trim });
  }
  // the dark inside, a little lighter by the floor
  b.quad([X - door, 0, Z - 1.1], [X + door, 0, Z - 1.1], [X + door, lintel, Z - 1.1], [X - door, lintel, Z - 1.1], '#2c2e2f', 'plaster', 0, 9, { high: 0.3 });
  b.box(door * 2 + 0.6, 0.9, 0.5, trim, X, Z + 0.1, lintel);
  for (const k of [-1, 1]) b.box(0.5, lintel + 0.8, 0.5, '#e4e2d8', X + k * (door + 0.2), Z + 0.1);
}
// Eight-sided walls that lean out: a tower's windows, and its roof
function tower8(b, x, y, z, r0, r1, h, colour, row = 'glass') {
  const p = (i, r) => [Math.cos(((i + 0.5) / 8) * TAU) * r, Math.sin(((i + 0.5) / 8) * TAU) * r],
    base = b.height(x, z) + y;
  for (let i = 0; i < 8; i++) {
    const [a, c] = p(i, r0),
      [d, e] = p(i + 1, r0),
      [f, g] = p(i, r1),
      [k, l] = p(i + 1, r1);
    b.quad([x + d, base, z + e], [x + a, base, z + c], [x + f, base + h, z + g], [x + k, base + h, z + l], colour, row, i * 1.6, i * 1.6 + 1.6, { v0: row === 'glass' ? 0.26 : 0, v1: row === 'glass' ? 0.97 : 1 });
    b.quad([x + k, base + h, z + l], [x + f, base + h, z + g], [x, base + h, z], [x, base + h, z], colour, 'plaster', 0, 1);
  }
}
export function pickup(b, x, z, colour, turn = 0) {
  const at = (w, h, d, c, a, up, side = 0) => {
    const g = new T.BoxGeometry(w, h, d).translate(a, up + h / 2, side);
    b.add(g, c, x, 0, z, turn);
  };
  at(5.2, 0.62, 1.8, colour, 0, 0.5);
  at(1.9, 0.62, 1.62, '#1c2429', 0.25, 1.12);
  at(1.6, 0.1, 1.55, colour, 0.25, 1.72);
  at(1.9, 0.3, 1.7, colour, -1.65, 1.12);
  for (const a of [-1.65, 1.6]) for (const k of [-1, 1]) b.add(new T.CylinderGeometry(0.38, 0.38, 0.25, 12).rotateX(Math.PI / 2).translate(a, 0.38, k * 0.85), '#17191b', x, 0, z, turn);
}
// The mine: a steel headframe over the shaft, the mill it feeds by conveyor, and what's left over
export function mine(b, x, z) {
  const rust = '#8c4a33',
    steel = '#59636a',
    foot = [x, 0, z],
    leg = (k, j, up) => [x + k * (5.5 - up * 0.115), up, z + j * (5.5 - up * 0.115)],
    H = 33;
  for (const k of [-1, 1])
    for (const j of [-1, 1]) {
      b.bar(leg(k, j, -1), leg(k, j, H), 0.62, rust, foot);
      b.bar([x + 17 + 2 * k, -1, z + j * 5.5], [x + 1.7, H, z + j * 1.8], 0.55, rust, foot); // the legs that take the pull of the cable
    }
  for (let i = 0; i < 6; i++) {
    const a = (i * H) / 6,
      c = ((i + 1) * H) / 6;
    for (const k of [-1, 1]) {
      b.bar(leg(-1, k, c), leg(1, k, c), 0.32, rust, foot);
      b.bar(leg(k, -1, c), leg(k, 1, c), 0.32, rust, foot);
      b.bar(leg(-1, k, a), leg(1, k, c), 0.22, rust, foot);
      b.bar(leg(k, -1, a), leg(k, 1, c), 0.22, rust, foot);
    }
  }
  b.box(6, 0.4, 6, steel, x, z, H);
  for (const k of [-1, 1]) {
    b.add(new T.TorusGeometry(2.7, 0.24, 6, 24).translate(0, H + 3.2, k * 0.9), '#2f373c', x, 0, z);
    for (let i = 0; i < 4; i++) b.add(new T.BoxGeometry(5.2, 0.14, 0.14).rotateZ((i * Math.PI) / 4).translate(0, H + 3.2, k * 0.9), '#2f373c', x, 0, z);
    b.bar([x + 2.6, H + 3.4, z + k * 0.9], [x + 42, 5, z + k * 0.9], 0.09, '#1d2124', foot);
  }
  b.block(12, 9, 11, rust, x - 1, z, { row: 'metal', roof: steel, roofRow: 'metalRoof' });
  b.gabled(13, 6.4, 11, '#7f8d92', steel, x + 46, z, { row: 'metalWindows', gable: 'metal', roofRow: 'metalRoof', pitch: 0.4 }); // the winding house
  // the mill climbs a slope in three steps
  [[0, 20], [-15, 15], [-28, 9.6]].forEach(([dz, h], i) =>
    b.gabled(40 - i * 5, h, 15, ['#a2583c', '#96513a', '#8d5a45'][i], '#6a6f70', x + 72, z - 34 - dz, {
      row: 'metalWindows', gable: 'metal', roofRow: 'metalRoof', pitch: 0.42, start: i,
    }),
  );
  // the conveyor, a covered bridge on stilts
  const from = [x + 5, 15, z - 2],
    to = [x + 58, 19, z - 34];
  b.bar(from, to, 2.6, '#7d878b', foot);
  for (const q of [0.3, 0.62]) for (const k of [-1, 1]) b.bar([from[0] + (to[0] - from[0]) * q + k * 2, -1, from[2] + (to[2] - from[2]) * q], [from[0] + (to[0] - from[0]) * q, 15 + 4 * q, from[2] + (to[2] - from[2]) * q], 0.4, steel, foot);
  // two round ore bins
  for (const k of [0, 1]) {
    b.add(new T.CylinderGeometry(5, 5, 15, 20, 1, true).translate(0, 7.5, 0), '#b9bdb8', x + 105 + k * 11.5, 0, z - 22, 0, 'metalRoof');
    b.add(new T.ConeGeometry(5.4, 2.6, 20).translate(0, 16.3, 0), '#7f8789', x + 105 + k * 11.5, 0, z - 22);
  }
  // waste rock, tipped in heaps
  for (let i = 0; i < 7; i++) peak(b, x - 62 - (i % 4) * 26, z - 42 - Math.floor(i / 4) * 34, between(17, 27), between(9, 17), ['#8b8378', '#7c756c', '#968d80']);
}
// The old railway hotel: a castle with steep green copper roofs, by the bridge
export function railwayHotel(b, x, z) {
  const stone = '#c9b48f',
    copper = '#5f9a86',
    wing = (w, h, d, a, c, turn = 0) => b.gabled(w, h, d, stone, copper, x + a, z + c, { turn, row: 'stoneWindows', gable: 'stoneWindows', roofRow: 'metalRoof', pitch: 1.35, over: 0.4 });
  wing(58, 25.6, 16, 0, 0);
  wing(20, 32, 18, 0, 0);
  wing(26, 22.4, 14, -26, 8, Math.PI / 2);
  wing(26, 22.4, 14, 26, 8, Math.PI / 2);
  for (const [a, c, h, r] of [[-10, 9, 36, 3], [10, 9, 36, 3], [-33, 20, 25, 2.4], [33, 20, 25, 2.4], [-19, 20, 25, 2.4], [19, 20, 25, 2.4]]) {
    b.add(new T.CylinderGeometry(r, r, h, 10, 1, true).translate(0, h / 2, 0), stone, x + a, 0, z + c);
    b.add(new T.ConeGeometry(r * 1.25, r * 3.2, 10).translate(0, h + r * 1.6, 0), copper, x + a, 0, z + c);
  }
}
// A rounded heap: ploughed snow, sand
function lump(b, x, z, r, h, colour) {
  b.add(new T.SphereGeometry(r, 7, 3, 0, TAU, 0, Math.PI / 2).scale(1, h / r, 0.55), colour, x, -0.1, z, between(-0.2, 0.2));
}
function boulder(b, x, z, r, colour) {
  const g = new T.IcosahedronGeometry(r, 0);
  g.rotateX(rnd() * 3).scale(between(0.8, 1.2), between(0.6, 0.9), between(0.8, 1.2));
  b.add(g, colour, x, r * 0.35, z, rnd() * 3);
}
function mast(b, x, z, h) {
  for (let i = 0; i < 6; i++) b.box(2.4 - i * 0.3, h / 6, 2.4 - i * 0.3, i % 2 ? '#fff' : '#d9352b', x, z, (i * h) / 6);
}
// A mine's own truck, 14 m long
function haul(b, x, z, turn) {
  const at = b.spot(x, z, turn),
    put = (w, h, d, c, a, y, k = 0) => {
      const p = at(a, k);
      b.box(w, h, d, c, p[0], p[2], y, turn);
    };
  for (const [a, k] of [[4.4, -3], [4.4, 3], [-3.6, -3], [-3.6, 3]]) put(3.6, 3.6, 1.7, '#23272e', a, 0, k);
  put(13, 1.4, 5, '#d9a52a', 0, 2.4);
  put(8.6, 3.2, 6.6, '#e0ad2f', -2, 3.8);
  put(3, 3, 3, '#e0ad2f', 4.6, 3.8, 1.3);
  put(5.4, 0.5, 6.6, '#e0ad2f', 4, 7);
  put(7, 1.5, 5, '#9c6a48', -2, 6.4);
}
// A big wheel on a pier, `r` to its rim
function wheel(b, x, y, z, r) {
  const f = [0, 0, 0],
    Y = y + r + 4,
    n = 20;
  for (let i = 0; i < n; i++) {
    const [p, q] = [i, i + 1].map((k) => (k / n) * Math.PI * 2);
    for (const k of [-1.4, 1.4]) b.bar([x + Math.cos(p) * r, Y + Math.sin(p) * r, z + k], [x + Math.cos(q) * r, Y + Math.sin(q) * r, z + k], 0.4, '#ffffff', f);
    b.bar([x, Y, z], [x + Math.cos(p) * r, Y + Math.sin(p) * r, z], 0.2, '#ffffff', f);
    b.box(2.6, 2.6, 2.4, ['#d9352b', '#f2c14e', '#22a6c9', '#e5447a'][i % 4], x + Math.cos(p) * r, z, Y + Math.sin(p) * r - 3 - b.height(x, z));
  }
  for (const k of [-1, 1]) for (const s of [-1, 1]) b.bar([x + s * 12, y, z + k * 4], [x, Y, z + k * 2], 0.9, '#d9574a', f);
}
// Walls, corner towers and a keep, on whatever rock is under it
