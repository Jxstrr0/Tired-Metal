// How each place looks: its land, sky, trees and buildings. What it asks of a plane is in sim/places.js.
import * as T from 'three';
import { bridge, cars, downtown, homes, lotOf, streetsOf, tank, terminal } from './town.js';
import { TAU, between, boat, city, house, island, parked, peak, pick, rnd, tower, wobble } from '../kit.js';

// ---- the places ----
// end: what's waiting past the strip: 'trees', 'rock', 'sea', 'ice' or 'open'. play/endings.js uses it when a take-off goes wrong.
// sea: how far below the strip the water is, for places standing in it.   edge: how far past the strip the land stops.
// build(b, len, w) adds what makes the place itself. b is baked, w is for shiny water.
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
      downtown(b, CITY, (x, z) => 2.2 + 13 * Math.exp(-(((x - 640) / 190) ** 2) - ((z + 590) / 120) ** 2), { skip: ['0,3'] });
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
    paving(b) {
      b.flat(200, 27, '#8d9092', 80, -43);
      b.flat(22, 26, '#7d8184', 40, -24);
      b.flat(22, 26, '#7d8184', 150, -24);
    },
  },
  point: {
    storm: 'snow',
    ...NORTH,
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
      b.flat(20, 26, '#7d8184', 30, -24);
    },
  },
  ice: {
    storm: 'snow',
    ...NORTH,
    sky: ['#5d9fd0', '#f1f3ee'],
    fog: '#e6eef0',
    ground: '#e6eff3',
    shoulder: '#f7fbfc',
    strip: '#9cc9dd',
    end: 'ice',
    land: { rise: 6, hills: [50, 180], seed: 4 },
    snowAt: 0.5,
    tile: 'snow',
    trees: { many: 0.25, tall: [5, 9], far: true },
    build(b, len, w) {
      // ploughed snow along both sides, cracks in the ice, and rough ice where the ploughing stops
      for (const k of [-1, 1])
        for (let x = -60; x < len + 40; x += 13)
          b.box(
            15,
            between(1, 2),
            between(3, 5),
            pick(['#ffffff', '#eef5f8']),
            x,
            k * between(19, 21),
            0,
            between(-0.1, 0.1),
          );
      for (let i = 0; i < 120; i++) {
        const s = between(3, 13),
          g = new T.TetrahedronGeometry(s, 0);
        g.rotateZ(rnd() * 3);
        g.scale(1, 0.6, 1);
        b.add(g, pick(['#cfe6f0', '#b7d9e8', '#f6fbfd']), len + between(70, 260), s * 0.15, between(-190, 190));
      }
      for (let i = 0; i < 26; i++)
        w.flat(
          between(60, 260),
          between(0.5, 1.3),
          '#7fb4cc',
          between(-300, len + 300),
          (rnd() < 0.5 ? -1 : 1) * between(30, 330),
          rnd() * 3,
        );
      // a ship the bay froze around, and the village on the shore
      b.box(120, 15, 22, '#a33a2c', 420, -330, 0, 0.25);
      b.box(118, 3, 21, '#23303c', 420, -330, 15, 0.25);
      b.box(24, 18, 16, '#f1efe6', 378, -320, 17, 0.25);
      b.box(7, 14, 7, '#f28a1e', 380, -320, 35, 0.25);
      b.box(1.5, 30, 1.5, '#8a5a3a', 450, -338, 17);
      for (let i = 0; i < 12; i++)
        house(
          b,
          110 + (i % 6) * 21,
          -120 - Math.floor(i / 6) * 28,
          8.5,
          pick(['#d9352b', '#3a78a8', '#f2c14e', '#e9e4d6']),
          '#ffffff',
        );
      for (let i = 0; i < 16; i++) {
        const g = new T.CylinderGeometry(0.6, 0.6, 1.6, 8);
        b.add(g, i % 4 ? '#1f5f8b' : '#d9352b', 22 + (i % 8) * 1.4, 0.8, -33 - Math.floor(i / 8) * 1.5);
      }
    },
  },
  ridge: {
    ...NORTH,
    sky: ['#1f6fbe', '#cfe6f3'],
    ground: '#87a064',
    shoulder: '#8fa869',
    haze: [600, 5200],
    end: 'rock',
    land: { rise: 22, hills: [240, 1150], sharp: true, start: 1100, seed: 5 },
    snowAt: 520,
    trees: {},
    build(b, len) {
      // the ridge past the end, with the one gap you can fly through. `climb` in places.js is the slope to its floor.
      const rock = ['#7d8a90', '#6d7a82', '#8b9599'];
      for (const k of [-1, 1]) {
        peak(b, len + 690, k * 235, 215, 255, rock, 165);
        peak(b, len + 760, k * 440, 220, 190, rock, 165);
        peak(b, len + 560, k * 330, 130, 95, rock, 400);
      }
      peak(b, len + 700, 0, 260, 84, ['#7e8d74', '#76846f']);
      // boulders where the strip runs out
      for (let i = 0; i < 26; i++)
        peak(b, len + between(80, 130), between(-60, 60), between(3, 8), between(4, 9), rock);
      for (let i = 0; i < 18; i++)
        house(
          b,
          150 + (i % 6) * 26,
          -100 - Math.floor(i / 6) * 32,
          11,
          pick(['#efe5cf', '#e3d2b0', '#d9c3a0']),
          pick(['#8a4b32', '#6f3c2a']),
        );
      b.box(6, 20, 6, '#f1efe6', 235, -108);
      const spire = new T.ConeGeometry(5.4, 15, 4);
      spire.rotateY(Math.PI / 4);
      b.add(spire, '#8a4b32', 235, 27.5, -108);
      // a cable car up the side
      for (let i = 0; i < 5; i++) b.box(1.6, 20 + i * 8, 1.6, '#aab3b9', 330 + i * 55, -190 - i * 60);
      for (let i = 0; i < 3; i++) b.box(5, 5, 4, '#d9352b', 350 + i * 80, -211 - i * 87, 17 + i * 12);
    },
  },
  capital: {
    ...NORTH,
    sky: ['#3a8dd0', '#e2eef2'],
    ground: '#86a35b',
    haze: [500, 3200],
    end: 'open',
    land: { rise: 5, hills: [30, 120], seed: 6 },
    trees: { many: 0.25, gaps: 0.05 },
    hangar: false,
    build(b, len) {
      // the terminal, its piers and everybody else's planes
      b.box(330, 16, 40, '#dfe4e6', 190, -190);
      b.box(332, 9, 41, '#4d7d9c', 190, -190, 4);
      b.box(338, 2, 48, '#ffffff', 190, -190, 16);
      for (const x of [70, 190, 310]) {
        b.box(20, 10, 74, '#dfe4e6', x, -135);
        b.box(21, 4, 75, '#4d7d9c', x, -135, 4);
        [-1, 1].forEach((k) =>
          parked(b, x + k * 34, -128, 40, pick(['#1c5fb8', '#2b8a5b', '#f28a1e', '#7a1f3d']), k * -0.2 + Math.PI / 2),
        );
      }
      b.box(9, 56, 9, '#eef0ee', 400, -170);
      b.box(19, 8, 19, '#294b66', 400, -170, 56);
      b.box(21, 2, 21, '#fff', 400, -170, 64);
      for (let i = 0; i < 5; i++) {
        const g = new T.CylinderGeometry(13, 13, 12, 18);
        b.add(g, '#f4f3ee', 470 + i * 32, 6, -210);
      }
      city(b, 60, 300, 1700, -1250, -820, 30, 190, ['#cfd6d9', '#b9c5cc', '#d8cdbb', '#a8b8c2']);
      for (let i = 0; i < 4; i++)
        parked(b, 520 + i * 70, -95, between(38, 54), pick(['#d9352b', '#1c5fb8', '#6a2c91']), 0.3);
    },
    paving(b, len) {
      b.flat(len + 60, 40, '#4b5058', len / 2, 240);
      b.flat(700, 130, '#8b9196', 300, -110);
      for (let x = 200; x < len; x += 520) b.flat(24, 220, '#5a6067', x, 125);
      b.flat(len, 22, '#5a6067', len / 2, -48);
    },
  },
  isle: {
    ...NORTH,
    sky: ['#3f8fc4', '#dfecef'],
    fog: '#cfe3ea',
    ground: '#3f86a6',
    sea: 16,
    edge: 70,
    end: 'sea',
    shoulder: '#8fae5e',
    trees: null,
    build(b, len) {
      island(
        b,
        len / 2 - 48,
        -45,
        (a) => [(len / 2 + 95) * wobble(a, 0.5), 185 * wobble(a, 1.3)],
        16,
        '#86a857',
        () => pick(['#8a8478', '#776f64', '#9a9384']),
      );
      for (let i = 0; i < 16; i++) {
        const a = rnd() * TAU,
          s = between(8, 30);
        peak(b, len / 2 + Math.cos(a) * (len * 0.5 + between(140, 420)), Math.sin(a) * between(290, 640), s, s * 1.1, [
          '#7b746a',
          '#8d867a',
        ]);
      }
      // the lighthouse, the harbour and the drying sheds
      const lx = len - 40,
        lz = -140;
      for (let i = 0; i < 5; i++) {
        const g = new T.CylinderGeometry(4.6 - i * 0.4, 5 - i * 0.4, 7, 12);
        b.add(g, i % 2 ? '#fbfaf6' : '#d9352b', lx, 3.5 + i * 7, lz);
      }
      const lamp = new T.CylinderGeometry(2.6, 2.6, 4, 10);
      b.add(lamp, '#ffe9a3', lx, 37, lz);
      const cap = new T.ConeGeometry(3.6, 4, 10);
      b.add(cap, '#33424f', lx, 41, lz);
      for (let i = 0; i < 20; i++)
        house(
          b,
          160 + (i % 10) * 27 + between(-4, 4),
          -105 - Math.floor(i / 10) * 34,
          9.5,
          pick(['#fbfaf6', '#d9352b', '#3a78a8', '#f2c14e', '#5d9b84']),
          pick(['#4b5058', '#6b4a3b']),
          between(-0.2, 0.2),
        );
      for (let i = 0; i < 9; i++)
        boat(
          b,
          between(60, 640),
          between(-420, -290),
          between(14, 26),
          pick(['#d9352b', '#1c5fb8', '#2b8a5b', '#f28a1e']),
          -16,
          rnd() * 3,
        );
      peak(b, 40, -165, 70, 34, ['#7ea052', '#74954b']);
    },
  },
  harbour: {
    ...NORTH,
    sky: ['#4d92c6', '#ecebe2'],
    fog: '#dfe5e2',
    ground: '#3f7f9c',
    sea: 6,
    edge: 58,
    end: 'sea',
    ring: { colours: ['#8aa0a4', '#98aaa8'], h: [30, 90] },
    trees: null,
    hangar: false,
    build(b, len) {
      const stone = ['#c9785a', '#d8b48a', '#e2d6bf', '#b76049', '#a9b4b5'];
      island(
        b,
        len / 2 - 20,
        -20,
        (a) => [(len / 2 + 80) * (1 + 0.02 * Math.sin(a * 9)), 120 * (1 + 0.05 * Math.sin(a * 5))],
        6,
        '#93a86a',
        '#8d8a82',
      );
      // the old town on both shores, and straight ahead: they're who you keep awake
      for (const [x0, x1, z0, z1, n] of [
        [-200, len + 200, -620, -300, 70],
        [len + 240, len + 620, -300, 330, 52],
        [0, len, 330, 620, 34],
      ]) {
        b.box(x1 - x0 + 60, 6, z1 - z0 + 60, '#a59f92', (x0 + x1) / 2, (z0 + z1) / 2, -6);
        for (let i = 0; i < n; i++) {
          const x = between(x0, x1),
            z = between(z0, z1),
            w = between(18, 30),
            h = between(12, 34);
          tower(b, x, z, w, h, between(16, 26), pick(stone), '#3d4c59');
          b.box(w * 0.7, 4, 12, '#7b4334', x, z, h);
        }
      }
      for (const [x, z, h] of [
        [260, -330, 78],
        [len + 300, -60, 66],
      ]) {
        b.box(14, h, 14, '#d8c8a6', x, z);
        const s = new T.ConeGeometry(11, 34, 4);
        s.rotateY(Math.PI / 4);
        b.add(s, '#4f8d7c', x, h + 17, z);
        b.box(9, 9, 15, '#fbfaf6', x, z, h - 14);
      }
      // narrow gates: the walls between them are the 23 m
      b.box(96, 9, 14, '#f1efe6', 24, -62);
      b.box(97, 4, 14.6, '#3f7f9c', 24, -62, 3);
      for (let i = 0; i < 5; i++) b.box(1.2, 5, 20, '#f28a1e', -22 + i * 23, -46);
      // the noise meter by the strip
      b.box(1, 12, 1, '#4b5058', 90, -26);
      b.box(9, 6, 1, '#14243a', 90, -26, 10);
      b.box(6.5, 1.3, 1.4, '#58c06a', 89, -26, 13.6);
      b.box(3.4, 1.3, 1.4, '#f2c14e', 87.5, -26, 11.4);
      for (let i = 0; i < 12; i++)
        boat(
          b,
          between(-100, len + 100),
          (rnd() < 0.5 ? -1 : 1) * between(170, 270),
          between(12, 34),
          pick(['#fbfaf6', '#1c5fb8', '#d9352b', '#2b8a5b']),
          -6,
          between(-0.4, 0.4),
        );
    },
  },
  commons: {
    ...NORTH,
    sky: ['#4796d4', '#e8f0ea'],
    ground: '#93ad5e',
    end: 'trees',
    land: { rise: 6, hills: [30, 120], seed: 7 },
    trees: { many: 0.5, gaps: 0.05 },
    build(b, len) {
      // rows of the same house, and a car park that fills up every morning
      for (let i = 0; i < 90; i++) {
        const x = 150 + (i % 18) * 27,
          r = Math.floor(i / 18);
        house(
          b,
          x,
          -130 - r * 34 - (r > 1 ? 10 : 0),
          9.5,
          pick(['#efe9da', '#d9dfe0', '#e3cfae', '#c8d5cb']),
          pick(['#7b4334', '#5d6670', '#8a5a3a']),
        );
      }
      for (let i = 0; i < 90; i++)
        b.box(
          4.2,
          1.6,
          1.9,
          pick(['#d9352b', '#1c5fb8', '#f4f3ee', '#23272e', '#aeb6bf', '#f2c14e', '#2b8a5b']),
          62 + (i % 15) * 5.4,
          -52 - Math.floor(i / 15) * 6.5,
          0,
          Math.PI / 2,
        );
      for (const x of [980, 1040]) {
        b.box(12, 30, 12, '#dcd6c8', x, -210);
        b.box(14, 3, 14, '#a33a2c', x, -210, 30);
      }
    },
    paving(b, len) {
      b.flat(90, 44, '#6a7076', 100, -68);
      b.flat(520, 8, '#6a7076', 380, -147);
      b.flat(520, 8, '#6a7076', 380, -215);
      b.flat(9, 700, '#6a7076', 640, -400);
      for (let i = 0; i < 46; i++) {
        const a = rnd() * TAU,
          d = between(480, 1500);
        b.flat(
          between(120, 260),
          between(90, 190),
          pick(['#c9b75e', '#a9b85a', '#7f9f4e', '#b5a055', '#8fae5e']),
          len / 2 + Math.cos(a) * d,
          Math.sin(a) * d,
          0.2,
        );
      }
    },
  },
  money: {
    ...NORTH,
    sky: ['#2c7cc4', '#f0e6d2'],
    fog: '#e5e3d8',
    ground: '#8ea462',
    haze: [500, 3000],
    end: 'open',
    land: { rise: 5, hills: [30, 90], seed: 8 },
    trees: { many: 0.25, gaps: 0.05 },
    build(b, len, w) {
      w.flat(3000, 150, '#4f93b4', 900, -330, -0.03);
      const glass = ['#7fa9c4', '#5f8db0', '#c9a45c', '#a9c4d2', '#3f6684'];
      for (let i = 0; i < 64; i++) {
        const x = between(150, 1500),
          d = Math.abs(x - 760) / 700,
          h = between(60, 280) * (1.15 - d * 0.8);
        tower(b, x, between(-820, -450), between(26, 46), h, between(26, 44), pick(glass), '#dfe9ee');
      }
      b.box(40, 330, 40, '#c9a45c', 760, -600);
      b.box(28, 40, 28, '#e6cf95', 760, -600, 330);
      b.box(3, 60, 3, '#e6cf95', 760, -600, 370);
      for (let i = 0; i < 7; i++) b.box(7, 2, 2.6, '#14243a', 40 + i * 9, -33); // the waiting cars
    },
  },
  sandbar: {
    ...NORTH,
    sky: ['#1f8fd6', '#d9f1f2'],
    fog: '#d3edef',
    ground: '#35b0bd',
    sea: 4,
    end: 'open',
    shoulder: '#c9c07c',
    trees: null,
    build(b, len) {
      island(
        b,
        len / 2 - 20,
        -90,
        (a) => [(len / 2 + 105) * wobble(a, 0.4), 270 * wobble(a, 1)],
        4,
        '#ecd9a4',
        '#e2cb90',
      );
      island(
        b,
        len / 2 - 30,
        -100,
        (a) => [(len / 2 + 40) * wobble(a, 0.4), 215 * wobble(a, 1)],
        0.1,
        '#b8bd74',
        '#b8bd74',
      );
      for (let i = 0; i < 17; i++)
        tower(
          b,
          160 + i * 74 + between(-10, 10),
          -250 + between(-14, 14),
          between(34, 54),
          between(26, 78),
          22,
          pick(['#fbfaf6', '#f6cdb8', '#f3e3b5', '#bfe0dc']),
          '#5aa9b8',
        );
      for (let i = 0; i < 60; i++) {
        const g = new T.ConeGeometry(3.2, 1.6, 8);
        const x = between(140, 1500),
          z = -300 - between(5, 24);
        b.add(g, pick(['#d9352b', '#f2c14e', '#fff', '#22a6c9', '#e5447a']), x, 3.2, z);
        b.box(0.3, 3, 0.3, '#fff', x, z);
      }
      for (let i = 0; i < 14; i++) {
        const x = between(-200, len),
          z = -between(420, 900),
          g = new T.ConeGeometry(6, 19, 3);
        g.scale(1, 1, 0.15);
        b.add(g, pick(['#fff', '#f28a1e', '#d9352b']), x, 9, z);
        b.box(14, 2, 4, '#fbfaf6', x, z, -4);
      }
    },
  },
  mesa: {
    storm: 'dust',
    ...NORTH,
    sky: ['#2f7fc4', '#f6e3c6'],
    fog: '#efd9bd',
    ground: '#cf9560',
    haze: [500, 4400],
    shoulder: '#c08a58',
    end: 'open',
    land: { rise: 14, hills: [80, 330], sharp: true, seed: 9 },
    rock: '#b8683f',
    tile: 'sand',
    trees: null,
    build(b, len) {
      for (const [x, z, r, h] of [
        [420, -620, 130, 170],
        [760, -760, 90, 210],
        [1150, -640, 150, 130],
        [180, 760, 120, 150],
        [len + 900, -200, 160, 120],
        [1500, 700, 130, 190],
      ])
        butte(b, x, z, r, h);
      // the open pit's trucks and the smelter stack
      b.box(70, 18, 26, '#8f9aa0', 300, -180);
      b.box(9, 74, 9, '#d9cdb8', 350, -186);
      b.box(9.4, 8, 9.4, '#d9352b', 350, -186, 60);
      for (let i = 0; i < 6; i++) {
        b.box(9, 5, 5, '#f2c14e', 190 + i * 17, -120, 1);
        b.box(10, 0.8, 5.4, '#23272e', 190 + i * 17, -120);
      }
      for (let i = 0; i < 14; i++)
        b.box(11, 6, 9, pick(['#e6c39a', '#dcb487', '#f0d6b2']), 110 + (i % 7) * 18, -95 - Math.floor(i / 7) * 16);
    },
  },
  shore: {
    ...NORTH,
    sky: ['#5c93b8', '#e6e8e2'],
    fog: '#d8e0df',
    ground: '#7f9d5f',
    shoulder: '#8aa766',
    end: 'open',
    land: { rise: 12, hills: [60, 210], seed: 10 },
    trees: { many: 0.25, gaps: 0.05 },
    build(b, len, w) {
      w.flat(5200, 1100, '#4a86a0', 1000, -1250, 0);
      const stone = ['#d8cdb8', '#c9bda6', '#e6dfd0', '#b9ada0'];
      for (let i = 0; i < 110; i++)
        house(
          b,
          between(260, 1300),
          between(-640, -260),
          between(11, 17),
          pick(stone),
          pick(['#8a4b32', '#5d6670', '#9a5a3c']),
          rnd() * 0.6,
        );
      b.box(26, 40, 26, '#cfc3ac', 700, -420);
      const s = new T.ConeGeometry(19, 62, 4);
      s.rotateY(Math.PI / 4);
      b.add(s, '#5d6670', 700, 71, -420);
      b.box(70, 26, 24, '#cfc3ac', 744, -420);
      b.box(60, 34, 60, '#a8a093', 1080, -330, 24);
      peak(b, 1080, -330, 120, 40, ['#7f9d5f', '#75925a']);
      for (const [dx, dz] of [
        [-30, -30],
        [30, -30],
        [-30, 30],
        [30, 30],
      ])
        b.box(16, 50, 16, '#b3ab9c', 1080 + dx, -330 + dz, 22);
      for (let i = 0; i < 3; i++)
        parked(b, 190 + i * 62, -78, 52, pick(['#2b8a5b', '#6a2c91', '#1c5fb8']), Math.PI / 2 + 0.2);
    },
  },
};
// Trees stay out of these boxes: [x0, x1, z0, z1]
export function clearOf(boxes) {
  return (x, z) =>
    !boxes.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) && !(x > -45 && x < 115 && z < 0 && z > -92);
}

// Every small field: the hangar behind the plane, an office, the tower, fuel and a windsock
export function airfield(b, look, r) {
  const trim = look.roof,
    dirt = r.soft;
  // the hangar, its big doors half open
  b.arch(17, 34, 2, -60, Math.PI / 2, '#aab3b7', 'metalRoof', 0.78);
  const X = 2,
    Z = -42.9;
  for (let i = 0; i < 12; i++) {
    // the wall around the door, cut to the curve of the roof
    const x0 = -17 + (i * 34) / 12,
      x1 = x0 + 34 / 12,
      top = (x) => Math.sqrt(Math.max(0, 1 - (x / 17) ** 2)) * 17 * 0.78,
      over = Math.abs(x0 + 17 / 12) < 12.2 ? 8.6 : -1;
    for (const [z, d] of [
      [Z, 1],
      [-77, 0],
    ]) {
      const low = d ? over : -1;
      if (Math.max(top(x0), top(x1)) > low)
        b.quad([X + x0, low, z], [X + x1, low, z], [X + x1, Math.max(low, top(x1)), z], [X + x0, Math.max(low, top(x0)), z], '#98a3a8', 'metal', x0 + 17, x1 + 17, { v1: Math.min(1, (13 - low) / 4) });
    }
  }
  for (let i = 0; i < 6; i++) {
    // door leaves, slid open to the sides, with a dark inside behind them
    const open = i === 2 || i === 3;
    if (open) continue;
    b.block(4.05, 8.6, 0.25, trim, X - 10 + i * 4.05 - 0.1, Z - 0.35 - (i % 2) * 0.3, { row: 'metal', roof: trim });
  }
  b.box(9, 8.6, 0.1, '#101418', X, Z - 5);
  b.box(25, 0.9, 0.5, trim, X, Z + 0.1, 8.6);
  for (const k of [-1, 1]) b.box(0.5, 9.4, 0.5, '#e4e2d8', X + k * 12.4, Z + 0.1);
  // the office, with the tower on its shoulder
  b.block(15, 3.4, 8, '#e6e1d3', 38, -47, { row: 'doors', roof: '#5d6266', roofRow: 'metalRoof', start: 1, parapet: 0.35 });
  b.box(15.6, 0.35, 8.6, trim, 38, -47, 3.55);
  b.block(4.2, 8.4, 4.2, '#e6e1d3', 48.6, -48, { row: 'siding', roof: '#5d6266' });
  b.block(5.4, 0.3, 5.4, '#d9d5c8', 48.6, -48, { y: 8.4 });
  tower8(b, 48.6, 8.7, -48, 2.5, 2.9, 2.5, '#26343c');
  tower8(b, 48.6, 11.2, -48, 3.4, 3.2, 0.45, trim, 'metalRoof');
  b.bar([48.6, 11.6, -48], [48.6, 16.5, -48], 0.1, '#d8d8d2', [48.6, 0, -48]);
  b.bar([49.8, 11.6, -47], [49.8, 13.4, -47], 0.07, '#d8d8d2', [48.6, 0, -48]);
  for (const k of [-1, 1]) b.bar([48.6 + 2.6 * k, 9.6, -45.4], [48.6 - 2.6 * k, 9.6, -45.4], 0.07, '#e8e6de', [48.6, 0, -48]);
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
function mast(b, x, z, h) {
  for (let i = 0; i < 6; i++) b.box(2.4 - i * 0.3, h / 6, 2.4 - i * 0.3, i % 2 ? '#fff' : '#d9352b', x, z, (i * h) / 6);
}
function butte(b, x, z, r, h) {
  const bands = ['#b8683f', '#d08a58', '#a95d3a', '#dba06c', '#b8683f'];
  for (let i = 0; i < 5; i++) {
    const k = 1.5 - i * 0.14,
      g = new T.CylinderGeometry(r * (k - 0.1), r * k, h / 5, 9, 1, i < 4);
    b.add(g, bands[i], x, ((i + 0.5) * h) / 5, z, i * 0.2);
  }
}
