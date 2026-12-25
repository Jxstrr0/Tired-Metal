// The body: skin, wing fairing, tail fin, tailplane, and the small things bolted on.
import * as T from 'three';
import { curve, join, lerp, loft, skinOf } from './geo.js';
import { part } from './models.js';

const ring = (n, f) => Array.from({ length: n }, (_, j) => f((j / n) * Math.PI * 2));

// The front comes from Blender, with real windows in it. The rest is a tube, however long the design makes it.
export function bodySkin(m, low) {
  const front = !low && part('nose_' + m.deck);
  const { L, r, nl, tl } = m,
    sides = low ? 20 : 48,
    xs = [];
  const nose = low ? 9 : 26,
    mid = low ? 3 : 10,
    tail = low ? 8 : 20;
  for (let i = front ? nose : 0; i <= nose; i++) {
    const w = i / nose;
    xs.push(L / 2 - w * w * nl);
  } // rings bunch up at the tip
  for (let i = 1; i < mid; i++) xs.push(lerp(L / 2 - nl, -L / 2 + tl, i / mid));
  for (let i = 0; i <= tail; i++) xs.push(lerp(-L / 2 + tl, -L / 2, i / tail));
  if (!low) {
    xs.push(...m.cuts);
    xs.sort((p, q) => q - p);
  }
  if (!front) xs[0] -= 0.0004 * nl;
  const tube = loft(
    xs.map((x) => ring(sides, (a) => m.skinAt(x, a))),
    { capStart: !front, capEnd: true },
  );
  return front ? join([skinOf(front, { at: [L / 2, 0, 0], scale: r }), tube]) : tube;
}

// Where wing meets body: a hump over a high wing, or a deep keel under a low one.
export function fairing(m, low) {
  const { r, wx, wy, root } = m,
    n = low ? 8 : 22,
    len = m.low ? root * 1.5 + r * 0.5 : root * 1.25 + r * 0.7,
    x0 = wx - root * (m.low ? 0.12 : 0.06);
  const top = curve(
    [0, 0.1, 0.28, 0.5, 0.72, 0.9, 1],
    m.low ? [0, 0.5, 0.9, 1, 0.92, 0.5, 0] : [0, 0.55, 0.95, 1, 0.86, 0.42, 0],
  );
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      x = x0 + len / 2 - u * len,
      k = top(u),
      [cy, hh, ww] = m.section(x);
    rings.push(
      ring(low ? 14 : 36, (a) => {
        const c = Math.cos(a),
          s = Math.sin(a),
          sq = (v, p) => Math.sign(v) * Math.abs(v) ** p;
        if (m.low)
          return [x, cy - hh * 0.52 + sq(c, 0.8) * (hh * 0.3 + k * r * 0.3), sq(s, 0.62) * (ww * 0.7 + k * r * 0.34)];
        const up = wy + m.root * m.thick(0) * 0.62 + 0.04 * r - cy - hh * 0.5;
        return [
          x,
          cy + hh * 0.5 + sq(c, 0.8) * (hh * 0.28 + k * (up - hh * 0.28)),
          sq(s, 0.7) * (ww * 0.5 + k * r * 0.3),
        ];
      }),
    );
  }
  return loft(rings, { capStart: true, capEnd: true });
}

// thickness of a plain, even-sided wing section, 0 at the front to 1 at the back
const even = (x) => 2.97 * Math.sqrt(x) - 1.26 * x - 3.52 * x * x + 2.84 * x ** 3 - 1.03 * x ** 4;
const CH = (n) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((i / n) * Math.PI)) / 2);

// Fin: vu is [front to back, height], both 0 to 1.
export function fin(m, low) {
  const { th, finRoot, finTip, finLean, finX, finY, r } = m,
    n = low ? 6 : 12,
    cs = CH(low ? 5 : 12),
    rings = [],
    uv = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n,
      y = s * th,
      dorsal = Math.max(0, 1 - s / 0.28) ** 2.2 * r * (m.jet ? 0.9 : 1.7); // the long fillet running up from the body
    const c0 = lerp(finRoot, finTip, s),
      front = finX - s * th * finLean,
      c = c0 + dorsal,
      tk = c0 * 0.105 * (1 - 0.15 * s),
      round = s > 0.97 ? 0.55 : 1;
    const ringP = [],
      ringU = [];
    const pt = (u, sg) => {
      const x = front + dorsal - u * c;
      ringP.push([x, finY + y - (1 - s) * 0.02, sg * even(u) * tk * round * 0.5]);
      ringU.push([(front - x) / c0, s]);
    };
    for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
    for (let j = 1; j < cs.length - 1; j++) pt(cs[j], -1);
    rings.push(ringP);
    uv.push(ringU);
  }
  return loft(rings, { uv, capEnd: true, flip: true });
}

export function tailplane(m, low) {
  const { sb, sc, jet, tTail, th } = m,
    cs = CH(low ? 5 : 11),
    n = low ? 4 : 10,
    out = [];
  const x = tTail ? m.finX - th * m.finLean - m.finTip * 0.42 : -m.L / 2 + m.r * 0.9 + sc * 0.55,
    y = tTail ? m.finY + th * 0.985 : m.section(-m.L / 2 + m.r * 1.6)[0] + m.r * 0.08;
  for (const side of [1, -1]) {
    const rings = [],
      uv = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n,
        c = lerp(sc, sc * (jet ? 0.38 : 0.58), s),
        front = sc * 0.5 - s * sb * (jet ? 0.62 : 0.14),
        tk = c * 0.1 * (s > 0.96 ? 0.5 : 1),
        P = [],
        U = [];
      const pt = (u, sg) => {
        P.push([front - u * c, sg * even(u) * tk * 0.5 + s * sb * (tTail ? 0 : 0.1), side * s * sb]);
        U.push([u, s]);
      };
      for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
      for (let j = 1; j < cs.length - 1; j++) pt(cs[j], -1);
      rings.push(P);
      uv.push(U);
    }
    out.push(loft(rings, { uv, flip: side < 0, capEnd: true }));
  }
  return { pieces: out, x, y };
}

// The bullet where a high tailplane sits on the fin.
export function bullet(m) {
  const len = m.finTip * 1.45,
    R = m.finTip * 0.13;
  return loft(
    Array.from({ length: 13 }, (_, i) => {
      const u = i / 12,
        k = Math.sin(Math.PI * u ** 0.62) ** 0.7 * R + 0.002;
      return ring(14, (a) => [len * (0.52 - u), Math.cos(a) * k, Math.sin(a) * k]);
    }),
    {},
  );
}

// Aerials, lights, wipers, the exhaust in the tail: things you only notice up close, but would miss.
export function trinkets(kit, m) {
  const { L, r, nl, tl } = m,
    dark = { color: '#1b1e23', rough: 0.6 },
    top = (x) => m.skinAt(x, 0)[1],
    bot = (x) => m.skinAt(x, Math.PI)[1];
  const blade = (x, up, h = 0.3 * m.size, c = 0.22 * m.size) => {
    const s = new T.Shape([
      new T.Vector2(c * 0.6, 0),
      new T.Vector2(-c * 0.5, 0),
      new T.Vector2(-c * 0.75, h),
      new T.Vector2(-c * 0.3, h),
    ]);
    const g = new T.ExtrudeGeometry(s, {
      depth: 0.03,
      bevelEnabled: true,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      bevelSegments: 1,
    });
    g.translate(0, 0, -0.015);
    kit.add(g, {
      color: '#eceae4',
      rough: 0.4,
      at: [x, (up ? top(x) : bot(x)) + (up ? -0.02 : 0.02), 0],
      scale: [1, up ? 1 : -1, 1],
    });
  };
  blade(L / 2 - nl * 1.25, true);
  blade(-L / 2 + tl * 1.1, true);
  blade(L / 2 - nl * 1.05, false);
  // beacons, top and bottom
  for (const up of [true, false]) {
    const x = m.wx + (up ? -m.root * 1.25 : -m.root * 0.2),
      y = up ? top(x) : bot(x) - (m.low ? r * 0.12 : 0);
    kit.add(new T.SphereGeometry(0.09 * m.size, 10, 8), {
      color: '#e2231a',
      rough: 0.15,
      at: [x, y, 0],
      scale: [1.4, 1, 1],
    });
  }
  // speed probes under the cockpit
  for (const s of [1, -1])
    for (const k of [0, 1]) {
      const x = L / 2 - nl * (0.42 + k * 0.06),
        [px, py, pz] = m.skinAt(x, s * (1.75 + k * 0.14));
      kit.rod([px, py, pz], [px + 0.02, py, pz + s * 0.09], 0.014, { color: '#8d9299', metal: 0.9, rough: 0.3 }, 6);
      kit.rod(
        [px - 0.02, py, pz + s * 0.09],
        [px + 0.24, py, pz + s * 0.09],
        0.012,
        { color: '#8d9299', metal: 0.9, rough: 0.3 },
        6,
      );
    }
  // the tail's exhaust
  const [ey, eh, ew] = m.section(-L / 2);
  kit.add(new T.CylinderGeometry(1, 1, 0.04, 16), {
    ...dark,
    at: [-L / 2 - 0.015, ey, 0],
    rot: [0, 0, Math.PI / 2],
    scale: [eh * 0.72, 1, ew * 0.72],
  });
  if (m.d.radar)
    kit.add(new T.SphereGeometry(1, 18, 12), {
      color: '#23262b',
      rough: 0.5,
      at: [L / 2 - nl * 0.035, m.section(L / 2 - nl * 0.03)[0], 0],
      scale: [r * 0.17, r * 0.26, r * 0.26],
    });
  if (m.d.sensors)
    for (let i = 0; i < 5; i++) blade(L / 2 - nl * 1.5 - i * r * 0.8, i % 2 === 0, 0.13 * m.size, 0.16 * m.size);
}
