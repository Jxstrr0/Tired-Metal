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
// Somebody else's airliner, parked, nose toward +x. s: how long it is, metres
export function parked(b, x, z, s, trim, turn = 0) {
  const part = (g, c, y = 0) => b.add(g, c, x, y, z, turn),
    white = '#f1f0ea',
    metal = '#cfd4d8';
  // the body, turned on a lathe: [how far along, how thick], tail to nose
  const outline = [[-0.5, 0.006], [-0.42, 0.024], [-0.28, 0.048], [-0.16, 0.054], [0.32, 0.054], [0.42, 0.045], [0.475, 0.026], [0.5, 0.002]];
  part(new T.LatheGeometry(outline.map(([a, r]) => new T.Vector2(r * s, a * s)), 12).rotateZ(-Math.PI / 2), white, s * 0.105);
  for (const k of [1, -1]) {
    part(new T.BoxGeometry(s * 0.72, s * 0.012, 0.06).translate(0, 0, k * s * 0.054), '#2a343c', s * 0.115); // windows
    part(plate([[0.13, 0.04], [-0.1, 0.44], [-0.15, 0.44], [-0.09, 0.04]], s, k), metal, s * 0.085);
    part(plate([[-0.37, 0.01], [-0.45, 0.16], [-0.49, 0.16], [-0.47, 0.01]], s, k), metal, s * 0.125);
    part(new T.CylinderGeometry(s * 0.026, s * 0.02, s * 0.11, 10).rotateZ(-Math.PI / 2).translate(s * 0.05, 0, k * s * 0.15), trim, s * 0.052);
    part(new T.BoxGeometry(s * 0.03, s * 0.045, s * 0.02).translate(-s * 0.05, 0, k * s * 0.05), '#1c2024', s * 0.022);
  }
  part(new T.BoxGeometry(s * 0.03, s * 0.012, s * 0.066).translate(s * 0.435, 0, 0), '#1c262d', s * 0.127); // the cockpit
  part(new T.BoxGeometry(s * 0.02, s * 0.05, s * 0.012).translate(s * 0.36, 0, 0), '#1c2024', s * 0.025);
  part(plate([[-0.33, 0.03], [-0.45, 0.2], [-0.51, 0.2], [-0.47, 0.03]], s, 1).rotateX(-Math.PI / 2), trim, s * 0.105);
}
// A thin flat shape with these corners [along, across], in shares of s
function plate(corners, s, k) {
  const h = s * 0.005,
    p = corners.map(([a, c]) => [a * s, c * s * k]),
    pos = [],
    tri = (...v) => pos.push(...v.flat());
  const up = p.map(([a, c]) => [a, h, c]),
    low = p.map(([a, c]) => [a, -h, c]);
  for (const [q, f] of [[up, 0], [low, 1]]) for (const [m, n] of [[1, 2], [2, 3]]) tri(q[0], ...((k > 0) !== !!f ? [q[n], q[m]] : [q[m], q[n]]));
  for (let e = 0; e < 4; e++) {
    const a = e,
      c = (e + 1) % 4;
    if (k > 0) tri(up[a], up[c], low[c], up[a], low[c], low[a]);
    else tri(up[c], up[a], low[a], up[c], low[a], low[c]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  return g;
}
export function windsock(b, x, z) {
  b.box(0.25, 7, 0.25, '#f4f4ee', x, z);
  for (let i = 0; i < 4; i++) {
    const g = new T.CylinderGeometry(0.75 - i * 0.13, 0.62 - i * 0.13, 1.3, 8);
    g.rotateZ(Math.PI / 2);
    b.add(g, i % 2 ? '#fff' : '#f0561d', x + 0.8 + i * 1.3, 6.6 - i * 0.12, z);
  }
}
