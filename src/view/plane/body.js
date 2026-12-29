// The body: skin, wing fairing, tail fin, tailplane, and the small things bolted on.
import * as T from 'three';
import { curve, join, lerp, loft, skinOf } from './geo.js';
import { inks, part } from './models.js';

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
  const list = front ? [skinOf(front, { at: [L / 2, 0, 0], scale: r }), tube] : [tube];
  if (m.store) list.push(holdSkin(m, low));
  return list.length > 1 ? join(list) : tube;
}

// ---- what carries batteries or hydrogen ----
// Batteries go in a bay under the floor. Hydrogen goes in a cold tank along the roof, behind the wing. Both grow with what's in them.
// hold(m) says where it starts and stops, and at(u, a) is a point on it: u 0 at the front to 1 at the back, a the angle, 0 straight up.
export function hold(m) {
  const { L, r, nl, tl, wx, root, d } = m,
    cell = m.store === 'cell',
    front = cell ? L / 2 - nl * 1.12 : m.low ? wx + root * 0.35 + r * 0.6 : wx - root * 0.2,
    mouth = m.third?.front, // the third engine breathes over the roof, so the tank ends before it
    back = cell ? -L / 2 + tl * 0.8 : mouth ? mouth + r * 0.4 : m.finX - m.finRoot * 0.5,
    full = Math.min(1, d.fuel / d.seats / (cell ? 110 : 26)) ** 0.6,
    deep = r * (cell ? 0.13 + 0.2 * full : 0.16 + 0.34 * full),
    swell = curve([0, 0.05, 0.16, 0.3, 0.72, 0.88, 1], cell ? [0, 0.5, 0.93, 1, 1, 0.7, 0] : [0, 0.4, 0.88, 1, 1, 0.8, mouth ? 0 : 0.3]);
  const at = (u, a) => {
    const x = lerp(front, back, u),
      k = swell(u),
      [cy, hh, ww] = m.section(x),
      c = Math.cos(a),
      s = Math.sin(a),
      sq = (v, p) => Math.sign(v) * Math.abs(v) ** p;
    if (cell) return [x, cy - hh * 0.55 + sq(c, 0.7) * (hh * 0.4 + k * deep), sq(s, 0.6) * (ww * 0.6 + k * r * 0.16)];
    return [x, cy + hh * 0.4 + sq(c, 0.9) * (hh * 0.54 + k * deep), sq(s, 0.85) * (ww * 0.66 + k * r * 0.14)];
  };
  return { front, back, at, cell };
}
function holdSkin(m, low) {
  const { at } = hold(m),
    n = low ? 7 : 26;
  return loft(
    Array.from({ length: n + 1 }, (_, i) => ring(low ? 12 : 32, (a) => at((1 - Math.cos((i / n) * Math.PI)) / 2, a))),
    { capStart: true, capEnd: true },
  );
}
// Doors over the batteries, or the hatch and the mast of a hydrogen tank. Nothing until Blender's parts have come.
export function holdBits(p, kit) {
  const { m } = p,
    { front, back, at, cell } = hold(m),
    { r } = m;
  if (!part('later_door')) return;
  if (cell) {
    const many = Math.max(2, Math.floor(((front - back) * 0.62) / (r * 0.95)));
    for (let i = 0; i < many; i++) {
      const [x, y] = at(lerp(0.2, 0.78, i / (many - 1)), Math.PI);
      kit.put(part('later_door'), { inks: p.ink, at: [x, y + 0.004, 0], scale: [r * 0.74, r * 0.5, r * 0.74], rot: [Math.PI, 0, 0] });
    }
    return;
  }
  const side = (u, a) => {
    const [x, y, z] = at(u, a),
      [, y1, z1] = at(u, a + 0.02);
    return [[x, y, z], Math.atan2(y1 - y, z1 - z)];
  };
  for (const s of [1, -1]) {
    const [place, lean] = side(0.3, s * 1.0);
    kit.put(part('later_filler'), { inks: p.ink, at: place, scale: r * 0.3, rot: [s > 0 ? -lean : Math.PI - lean, 0, 0] });
  }
  const [x, y] = at(0.8, 0);
  kit.put(part('later_chimney'), { inks: p.ink, at: [x, y, 0], scale: r * 0.42 });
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

// Aerials, lights, wipers, the exhaust in the tail: things you only notice up close, but would miss.
export function trinkets(kit, m) {
  const { L, r, nl, tl } = m,
    dark = { color: '#1b1e23', rough: 0.6 },
    h = m.store && hold(m),
    under = (x) => h && x < h.front && x > h.back,
    top = (x) => (under(x) && !h.cell ? h.at((h.front - x) / (h.front - h.back), 0) : m.skinAt(x, 0))[1],
    bot = (x) => (under(x) && h.cell ? h.at((h.front - x) / (h.front - h.back), Math.PI) : m.skinAt(x, Math.PI))[1];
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
  // two lasers under the nose that feel for gusts
  if (m.d.radar === 2 && part('later_eye'))
    for (const s of [1, -1]) {
      const [x, y, z] = m.skinAt(L / 2 - nl * 0.3, s * 2.35);
      kit.put(part('later_eye'), { inks: inks(), at: [x + r * 0.05, y - r * 0.03, z + s * r * 0.03], scale: r * 0.1 });
    }
  if (m.d.sensors)
    for (let i = 0; i < 5; i++) blade(L / 2 - nl * 1.5 - i * r * 0.8, i % 2 === 0, 0.13 * m.size, 0.16 * m.size);
}
