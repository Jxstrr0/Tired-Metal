// The strip itself, its lines and its markers. Lines stay easy to read: the end of the runway is what the player watches.
import * as T from 'three';
import { bumps } from './land.js';

// A long flat sheet along the strip, coloured by colour(x, z) and worn away at the edges.
// across: a list of [z, how solid]. In front of the ground by `level`, since they're all at height 0.
export function sheet(x0, x1, across, colour, material, map, step = 20) {
  const nx = Math.max(1, Math.round((x1 - x0) / step)),
    pos = [],
    col = [],
    uv = [],
    index = [],
    c = new T.Color(),
    us = [];
  const vs = across.map(([z]) => map.at(0, z)[1]);
  for (let i = 0; i <= nx; i++) us.push(map.at(x0 + ((x1 - x0) * i) / nx, 0)[0]);
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j < across.length; j++) {
      const x = x0 + ((x1 - x0) * i) / nx,
        [z, solid] = across[j];
      pos.push(x, 0, z);
      c.set(colour(x, z));
      col.push(c.r, c.g, c.b, i === 0 || i === nx ? Math.min(solid, 0.4) : solid);
      uv.push(us[i], vs[j]);
      if (i && j) {
        const k = pos.length / 3 - 1,
          p = k - across.length;
        index.push(p - 1, p, k, p - 1, k, k - 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const m = new T.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}
const mix = new T.Color(),
  other = new T.Color();
export const blend = (a, b, k) => mix.set(a).lerp(other.set(b), Math.min(1, Math.max(0, k)));

// Gravel: pale where wheels have packed it, darker and loose along the middle and the sides
export const gravelColour = (main, dark, pale) => (x, z) => {
  const track = Math.exp(-(((Math.abs(z) - 3.2) / 1.5) ** 2)),
    k = 0.5 + 0.5 * bumps(x / 34, z / 5 + 3) + 0.3 * bumps(x / 9, z / 3);
  return blend(blend(main, dark, 0.55 * k + 0.25 * (Math.abs(z) / 15) ** 2).clone(), pale, track * 0.55);
};
// Asphalt: patches, and black rubber where planes touch down
export const asphaltColour = (main, len) => (x, z) => {
  const k = 0.5 + 0.5 * bumps(x / 60, z / 9) + 0.25 * bumps(x / 13, z / 4),
    rubber = Math.exp(-(((Math.abs(z) - 2.6) / 1.9) ** 2)) * (Math.exp(-(((x - 190) / 130) ** 2)) + Math.exp(-(((x - len + 190) / 130) ** 2)));
  return blend(blend(main, '#92938f', 0.5 * k).clone(), '#26282a', rubber * 0.62);
};

// Paint on the ground: rectangles [along, across, colour, x, z, turn], all in one mesh
export function paintMesh(marks, material, map) {
  const pos = [],
    col = [],
    uv = [],
    c = new T.Color();
  for (const [w, d, colour, x, z, turn = 0] of marks) {
    const s = Math.sin(turn),
      k = Math.cos(turn);
    c.set(colour);
    const at = map.at(x, z);
    for (const [a, b] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const X = (a * w) / 2,
        Z = (b * d) / 2;
      pos.push(x + X * k + Z * s, 0, z - X * s + Z * k);
      col.push(c.r, c.g, c.b, 1.05);
      uv.push(at[0], at[1]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const m = new T.Mesh(g, material);
  m.receiveShadow = true;
  return m;
}
