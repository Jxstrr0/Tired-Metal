// Small geometry helpers shared by every part of the plane.
import * as T from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// A smooth curve through points that never overshoots them (monotone cubic).
// curve([0, 1, 2], [5, 6, 9]) gives back a function of x.
export function curve(xs, ys) {
  const n = xs.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i],
      t = (x - xs[i]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      ys[i] * (2 * t3 - 3 * t2 + 1) +
      h * m[i] * (t3 - 2 * t2 + t) +
      ys[i + 1] * (3 * t2 - 2 * t3) +
      h * m[i + 1] * (t3 - t2)
    );
  };
}

// Skin stretched over a row of rings. Each ring is a list of [x, y, z], all the same length.
// uv, if given, is one [u, v] per point. `flip` turns the skin inside out (for mirrored parts).
export function loft(rings, { closed = true, flip = false, uv, capStart = false, capEnd = false } = {}) {
  const R = rings.length,
    P = rings[0].length,
    pos = [],
    uvs = [],
    idx = [];
  rings.forEach((ring, i) =>
    ring.forEach((p, j) => {
      pos.push(p[0], p[1], p[2]);
      if (uv) uvs.push(uv[i][j][0], uv[i][j][1]);
      else uvs.push(i / (R - 1), j / P);
    }),
  );
  const tri = (a, b, c) => (flip ? idx.push(a, b, c) : idx.push(a, c, b));
  for (let i = 0; i < R - 1; i++)
    for (let j = 0; j < (closed ? P : P - 1); j++) {
      const a = i * P + j,
        b = i * P + ((j + 1) % P);
      tri(a, b, a + P);
      tri(b, b + P, a + P);
    }
  const g = new T.BufferGeometry();
  const cap = (i, end) => {
    // a flat end gets its own points, so its edge stays sharp
    const ring = rings[i],
      o = pos.length / 3,
      c = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / P);
    pos.push(...c);
    uvs.push(0.5, 0.5);
    ring.forEach((p) => {
      pos.push(p[0], p[1], p[2]);
      uvs.push(0, 0);
    });
    for (let j = 0; j < P; j++)
      end ? tri(o, o + 1 + j, o + 1 + ((j + 1) % P)) : tri(o, o + 1 + ((j + 1) % P), o + 1 + j);
  };
  if (capStart) cap(0, false);
  if (capEnd) cap(R - 1, true);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Several skins, one draw call. Whatever a piece doesn't say about itself counts as 0.
const SIZES = { position: 3, normal: 3, uv: 2, aHinge: 3, aShade: 1 };
export function join(list) {
  const g = new T.BufferGeometry(),
    count = (n) => list.reduce((s, q) => s + n(q), 0),
    points = count((q) => q.attributes.position.count),
    index = new Uint32Array(count((q) => q.index.count));
  for (const name in SIZES) {
    if (!list.some((q) => q.attributes[name])) continue;
    const size = SIZES[name],
      all = new Float32Array(points * size);
    let o = 0;
    for (const q of list) {
      if (q.attributes[name]) all.set(q.attributes[name].array, o * size);
      o += q.attributes.position.count;
    }
    g.setAttribute(name, new T.BufferAttribute(all, size));
  }
  let at = 0,
    o = 0;
  for (const q of list) {
    for (const i of q.index.array) index[at++] = o + i;
    o += q.attributes.position.count;
  }
  g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}

// A skin made in Blender, put in place: turned into metres and moved. fit: changes each point first.
export function skinOf(part, { at = [0, 0, 0], scale = 1, fit, uv } = {}) {
  const n = part.open.length,
    s = typeof scale === 'number' ? [scale, scale, scale] : scale,
    pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    uvs = new Float32Array(n * 2),
    shade = new Float32Array(n),
    p = [0, 0, 0],
    q = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    let long = 0;
    for (let k = 0; k < 3; k++) {
      p[k] = part.pos[i * 3 + k];
      q[k] = part.nor[i * 3 + k] / s[k];
      long += q[k] * q[k];
    }
    fit?.(p);
    long = Math.sqrt(long);
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = p[k] * s[k] + at[k];
      nor[i * 3 + k] = q[k] / long;
    }
    if (uv) uvs.set(uv(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), i * 2);
    shade[i] = 1 - part.open[i];
  }
  const g = new T.BufferGeometry(),
    index = part.index.slice();
  if (s[0] * s[1] * s[2] < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  g.setAttribute('aShade', new T.BufferAttribute(shade, 1));
  g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}

// A round part along x: profile is a list of [x, radius]. `inner` faces it inward, like the inside of a pipe.
export function turned(profile, sides = 24, { x = 0, y = 0, z = 0, squash = 1, edge, inner = false } = {}) {
  return loft(
    profile.map(([px, pr], i) =>
      Array.from({ length: sides }, (_, j) => {
        const a = (j / sides) * Math.PI * 2;
        return [x + px + (edge ? edge(i, j) : 0), y + Math.cos(a) * pr * squash, z + Math.sin(a) * pr];
      }),
    ),
    { flip: profile[0][0] < profile.at(-1)[0] !== inner },
  );
}

// Many small pieces, one draw call. Each piece keeps its own colour, metalness and roughness, and how open it is to
// the sky. tired: 0 new to 1 worn out. Dirt collects in the corners.
const M4 = new T.Matrix4(),
  N3 = new T.Matrix3(),
  V = new T.Vector3(),
  C = new T.Color(),
  GRIME = [0.07, 0.05, 0.035];
export class Kit {
  constructor(tired = 0) {
    this.tired = tired;
    this.pieces = [];
    this.points = 0;
  }

  // Room for n more points, already turned into place by M4.
  piece(n, corners) {
    const it = {
      pos: new Float32Array(n * 3),
      nor: new Float32Array(n * 3),
      col: new Float32Array(n * 4), // red, green, blue, how open
      mr: new Float32Array(n * 2), // metalness, roughness
      idx: new Uint32Array(corners),
      from: this.points,
    };
    this.pieces.push(it);
    this.points += n;
    N3.getNormalMatrix(M4);
    return it;
  }

  place(it, i, p, n) {
    V.set(p[0], p[1], p[2]).applyMatrix4(M4).toArray(it.pos, i * 3);
    V.set(n[0], n[1], n[2]).applyMatrix3(N3).normalize().toArray(it.nor, i * 3);
  }

  ink(it, i, [r, g, b, metal, rough], open) {
    const dirt = this.tired * clamp(1.15 - open, 0.12, 0.8);
    it.col[i * 4] = lerp(r, GRIME[0], dirt);
    it.col[i * 4 + 1] = lerp(g, GRIME[1], dirt);
    it.col[i * 4 + 2] = lerp(b, GRIME[2], dirt);
    it.col[i * 4 + 3] = open;
    it.mr[i * 2] = metal * (1 - dirt);
    it.mr[i * 2 + 1] = lerp(rough, 0.85, dirt);
  }

  corners(it, index) {
    const flip = M4.determinant() < 0;
    for (let i = 0; i < index.length; i += 3) {
      it.idx[i] = it.from + index[i];
      it.idx[i + 1] = it.from + index[i + (flip ? 2 : 1)];
      it.idx[i + 2] = it.from + index[i + (flip ? 1 : 2)];
    }
  }

  // a shape made in code
  add(g, { color = '#fff', metal = 0, rough = 0.5, open = 1, paint, ...where } = {}) {
    set(where);
    const { position: p, normal: n } = g.attributes,
      index = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i),
      it = this.piece(p.count, index.length),
      ink = [0, 0, 0, metal, rough];
    C.set(color).toArray(ink);
    for (let i = 0; i < p.count; i++) {
      if (paint) C.set(paint(p.getX(i), p.getY(i), p.getZ(i)) || color).toArray(ink);
      this.place(it, i, [p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)]);
      this.ink(it, i, ink, open);
    }
    this.corners(it, index);
    return this;
  }

  // a part from Blender. inks: from inks() in models.js. fit: changes each point before it's put in place
  put(part, { inks, fit, ...where } = {}) {
    set(where);
    const n = part.open.length,
      it = this.piece(n, part.index.length),
      p = [0, 0, 0],
      q = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        p[k] = part.pos[i * 3 + k];
        q[k] = part.nor[i * 3 + k];
      }
      fit?.(p);
      this.place(it, i, p, q);
      this.ink(it, i, inks[part.mat[i]], part.open[i]);
    }
    this.corners(it, part.index);
    return this;
  }

  // a rod between two points
  rod(a, b, radius, opts = {}, sides = 8, r2 = radius) {
    const A = new T.Vector3(...a),
      B = new T.Vector3(...b),
      len = A.distanceTo(B),
      g = new T.CylinderGeometry(r2, radius, len, sides);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    return this.add(g, { ...opts, at: A.lerp(B, 0.5).toArray() });
  }

  get empty() {
    return !this.points;
  }

  geometry() {
    const g = new T.BufferGeometry(),
      pour = (key, size) => {
        const all = new Float32Array(this.points * size);
        for (const it of this.pieces) all.set(it[key], it.from * size);
        return new T.BufferAttribute(all, size);
      };
    g.setAttribute('position', pour('pos', 3));
    g.setAttribute('normal', pour('nor', 3));
    g.setAttribute('color', pour('col', 4));
    g.setAttribute('uv', pour('mr', 2));
    const corners = this.pieces.reduce((s, it) => s + it.idx.length, 0),
      idx = this.points < 65536 ? new Uint16Array(corners) : new Uint32Array(corners);
    let o = 0;
    for (const it of this.pieces) {
      idx.set(it.idx, o);
      o += it.idx.length;
    }
    g.setIndex(new T.BufferAttribute(idx, 1));
    return g;
  }
}
function set({ at = [0, 0, 0], rot = [0, 0, 0], scale = 1 }) {
  const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
  M4.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(...s));
}
