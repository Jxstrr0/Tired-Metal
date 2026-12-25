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
// uv, if given, is one [u, v] per point, and capUv is for the flat ends. `flip` turns the skin inside out (for mirrored parts).
export function loft(rings, { closed = true, flip = false, uv, capStart = false, capEnd = false, capUv } = {}) {
  const R = rings.length,
    P = rings[0].length,
    sides = closed ? P : P - 1,
    caps = +capStart + +capEnd,
    points = R * P + caps * (P + 1),
    pos = new Float32Array(points * 3),
    uvs = new Float32Array(points * 2),
    idx = new Uint16Array((R - 1) * sides * 6 + caps * P * 3);
  let n = 0,
    at = 0;
  const point = (p, u, v) => {
    pos[n * 3] = p[0];
    pos[n * 3 + 1] = p[1];
    pos[n * 3 + 2] = p[2];
    uvs[n * 2] = u;
    uvs[n++ * 2 + 1] = v;
  };
  const tri = (a, b, c) => {
    idx[at++] = a;
    idx[at++] = flip ? b : c;
    idx[at++] = flip ? c : b;
  };
  for (let i = 0; i < R; i++)
    for (let j = 0; j < P; j++) uv ? point(rings[i][j], uv[i][j][0], uv[i][j][1]) : point(rings[i][j], i / (R - 1), j / P);
  for (let i = 0; i < R - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * P + j,
        b = i * P + ((j + 1) % P);
      tri(a, b, a + P);
      tri(b, b + P, a + P);
    }
  // a flat end gets its own points, so its edge stays sharp
  const cap = (ring, end) => {
    const o = n;
    point(
      [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / P),
      capUv?.[0] ?? 0.5,
      capUv?.[1] ?? 0.5,
    );
    for (const p of ring) point(p, capUv?.[0] ?? 0, capUv?.[1] ?? 0);
    for (let j = 0; j < P; j++) {
      const a = o + 1 + j,
        b = o + 1 + ((j + 1) % P);
      end ? tri(o, a, b) : tri(o, b, a);
    }
  };
  if (capStart) cap(rings[0], false);
  if (capEnd) cap(rings[R - 1], true);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(normals(pos, idx), 3));
  g.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  g.setIndex(new T.BufferAttribute(idx, 1));
  return g;
}

// Which way each point faces: the average of the triangles round it.
function normals(pos, idx) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3;
    const ux = pos[c] - pos[b],
      uy = pos[c + 1] - pos[b + 1],
      uz = pos[c + 2] - pos[b + 2],
      vx = pos[a] - pos[b],
      vy = pos[a + 1] - pos[b + 1],
      vz = pos[a + 2] - pos[b + 2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    // written out, because this runs for every triangle each time a slider moves
    out[a] += x;
    out[a + 1] += y;
    out[a + 2] += z;
    out[b] += x;
    out[b + 1] += y;
    out[b + 2] += z;
    out[c] += x;
    out[c + 1] += y;
    out[c + 2] += z;
  }
  for (let o = 0; o < out.length; o += 3) {
    const k = 1 / (Math.sqrt(out[o] ** 2 + out[o + 1] ** 2 + out[o + 2] ** 2) || 1);
    out[o] *= k;
    out[o + 1] *= k;
    out[o + 2] *= k;
  }
  return out;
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
    const from = q.index.array;
    for (let i = 0; i < from.length; i++) index[at++] = o + from[i];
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

  // Written out in full because it runs for every point each time a slider moves.
  place({ pos, nor }, i, x, y, z, nx, ny, nz) {
    const m = M4.elements,
      n = N3.elements,
      o = i * 3;
    pos[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
    pos[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    pos[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    const a = n[0] * nx + n[3] * ny + n[6] * nz,
      b = n[1] * nx + n[4] * ny + n[7] * nz,
      c = n[2] * nx + n[5] * ny + n[8] * nz,
      k = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
    nor[o] = a * k;
    nor[o + 1] = b * k;
    nor[o + 2] = c * k;
  }

  ink({ col, mr }, i, ink, open) {
    const dirt = this.tired * clamp(1.15 - open, 0.12, 0.8);
    for (let k = 0; k < 3; k++) col[i * 4 + k] = lerp(ink[k], GRIME[k], dirt);
    col[i * 4 + 3] = open;
    mr[i * 2] = ink[3] * (1 - dirt);
    mr[i * 2 + 1] = lerp(ink[4], 0.85, dirt);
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
    const p = g.attributes.position.array,
      n = g.attributes.normal.array,
      count = p.length / 3,
      index = g.index ? g.index.array : Array.from({ length: count }, (_, i) => i),
      it = this.piece(count, index.length),
      ink = [0, 0, 0, metal, rough];
    C.set(color).toArray(ink);
    for (let i = 0, o = 0; i < count; i++, o += 3) {
      if (paint) C.set(paint(p[o], p[o + 1], p[o + 2]) || color).toArray(ink);
      this.place(it, i, p[o], p[o + 1], p[o + 2], n[o], n[o + 1], n[o + 2]);
      this.ink(it, i, ink, open);
    }
    this.corners(it, index);
    return this;
  }

  // a part from Blender. inks: from inks() in models.js. fit: changes each point before it's put in place
  put(part, { inks, fit, ...where } = {}) {
    set(where);
    const { pos, nor, mat, open } = part,
      n = open.length,
      it = this.piece(n, part.index.length),
      p = [0, 0, 0];
    for (let i = 0, o = 0; i < n; i++, o += 3) {
      p[0] = pos[o];
      p[1] = pos[o + 1];
      p[2] = pos[o + 2];
      fit?.(p);
      this.place(it, i, p[0], p[1], p[2], nor[o], nor[o + 1], nor[o + 2]);
      this.ink(it, i, inks[mat[i]], open[i]);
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
