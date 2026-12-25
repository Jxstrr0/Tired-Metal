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

// Many small pieces, one draw call. Each piece keeps its own colour, metalness and roughness.
const M4 = new T.Matrix4(),
  N3 = new T.Matrix3(),
  V = new T.Vector3(),
  C = new T.Color();
export class Kit {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.mr = [];
    this.idx = [];
  }

  add(g, { color = '#fff', metal = 0, rough = 0.5, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], paint } = {}) {
    if (typeof scale === 'number') scale = [scale, scale, scale];
    M4.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(...scale));
    N3.getNormalMatrix(M4);
    const o = this.pos.length / 3,
      p = g.attributes.position,
      n = g.attributes.normal;
    C.set(color);
    for (let i = 0; i < p.count; i++) {
      if (paint) C.set(paint(p.getX(i), p.getY(i), p.getZ(i)) || color);
      V.fromBufferAttribute(p, i).applyMatrix4(M4);
      this.pos.push(V.x, V.y, V.z);
      V.fromBufferAttribute(n, i).applyMatrix3(N3).normalize();
      this.nor.push(V.x, V.y, V.z);
      this.col.push(C.r, C.g, C.b);
      this.mr.push(metal, rough);
    }
    const flip = M4.determinant() < 0,
      ix = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i);
    for (let i = 0; i < ix.length; i += 3)
      this.idx.push(o + ix[i], o + ix[i + (flip ? 2 : 1)], o + ix[i + (flip ? 1 : 2)]);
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
    return !this.pos.length;
  }

  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.mr, 2)); // metalness, roughness
    g.setIndex(this.idx);
    return g;
  }
}
