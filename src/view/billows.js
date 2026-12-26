// The one picture that all smoke, dust, spray and low cloud is made of: four billows, two by two.
// Red and green say which way each spot faces, so the sun can light it. The see-through channel says how thick it is.
import * as T from 'three';

const CELL = 96;

const hash = (x, y, s) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
function noise(x, y, s) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b);
  const top = hash(i, j, s) + (hash(i + 1, j, s) - hash(i, j, s)) * u,
    low = hash(i, j + 1, s) + (hash(i + 1, j + 1, s) - hash(i, j + 1, s)) * u;
  return top + (low - top) * v;
}
// Round heads of cloud: noise folded over, so it makes bumps with creases between them
const heads = (x, y, s) => {
  let sum = 0;
  for (let k = 0, size = 1, much = 0.5; k < 4; k++, size *= 2.1, much *= 0.5) sum += much * (1 - Math.abs(noise(x * size, y * size, s + k) * 2 - 1));
  return sum;
};

let made;
export function billows() {
  if (made) return made;
  const W = CELL * 2,
    px = new Uint8Array(W * W * 4),
    thick = new Float32Array(CELL * CELL);
  for (let cell = 0; cell < 4; cell++) {
    for (let j = 0; j < CELL; j++)
      for (let i = 0; i < CELL; i++) {
        const x = (i / (CELL - 1)) * 2 - 1,
          y = (j / (CELL - 1)) * 2 - 1,
          round = 1 - Math.hypot(x, y),
          bumpy = heads(x * 1.7 + 9, y * 1.7 + 9, cell * 13);
        thick[j * CELL + i] = Math.max(0, round * 1.25 + (bumpy - 0.55) * 1.5 * Math.min(1, round * 2.5 + 0.12)) * Math.min(1, round * 7);
      }
    const at = (i, j) => thick[Math.min(CELL - 1, Math.max(0, j)) * CELL + Math.min(CELL - 1, Math.max(0, i))];
    for (let j = 0; j < CELL; j++)
      for (let i = 0; i < CELL; i++) {
        const o = ((j + (cell >> 1) * CELL) * W + i + (cell & 1) * CELL) * 4,
          tilt = (d) => Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, d * 3)));
        px[o] = tilt(at(i - 1, j) - at(i + 1, j));
        px[o + 1] = tilt(at(i, j - 1) - at(i, j + 1));
        px[o + 2] = 255;
        px[o + 3] = Math.max(0, 255 * Math.min(1, at(i, j)));
      }
  }
  made = new T.DataTexture(px, W, W);
  made.minFilter = T.LinearMipmapLinearFilter;
  made.magFilter = T.LinearFilter;
  made.generateMipmaps = true;
  made.needsUpdate = true;
  return made;
}
