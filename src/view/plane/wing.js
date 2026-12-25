// The wings: one smooth skin each, with real flaps, tips and tracks.
import * as T from 'three';
import { Kit, clamp, lerp, loft, turned } from './geo.js';

const CREAM = '#f3f1ea';
const yt = (x) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
const camber = (x, k) => k * 4 * x * (1 - x) * (1 - 0.3 * x);
const CH = (n) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((i / n) * Math.PI)) / 2);
const FLAP = 0.71; // where the flap starts, front to back

// Where on the wing (s: root 0 to tip 1, c: front 0 to back 1, over: +1 top skin, -1 bottom).
export function wingPoint(m, s, c, over, side = 1) {
  const ch = m.chord(s),
    k = m.wing === 'straight' ? 0.022 : 0.014;
  return [m.lead(s) - c * ch, m.rise(s) + (camber(c, k) + over * yt(c) * m.thick(s)) * ch, side * s * m.b];
}

export function wingSkin(m, side, low) {
  const cs = CH(low ? 6 : 15),
    secs = [],
    n = low ? 7 : 26,
    { b, tip } = m,
    k = m.wing === 'straight' ? 0.022 : 0.014;
  for (let i = 0; i <= n; i++) {
    const s = (i / n) ** 0.92;
    secs.push({ s, x: m.lead(s), y: m.rise(s), z: s * b, c: m.chord(s), t: m.thick(s), a: 0 });
  }
  const last = secs.at(-1);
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
  } else if (tip === 'raked') {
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
    for (const [u, q] of [
      [0.35, 0.94],
      [0.7, 0.78],
      [0.92, 0.5],
      [1, 0.18],
    ])
      secs.push({
        ...last,
        z: last.z + u * last.c * 0.1,
        t: last.t * q,
        x: last.x - (1 - q) * last.c * 0.06,
        c: last.c * (1 - (1 - q) * 0.1),
      });
  const rings = [],
    uv = [];
  for (const q of secs) {
    const P = [],
      U = [],
      pt = (c, o) => {
        const t = (camber(c, k) + o * yt(c) * q.t) * q.c;
        P.push([q.x - c * q.c, q.y + Math.cos(q.a) * t, side * (q.z - Math.sin(q.a) * t)]);
        U.push([c, q.z]);
      };
    for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
    for (let j = 1; j < cs.length; j++) pt(cs[j], -1);
    rings.push(P);
    uv.push(U);
  }
  return loft(rings, { uv, closed: false, flip: side < 0, capEnd: true });
}

// One flap. It hides inside the back of the wing until it slides out and tips down.
function flapPiece(m, side, s0, s1, low) {
  const n = low ? 2 : 8,
    cs = CH(low ? 4 : 8),
    rings = [],
    uv = [],
    hinge = [];
  for (let i = 0; i <= n; i++) {
    const s = lerp(s0, s1, i / n),
      c = m.chord(s) * (1 - FLAP) * 0.985,
      [hx, hy] = wingPoint(m, s, FLAP, 0),
      end = wingPoint(m, s, 0.985, 0),
      P = [],
      U = [];
    const pt = (u, o) => {
      P.push([hx - u * c, lerp(hy, end[1], u) + o * yt(u) * m.thick(s) * 0.42 * m.chord(s), side * s * m.b]);
      U.push([lerp(FLAP + 0.04, 1, u), s * m.b]);
      hinge.push(hx, hy - m.thick(s) * m.chord(s) * 0.3, 1);
    };
    for (let j = cs.length - 1; j >= 0; j--) pt(cs[j], 1);
    for (let j = 1; j < cs.length; j++) pt(cs[j], -1);
    rings.push(P);
    uv.push(U);
  }
  const g = loft(rings, { uv, closed: false, flip: side < 0, capStart: true, capEnd: true });
  // the flat ends turn round the same hinge as the ring they close
  for (const at of [0, rings.length - 1])
    for (let j = 0; j <= rings[0].length; j++)
      hinge.push(...hinge.slice(at * rings[0].length * 3, at * rings[0].length * 3 + 3));
  g.setAttribute('aHinge', new T.Float32BufferAttribute(hinge, 3));
  return g;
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
  return [s0, m.flaps ? 0.74 : 0.62];
};

export function wingGeometry(m, side, low) {
  const list = [wingSkin(m, side, low)],
    [s0, s1] = flapSpan(m),
    kink = m.wing === 'straight' ? null : 0.37;
  if (kink && !low) list.push(flapPiece(m, side, s0, kink - 0.01, low), flapPiece(m, side, kink + 0.01, s1, low));
  else if (!low) list.push(flapPiece(m, side, s0, s1, low));
  if (!low && (m.flaps || m.jet)) {
    const n = m.wing === 'straight' ? 3 : 3,
      fuel = m.jet ? Math.cbrt(m.d.fuel / Math.max(20, m.S)) * 0.028 * m.size : 0;
    for (let i = 0; i < n; i++) list.push(track(m, side, lerp(s0 + 0.09, s1 - 0.03, (i + 0.35) / (n - 0.3)), fuel));
  }
  return join(list);
}

// Several skins, one draw call.
export function join(list) {
  const P = [],
    N = [],
    U = [],
    H = [],
    I = [];
  for (const g of list) {
    const o = P.length / 3,
      a = g.attributes,
      n = a.position.count;
    for (const v of a.position.array) P.push(v);
    for (const v of a.normal.array) N.push(v);
    for (const v of a.uv.array) U.push(v);
    if (a.aHinge) for (const v of a.aHinge.array) H.push(v);
    else for (let i = 0; i < n * 3; i++) H.push(0);
    for (const i of g.index.array) I.push(o + i);
  }
  const g = new T.BufferGeometry();
  for (const [k, v, s] of [
    ['position', P, 3],
    ['normal', N, 3],
    ['uv', U, 2],
    ['aHinge', H, 3],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(v, s));
  g.setIndex(I);
  return g;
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
  kit.add(new T.SphereGeometry((tank ? 0.07 : 0.05) * m.size, 10, 8), {
    color: side > 0 ? '#12c25a' : '#f0271c',
    rough: 0.1,
    at: tank ? [x + R * 4.4, 0, R * 0.2 * side] : [x + chord * 0.39, 0, 0],
    scale: [1.7, 0.8, 0.8],
  });
  if (tank) {
    const band = (at) => (Math.abs(at - R * 1.3) < R * 0.32 ? CREAM : main);
    kit.add(drop(R, 4.5, 5.4, 0.4, 0.96, far ? 10 : 24), { color: main, rough: 0.22, at: [x, 0, 0], paint: band });
    const fin = new T.BoxGeometry(R * 1.8, R * 0.07, R * 1.1);
    kit.add(fin, { color: CREAM, rough: 0.3, at: [x - R * 4.4, 0, side * R * 0.7], rot: [0, side * 0.25, 0] });
  }
  return p.small(kit);
}

// Planes without tip tanks carry the fuel you add in a pod under each wing.
function fuelPod(p, s, R) {
  const { m, far } = p,
    kit = new Kit(),
    c = m.chord(s),
    paint = (x) => (x > R * 2.2 ? m.colors[0] : CREAM);
  const at = [m.lead(s) - c * 0.42, -R * 1.05 - c * 0.05, 0];
  kit.add(drop(R, 4.6, 5.6, 0.36, 0.95, far ? 9 : 22), { color: CREAM, rough: 0.24, at, paint });
  const post = new T.BoxGeometry(c * 0.5, R * 0.7 + c * 0.06, 0.05);
  kit.add(post, { color: CREAM, rough: 0.3, at: [m.lead(s) - c * 0.4, -R * 0.3 - c * 0.03, 0] });
  return p.small(kit);
}

// The brace under a strong, small wing. It follows the wing as it bends.
function strut(p, side) {
  const { m } = p,
    kit = new Kit(),
    s = 0.52,
    thick = 0.11 + m.d.frame * 0.05,
    up = new T.Vector3(0, 1, 0);
  kit.add(new T.CylinderGeometry(0.5, 0.5, 1, 14), { color: '#eceae4', rough: 0.3 });
  const mesh = p.small(kit);
  const follow = (B) => {
    const low = new T.Vector3(-m.root * 0.12, -m.wy - m.r * 0.42, side * m.r * 0.86),
      high = new T.Vector3(m.lead(s) - m.chord(s) * 0.36, m.rise(s) + m.lift(B, s) - 0.06, side * m.b * s);
    mesh.position.copy(low).lerp(high, 0.5);
    mesh.scale.set(thick * 2.6, low.distanceTo(high), thick * 0.8);
    mesh.quaternion.setFromUnitVectors(up, high.sub(low).normalize());
  };
  return { mesh, follow };
}

function wingPaint(p, braced) {
  const { m, d } = p,
    [flapIn, flapOut] = flapSpan(m),
    props = m.mount === 'wing' && !m.jet ? m.es.map((s) => s * m.b) : []; // for the soot behind each engine
  return p.paint('wing', {
    uB: m.b,
    uBm: m.b,
    uBend: 0,
    uFlap: 0,
    uStress: 0,
    uBoot: m.jet ? 0 : 1,
    uFlapIn: flapIn,
    uFlapOut: flapOut,
    uWalk: Math.min(0.3, m.es[0]),
    uBrace: d.brace ? 1 : 0,
    uChord: m.root,
    uSpare: m.build === 'spare' || (m.strong && !braced) ? 1 : 0,
    uOpen: m.build === 'open' ? 1 : 0,
    uEz: new T.Vector4(props[0] || 0, props[1] || 0, 0, 0),
  });
}

// One whole wing with everything that hangs on it. `engine` is the function from engineMaker.
export function addWing(p, side, engine) {
  const { m, d, group } = p,
    { b, er, el, root, jet } = m;
  const w = group(p.plane, m.wx, m.wy, 0),
    braced = m.strong && !m.low && m.wing === 'straight' && b < 17,
    paint = wingPaint(p, braced),
    mesh = p.mesh(wingGeometry(m, side, p.far), paint);
  mesh.customDepthMaterial = paint.userData.shadow; // so the shadow bends too
  mesh.frustumCulled = false;
  w.add(mesh);

  const engines = m.mount === 'wing' ? m.es.map((s) => ({ s, g: engine(w, side, 'wing') })) : [],
    tankR = 0.13 + Math.cbrt(d.fuel) * 0.021,
    tk = group(w),
    tipOut = m.tip === 'tank' ? tankR * 0.55 : m.chord(1) * 0.06,
    ribs = []; // other things that ride on the bending wing
  tk.add(wingTip(p, side, tankR));
  if (m.tip !== 'tank' && !jet) {
    const pod = { s: clamp(m.es.at(-1) + 0.24, 0, 0.82), g: group(w) };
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
    // B: how far the tip has bent up, in metres. Parts torn off with the tip no longer hang on w.
    set(B) {
      wing.bend = B;
      paint.userData.u.uBend.value = B;
      for (const { s, g } of engines) if (g.parent === w) ride(g, s, B, engineX(s), jet ? -m.drop : -er * 0.55);
      if (tk.parent === w) {
        ride(tk, 1, B);
        tk.position.z += side * tipOut;
      }
      for (const { s, g, flat } of ribs) if (g.parent === w) flat ? (g.position.y = m.lift(B, s)) : ride(g, s, B);
      brace?.follow(B);
    },
  };
  return wing;
}
