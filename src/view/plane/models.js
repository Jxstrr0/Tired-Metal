// The plane parts made in Blender (tools/planes/). One small file holds them all, already the right way round and shaded.
// Until it has loaded, part() gives nothing and the plane is built from the simple shapes made in code.
import * as T from 'three';
import { parts } from '../../load.js';

// What each kind of surface looks like, in the same order as MATS in tools/planes/kit.py.
// `main` is the airline's own colour, and skin and glass have paint of their own.
export const INKS = {
  skin: ['#f3f1ea', 0, 0.3],
  glass: ['#0b1016', 0, 0.05],
  steel: ['#a9afb6', 0.9, 0.34],
  chrome: ['#eef1f4', 1, 0.08],
  paint: ['#eceae4', 0, 0.36],
  rubber: ['#1f1e1d', 0, 0.86],
  dark: ['#15171a', 0, 0.6],
  burnt: ['#6b5c4e', 0.9, 0.42],
  main: ['#d3271e', 0, 0.24],
  blade: ['#2d2d2e', 0.1, 0.42],
  tip: ['#f2c230', 0, 0.4],
  band: ['#f2f2ec', 0, 0.4],
  boot: ['#161616', 0, 0.7],
  cabin: ['#3a4048', 0, 0.85],
  seat: ['#3f4f63', 0, 0.9],
  dial: ['#d8f0e0', 0, 0.3],
  lamp: ['#fffdf0', 0.1, 0.05],
  alloy: ['#cfd3d7', 0.55, 0.42],
  brass: ['#b78a45', 0.9, 0.35],
  red: ['#c8281e', 0, 0.35],
  cloth: ['#c9b48f', 0, 0.95],
  primer: ['#8a9a5b', 0, 0.7],
  ice: ['#7fd0e4', 0, 0.3], // where something very cold runs
};
const NAMES = Object.keys(INKS);
export const INK = Object.fromEntries(NAMES.map((name, i) => [name, i])); // their numbers

// In a painted skin, a point whose first uv number is over this is a small part with its own colour: PART + INK.steel, say.
export const PART = 10;

const shelf = new Map(); // name -> { pos, nor, mat, open, index, about }, and the files already read
export const part = (name) => shelf.get(name);
export const ready = () => shelf.size > 0;

// file: the unpacked bytes. A length, a list of parts in JSON, then packed numbers.
export function readModels(file) {
  const long = new DataView(file).getUint32(0, true),
    list = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, long)));
  for (const name in list) shelf.set(name, unpack(file, 4 + long, list[name]));
}

// Fetches a file of parts. If it can't be had, or takes longer than `patience` ms, the game goes on with the simple shapes.
async function fetchParts(path, patience) {
  const late = new Promise((done) => setTimeout(done, patience));
  await Promise.race([parts(path).then((file) => shelf.has(path) || (readModels(file), shelf.set(path, true))).catch(() => {}), late]);
}
export const loadModels = (patience = 6000) => fetchParts('models/planes.bin.gz', patience);
// Jet engines come later, because nobody can build one in the first years.
export const loadJets = (patience = 6000) => fetchParts('models/jets.bin.gz', patience);
// And everything for the years after oil, which nobody can build before 2019
export const loadLater = (patience = 6000) => fetchParts('models/later.bin.gz', patience);

function unpack(file, start, { at, points, corners, lo, size, about }) {
  let o = start + at;
  const pos = new Float32Array(points * 3),
    nor = new Float32Array(points * 3),
    mat = new Uint8Array(points),
    open = new Float32Array(points),
    index = new Uint16Array(corners);
  // Numbers are saved as steps from the one before, all the low bytes first. use(row, column, number) gets each one back.
  const next = (rows, columns, bytes, use) => {
    const n = rows * columns,
      b = new Uint8Array(file, o, n * bytes);
    for (let c = 0, i = 0; c < columns; c++)
      for (let row = 0, sum = 0; row < rows; row++, i++) {
        sum = bytes === 2 ? (sum + b[i] + b[i + n] * 256) & 65535 : (sum + b[i]) & 255;
        use(row, c, sum);
      }
    o += Math.ceil((n * bytes) / 4) * 4;
  };
  next(points, 3, 2, (i, c, v) => (pos[i * 3 + c] = lo[c] + (v / 16383) * size[c]));
  next(points, 3, 1, (i, c, v) => (nor[i * 3 + c] = (v > 127 ? v - 256 : v) / 127));
  next(points, 2, 1, (i, c, v) => (c ? (open[i] = v / 252) : (mat[i] = v)));
  next(corners, 1, 2, (i, _, v) => (index[i] = v));
  return { pos, nor, mat, open, index, about };
}

// The colour, metalness and roughness of each surface, with this plane's own colours mixed in.
const C = new T.Color();
export function inks(own = {}) {
  return NAMES.map((name) => {
    const [colour, metal, rough] = own[name] || INKS[name];
    C.set(colour);
    return [C.r, C.g, C.b, metal, rough];
  });
}
