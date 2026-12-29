// Engines: propeller engines on the wing, and jets on a pylon, on the tail or in the fin.
import * as T from 'three';
import { Kit, clamp, curve, lerp, loft, skinOf, turned } from './geo.js';
import { INK, part } from './models.js';
import { parts } from './paint.js';

const STEEL = { color: '#b9bdc3', metal: 0.95, rough: 0.3 },
  BURNT = { color: '#6d6358', metal: 0.9, rough: 0.42 },
  DARK = { color: '#111317', rough: 0.8 };

// ---- propellers ----
function bladeShape(kind, R, hub, far) {
  const paddle = kind === 'paddle',
    rings = [];
  const chord = paddle
    ? curve([0, 0.15, 0.4, 0.7, 0.92, 1], [0.075, 0.1, 0.165, 0.175, 0.15, 0.1])
    : curve([0, 0.15, 0.4, 0.7, 0.9, 1], [0.07, 0.1, 0.2, 0.19, 0.115, 0.03]);
  const back = paddle ? () => 0 : curve([0, 0.35, 0.7, 1], [0, -0.035, 0.01, 0.17]); // curved blades sweep back at the tip
  // the doubled steps near the end keep the painted tip's edges sharp
  const round = far ? 4 : 10;
  for (const v of far ? [0, 0.4, 0.86, 0.901, 1] : [0, 0.06, 0.14, 0.24, 0.36, 0.48, 0.6, 0.7, 0.8, 0.859, 0.861, 0.899, 0.901, 0.95, 0.98, 1]) {
    const y = v < 0.8 ? lerp(hub, R * 0.8, v / 0.8) : R * v,
      u = (y - hub) / (R - hub),
      c = chord(u) * R,
      tw = lerp(1.02, 0.34, u ** 0.8),
      t = lerp(0.3, 0.055, Math.min(1, u * 1.6)) * c * (u < 0.12 ? 1.5 : 1);
    rings.push(
      Array.from({ length: round }, (_, j) => {
        const a = (j / round) * Math.PI * 2,
          p = Math.cos(a) * c * 0.5 - back(u) * R,
          q = Math.sin(a) * t * 0.5 * (1 + 0.35 * Math.cos(a));
        return [q * Math.cos(tw) + p * Math.sin(tw), y, p * Math.cos(tw) - q * Math.sin(tw)];
      }),
    );
  }
  return loft(rings, { capEnd: true, flip: true });
}

// The blur you see when it's turning fast: a soft disc with a hint of each blade.
let blur;
export function blurDisc() {
  return (blur ||= new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {},
    vertexShader:
      'varying vec2 vQ; varying vec3 vK; attribute vec3 aInk; void main(){ vQ = uv * 2. - 1.; vK = aInk; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // aInk: blades, tip start, darkness
    fragmentShader: `varying vec2 vQ; varying vec3 vK;
      void main(){ float r = length(vQ), a = atan(vQ.y, vQ.x), b = pow(.5 + .5 * cos(a * vK.x), 3.);
        float tip = smoothstep(vK.y - .03, vK.y + .05, r), e = 1. - smoothstep(.985, 1., r), i = smoothstep(.13, .2, r);
        vec3 c = mix(vec3(.05, .055, .065), vec3(.95, .82, .45), tip);
        gl_FragColor = vec4(c, (.10 + .22 * b + tip * .07) * e * i * vK.z);
        #include <colorspace_fragment>
      }`,
  }));
}

// The shapes are made once and shared by every engine on the plane.
export function propellerShapes(p) {
  const { m, ink: inks } = p,
    { look, er, pr } = m,
    kit = p.kit(),
    hub = er * 0.34,
    model = !p.far && part('blade_' + look.blade);
  const cone = [
    [er * 1.02, 0.001],
    [er * 0.98, er * 0.1],
    [er * 0.84, er * 0.22],
    [er * 0.58, er * 0.33],
    [er * 0.25, er * 0.405],
    [-er * 0.06, er * 0.43],
    [-er * 0.12, er * 0.42],
  ];
  const b = bladeShape(look.blade, pr, hub, p.far),
    ink = look.blade === 'paddle' ? '#3a3f47' : '#1c1f24';
  if (model) {
    const own = [...inks];
    if (look.electric) own[INK.tip] = [0.02, 0.55, 0.81, 0, 0.4];
    for (let i = 0; i < look.blades; i++)
      kit.put(model, { inks: own, scale: pr, at: [er * 0.17, 0, 0], rot: [(i / look.blades) * Math.PI * 2, 0, 0] });
  } else
    for (let i = 0; i < look.blades; i++)
    kit.add(b, {
      rough: 0.42,
      metal: look.blade === 'paddle' ? 0.55 : 0.1,
      rot: [(i / look.blades) * Math.PI * 2, 0, 0],
      at: [er * 0.16, 0, 0],
      paint: (x, y) =>
        y > pr * 0.9
          ? look.electric
            ? '#27c4e8'
            : '#f2c230'
          : y > pr * 0.86 && look.blade === 'paddle'
            ? '#f4f4f0'
            : ink,
    });
  const nose = p.kit();
  if (model) nose.put(part('spinner_' + look.blades), { inks, scale: er });
  else nose.add(turned(cone, p.far ? 8 : 24), { color: m.colors[0], rough: 0.22 });
  return [kit.geometry(), nose.geometry(), discShape(pr, look.blades)];
}
function discShape(R, blades) {
  const g = new T.PlaneGeometry(R * 2, R * 2);
  g.rotateY(Math.PI / 2);
  g.setAttribute('aInk', new T.Float32BufferAttribute(Array.from({ length: 4 }, () => [blades, 0.9, 1]).flat(), 3));
  return g;
}
export function propeller(shapes, material, m) {
  const g = new T.Group(),
    turning = new T.Group(),
    { er } = m,
    blades = new T.Mesh(shapes[0], material),
    spinner = new T.Mesh(shapes[1], material);
  blades.castShadow = spinner.castShadow = true;
  turning.add(blades, spinner);
  const disc = new T.Mesh(shapes[2], blurDisc());
  disc.position.x = er * 0.18;
  disc.visible = false;
  disc.renderOrder = 2;
  g.add(turning, disc);
  return { g, turning, blades, spinner, disc };
}

// ---- the cover round a propeller engine ----
// Blender's cowl, with its tail pulled out as far as this wing needs.
function cowl(m, side) {
  const { er, el } = m,
    model = part('cowl_' + m.engine),
    { long, rigid } = model.about,
    front = el * 0.56,
    len = front + el * 0.5 + m.root * 0.62,
    k = (len / er - rigid) / (long - rigid),
    fit = (p) => {
      if (p[0] < -rigid) p[0] = -rigid + (p[0] + rigid) * k;
    };
  const uv = (x, y, z) => [(front - x) / len, Math.atan2(z * side, y) / (Math.PI * 2) + 0.5];
  return { front, len, fit, geometry: skinOf(model, { at: [front, 0, 0], scale: [er, er, er * side], fit, uv }) };
}

export function propPod(m, low) {
  const { er, el } = m,
    n = low ? 8 : 22,
    flat = m.look.flat,
    sides = low ? 12 : 28;
  const front = el * 0.56,
    back = -(el * 0.5 + m.root * 0.62),
    len = front - back;
  const hh = curve([0, 0.06, 0.2, 0.4, 0.62, 0.85, 1], [0.58, 0.78, 0.98, 1.02, 0.86, 0.42, 0.06]),
    ww = curve(
      [0, 0.06, 0.2, 0.4, 0.62, 0.85, 1],
      flat ? [0.72, 0.98, 1.16, 1.1, 0.8, 0.36, 0.04] : [0.52, 0.68, 0.84, 0.86, 0.74, 0.38, 0.04],
    );
  const cy = curve([0, 0.2, 0.6, 1], [0, -0.1, 0.08, 0.42]),
    rings = [],
    uv = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) ** 1.25,
      x = front - u * len,
      P = [],
      U = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        sq = (v) => Math.sign(v) * Math.abs(v) ** 0.86;
      P.push([x, (cy(u) + sq(c) * hh(u)) * er, sq(s) * ww(u) * er]);
      U.push([u, j / sides]);
    }
    rings.push(P);
    uv.push(U);
  }
  return { geometry: loft(rings, { uv, capStart: true, capEnd: true }), front, len };
}

export function propExtras(kit, m, side) {
  const { er, el, look } = m,
    front = el * 0.56;
  // the chin that breathes
  const lip = Array.from({ length: 7 }, (_, i) => {
    const u = i / 6,
      k = lerp(0.3, 0.2, u ** 2);
    return Array.from({ length: 16 }, (_, j) => {
      const a = (j / 16) * Math.PI * 2;
      return [
        front + er * 0.1 - u * er * 1.3,
        -er * (0.62 + 0.16 * (1 - u)) + Math.cos(a) * er * k * 0.62,
        Math.sin(a) * er * k * 1.5,
      ];
    });
  });
  kit.add(loft(lip), { color: '#e9e7e0', rough: 0.3 });
  const hole = new T.CircleGeometry(1, 18);
  hole.rotateY(Math.PI / 2);
  kit.add(hole, { ...DARK, at: [front + er * 0.085, -er * 0.78, 0], scale: [1, er * 0.155, er * 0.38] });
  const rim = new T.TorusGeometry(1, 0.09, 6, 22);
  rim.rotateY(Math.PI / 2);
  kit.add(rim, { ...STEEL, at: [front + er * 0.1, -er * 0.78, 0], scale: [er * 0.5, er * 0.185, er * 0.44] });
  if (look.electric)
    for (let i = 0; i < 5; i++)
      kit.add(new T.BoxGeometry(er * 0.5, er * 0.035, er * 0.02), {
        ...DARK,
        at: [front - er * 1.0, er * (0.28 - i * 0.1), side * er * 0.8],
      });
  else {
    // exhaust pipes on the outer side
    const x = front - er * (look.flat ? 1.1 : 1.9),
      g = turned(
        [
          [er * 0.3, er * 0.15],
          [-er * 0.35, er * 0.17],
          [-er * 0.38, er * 0.15],
          [-er * 0.1, er * 0.13],
        ],
        14,
      );
    for (const s of look.flat ? [-1, 1] : [side]) {
      kit.add(g, { ...BURNT, at: [x, er * 0.22, s * er * 0.84], rot: [0, s * -0.42, 0] });
      const c = new T.CircleGeometry(er * 0.13, 12);
      c.rotateY(-Math.PI / 2);
      kit.add(c, { ...DARK, at: [x - er * 0.2, er * 0.22, s * er * 0.93], rot: [0, s * -0.42, 0] });
    }
  }
}

// ---- jets ----
// Outer cover. x runs from the front lip back; everything is measured in fan radii.
export function jetPod(m, low) {
  const { er, el, look } = m,
    sides = low ? 10 : 48,
    thin = look.long > 4;
  const outer = thin
    ? [
        [0.0, 1.0],
        [0.012, 1.045],
        [0.035, 1.085],
        [0.08, 1.13],
        [0.18, 1.18],
        [0.4, 1.2],
        [0.65, 1.16],
        [0.85, 0.98],
        [1, 0.8],
      ]
    : [
        [0, 1.02],
        [0.01, 1.075],
        [0.03, 1.115],
        [0.08, 1.165],
        [0.2, 1.215],
        [0.42, 1.225],
        [0.65, 1.17],
        [0.85, 1.03],
        [1, 0.9],
      ];
  const inner = [
      [0.1, 0.97],
      [0.045, 0.955],
      [0.018, 0.97],
      [0.005, 0.995],
    ],
    prof = [...inner, ...outer],
    uv = [];
  const zig = (i, j) => (look.chevrons && i === prof.length - 1 ? [0, 0.5, 1, 0.5][j % 4] * -er * 0.16 : 0);
  const g = turned(
    prof.map(([x, y]) => [el * (0.5 - x), y * er]),
    sides,
    { edge: zig },
  );
  prof.forEach(([x], i) => {
    for (let j = 0; j < sides; j++) uv.push(i < inner.length ? 0 : x, j / sides);
  });
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}

export function jetInsides(kit, m) {
  const { er, el, look } = m,
    thin = look.long > 4,
    x = (u) => el * (0.5 - u);
  // the duct you look into, and the fan's outer guide
  kit.add(
    turned(
      [
        [x(0.1), er * 0.97],
        [x(0.17), er * 0.985],
        [x(0.17) - er * 0.3, er * 0.985],
      ],
      40,
      { inner: true },
    ),
    { color: '#7d838b', metal: 0.15, rough: 0.6 },
  );
  const back = new T.CircleGeometry(er * 0.98, 32);
  back.rotateY(Math.PI / 2);
  kit.add(back, { ...DARK, at: [x(0.17) - er * 0.3, 0, 0] });
  // the hot end
  const inside = turned(
    [
      [x(0.86), er * (thin ? 0.84 : 0.93)],
      [x(0.97), er * (thin ? 0.76 : 0.86)],
    ],
    36,
    { inner: true },
  );
  kit.add(inside, { ...DARK });
  if (thin) {
    const c = new T.CircleGeometry(er * 0.8, 28);
    c.rotateY(-Math.PI / 2);
    kit.add(c, { ...DARK, at: [x(0.93), 0, 0] });
    kit.add(
      turned(
        [
          [x(0.9), er * 0.34],
          [x(0.98), er * 0.28],
          [x(1.05), er * 0.02],
        ],
        20,
      ),
      BURNT,
    );
  } else {
    const c = new T.CircleGeometry(er * 0.9, 32);
    c.rotateY(-Math.PI / 2);
    kit.add(c, { ...DARK, at: [x(0.9), 0, 0] });
    kit.add(
      turned(
        [
          [x(0.84), er * 0.7],
          [x(1.0), er * 0.64],
          [x(1.16), er * 0.5],
          [x(1.17), er * 0.46],
          [x(1.08), er * 0.46],
        ],
        36,
      ),
      BURNT,
    );
    const d = new T.CircleGeometry(er * 0.47, 24);
    d.rotateY(-Math.PI / 2);
    kit.add(d, { ...DARK, at: [x(1.1), 0, 0] });
    kit.add(
      turned(
        [
          [x(1.08), er * 0.3],
          [x(1.18), er * 0.27],
          [x(1.34), er * 0.03],
        ],
        22,
      ),
      BURNT,
    );
  }
}

// The open fan in plain shapes, for the map and until Blender's has come: a slim cover, and bare blades in front of it.
const OPEN = { fan: 0.62, front: 0.4, back: -0.95 }; // the same as in tools/planes/later.py
function openPod(m, low) {
  const { er } = m;
  return turned(
    [
      [0.4, 0.4],
      [0.2, 0.47],
      [-0.1, 0.475],
      [-0.6, 0.42],
      [-0.95, 0.33],
      [-1.35, 0.04],
    ].map(([x, y]) => [x * er, y * er]),
    low ? 9 : 32,
  );
}
function openBlades(m, low) {
  const { er, look } = m,
    kit = new Kit(),
    n = low ? 6 : look.blades,
    wide = low ? 0.24 : 0.17;
  const b = loft(
    [0.3, 0.7, 1].map((u) => {
      const tw = 0.42 + 0.72 * u,
        c = (u < 1 ? wide : wide * 0.4) * er,
        back = u === 1 ? 0.15 * er : 0;
      return [
        [(c / 2 - back) * Math.cos(tw), u * er, (c / 2 - back) * Math.sin(tw)],
        [0.012 * er - back * Math.cos(tw), u * er, -0.012 * er - back * Math.sin(tw)],
        [(-c / 2 - back) * Math.cos(tw), u * er, (-c / 2 - back) * Math.sin(tw)],
      ];
    }),
  );
  for (let i = 0; i < n; i++) kit.add(b, { color: '#23262b', rough: 0.4, rot: [(i / n) * Math.PI * 2, 0, 0] });
  return kit.geometry();
}
const openNose = (m, low) =>
  new Kit()
    .add(turned([[0.4, 0.001], [0.29, 0.155], [0.055, 0.293], [-0.22, 0.34]].map(([x, y]) => [x * m.er, y * m.er]), low ? 8 : 28), { color: m.colors[0], rough: 0.25 })
    .geometry();

export function fan(m, low) {
  const { er, el, look } = m,
    kit = new Kit(),
    x = el * (0.5 - 0.17) - er * 0.04;
  const n = look.blades,
    wide = (1.75 * Math.PI * 2) / n,
    rings = [];
  for (let i = 0; i <= 6; i++) {
    const u = i / 6,
      R = lerp(0.26, 0.955, u) * er,
      tw = lerp(0.35, 1.05, u),
      c = wide * er * lerp(0.34, 0.62, u),
      sw = Math.sin(u * Math.PI) * -0.1 * er;
    rings.push([
      [(c / 2) * Math.cos(tw) + sw, R, (c / 2) * Math.sin(tw)],
      [sw + 0.02 * er, R, 0.015 * er],
      [(-c / 2) * Math.cos(tw) + sw, R, (-c / 2) * Math.sin(tw)],
      [sw - 0.02 * er, R, -0.015 * er],
    ]);
  }
  const b = loft(rings, { capEnd: true }),
    ink = look.long > 4 ? '#9aa0a8' : '#4b5059';
  if (low) {
    const c = new T.CircleGeometry(er * 0.97, 14);
    c.rotateY(Math.PI / 2);
    kit.add(c, { color: '#2b2f36', rough: 0.5, at: [x, 0, 0] });
    return kit.geometry(); // too small on the map to see the nose
  }
  for (let i = 0; i < n; i++)
    kit.add(b, { color: ink, metal: 0.85, rough: 0.34, rot: [(i / n) * Math.PI * 2, 0, 0], at: [x, 0, 0] });
  kit.add(
    turned(
      [
        [x + er * 0.46, 0.001],
        [x + er * 0.42, er * 0.07],
        [x + er * 0.28, er * 0.18],
        [x + er * 0.08, er * 0.26],
        [x - er * 0.1, er * 0.29],
      ],
      24,
    ),
    { color: '#3c4047', metal: 0.3, rough: 0.35 },
  );
  // the white swirl painted on the nose, so ground crew can see it turning
  const swirl = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16,
      a = u * 5.2,
      R = er * (0.05 + 0.19 * u),
      px = x + er * (0.455 - 0.37 * u ** 1.6),
      w = er * 0.022 * (1 + u);
    const p = (k) => [px + er * 0.012, Math.cos(a) * (R + k), Math.sin(a) * (R + k)];
    swirl.push([p(-w), p(w)]);
  }
  kit.add(loft(swirl, { closed: false }), { color: '#f7f7f4', rough: 0.4 });
  kit.add(loft(swirl, { closed: false, flip: true }), { color: '#f7f7f4', rough: 0.4 });
  return kit.geometry();
}

// The arm that holds a jet under the wing at s: it grows out of the cover's back, meets the front edge, and ends in a fairing
// behind the engine. Built from slices, front to back, each with a top, a bottom and a width.
export function wingPylon(m, s, low) {
  const { el, drop } = m,
    { open } = m.look,
    er = open ? m.er * 0.44 : m.er, // the cover it grows out of
    c = m.chord(s),
    edge = c * 0.12 - el * 0.34, // the wing's front edge, seen from the middle of the engine
    front = open ? Math.max(-er * 0.2, Math.min(er * 0.6, edge + er * 0.8)) : Math.max(el * 0.24, edge + er * 0.5),
    back = Math.min(edge, front) - c * 0.66,
    hollow = -el * 0.42, // behind here it reaches down to the engine's core
    n = low ? 7 : 18,
    sides = low ? 8 : 20,
    rings = [],
    uv = [];
  const ease = (v) => v * v * (3 - 2 * v),
    part01 = (v) => Math.min(1, Math.max(0, v));
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      x = lerp(front, back, u),
      top = lerp(er * 1.1, drop + c * 0.012, ease(part01((front - x) / Math.max(front - edge, er * 0.4)))),
      under = x > hollow ? er * 1.04 : lerp(er * 0.62, drop - c * 0.02, part01((hollow - x) / (hollow - back)) ** 1.3),
      wide = m.er * (open ? 0.09 : 0.14) * Math.min(1, Math.sqrt(u * 5) + 0.05) * (1 - 0.86 * part01((u - 0.45) / 0.55) ** 1.7),
      mid = (top + under) / 2,
      high = Math.max((top - under) / 2, er * 0.01),
      soft = Math.min(1, wide / high); // round corners, flat sides
    const P = [],
      U = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2,
        up = Math.cos(a),
        out = Math.sin(a),
        flat = (v, k) => Math.sign(v) * Math.abs(v) ** k;
      P.push([x, mid + flat(up, 0.35 + 0.65 * soft) * high, flat(out, 0.6) * wide]);
      U.push([0.64 + 0.2 * u, 0.5 + up * 0.1]);
    }
    rings.push(P);
    uv.push(U);
  }
  return loft(rings, { uv, capStart: true, capEnd: true });
}

// The strut that holds a jet to the body.
export function pylon(m, up, reach) {
  const { el } = m,
    { open } = m.look,
    er = open ? m.er * 0.44 : m.er,
    rings = [];
  for (let i = 0; i <= 4; i++) {
    const v = i / 4,
      y = lerp(er * 1.02, up, v),
      a = lerp(open ? er * 0.5 : el * 0.22, -reach * 0.12, v),
      b = lerp(open ? -er * 1.7 : -el * 0.46, -reach * 0.82, v),
      t = er * 0.11;
    rings.push(
      Array.from({ length: 12 }, (_, j) => {
        const k = (j / 12) * Math.PI * 2;
        return [lerp(a, b, (1 - Math.cos(k)) / 2), y, Math.sin(k) * t * (1.15 - 0.35 * Math.cos(k + 0.5))];
      }),
    );
  }
  return loft(rings);
}

// What the third jet stands on: a low wall from the roof of the body up to its cover.
function stand(m, low) {
  const { er, third } = m,
    n = low ? 5 : 14,
    sides = low ? 8 : 16,
    front = third.front - er * 0.55,
    back = third.back + (third.front - third.back) * 0.2,
    rings = [],
    uv = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      x = lerp(front, back, u),
      [cy, high] = m.section(x),
      foot = cy + high * 0.9 - third.y,
      wide = er * 0.42 * Math.sqrt(Math.max(0.002, u * 4 < 1 ? 1 - (1 - u * 4) ** 2 : 1 - ((u - 0.25) / 0.75) ** 2 * 0.96)),
      P = [],
      U = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2,
        up = Math.cos(a);
      P.push([x - third.x, lerp(foot, -er * 1.03, (Math.sign(up) * Math.abs(up) ** 0.4 + 1) / 2), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.6 * wide]);
      U.push([0.64 + 0.2 * u, 0.5 + up * 0.1]);
    }
    rings.push(P);
    uv.push(U);
  }
  return loft(rings, { uv, capStart: true, capEnd: true });
}

// Makes a jet's cover longer by pulling its middle apart. The mouth, the fan and the hot end keep their shape.
function longer(g, m) {
  const { more } = m.third,
    a = m.el / 2 - m.er, // from here forward it's all mouth and fan
    b = Math.min(a - m.er * 0.1, -m.el * 0.3), // and from here back it's all exhaust
    { array } = g.attributes.position;
  for (let i = 0; i < array.length; i += 3) array[i] += more * (clamp((array[i] - b) / (a - b), 0, 1) - 0.5);
  return g;
}

// Gives you a function that puts one engine on the plane. hold: 'wing', 'body', 'top' (on the roof, under the fin) or null (in the fin). s: how far out on the wing.
export function engineMaker(p) {
  const { m, far, mesh, group } = p,
    { er, el, root, r } = m;
  const cover = p.paint('pod', {
    uLen: m.look.open ? er * (OPEN.front - OPEN.back) : m.jet ? el : el * 1.06 + root * 0.62,
    uJet: m.jet ? 1 : 0,
    uElec: m.look.electric ? 1 : 0,
    uR: m.look.open ? m.pod : er,
  });
  // every engine on the plane shares its shapes
  const shared = {},
    once = (key, make) => (shared[key] ||= make());
  const insides = () => {
    const kit = new Kit();
    jetInsides(kit, m);
    return kit.geometry();
  };

  // Blender's jet: the cover, what's inside it, and the fan
  const made = m.jet && !far && part('jet_' + m.engine);
  // How far back a point is, for the paint. The inside of the mouth counts as the metal lip.
  const skinAt = (x, out) => (out < 0.99 && x > 0.38 ? 0 : 0.5 - x);
  const jetSkin = () =>
    skinOf(made, {
      scale: er,
      uv: (x, y, z) => [
        m.look.open ? (OPEN.front - x / er) / (OPEN.front - OPEN.back) : skinAt(x / el, Math.hypot(y, z) / er),
        Math.atan2(z, y) / (Math.PI * 2) + 0.5,
      ],
    });
  const jetBits = () => p.kit().put(part(`jet_${m.engine}_bits`), { inks: p.ink, scale: er }).geometry();
  const jetFan = (alone) => {
    const kit = p.kit(),
      { blades } = m.look;
    for (let i = 0; i < blades; i++)
      kit.put(part('fan_' + m.engine), { inks: p.ink, scale: er, rot: [(i / blades) * Math.PI * 2, 0, 0] });
    return (alone ? kit : kit.put(part('nose_' + m.engine), { inks: p.ink, scale: er })).geometry();
  };

  function jet(e, side, hold, s) {
    const turning = group(e),
      { open } = m.look;
    const pod = () => (made ? jetSkin() : open ? openPod(m, far) : jetPod(m, far)),
      inner = made ? jetBits : insides,
      top = hold === 'top';
    e.add(mesh(top ? longer(pod(), m) : once('pod', pod), cover));
    if (!far && (made || !open)) e.add(mesh(top ? longer(inner(), m) : once('insides', inner), parts()));
    if (open) bareFan(e, turning);
    else {
    const blades = once('fan', () => (made ? jetFan() : fan(m, far)));
    if (made) turning.position.set(made.about.fan * er, made.about.down * er, 0);
    if (top) turning.position.x += m.third.more / 2;
    turning.add(mesh(blades, parts(), false));
    p.props.push({ pr: turning, jet: true, speed: 0 });
    }
    if (top) e.add(mesh(stand(m, far), cover));
    if (hold === 'wing') e.add(mesh(wingPylon(m, s, far), cover));
    if (hold === 'body') {
      const strut = pylon(m, er * 1.45 + r * 0.3, el * 0.32);
      strut.rotateX((-side * Math.PI) / 2);
      e.add(mesh(strut, cover));
    }
  }

  // Bare blades, a cap that turns with them, and the blur they make at speed
  function bareFan(e, turning) {
    const blades = mesh(once('fan', () => (made ? jetFan(true) : openBlades(m, far))), parts()),
      nose = once('nose', () => (made ? p.kit().put(part('nose_' + m.engine), { inks: p.ink, scale: er }).geometry() : openNose(m, far))),
      disc = mesh(once('disc', () => discShape(er, m.look.blades)), blurDisc(), false);
    turning.position.x = OPEN.fan * er;
    turning.add(blades, mesh(nose, parts()));
    disc.position.x = OPEN.fan * er;
    disc.visible = false;
    disc.renderOrder = 2;
    e.add(disc);
    p.props.push({ pr: turning, blades, disc, jet: true, speed: 0 });
  }

  function turboprop(e, side) {
    const model = !far && part('cowl_' + m.engine),
      pod = once('pod' + (model ? side : ''), () => (model ? cowl(m, side) : propPod(m, far))),
      shapes = once('prop', () => propellerShapes(p)),
      prop = propeller(shapes, parts(), m);
    e.add(mesh(pod.geometry, cover));
    if (!far) {
      const kit = p.kit();
      if (model) kit.put(part(`cowl_${m.engine}_bits`), { inks: p.ink, at: [pod.front, 0, 0], scale: [er, er, er * side], fit: pod.fit });
      else propExtras(kit, m, side);
      e.add(p.small(kit));
    }
    p.own.push(...shapes);
    prop.g.position.x = pod.front + er * 0.02;
    e.add(prop.g);
    p.props.push({ pr: prop.turning, blades: prop.blades, disc: prop.disc, speed: 0 });
  }

  return (parent, side, hold, s) => {
    const e = group(parent);
    m.jet ? jet(e, side, hold, s) : turboprop(e, side);
    p.engines.push(e);
    return e;
  };
}
