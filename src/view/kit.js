// Building blocks for still scenery. Everything that never moves is baked into a few big meshes,
// because a phone draws one mesh of 5,000 triangles far faster than 200 small ones.
import * as T from 'three';

export const TAU = Math.PI * 2;
let seed = 5;
export const reseed = (n) => {
  seed = n;
};
export const luck = () => seed; // reseed(luck()) carries on from here later
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const between = (a, b) => a + rnd() * (b - a);
export const pick = (list) => list[Math.floor(rnd() * list.length)];
const paint = new T.Color();

// ---- baking ----
// Collects shapes, each in its own colour, and turns them into one mesh.
export class Baker {
  constructor() {
    this.pos = [];
    this.col = [];
  }
  // colour is one colour, or a function of a triangle's middle (x, y, z) in the world
  add(geo, colour, x = 0, y = 0, z = 0, turn = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      p = g.attributes.position,
      c = Math.cos(turn),
      s = Math.sin(turn),
      at = this.pos.length;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i),
        Z = p.getZ(i);
      this.pos.push(X * c + Z * s + x, p.getY(i) + y, Z * c - X * s + z);
    }
    const a = this.pos,
      mid = (i, k) => (a[i + k] + a[i + k + 3] + a[i + k + 6]) / 3;
    if (typeof colour !== 'function') paint.set(colour);
    for (let i = at; i < a.length; i += 9) {
      if (typeof colour === 'function') paint.set(colour(mid(i, 0), mid(i, 1), mid(i, 2)));
      for (let k = 0; k < 3; k++) this.col.push(paint.r, paint.g, paint.b);
    }
    g.dispose();
    geo.dispose();
    return this;
  }
  box(w, h, d, colour, x, z, y = 0, turn = 0) {
    return this.add(new T.BoxGeometry(w, h, d), colour, x, y + h / 2, z, turn);
  }
  // a flat patch on the ground
  flat(w, d, colour, x, z, turn = 0) {
    const g = new T.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    return this.add(g, colour, x, 0, z, turn);
  }
  mesh(options) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, ...options }));
    m.receiveShadow = true;
    return m;
  }
}
// Flat layers share a height, so each is nudged toward the eye instead of raised.
export const layer = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 });

// ---- shapes ----
// A mountain: a rough cone, snow above a line
export function peak(b, x, z, r, h, rock, snowAt = 1e9, snow = '#f3f7f9') {
  const g = new T.ConeGeometry(r, h, 9, 5, true),
    p = g.attributes.position,
    ring = {};
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i).toFixed(1) + p.getY(i).toFixed(1) + p.getZ(i).toFixed(1),
      j = (ring[k] ??= between(0.8, 1.2));
    p.setX(i, p.getX(i) * j);
    p.setZ(i, p.getZ(i) * (2 - j));
  }
  b.add(
    g,
    (X, Y, Z) => (Y > snowAt * (1 + 0.22 * Math.sin(X * 0.031 + Z * 0.023)) ? snow : pick(rock)),
    x,
    h / 2 - 4,
    z,
  );
}
export function boat(b, x, z, s, hull, y = 0, turn = 0) {
  b.box(s, s * 0.16, s * 0.3, hull, x, z, y, turn);
  b.box(s * 0.35, s * 0.16, s * 0.22, '#f4f2ea', x, z, y + s * 0.16, turn);
  b.box(s * 0.04, s * 0.5, s * 0.04, '#5b4a3b', x, z, y + s * 0.16, turn);
}
export function windsock(b, x, z) {
  b.box(0.25, 7, 0.25, '#f4f4ee', x, z);
  for (let i = 0; i < 4; i++) {
    const g = new T.CylinderGeometry(0.75 - i * 0.13, 0.62 - i * 0.13, 1.3, 8);
    g.rotateZ(Math.PI / 2);
    b.add(g, i % 2 ? '#fff' : '#f0561d', x + 0.8 + i * 1.3, 6.6 - i * 0.12, z);
  }
}
