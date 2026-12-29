// The tail: a fin and two tailplanes, each with a real gap in front of the part that moves.
import * as T from 'three';
import { hang, shaded } from './bits.js';
import { join, lerp, loft } from './geo.js';
import { INK, PART, part } from './models.js';

const HINGE = 0.68; // where the rudder and the elevators start, front to back
// thickness of a plain, even-sided section, 0 at the front to 1 at the back
const even = (x) => 2.97 * Math.sqrt(x) - 1.26 * x - 3.52 * x * x + 2.84 * x ** 3 - 1.03 * x ** 4;
const CH = (n) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((i / n) * Math.PI)) / 2);

// Builds one surface from slices. slice(s) says what it's like at s, from 0 at the root to 1 at the tip:
//   { front, chord, thick, put(x, half) }  front to back in metres, and where a point of it goes
//   extra: how far it reaches ahead of its own front edge
function surface(slice, { low, flip, moves: [from, to] }) {
  const cs = CH(low ? 5 : 11),
    list = [];
  const skin = (at, n, c0, c1, blunt, ends, swings) => {
    const rings = [],
      uv = [],
      hinge = [];
    for (let i = 0; i <= n; i++) {
      const s = at(i / n),
        q = slice(s),
        extra = q.extra || 0,
        whole = q.chord + extra,
        P = [],
        U = [];
      const pt = (k, side) => {
        // c counts from the surface's own front edge, so the part ahead of it is below 0
        const start = c0 ? c0 * q.chord : -extra,
          back = lerp(start, c1 * q.chord, k),
          nose = blunt ? Math.min(1, Math.sqrt((back - start) / (0.018 * q.chord))) : 1;
        P.push(q.put(q.front - back, side * even((back + extra) / whole) * nose * q.thick * 0.5));
        U.push([back / q.chord, s]);
        if (swings) hinge.push(...hingeOf(q), 1);
      };
      for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
      for (let j = 1; j < cs.length; j++) pt(cs[j], -1);
      rings.push(P);
      uv.push(U);
    }
    const g = loft(rings, { uv, flip, closed: false, capUv: [PART + INK.dark, 0], ...ends });
    if (swings) {
      // the flat ends go with the ring they close
      const long = rings[0].length;
      for (const end of [0, rings.length - 1]) for (let j = 0; j <= long; j++) hinge.push(...hinge.slice(end * long * 3, end * long * 3 + 3));
      g.setAttribute('aHinge', new T.Float32BufferAttribute(hinge, 3));
    }
    list.push(g);
  };
  if (low) {
    skin((k) => k, 6, 0, 1, false, { capEnd: true });
    return list[0];
  }
  const moving = (k) => lerp(from, to, k);
  skin((k) => k * from, 2, 0, 1, false, { capEnd: true });
  skin(moving, 11, 0, HINGE, false);
  skin((k) => lerp(from + 0.004, to - 0.004, k), 11, HINGE + 0.004, 1, true, { capStart: true, capEnd: true }, true);
  skin((k) => lerp(to, 1, Math.sin((k * Math.PI) / 2)), 8, 0, 1, false, { capStart: true, capEnd: true });
  // the dark hollow the moving part sits in
  const wall = Array.from({ length: 5 }, (_, i) => {
    const q = slice(moving(i / 4)),
      half = even((HINGE * q.chord + (q.extra || 0)) / (q.chord + (q.extra || 0))) * q.thick * 0.5;
    return [-1, 0, 1].map((k) => q.put(q.front - (HINGE - (k ? 0 : 0.03)) * q.chord, k * half));
  });
  list.push(shaded(loft(wall, { flip, closed: false, uv: wall.map((q) => q.map(() => [PART + INK.dark, 0])) }), 0.8));
  return join(list);
}

// Where the moving part of a slice turns: its x and y
const hingeOf = (q) => q.put(q.front - HINGE * q.chord, 0).slice(0, 2);

// How much of itself a rounded tip keeps at s, when the rounding starts at `from`.
const loaf = (s, from) => (s > from ? Math.sqrt(Math.max(0.0004, 1 - ((s - from) / (1 - from)) ** 2)) : 1);

export function fin(m, low) {
  const { th, finRoot, finTip, finLean, finX, finY, r } = m;
  const slice = (s) => {
    const chord = lerp(finRoot, finTip, s),
      tip = m.tTail ? 1 : loaf(s, 0.95),
      front = finX - s * th * finLean - chord * 0.16 * (1 - tip);
    return {
      front,
      chord: chord * (1 - 0.2 * (1 - tip)),
      thick: chord * 0.105 * (1 - 0.15 * s) * tip,
      extra: m.third?.front ? 0 : Math.max(0, 1 - s / 0.28) ** 2.2 * r * (m.jet ? 0.9 : 1.7), // the long fillet running up from the body
      put: (x, half) => [x, finY + s * th - (1 - s) * 0.02, half],
    };
  };
  const skin = surface(slice, { low, flip: true, moves: [0.05, 0.94] });
  if (low || !part('wick')) return skin;
  const k = m.size,
    back = (s) => slice(s).front - slice(s).chord;
  const wicks = [0.72, 0.82, 0.92].map((s) => ({ name: 'wick', at: [back(s), finY + s * th, 0], scale: [0.18 * k, 0.18 * k, 0.18 * k], v: s, hinge: [...hingeOf(slice(s)), 1] }));
  // aerials for finding the way, one each side
  const q = slice(0.8),
    aerials = [1, -1].map((side) => ({
      name: 'vane',
      at: [q.front - q.chord * 0.3, finY + 0.8 * th, side * q.thick * 0.48],
      scale: [0.3 * k, 0.16 * k, 0.12 * k],
      up: side > 0 ? 'z' : '-z',
      v: 0.8,
    }));
  return join([skin, hang([...wicks, ...aerials])]);
}

export function tailplane(m, low) {
  const { sb, sc, jet, tTail, th } = m,
    x = tTail ? m.finX - th * m.finLean - m.finTip * 0.42 : -m.L / 2 + m.r * 0.9 + sc * 0.55,
    y = tTail ? m.finY + th * 0.985 : m.section(-m.L / 2 + m.r * 1.6)[0] + m.r * 0.08;
  const pieces = [1, -1].map((side) => {
    const slice = (s) => {
      const chord = lerp(sc, sc * (jet ? 0.38 : 0.58), s),
        tip = loaf(s, 0.94);
      return {
        front: sc * 0.5 - s * sb * (jet ? 0.62 : 0.14) - chord * 0.2 * (1 - tip),
        chord: chord * (1 - 0.3 * (1 - tip)),
        thick: chord * 0.11 * tip,
        put: (px, half) => [px, half + s * sb * (tTail ? 0 : 0.1), side * s * sb],
      };
    };
    const skin = surface(slice, { low, flip: side < 0, moves: [tTail ? 0.1 : 0.2, 0.93] });
    if (low || !part('wick')) return skin;
    const k = 0.16 * m.size,
      wicks = [0.66, 0.78, 0.9].map((s) => {
        const q = slice(s);
        return { name: 'wick', at: q.put(q.front - q.chord, 0), scale: [k, k, k], up: 'z', v: s, hinge: [...hingeOf(q), 1] };
      });
    return join([skin, hang(wicks)]);
  });
  return { pieces, x, y };
}

// The bullet where a high tailplane sits on the fin.
export function bullet(m) {
  const len = m.finTip * 1.5,
    R = m.finTip * 0.125,
    sides = 18;
  return loft(
    Array.from({ length: 19 }, (_, i) => {
      const u = i / 18,
        k = Math.sin(Math.PI * u ** 0.6) ** 0.68 * R + 0.002;
      return Array.from({ length: sides }, (_, j) => {
        const a = (j / sides) * Math.PI * 2;
        return [len * (0.5 - u), Math.cos(a) * k, Math.sin(a) * k];
      });
    }),
  );
}
