// Small parts from Blender that go straight into a painted skin, so they bend with it and cost no extra drawing.
import * as T from 'three';
import { PART, part } from './models.js';

// The same darkness all over a piece, from 0 for open sky to 1 for a deep hole.
export function shaded(g, dark) {
  g.setAttribute('aShade', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(dark), 1));
  return g;
}

// Puts many small parts in one shape. Each place: { name, at, scale: [x, y, z], up, v, hinge }.
//   up: 'y' as it was made, or 'z' or '-z' to turn its top that way. v: the second uv number. hinge: the flap it moves with.
export function hang(places) {
  let points = 0,
    corners = 0;
  for (const q of places) {
    q.part = part(q.name);
    points += q.part.open.length;
    corners += q.part.index.length;
  }
  const pos = new Float32Array(points * 3),
    nor = new Float32Array(points * 3),
    uv = new Float32Array(points * 2),
    shade = new Float32Array(points),
    hinges = new Float32Array(points * 3),
    index = new Uint32Array(corners);
  let n = 0,
    c = 0;
  for (const { part: p, at, scale, up = 'y', v = 0, hinge = [0, 0, 0] } of places) {
    const [sx, sy, sz] = scale,
      flip = sx * sy * sz < 0,
      // where the part's own y and z end up
      turn = up === 'z' ? 1 : up === '-z' ? -1 : 0;
    for (let i = 0; i < p.index.length; i += 3) {
      index[c++] = n + p.index[i];
      index[c++] = n + p.index[i + (flip ? 2 : 1)];
      index[c++] = n + p.index[i + (flip ? 1 : 2)];
    }
    for (let i = 0, o = 0; i < p.open.length; i++, o += 3, n++) {
      const x = p.pos[o] * sx,
        y = p.pos[o + 1] * sy,
        z = p.pos[o + 2] * sz,
        a = p.nor[o] / sx,
        b = p.nor[o + 1] / sy,
        d = p.nor[o + 2] / sz,
        k = 1 / Math.sqrt(a * a + b * b + d * d),
        to = n * 3;
      pos[to] = at[0] + x;
      pos[to + 1] = at[1] + (turn ? -z * turn : y);
      pos[to + 2] = at[2] + (turn ? y * turn : z);
      nor[to] = a * k;
      nor[to + 1] = (turn ? -d * turn : b) * k;
      nor[to + 2] = (turn ? b * turn : d) * k;
      uv[n * 2] = PART + p.mat[i];
      uv[n * 2 + 1] = v;
      shade[n] = 1 - p.open[i];
      hinges[to] = hinge[0];
      hinges[to + 1] = hinge[1];
      hinges[to + 2] = hinge[2];
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('aShade', new T.BufferAttribute(shade, 1));
  g.setAttribute('aHinge', new T.BufferAttribute(hinges, 3));
  g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}

// The colours of small parts, as the paint wants them: red, green, blue, and roughness, which is below 0 for metal.
export const inksFor = ({ ink }) => ink.map(([r, g, b, metal, rough]) => new T.Vector4(r, g, b, metal > 0.5 ? -rough : rough));
