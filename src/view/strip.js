// The airfields: where you look over a plane, test it and watch it meet the weather.
// One scene is kept and dressed again for each place.
import * as T from 'three';
import {
  TAU,
  reseed,
  rnd,
  between,
  pick,
  Baker,
  layer,
  peak,
  island,
  wobble,
  tower,
  city,
  house,
  boat,
  parked,
  windsock,
} from './kit.js';

const paint = new T.Color();

// ---- shapes ----
const TREES = {
  spruce() {
    const g = new T.ConeGeometry(0.27, 1, 6);
    g.translate(0, 0.5, 0);
    return tint(g, () => [1, 1, 1]);
  },
  round() {
    const a = new T.IcosahedronGeometry(0.34, 0);
    a.scale(1, 1.1, 1);
    a.translate(0, 0.64, 0);
    const b = new T.CylinderGeometry(0.04, 0.05, 0.4, 4, 1, true);
    b.translate(0, 0.2, 0);
    return join([tint(a, () => [1, 1, 1]), tint(b, () => [1.5, 0.75, 0.6])]);
  },
  palm() {
    const parts = [
      tint(new T.CylinderGeometry(0.025, 0.045, 0.9, 5, 1, true).translate(0, 0.45, 0), () => [2.2, 1.1, 0.9]),
    ];
    for (let i = 0; i < 6; i++) {
      const leaf = new T.ConeGeometry(0.075, 0.5, 3);
      leaf.scale(1, 1, 0.25);
      leaf.rotateX(Math.PI / 2 + 0.45);
      leaf.translate(0, 0.84, 0.22);
      leaf.rotateY((i / 6) * TAU);
      parts.push(tint(leaf, () => [1, 1, 1]));
    }
    return join(parts);
  },
  cactus() {
    const box = (w, h, x, y) => tint(new T.BoxGeometry(w, h, w).translate(x, y, 0), () => [1, 1, 1]);
    return join([
      box(0.13, 1, 0, 0.5),
      box(0.3, 0.09, 0.16, 0.45),
      box(0.09, 0.34, 0.28, 0.6),
      box(0.26, 0.09, -0.15, 0.6),
      box(0.09, 0.26, -0.25, 0.72),
    ]);
  },
};
function tint(geo, f) {
  const g = geo.index ? geo.toNonIndexed() : geo,
    n = g.attributes.position.count,
    c = [];
  for (let i = 0; i < n; i++) c.push(...f(i));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
function join(list) {
  const out = new T.BufferGeometry();
  for (const k of ['position', 'color'])
    out.setAttribute(
      k,
      new T.Float32BufferAttribute(
        list.flatMap((g) => [...g.attributes[k].array]),
        3,
      ),
    );
  out.computeVertexNormals();
  return out;
}
// ---- the places ----
// end: what's waiting past the strip: 'trees', 'rock', 'sea', 'ice' or 'open'. play/endings.js uses it when a take-off goes wrong.
// sea: how far below the strip the water is, for places standing in it.   edge: how far past the strip the land stops.
// build(b, len, w) adds what makes the place itself. b is baked, w is for shiny water.
const NORTH = {
  haze: [350, 2300],
  sky: ['#2f86cf', '#d6ecf5'],
  fog: '#cfe6ef',
  ground: '#7f9a52',
  shoulder: '#93ad5c',
  hills: { colours: ['#5f8a72', '#6f98a0'], h: [90, 260] },
  trees: { kind: 'spruce', n: 1500, hue: [0.36, 0.41], light: [0.2, 0.29] },
  ponds: '#4c9cc4',
  roof: '#d9352b',
};
const LOOKS = {
  gravel: {
    ...NORTH,
    end: 'trees',
    build(b) {
      // the mine: a headframe with its wheel, sheds and heaps of rock
      b.box(12, 34, 12, '#8d4a35', 330, -190);
      b.box(50, 14, 22, '#a9623f', 360, -200);
      b.box(17, 3, 17, '#6f3827', 330, -190, 34);
      for (const k of [-1, 1]) b.box(2, 40, 2, '#6f3827', 330 + k * 12, -178, 0);
      const wheel = new T.TorusGeometry(5, 0.8, 5, 14);
      b.add(wheel, '#33424f', 330, 43, -190);
      for (let i = 0; i < 6; i++)
        peak(b, 420 + i * 34, -250 - (i % 3) * 40, between(26, 44), between(16, 34), ['#a5917a', '#94826c']);
      for (let i = 0; i < 9; i++)
        house(
          b,
          200 + (i % 5) * 17,
          -120 - Math.floor(i / 5) * 20,
          8,
          pick(['#e9e4d6', '#c9d6dc', '#d7b98e']),
          '#7b4334',
        );
    },
  },
  river: {
    ...NORTH,
    ground: '#8aa654',
    end: 'trees',
    trees: { ...NORTH.trees, n: 1200 },
    build(b, len, w) {
      city(b, 46, 250, 980, -600, -330, 14, 74, ['#d8d3c7', '#b7c4cd', '#c98f6b', '#e8e6df']);
      w.flat(2600, 90, '#4c9cc4', 700, -270, 0.06);
      for (const x of [420, 760]) {
        b.box(12, 3, 120, '#c8c3b6', x, -272 + (x - 700) * -0.06, 6);
        for (const k of [-30, 30]) b.box(8, 8, 6, '#a9a497', x, -272 + k);
      }
    },
  },
  point: {
    ...NORTH,
    ground: '#a9b48e',
    shoulder: '#a6ad82',
    end: 'trees',
    hills: { colours: ['#a8b7b4', '#93a9ae'], h: [60, 190], snow: 110 },
    trees: { kind: 'spruce', n: 640, hue: [0.33, 0.4], light: [0.27, 0.37], small: 0.55 },
    build(b, len, w) {
      w.flat(3400, 900, '#5b9dbb', 700, -900, 0);
      for (let i = 0; i < 26; i++)
        b.box(between(14, 60), 3, between(12, 40), '#f2f7f9', between(-500, 1900), between(-1200, -480), 0, rnd());
      for (let i = 0; i < 16; i++)
        house(
          b,
          170 + (i % 8) * 24,
          -120 - Math.floor(i / 8) * 34,
          10,
          ['#d9352b', '#f2c14e', '#3a78a8', '#4f8d6a'][i % 4],
          '#eef2f2',
        );
      mast(b, 120, -150, 62);
    },
  },
  ice: {
    ...NORTH,
    sky: ['#5d9fd0', '#f1f3ee'],
    fog: '#e6eef0',
    ground: '#e6eff3',
    shoulder: '#f7fbfc',
    strip: '#9cc9dd',
    end: 'ice',
    ponds: null,
    hills: { colours: ['#dfe9ee', '#c6d7e0'], h: [50, 170], snow: 60 },
    trees: { kind: 'spruce', n: 260, hue: [0.38, 0.42], light: [0.24, 0.32], small: 0.6, far: true },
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
    ponds: '#4aa3b5',
    hills: { colours: ['#7c8b93', '#6a7a86', '#8d979b'], h: [560, 1080], snow: 420, r: [420, 700], n: 24 },
    trees: { kind: 'spruce', n: 1100, hue: [0.38, 0.42], light: [0.17, 0.25], clear: true },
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
    hills: { colours: ['#7ba07b', '#86a892'], h: [40, 120] },
    trees: { kind: 'round', n: 700, hue: [0.26, 0.34], light: [0.24, 0.34] },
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
    ponds: null,
    shoulder: '#8fae5e',
    hills: null,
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
    ponds: null,
    hills: { colours: ['#8aa0a4', '#98aaa8'], h: [30, 90] },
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
    hills: { colours: ['#86a876', '#94b088'], h: [40, 110] },
    trees: { kind: 'round', n: 900, hue: [0.25, 0.33], light: [0.25, 0.36] },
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
    paving(b) {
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
          len0 / 2 + Math.cos(a) * d,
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
    hills: { colours: ['#93a99a', '#a3b3a2'], h: [30, 90] },
    trees: { kind: 'round', n: 520, hue: [0.24, 0.31], light: [0.26, 0.36] },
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
    ponds: null,
    hills: null,
    trees: { kind: 'palm', n: 330, hue: [0.27, 0.34], light: [0.26, 0.36], beach: true },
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
    ...NORTH,
    sky: ['#2f7fc4', '#f6e3c6'],
    fog: '#efd9bd',
    ground: '#cf9560',
    haze: [500, 4400],
    shoulder: '#c08a58',
    end: 'open',
    ponds: null,
    hills: { colours: ['#b8683f', '#c97a4a', '#a95d3a'], h: [120, 330], flat: true },
    trees: { kind: 'cactus', n: 420, hue: [0.27, 0.33], light: [0.24, 0.33], small: 0.5 },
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
    hills: { colours: ['#7f9a78', '#8fa58c', '#738f74'], h: [70, 210] },
    trees: { kind: 'round', n: 800, hue: [0.27, 0.35], light: [0.2, 0.3] },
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
let len0 = 0; // the strip's length, for paving() that wants the middle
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

// ---- the scene ----
function sky() {
  const m = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() } },
    vertexShader:
      'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying vec3 p;uniform vec3 a,b;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.,.55,p.y)),1.);\n#include <colorspace_fragment>\n}',
  });
  const s = new T.Mesh(new T.SphereGeometry(4500, 20, 12), m);
  s.frustumCulled = false;
  return s;
}
export function makeStrip() {
  const scene = new T.Scene(),
    dome = sky(),
    dyn = new T.Group(),
    o = new T.Object3D();
  scene.add(dome, dyn);
  scene.fog = new T.Fog('#fff', 350, 2300);
  const hemi = new T.HemisphereLight('#dcefff', '#6d7a55', 1.7),
    sun = new T.DirectionalLight('#fff0d2', 2.9);
  sun.position.set(-40, 70, 45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 400 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  const ground = new T.Mesh(new T.CircleGeometry(4400, 48), new T.MeshLambertMaterial());
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const clouds = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ color: '#fff', flatShading: true, emissive: '#9fb6c6', emissiveIntensity: 0.35 }),
    90,
  );
  for (let i = 0; i < 18; i++) {
    const x = (rnd() - 0.4) * 3200,
      z = (rnd() - 0.5) * 2800,
      y = 260 + rnd() * 200;
    for (let j = 0; j < 5; j++) {
      o.position.set(x + (j - 2) * 34, y + rnd() * 10, z + rnd() * 30);
      o.scale.set(34 + rnd() * 26, 13 + rnd() * 12, 26 + rnd() * 16);
      o.updateMatrix();
      clouds.setMatrixAt(i * 5 + j, o.matrix);
    }
  }
  scene.add(clouds);
  let look = LOOKS.gravel,
    bad = false;

  function strip(r) {
    const len = r.strip,
      under = new Baker(),
      top = new Baker(),
      marks = new Baker(),
      soft = r.surface === 'gravel' || r.soft,
      icy = r.surface === 'ice';
    under.flat(len + 90, 64, look.shoulder, len / 2 - 25, 0);
    look.paving?.(under, len);
    top.flat(len + 60, 30, look.strip || (soft ? '#c0a27c' : '#4b5058'), len / 2 - 30, 0);
    if (soft)
      for (let i = 0; i < 90; i++)
        marks.flat(
          between(2, 9),
          between(1, 3),
          rnd() < 0.5 ? '#ad8f69' : '#d0b590',
          rnd() * len - 20,
          (rnd() - 0.5) * 26,
        );
    else if (icy)
      for (let i = 0; i < 70; i++)
        marks.flat(
          between(4, 26),
          between(0.3, 1.6),
          pick(['#c4e2ee', '#84b9d2', '#eef8fb']),
          rnd() * len - 20,
          (rnd() - 0.5) * 26,
          between(-0.5, 0.5),
        );
    else for (let x = 0; x < len; x += 40) marks.flat(18, 0.9, '#f4f4ee', x, 0);
    marks.flat(5, 30, '#d9352b', len - 3, 0);
    marks.flat(5, 30, '#fff', len - 9, 0);
    dyn.add(under.mesh(layer(1)), top.mesh(layer(2)), marks.mesh(layer(3)));
  }
  function trees(r) {
    const k = look.trees;
    if (!k) return;
    const len = r.strip,
      m = new T.InstancedMesh(TREES[k.kind](), new T.MeshLambertMaterial({ vertexColors: true }), k.n),
      wall = look.end === 'trees' ? 170 : 0;
    let n = 0;
    for (let i = 0; i < k.n; i++) {
      let x, z;
      if (k.beach) {
        x = rnd() * (len + 40) - 40;
        z = rnd() < 0.3 ? between(52, 120) : -between(64, 300);
        if (z > 0 && x < 170) continue;
      } else if (i < wall) {
        x = len + 75 + rnd() * 130;
        z = (rnd() - 0.5) * 230;
        if (z > 7 && z < 45 && x < len + 150) z += 45;
      } // past the end, with a gap for the camera
      else if (i < k.n * 0.47 && !k.far) {
        x = rnd() * (len + 700) - 350;
        z = (rnd() < 0.5 ? -1 : 1) * (52 + rnd() ** 1.6 * 300);
        if (z > 0 && x < 170 && x > -150) z += 45;
      } // along both sides
      else {
        const a = rnd() * TAU,
          d = 420 + rnd() * 1500;
        x = len / 2 + Math.cos(a) * d;
        z = Math.sin(a) * d;
        if (Math.abs(z) < 60) z += 130;
      }
      if (z < -28 && z > -260 && x > 40 && x < 560 && look.build) continue; // leave the buildings clear
      if (Math.abs(z) < 48 && x > -40 && x < len + 60) continue;
      const h = between(9, 20) * (k.small || 1);
      o.position.set(x, 0, z);
      o.rotation.set(0, rnd() * TAU, 0);
      o.scale.setScalar(h);
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      m.setColorAt(n++, paint.setHSL(between(...k.hue), 0.34, between(...k.light)));
    }
    m.count = n;
    dyn.add(m);
    o.rotation.set(0, 0, 0);
  }
  function hills(b, len) {
    // a ring of them, far enough out that a test flight stays inside
    const h = look.hills;
    if (!h) return;
    const n = h.n || 26,
      d = 1900 + len * 0.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        x = len / 2 + Math.cos(a) * d,
        z = Math.sin(a) * d,
        tall = between(...h.h);
      if (h.flat && i % 3 === 0) butte(b, x, z, between(180, 300), tall);
      else peak(b, x, z, between(...(h.r || [420, 740])), tall, h.colours, h.snow);
    }
  }
  function airport(b) {
    // hangar behind the plane, office and tower
    if (look.hangar === false) return;
    const r = look.roof;
    const g = new T.CylinderGeometry(19, 19, 38, 20, 1, true, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.rotateY(Math.PI / 2);
    g.scale(1, 1, 1);
    b.add(g, '#c9d2d6', 4, 0, -58);
    const front = new T.CircleGeometry(19, 20, 0, Math.PI);
    b.add(front, '#b7c2c8', 4, 0, -38.9);
    b.box(24, 13, 1, '#33424f', 4, -38.6);
    for (let i = 1; i < 4; i++) b.box(0.4, 13, 1.2, '#4d5f6e', 4 - 12 + i * 6, -38.6);
    b.box(26, 2, 1.4, r, 4, -38.4, 13);
    b.box(9, 5, 7, '#f1efe6', 44, -40);
    b.box(9.2, 1.6, 7.2, '#4a6076', 44, -40, 2);
    b.box(9.6, 1.2, 7.6, '#1c5fb8', 44, -40, 5);
    b.box(4, 11, 4, '#f1efe6', 60, -42);
    b.box(6, 3, 6, '#294b66', 60, -42, 11);
    b.box(6.6, 0.6, 6.6, '#f1efe6', 60, -42, 14);
    windsock(b, 78, -30);
  }
  function light() {
    const c = bad ? ['#39434f', '#8b98a3', '#83909b'] : [...look.sky, look.fog];
    dome.material.uniforms.a.value.set(c[0]);
    dome.material.uniforms.b.value.set(c[1]);
    scene.fog.color.set(c[2]);
    [scene.fog.near, scene.fog.far] = bad ? [120, 1200] : look.haze;
    sun.intensity = bad ? 1 : 2.9;
    hemi.intensity = bad ? 1.3 : 1.7;
    clouds.material.color.set(bad ? '#6d7883' : '#fff');
    clouds.material.emissiveIntensity = bad ? 0.05 : 0.35;
  }
  return {
    scene,
    sun,
    len: 800,
    end: 'trees',
    // Dress the scene for a route
    set(r) {
      dyn.traverse((m) => {
        m.geometry?.dispose();
        m.material?.dispose();
        if (m.isInstancedMesh) m.dispose();
      });
      dyn.clear();
      look = LOOKS[r.id] || LOOKS.gravel;
      reseed(11 + ([...r.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973));
      len0 = this.len = r.strip;
      this.end = look.end;
      this.sea = look.sea || 0;
      this.edge = look.edge;
      ground.material.color.set(look.ground);
      ground.position.set(r.strip / 2, -(look.sea || 0), 0);
      dome.position.x = r.strip / 2;
      clouds.position.x = r.strip / 2 - 400;
      const b = new Baker(),
        w = new Baker();
      strip(r);
      hills(b, r.strip);
      airport(b);
      look.build?.(b, r.strip, w);
      for (let x = 100; x <= r.strip; x += 100) for (const k of [-1, 1]) b.box(0.8, 2.2, 0.8, '#f28a1e', x, k * 17); // a post every 100 m
      if (look.ponds)
        for (let i = 0; i < 12; i++) {
          const g = new T.CircleGeometry(between(60, 230), 14);
          g.rotateX(-Math.PI / 2);
          g.scale(1, 1, 0.5);
          const a = rnd() * TAU,
            d = between(800, 1700);
          w.add(g, look.ponds, r.strip / 2 + Math.cos(a) * d, 0, Math.sin(a) * d);
        }
      dyn.add(b.mesh({ side: T.DoubleSide }));
      if (w.pos.length) dyn.add(w.mesh(layer(1)));
      trees(r);
      light();
    },
    weather(storm) {
      bad = storm;
      light();
    },
  };
}
