// The wings: one smooth skin each, with real flaps, tips and tracks.
import * as T from 'three';
import { hang, inksFor, shaded } from './bits.js';
import { Kit, clamp, join, lerp, loft, turned } from './geo.js';
import { INK, PART, inks, part } from './models.js';

const CREAM = '#f3f1ea';
const yt = (x) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
const camber = (x, k) => k * 4 * x * (1 - x) * (1 - 0.3 * x);
const CH = (n) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((i / n) * Math.PI)) / 2);
const FLAP = 0.71; // where the flap starts, front to back
const LIP = 0.84; // the top skin reaches back over the flap this far
const NIB = 0.745; // and over the aileron this far
const ENDS = 0.935; // where the aileron ends, root to tip
export const FOLD = 0.8; // where a folding tip starts, the same as `gate` in sim/parts.js
const aileron = (m) => (m.tip === 'fold' ? FOLD - 0.015 : ENDS); // it stops short of the fold
const arch = (m) => (m.wing === 'straight' ? 0.022 : 0.014);

// Where on the wing (s: root 0 to tip 1, c: front 0 to back 1, over: +1 top skin, -1 bottom).
export function wingPoint(m, s, c, over, side = 1) {
  const ch = m.chord(s),
    k = m.wing === 'straight' ? 0.022 : 0.014;
  return [m.lead(s) - c * ch, m.rise(s) + (camber(c, k) + over * yt(c) * m.thick(s)) * ch, side * s * m.b];
}

// One slice of the wing at s.
const slice = (m, s) => ({ s, x: m.lead(s), y: m.rise(s), z: s * m.b, c: m.chord(s), t: m.thick(s), a: 0 });
const slices = (m, from, to, n) => Array.from({ length: n + 1 }, (_, i) => slice(m, lerp(from, to, i / n)));

// The slices from the last bit of plain wing out to the very end, whatever kind of tip it has.
function tipSlices(m, low) {
  const secs = [],
    { b, tip } = m,
    last = slice(m, 1);
  if (tip === 'winglet') {
    // the wing curves up and keeps going
    const R = b * 0.035 + last.c * 0.25,
      top = 1.32,
      h = b * 0.085 + last.c * 0.4,
      N = low ? 3 : 8;
    let { x, y, z } = last;
    for (let i = 1; i <= N; i++) {
      const a = (top * i) / N,
        am = (top * (i - 0.5)) / N,
        st = (R * top) / N;
      y += Math.sin(am) * st;
      z += Math.cos(am) * st;
      x -= st * (m.wing === 'straight' ? 0.35 : 0.75);
      secs.push({ s: 1, x, y, z, c: lerp(last.c, last.c * 0.72, i / N), t: last.t * 0.8, a });
    }
    for (let i = 1; i <= (low ? 2 : 6); i++) {
      const u = i / (low ? 2 : 6);
      secs.push({
        s: 1,
        x: x - u * h * 0.8,
        y: y + Math.sin(top) * h * u,
        z: z + Math.cos(top) * h * u,
        c: last.c * lerp(0.72, 0.3, u),
        t: last.t * 0.8 * (i === 6 ? 0.5 : 1),
        a: top,
      });
    }
  } else if (tip === 'raked' || tip === 'fold') {
    // the tip sweeps back to a point
    for (let i = 1; i <= (low ? 2 : 8); i++) {
      const u = i / (low ? 2 : 8),
        h = b * 0.07;
      secs.push({
        s: 1,
        x: last.x - h * (u * 0.7 + u * u * 0.9),
        y: last.y + h * u * 0.1,
        z: last.z + h * u,
        c: last.c * (1 - 0.86 * u ** 1.25),
        t: last.t * 0.9,
        a: 0.1 * u,
      });
    }
  } else
    for (let i = 1; i <= (low ? 3 : 8); i++) {
      // rounded off, like the end of a loaf
      const a = (i / (low ? 3 : 8)) * 1.45,
        q = Math.cos(a);
      secs.push({ ...last, z: last.z + Math.sin(a) * last.c * 0.13, t: last.t * q, x: last.x - (1 - q) * last.c * 0.16, c: last.c * (1 - (1 - q) * 0.2) });
    }
  return secs;
}

// Skin over some slices. top, under: how far back each side goes, so there's room for a flap or an aileron behind it.
function skinOver(m, side, secs, low, { top = 1, under = 1, ...ends } = {}) {
  const cs = CH(low ? 6 : 15),
    k = arch(m),
    rings = [],
    uv = [];
  for (const q of secs) {
    const P = [],
      U = [],
      pt = (c, o) => {
        const t = (camber(c, k) + o * yt(c) * q.t) * q.c;
        P.push([q.x - c * q.c, q.y + Math.cos(q.a) * t, side * (q.z - Math.sin(q.a) * t)]);
        U.push([c, q.z]);
      };
    for (let j = cs.length - 1; j >= 0; j--) pt(cs[j] * top, 1);
    for (let j = 1; j < cs.length; j++) pt(cs[j] * under, -1);
    rings.push(P);
    uv.push(U);
  }
  return loft(rings, { uv, closed: false, flip: side < 0, capUv: [PART + INK.paint, secs[0].z], ...ends });
}

// The hollow behind the skin, where the flap or the aileron sits: green primer, and dark.
function hollow(m, side, secs, top, under) {
  const k = arch(m),
    at = (q, c, o) => [q.x - c * q.c, q.y + (camber(c, k) + o * yt(c) * q.t) * q.c, side * q.z],
    middle = (top + under) / 2,
    g = loft(
      secs.map((q) => [at(q, under, -1), at(q, under - 0.012, 0.1), at(q, middle - 0.03, 0.8), at(q, top, 0.93), at(q, top, 1)]),
      { closed: false, flip: side < 0, uv: secs.map((q) => Array(5).fill([PART + INK.primer, q.z])) },
    );
  return shaded(g, 0.8);
}

// The wing without its flaps and ailerons.
export function wingSkin(m, side, low) {
  const [s0, s1] = flapSpan(m),
    outside = m.tip === 'fold' ? [slice(m, aileron(m)), slice(m, FOLD - 0.002), ...slices(m, FOLD + 0.002, 1, 3)] : slices(m, aileron(m), 1, 3),
    end = [...outside, ...tipSlices(m, low)];
  if (low) return [skinOver(m, side, [...slices(m, 0, 1, 7), ...tipSlices(m, low)], low, { capEnd: true })];
  const inner = slices(m, s0, s1, 13),
    outer = slices(m, s1, aileron(m), 7);
  return [
    skinOver(m, side, slices(m, 0, s0, 4), low, { capEnd: true }),
    skinOver(m, side, inner, low, { top: LIP, under: FLAP - 0.01 }),
    hollow(m, side, inner, LIP, FLAP - 0.01),
    skinOver(m, side, outer, low, { top: NIB, under: FLAP }),
    hollow(m, side, outer, NIB, FLAP),
    skinOver(m, side, end, low, { capStart: true, capEnd: true }),
  ];
}

// A wing with no flaps or gaps at all: the whole back of it bends, more toward the edge. FLEX in paint.js does the bending.
function livingSkin(m, side) {
  const [s0, s1] = flapSpan(m),
    out = aileron(m),
    fold = m.tip === 'fold' ? [slice(m, FOLD - 0.002), slice(m, FOLD + 0.002)] : [],
    secs = [...slices(m, 0, out, 30), ...fold, ...slices(m, out + 0.06, 1, 4)],
    g = skinOver(m, side, [...secs, ...tipSlices(m, false)], false, { capEnd: true }),
    { uv } = g.attributes,
    hinge = new Float32Array(uv.count * 3),
    // 0 at both ends of a stretch of wing, 1 along most of it
    along = (s, a, b) => smooth((s - a) / 0.07) * smooth((b - s) / 0.07);
  for (let i = 0; i < uv.count; i++) {
    const c = uv.getX(i),
      s = uv.getY(i) / m.b;
    if (c > 1 || s > 1) continue; // the cap, and the tip
    const k = smooth((c - 0.6) / 0.4),
      [x, y] = wingPoint(m, s, 0.66, 0);
    hinge.set([x, y, k * (along(s, s0, s1) - along(s, s1, out))], i * 3);
  }
  g.setAttribute('aHinge', new T.Float32BufferAttribute(hinge, 3));
  return g;
}
const smooth = (x) => {
  const k = clamp(x, 0, 1);
  return k * k * (3 - 2 * k);
};

// A flap or an aileron. Closed, it lies flush with the wing. follow: 1 for a flap, which slides out and tips down. An aileron
// only tips, and has -1 in its place so the paint can tell (FLEX in paint.js).
function flapPiece(m, side, s0, s1, follow) {
  const n = follow ? 8 : 6,
    cs = CH(9),
    k = arch(m),
    front = FLAP + 0.006,
    lip = follow ? LIP : NIB,
    rings = [],
    uv = [],
    hinge = [];
  for (const q of slices(m, s0, s1, n)) {
    const P = [],
      U = [],
      [hx, hy] = wingPoint(m, q.s, FLAP, 0);
    const pt = (u, o) => {
      const c = lerp(front, 1, u),
        blunt = Math.min(1, Math.sqrt((c - front) / (o > 0 ? lip - front : 0.05))), // the round nose
        under = o > 0 && c < lip + 0.008 ? 0.86 : 1; // clear of the skin over it
      P.push([q.x - c * q.c, q.y + (camber(c, k) + o * yt(c) * blunt * under * q.t) * q.c, side * q.z]);
      U.push([c, q.z]);
      hinge.push(hx, hy - q.t * q.c * 0.3, follow || -1);
    };
    for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
    for (let j = 1; j < cs.length; j++) pt(cs[j], -1);
    rings.push(P);
    uv.push(U);
  }
  const g = loft(rings, { uv, closed: false, flip: side < 0, capStart: true, capEnd: true, capUv: [PART + INK.paint, s0 * m.b] });
  // the flat ends turn round the same hinge as the ring they close
  for (const at of [0, rings.length - 1])
    for (let j = 0; j <= rings[0].length; j++)
      hinge.push(...hinge.slice(at * rings[0].length * 3, at * rings[0].length * 3 + 3));
  g.setAttribute('aHinge', new T.Float32BufferAttribute(hinge, 3));
  return g;
}

// Wicks, vortex generators, and what carries the flaps.
function fittings(m, side, fuel) {
  const list = [],
    [s0, s1] = flapSpan(m),
    k = m.size;
  // follow: how much it goes with the flap
  const put = (name, s, c, over, scale, follow = 0, dy = 0) => {
    const p = wingPoint(m, s, c, over, side);
    const [hx, hy] = wingPoint(m, s, FLAP, 0);
    list.push({
      name,
      at: [p[0], p[1] + dy, p[2]],
      scale: [scale[0], scale[1], side * scale[2]],
      v: s * m.b,
      hinge: [hx, hy - m.thick(s) * m.chord(s) * 0.3, follow],
    });
  };
  for (const s of [0.76, 0.84, 0.92, 0.97]) put('wick', s, 0.995, 0, [0.2 * k, 0.2 * k, 0.2 * k]);
  for (let i = 0; i < 14; i++) put('vane', lerp(s1 - 0.12, aileron(m), i / 13), 0.16, 1, [0.075 * k, 0.07 * k, 0.075 * k], 0, -0.004);
  if (m.tip === 'fold' && part('later_hinge')) {
    const c = m.chord(FOLD);
    for (const at of [0.2, 0.42, 0.64]) put('later_hinge', FOLD, at, 1, [c * 0.2, 0.9 * k, 0.9 * k], 0, 0.004);
  }
  for (let i = 0; i < 3 && !m.living; i++) {
    const s = lerp(s0 + 0.09, s1 - 0.03, (i + 0.35) / 2.7),
      c = m.chord(s);
    if (m.flaps || m.jet) {
      const R = c * 0.026 + fuel * 0.8,
        size = [c * 0.74 + fuel * 3, R * 1.15, R];
      put('canoe_front', s, 0.42, -0.75, size, 0);
      put('canoe_back', s, 0.42, -0.75, size, 0.55);
    } else put('flap_arm', s, 0.6, -0.9, [c * 0.2, c * 0.15, c * 0.13], 0.3);
  }
  return hang(list);
}

// The long pods under the wing that carry the flaps, and on fast wings some of the fuel.
function track(m, side, s, fat) {
  const c = m.chord(s),
    R = c * 0.026 + fat * 0.8,
    len = c * 0.74 + fat * 3,
    [x, y] = wingPoint(m, s, 0.42, -0.75),
    rings = [],
    hinge = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12,
      k = Math.sin(Math.PI * u ** 0.8) ** 0.7 * R + 0.002,
      w = u > 0.45 ? 0.55 : 0;
    rings.push(
      Array.from({ length: 10 }, (_, j) => {
        const a = (j / 10) * Math.PI * 2;
        hinge.push(x - len * 0.45, y, w);
        return [x - u * len, y - R * 0.55 + Math.cos(a) * k * 1.25, side * (s * m.b) + Math.sin(a) * k];
      }),
    );
  }
  const g = loft(rings, { uv: rings.map((q) => q.map(() => [0.8, s * m.b])) });
  g.setAttribute('aHinge', new T.Float32BufferAttribute(hinge, 3));
  return g;
}

export const flapSpan = (m) => {
  const s0 = clamp((m.r * 1.08) / m.b, 0.05, 0.3);
  return [s0, (m.flaps ? 0.74 : 0.62) - (m.tip === 'fold' ? 0.12 : 0)];
};

// Fast wings carry some of the fuel in the pods that hold the flaps, so they grow with it.
const podFuel = (m) => (m.jet ? Math.cbrt(m.d.fuel / Math.max(20, m.S)) * 0.028 * m.size : 0);

export function wingGeometry(m, side, low) {
  const list = m.living && !low ? [livingSkin(m, side)] : wingSkin(m, side, low),
    [s0, s1] = flapSpan(m);
  if (low) return join(list);
  if (m.living) return join(part('canoe_front') ? [...list, fittings(m, side, 0)] : list);
  if (m.wing === 'straight') list.push(flapPiece(m, side, s0 + 0.002, s1 - 0.002, 1));
  else list.push(flapPiece(m, side, s0 + 0.002, 0.368, 1), flapPiece(m, side, 0.372, s1 - 0.002, 1));
  list.push(flapPiece(m, side, s1 + 0.003, aileron(m) - 0.002, 0));
  if (part('canoe_front')) list.push(fittings(m, side, podFuel(m)));
  else if (m.flaps || m.jet)
    for (let i = 0; i < 3; i++) list.push(track(m, side, lerp(s0 + 0.09, s1 - 0.03, (i + 0.35) / 2.7), podFuel(m)));
  return join(list);
}

// A drop shape for tanks and pods. R: how fat, front and back: how long, peak: where it's fattest.
function drop(R, front, back, peak, tail, sides) {
  const n = 18;
  const profile = Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n,
      nose = Math.sqrt(1 - Math.max(0, (peak - u) / peak) ** 2.2),
      rest = 1 - tail * Math.max(0, (u - peak) / (1 - peak)) ** 2.15;
    return [R * lerp(front, -back, u), R * nose * rest + 0.001];
  });
  return turned(profile, sides);
}

// The end of the wing: a light, and maybe a fuel tank that grows with the fuel.
function wingTip(p, side, R) {
  const { m, far } = p,
    kit = new Kit(),
    chord = m.chord(1),
    x = m.lead(1) - chord * 0.45,
    tank = m.tip === 'tank',
    main = m.colors[0];
  const colour = side > 0 ? '#12c25a' : '#f0271c',
    at = tank ? [x + R * 4.4, 0, R * 0.2 * side] : [x + chord * 0.33, 0, chord * 0.04 * side],
    light = !far && part('tip_light');
  if (light) kit.put(light, { inks: inks({ lamp: [colour, 0, 0.08] }), at, scale: (tank ? 0.16 : 0.17) * m.size });
  else kit.add(new T.SphereGeometry(0.06 * m.size, ...(far ? [5, 4] : [10, 8])), { color: colour, rough: 0.1, at, scale: [1.7, 0.8, 0.8] });
  if (tank && !far && part('tank')) {
    // the same tank as under the wing, all in the airline's colour
    const own = inks({ main: [main, 0, 0.24], paint: [main, 0, 0.24], lamp: [colour, 0, 0.08] });
    kit.put(part('tank'), { inks: own, at: [x, 0, 0], scale: [R, R, R * side] });
    kit.put(part('tank_arm'), { inks: p.ink, at: [x - R * 4.2, 0, side * R * 0.3], scale: [R * 1.7, R * 1.1, R * 0.1], rot: [side * Math.PI / 2, 0, 0] });
  } else if (tank) {
    const band = (at) => (Math.abs(at - R * 1.3) < R * 0.32 ? CREAM : main);
    kit.add(drop(R, 4.5, 5.4, 0.4, 0.96, far ? 10 : 24), { color: main, rough: 0.22, at: [x, 0, 0], paint: band });
    const fin = new T.BoxGeometry(R * 1.8, R * 0.07, R * 1.1);
    kit.add(fin, { color: CREAM, rough: 0.3, at: [x - R * 4.4, 0, side * R * 0.7], rot: [0, side * 0.25, 0] });
  }
  return p.small(kit);
}

// Propeller planes that burn fuel and have no tip tanks carry what you add in a pod under each wing.
function fuelPod(p, s, R) {
  const { m, far } = p,
    kit = new Kit(),
    c = m.chord(s),
    paint = (x) => (x > R * 2.2 ? m.colors[0] : CREAM);
  const at = [m.lead(s) - c * 0.42, -R * 1.05 - c * 0.05, 0];
  if (!far && part('tank')) {
    kit.put(part('tank'), { inks: p.ink, at, scale: R });
    kit.put(part('tank_arm'), { inks: p.ink, at: [at[0] + c * 0.02, at[1] + R * 0.9, 0], scale: [c * 0.55, c * 0.06 + R * 0.2, c * 0.045] });
    return p.small(kit);
  }
  kit.add(drop(R, 4.6, 5.6, 0.36, 0.95, far ? 9 : 22), { color: CREAM, rough: 0.24, at, paint });
  const post = new T.BoxGeometry(c * 0.5, R * 0.7 + c * 0.06, 0.05);
  kit.add(post, { color: CREAM, rough: 0.3, at: [m.lead(s) - c * 0.4, -R * 0.3 - c * 0.03, 0] });
  return p.small(kit);
}

// The brace under a strong, small wing, or the long one that holds up a braced wing, with a short post halfway.
// Both follow the wing as it bends.
function strut(p, side) {
  const { m } = p,
    s = m.truss ? 0.54 : 0.52,
    thick = m.truss ? m.root * 0.1 : 0.11 + m.d.frame * 0.05,
    up = new T.Vector3(0, 1, 0),
    group = new T.Group();
  const bar = (k) => {
    const kit = new Kit();
    if (!p.far && part('brace')) kit.put(part('brace'), { inks: p.ink, at: [0, -0.5, 0] });
    else kit.add(new T.CylinderGeometry(0.5, 0.5, 1, p.far ? 5 : 14), { color: '#eceae4', rough: 0.3 });
    const mesh = p.small(kit);
    group.add(mesh);
    return (from, to) => {
      mesh.position.copy(from).lerp(to, 0.5);
      mesh.scale.set(thick * 2.6 * k, from.distanceTo(to), thick * (m.truss ? 0.5 : 0.8) * k);
      mesh.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize());
    };
  };
  const long = bar(1),
    post = m.truss && !p.far && bar(0.6),
    // under the wing at s, a little inside its skin
    under = (B, s) => new T.Vector3(m.lead(s) - m.chord(s) * 0.36, m.rise(s) + m.lift(B, s) - (m.truss ? 0 : 0.06), side * m.b * s),
    low = new T.Vector3(-m.root * 0.12, -m.wy - m.r * (m.truss ? 0.62 : 0.42), side * m.r * (m.truss ? 0.74 : 0.86));
  const follow = (B) => {
    const high = under(B, s);
    long(low, high);
    if (post) post(low.clone().lerp(high, 0.6), under(B, s * 0.62));
  };
  return { mesh: group, follow };
}

// How high the hinge of a folding tip is: just under the top of the wing
const hingeY = (m) => wingPoint(m, FOLD, 0.35, 0.8)[1];

function wingPaint(p, braced) {
  const { m, d } = p,
    [flapIn, flapOut] = flapSpan(m),
    props = m.mount === 'wing' && !m.jet && !m.store ? m.es.map((s) => s * m.b) : []; // for the soot behind each engine
  return p.paint('wing', {
    uB: m.b,
    uBm: m.b,
    uBend: 0,
    uFlap: 0,
    uAileron: 0,
    uFold: 0,
    uFoldAt: new T.Vector2(m.b * FOLD, hingeY(m)),
    uStress: 0,
    uBoot: m.jet ? 0 : 1,
    uFlapIn: flapIn,
    uFlapOut: flapOut,
    uWalk: Math.min(0.3, m.es[0]),
    uBrace: d.brace ? 1 : 0,
    uChord: m.root,
    uSpare: m.build === 'spare' || (m.strong && !braced) ? 1 : 0,
    uOpen: m.build === 'open' ? 1 : 0,
    uReal: p.far ? 0 : 1,
    uJet: m.jet ? 1 : 0,
    uInk: inksFor(p),
    uEz: new T.Vector4(props[0] || 0, props[1] || 0, 0, 0),
  });
}

// One whole wing with everything that hangs on it. `engine` is the function from engineMaker.
export function addWing(p, side, engine) {
  const { m, d, group } = p,
    { b, er, el, root, jet } = m;
  const w = group(p.plane, m.wx, m.wy, 0),
    braced = m.truss || (m.strong && !m.low && m.wing === 'straight' && b < 17),
    paint = wingPaint(p, braced),
    mesh = p.mesh(wingGeometry(m, side, p.far), paint);
  mesh.customDepthMaterial = paint.userData.shadow; // so the shadow bends too
  mesh.frustumCulled = false;
  w.add(mesh);

  const engines = m.mount === 'wing' ? m.es.map((s) => ({ s, g: engine(w, side, 'wing', s) })) : [],
    tankR = 0.13 + Math.cbrt(d.fuel) * 0.021,
    tk = group(w),
    tipOut = m.tip === 'tank' ? tankR * 0.55 : m.chord(1) * 0.06,
    ribs = []; // other things that ride on the bending wing
  tk.add(wingTip(p, side, tankR));
  if (m.tip !== 'tank' && !jet && !m.store) {
    const pod = { s: clamp(m.es.at(-1) + 0.24, 0, m.tip === 'fold' ? FOLD - 0.05 : 0.82), g: group(w) };
    pod.g.add(fuelPod(p, pod.s, tankR * 0.62));
    ribs.push(pod);
  }
  const brace = braced ? strut(p, side) : null;
  if (brace) w.add(brace.mesh);

  // moves something fixed at s along the wing to where the bend B has taken it
  const ride = (g, s, B, x = 0, y = 0) => {
    const slope = m.slope(B, s),
      lift = m.lift(B, s);
    g.position.set(x, m.rise(s) + lift + y, side * (s * b - slope * lift * 0.3));
    g.rotation.x = -side * Math.atan(slope);
  };
  const engineX = (s) =>
    jet ? m.lead(s) - m.chord(s) * 0.12 + el * 0.34 : m.lead(s) - m.chord(s) * 0.5 + (el * 0.5 + root * 0.62) * 0.72;

  const wing = {
    w,
    side,
    mesh,
    tk,
    e: engines[0]?.g || group(w),
    st: brace?.mesh,
    engines,
    ribs,
    snapped: 0,
    bend: 0,
    // a group that rides on the wing at s
    rib(s) {
      let rib = ribs.find((q) => q.s === s);
      if (!rib) {
        rib = { s, g: group(w) };
        ribs.push(rib);
        ride(rib.g, s, wing.bend);
      }
      return rib.g;
    },
    // k: 0 with the tips flat, 1 with them folded up to fit between other planes
    fold(k) {
      paint.userData.u.uFold.value = k * 1.4;
      wing.set(wing.bend);
    },
    // B: how far the tip has bent up, in metres. Parts torn off with the tip no longer hang on w.
    set(B) {
      wing.bend = B;
      paint.userData.u.uBend.value = B;
      for (const { s, g } of engines) if (g.parent === w) ride(g, s, B, engineX(s), jet ? -m.drop : -er * 0.55);
      if (tk.parent === w) {
        ride(tk, 1, B);
        tk.position.z += side * tipOut;
        const up = paint.userData.u.uFold.value;
        if (up) {
          // the light on the end goes up with it
          const [z0, y0] = [b * FOLD, hingeY(m)],
            [dz, dy] = [b + tipOut - z0, m.rise(1) - y0];
          tk.position.set(0, y0 + dz * Math.sin(up) + dy * Math.cos(up) + m.lift(B, FOLD), side * (z0 + dz * Math.cos(up) - dy * Math.sin(up)));
          tk.rotation.x -= side * up;
        }
      }
      for (const { s, g, flat } of ribs) if (g.parent === w) flat ? (g.position.y = m.lift(B, s)) : ride(g, s, B);
      if (brace?.mesh.parent === w) brace.follow(B);
    },
  };
  return wing;
}
