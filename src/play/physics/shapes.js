// What a plane and its pieces weigh, where they touch the ground, and where the air pushes on them, worked out from the same
// measurements the 3D plane is built from (view/plane/shape.js). body.js moves them.
import * as THREE from 'three';
import { lerp } from '../../util.js';

const at = (x, y, z) => new THREE.Vector3(x, y, z);
const middle = (points) => points.reduce((sum, p) => sum.add(p), at(0, 0, 0)).divideScalar(points.length);
const FLAT = at(0, 1, 0),
  UPRIGHT = at(0, 0, 1);

// Where each part's weight goes, as a share of the plane
const WING = 0.17, // each, with its engine and fuel
  BODY = 0.6;

// Part of a wing, from s0 (0 at the root) to s1 (1 at the tip), measured from the plane's middle. bend: how far the tip is up.
export function wingShape(m, mass, side, s0, s1, bend = 0) {
  const points = [],
    panels = [],
    mid = (s, c) => at(m.wx + m.lead(s) - m.chord(s) * c, m.wy + m.rise(s) + m.lift(bend, s), side * s * m.b);
  for (const s of [s0, (s0 + s1) / 2, s1]) for (const c of [0.02, 0.98]) points.push(mid(s, c));
  const n = 3;
  for (let i = 0; i < n; i++) {
    const s = s0 + ((i + 0.5) / n) * (s1 - s0),
      tilt = Math.atan(m.slope(bend, s));
    panels.push({
      at: mid(s, 0.5),
      normal: at(0, Math.cos(tilt), -side * Math.sin(tilt)),
      area: (m.chord(s) * (s1 - s0) * m.b) / n,
      chord: m.chord(s),
    });
  }
  const long = (s1 - s0) * m.b;
  return {
    mass: mass * WING * (s1 - s0) * (1.35 - 0.35 * s1),
    centre: mid((s0 + s1) / 2, 0.42),
    spread: [m.chord((s0 + s1) / 2) * 0.3, m.chord(0.5) * 0.12, long * 0.29],
    ...{ points, panels, drag: long * 0.04, grip: 0.75, bounce: 0.15 },
  };
}

// The body between two spots along it. The back piece has the tail on.
export function bodyShape(m, mass, x0, x1) {
  const points = [],
    long = x1 - x0,
    tailed = x0 < -m.L * 0.4;
  for (const x of [x0 + 0.01, lerp(x0, x1, 0.25), lerp(x0, x1, 0.5), lerp(x0, x1, 0.75), x1 - 0.01]) for (let i = 0; i < 6; i++) points.push(at(...m.skinAt(x, (i / 6) * Math.PI * 2 + 0.52)));
  const panels = [
    { at: at((x0 + x1) / 2, 0, 0), normal: FLAT, area: long * m.r * 0.9 },
    { at: at((x0 + x1) / 2, 0, 0), normal: UPRIGHT, area: long * m.r * 0.9 },
  ];
  if (tailed) {
    const { points: p, panels: q } = tailShape(m, mass);
    points.push(...p);
    panels.push(...q);
  }
  return {
    mass: (mass * BODY * long) / m.L,
    centre: at((x0 + x1) / 2 + (tailed ? long * 0.08 : 0), -m.r * 0.15, 0),
    spread: [long * 0.29, m.r * 0.6, m.r * 0.6],
    ...{ points, panels, drag: m.r ** 2 * 0.9, grip: 0.6, bounce: 0.06 },
  };
}

export function tailShape(m, mass) {
  const top = m.finY + m.th,
    back = -m.L / 2,
    flat = m.tTail ? top : 0,
    x = back + m.sc * 0.5;
  const points = [at(back, top, 0), at(m.finX - m.finRoot, m.finY, 0), at(x, flat, m.sb), at(x, flat, -m.sb)];
  return {
    mass: mass * 0.05,
    centre: middle(points),
    spread: [m.finRoot * 0.3, m.th * 0.3, m.sb * 0.45],
    points,
    panels: [
      { at: at(x, flat, m.sb * 0.5), normal: FLAT, area: m.sb * m.sc * 0.8, chord: m.sc, catch: 1 },
      { at: at(x, flat, -m.sb * 0.5), normal: FLAT, area: m.sb * m.sc * 0.8, chord: m.sc, catch: 1 },
      { at: at(back + m.finRoot * 0.4, m.finY + m.th * 0.5, 0), normal: UPRIGHT, area: m.th * (m.finRoot + m.finTip) * 0.5, chord: m.finRoot, catch: 1 },
    ],
    drag: 0.2,
  };
}

// The whole plane, or what's left of it. left: how much of each wing is still on, 0 to 1: [right, left].
export function planeShape(m, mass, left = [1, 1], bend = 0) {
  const body = bodyShape(m, mass, -m.L / 2, m.L / 2),
    points = [...body.points],
    panels = [...body.panels];
  let weight = mass * (BODY + 0.05);
  const centre = at(m.wx * 1.02 + m.root * 0.08, -m.r * 0.1, 0).multiplyScalar(weight);
  [1, -1].forEach((side, i) => {
    if (!left[i]) return;
    const w = wingShape(m, mass, side, 0.02, left[i], bend);
    points.push(...w.points);
    // wings are set on at a small angle, so they lift when the plane flies level
    for (const p of w.panels) panels.push({ ...p, normal: p.normal.clone().add(at(-0.14, 0, 0)).normalize(), catch: 1 });
    // engines and propellers hang lower than the wing
    if (m.mount === 'wing')
      for (const s of m.es) if (s < left[i]) points.push(at(m.wx + m.lead(s) + (m.jet ? 0 : m.el * 0.6), m.wy + m.rise(s) - (m.jet ? m.drop + m.er : m.er), side * s * m.b));
    weight += w.mass;
    centre.addScaledVector(w.centre, w.mass);
  });
  return {
    mass: weight,
    centre: centre.divideScalar(weight),
    spread: [m.L * 0.24, m.r * 0.5, m.b * 0.27 * Math.max(0.5, (left[0] + left[1]) / 2)],
    ...{ points, panels, drag: m.r ** 2 * 1.4 + m.S * 0.02, grip: 0.6, bounce: 0.05 },
  };
}

// A wheel on its leg. drop: how far below the hinge the axle is.
export function wheelShape(m, drop) {
  const points = [at(0, 0, 0)];
  for (let i = 0; i < 10; i++) for (const z of [-0.6, 0.6]) points.push(at(Math.cos(i * 0.628) * m.wheel, Math.sin(i * 0.628) * m.wheel - drop, z * m.wheelW));
  return {
    mass: 90 * m.size,
    centre: at(0, -drop * 0.8, 0),
    spread: [m.wheel * 0.5, drop * 0.35, m.wheel * 0.45],
    ...{ points, drag: 0.4, grip: 0.45, bounce: 0.45 }, // rubber
  };
}
