// The wings: one smooth skin each, with real flaps, tips and tracks.
import * as T from 'three';
import { clamp, lerp, loft } from './geo.js';

const yt = x => 5 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4);
const camber = (x, k) => k * 4 * x * (1 - x) * (1 - .3 * x);
const CH = n => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos(i / n * Math.PI)) / 2);
const FLAP = .71;                                       // where the flap starts, front to back

// Where on the wing (s: root 0 to tip 1, c: front 0 to back 1, over: +1 top skin, -1 bottom).
export function wingPoint(m, s, c, over, side = 1) {
  const ch = m.chord(s), k = m.wing === 'straight' ? .022 : .014;
  return [m.lead(s) - c * ch, m.rise(s) + (camber(c, k) + over * yt(c) * m.thick(s)) * ch, side * s * m.b];
}

export function wingSkin(m, side, low) {
  const cs = CH(low ? 6 : 15), secs = [], n = low ? 7 : 26, { b, tip } = m, k = m.wing === 'straight' ? .022 : .014;
  for (let i = 0; i <= n; i++) { const s = (i / n) ** .92; secs.push({ s, x: m.lead(s), y: m.rise(s), z: s * b, c: m.chord(s), t: m.thick(s), a: 0 }); }
  const last = secs.at(-1);
  if (tip === 'winglet') {                              // the wing curves up and keeps going
    const R = b * .035 + last.c * .25, top = 1.32, h = b * .085 + last.c * .4, N = low ? 3 : 8;
    let { x, y, z } = last;
    for (let i = 1; i <= N; i++) { const a = top * i / N, am = top * (i - .5) / N, st = R * top / N; y += Math.sin(am) * st; z += Math.cos(am) * st; x -= st * (m.wing === 'straight' ? .35 : .75); secs.push({ s: 1, x, y, z, c: lerp(last.c, last.c * .72, i / N), t: last.t * .8, a }); }
    for (let i = 1; i <= (low ? 2 : 6); i++) { const u = i / (low ? 2 : 6); secs.push({ s: 1, x: x - u * h * .8, y: y + Math.sin(top) * h * u, z: z + Math.cos(top) * h * u, c: last.c * lerp(.72, .30, u), t: last.t * .8 * (i === 6 ? .5 : 1), a: top }); }
  } else if (tip === 'raked') {                         // the tip sweeps back to a point
    for (let i = 1; i <= (low ? 2 : 8); i++) { const u = i / (low ? 2 : 8), h = b * .07; secs.push({ s: 1, x: last.x - h * (u * .7 + u * u * .9), y: last.y + h * u * .1, z: last.z + h * u, c: last.c * (1 - .86 * u ** 1.25), t: last.t * .9, a: .1 * u }); }
  } else for (const [u, q] of [[.35, .94], [.7, .78], [.92, .5], [1, .18]]) secs.push({ ...last, z: last.z + u * last.c * .10, t: last.t * q, x: last.x - (1 - q) * last.c * .06, c: last.c * (1 - (1 - q) * .10) });
  const rings = [], uv = [];
  for (const q of secs) {
    const P = [], U = [], pt = (c, o) => { const t = (camber(c, k) + o * yt(c) * q.t) * q.c; P.push([q.x - c * q.c, q.y + Math.cos(q.a) * t, side * (q.z - Math.sin(q.a) * t)]); U.push([c, q.z]); };
    for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
    for (let j = 1; j < cs.length; j++) pt(cs[j], -1);
    rings.push(P); uv.push(U);
  }
  return loft(rings, { uv, closed: false, flip: side < 0, capEnd: true });
}

// One flap. It hides inside the back of the wing until it slides out and tips down.
function flapPiece(m, side, s0, s1, low) {
  const n = low ? 2 : 8, cs = CH(low ? 4 : 8), rings = [], uv = [], hinge = [];
  for (let i = 0; i <= n; i++) {
    const s = lerp(s0, s1, i / n), c = m.chord(s) * (1 - FLAP) * .985, [hx, hy] = wingPoint(m, s, FLAP, 0), end = wingPoint(m, s, .985, 0), P = [], U = [];
    const pt = (u, o) => { P.push([hx - u * c, lerp(hy, end[1], u) + o * yt(u) * m.thick(s) * .42 * m.chord(s), side * s * m.b]); U.push([lerp(FLAP + .04, 1, u), s * m.b]); hinge.push(hx, hy - m.thick(s) * m.chord(s) * .3, 1); };
    for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
    for (let j = 1; j < cs.length; j++) pt(cs[j], -1);
    rings.push(P); uv.push(U);
  }
  const g = loft(rings, { uv, closed: false, flip: side < 0, capStart: true, capEnd: true });
  while (hinge.length < g.attributes.position.count * 3) { const i = hinge.length / 3, x = g.attributes.position.getX(i); let best = 0, d = 1e9; for (let j = 0; j < rings.length * rings[0].length; j++) { const q = Math.abs(g.attributes.position.getX(j) - x) + Math.abs(g.attributes.position.getZ(j) - g.attributes.position.getZ(i)); if (q < d) { d = q; best = j; } } hinge.push(hinge[best * 3], hinge[best * 3 + 1], 1); }
  g.setAttribute('aHinge', new T.Float32BufferAttribute(hinge, 3));
  return g;
}

// The long pods under the wing that carry the flaps, and on fast wings some of the fuel.
function track(m, side, s, fat) {
  const c = m.chord(s), R = c * .026 + fat * .8, len = c * .74 + fat * 3, [x, y] = wingPoint(m, s, .42, -.75), rings = [], hinge = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12, k = Math.sin(Math.PI * u ** .8) ** .7 * R + .002, w = u > .45 ? .55 : 0;
    rings.push(Array.from({ length: 10 }, (_, j) => { const a = j / 10 * Math.PI * 2; hinge.push(x - len * .45, y, w); return [x - u * len, y - R * .55 + Math.cos(a) * k * 1.25, side * (s * m.b) + Math.sin(a) * k]; }));
  }
  const g = loft(rings, { uv: rings.map(q => q.map(() => [.8, s * m.b])) });
  g.setAttribute('aHinge', new T.Float32BufferAttribute(hinge, 3));
  return g;
}

export const flapSpan = m => { const s0 = clamp(m.r * 1.08 / m.b, .05, .3); return [s0, m.flaps ? .74 : .62]; };

export function wingGeometry(m, side, low) {
  const list = [wingSkin(m, side, low)], [s0, s1] = flapSpan(m), kink = m.wing === 'straight' ? null : .37;
  if (kink && !low) list.push(flapPiece(m, side, s0, kink - .01, low), flapPiece(m, side, kink + .01, s1, low)); else if (!low) list.push(flapPiece(m, side, s0, s1, low));
  if (!low && (m.flaps || m.jet)) {
    const n = m.wing === 'straight' ? 3 : 3, fuel = m.jet ? Math.cbrt(m.d.fuel / Math.max(20, m.S)) * .028 * m.size : 0;
    for (let i = 0; i < n; i++) list.push(track(m, side, lerp(s0 + .09, s1 - .03, (i + .35) / (n - .3)), fuel));
  }
  return join(list);
}

// Several skins, one draw call.
export function join(list) {
  const P = [], N = [], U = [], H = [], I = [];
  for (const g of list) {
    const o = P.length / 3, a = g.attributes, n = a.position.count;
    for (const v of a.position.array) P.push(v);
    for (const v of a.normal.array) N.push(v);
    for (const v of a.uv.array) U.push(v);
    if (a.aHinge) for (const v of a.aHinge.array) H.push(v); else for (let i = 0; i < n * 3; i++) H.push(0);
    for (const i of g.index.array) I.push(o + i);
  }
  const g = new T.BufferGeometry();
  for (const [k, v, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['aHinge', H, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(v, s));
  g.setIndex(I);
  return g;
}
