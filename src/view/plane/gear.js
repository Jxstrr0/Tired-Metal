// Wheels and legs. Each leg is its own group with its hinge at the top, so it can fold away.
import * as T from 'three';
import { Kit, loft, turned } from './geo.js';
import { part } from './models.js';
import { parts } from './paint.js';

const STEEL = { color: '#c3c8ce', metal: 0.85, rough: 0.32 },
  WHITE = { color: '#e8e8e4', rough: 0.38 },
  CHROME = { color: '#eef1f4', metal: 1, rough: 0.08 },
  RUBBER = { color: '#17181a', rough: 0.92 };

function wheel(kit, x, y, z, R, W, fat, low) {
  const h = W / 2,
    tread = fat ? 5 : 4,
    prof = [
      [-h * 0.72, R * 0.56],
      [-h, R * 0.7],
      [-h * 0.98, R * 0.86],
      [-h * 0.78, R * 0.965],
    ];
  if (!low)
    for (let i = 0; i < tread; i++) {
      const a = -h * 0.7 + (i / tread) * h * 1.4,
        w = (h * 1.4) / tread;
      prof.push([a + w * 0.08, R], [a + w * 0.84, R], [a + w * 0.88, R * 0.972], [a + w * 1.02, R * 0.972]);
    }
  prof.push([h * 0.78, R * 0.965], [h * 0.98, R * 0.86], [h, R * 0.7], [h * 0.72, R * 0.56]);
  const g = turned(prof, low ? 8 : 30);
  g.rotateY(Math.PI / 2); // axle now runs across the plane
  kit.add(g, { ...RUBBER, at: [x, y, z] });
  const hub = turned(
    low
      ? [[-h * 0.7, 0.001], [-h * 0.7, R * 0.58], [h * 0.7, R * 0.58], [h * 0.7, 0.001]]
      : [
      [-h * 0.84, 0.001],
      [-h * 0.8, R * 0.17],
      [-h * 0.42, R * 0.2],
      [-h * 0.5, R * 0.46],
      [-h * 0.8, R * 0.52],
      [-h * 0.7, R * 0.58],
      [h * 0.7, R * 0.58],
      [h * 0.8, R * 0.52],
      [h * 0.5, R * 0.46],
      [h * 0.42, R * 0.2],
      [h * 0.8, R * 0.17],
      [h * 0.84, 0.001],
    ],
    low ? 6 : 20,
  );
  hub.rotateY(Math.PI / 2);
  kit.add(hub, { ...WHITE, at: [x, y, z] });
  if (low) return;
  const hole = new T.CircleGeometry(R * 0.055, 8); // cooling holes in the hub
  for (const s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      kit.add(hole, {
        color: '#22252a',
        rough: 0.7,
        at: [x + Math.cos(a) * R * 0.33, y + Math.sin(a) * R * 0.33, z + s * h * 0.475],
        rot: [0, s < 0 ? Math.PI : 0, 0],
      });
    }
}

// A leg comes as its strut, and one shape for the wheels on each axle, so they can turn: { strut, axles: [{ shape, x, y, R }] }

// One leg made of Blender's parts: a strut that's stretched to the right length, and its wheels.
function model(p, { drop, wheels = 2, axles = 1, steer = false, k = 1, brace = 1 }) {
  const { m, ink } = p,
    R = m.wheel * k,
    W = m.wheelW * k,
    fat = !!m.d.fat,
    kit = p.kit(),
    S = m.size * (steer ? 0.78 : 1) * (fat ? 1.1 : 1),
    fork = wheels === 1,
    gap = fork ? W * 0.5 + 0.09 * S : W * 0.5 + 0.13 * S;
  const crown = fork ? R * 1.18 : 0, // height of the fork over the wheel
    base = fork ? 1 : 0,
    room = (drop - crown) / S, // how long the strut has to be
    solid = Math.min(0.32, room * 0.4);
  const fit = (q) => {
    const up = q[1] - base;
    if (fork && up < 0) {
      q[1] = (q[1] * crown) / S;
      q[2] *= gap / S;
    } else {
      if (Math.abs(q[2]) > 0.3) q[2] = Math.sign(q[2]) * (0.3 + ((Math.abs(q[2]) - 0.3) / 0.7) * (gap / S - 0.3));
      if (fork) q[2] *= up < 0.05 ? gap / S : 1;
      q[1] = crown / S + (up < 0.32 ? (up / 0.32) * solid : solid + ((up - 0.32) / 0.68) * (room - solid));
    }
    if (up > 0.33) q[0] *= brace;
  };
  kit.put(part(`leg_${fork ? 'fork' : 'twin'}_${steer ? 'nose' : 'main'}`), { inks: ink, at: [0, -drop, 0], scale: S, fit });
  const tyre = part(fat ? 'wheel_fat' : 'wheel_thin');
  const rolling = p.kit();
  for (const z of fork ? [0] : [-gap, gap]) rolling.put(tyre, { inks: ink, at: [0, 0, z], scale: [R, R, W] });
  const shape = rolling.geometry();
  if (axles > 1)
    for (const x of [R * 1.12, -R * 1.12]) kit.rod([x, -drop, -gap], [x, -drop, gap], 0.055 * S, STEEL);
  if (axles > 1) kit.rod([R * 1.12, -drop, 0], [-R * 1.12, -drop, 0], 0.085 * S, WHITE);
  return { strut: kit.geometry(), axles: (axles === 1 ? [0] : [R * 1.12, -R * 1.12]).map((x) => ({ shape, x, y: -drop, R })) };
}

// One leg. axle: height of the wheel centre below the hinge. pairs: how many axles.
function simpleLeg(m, { drop, wheels = 2, axles = 1, lean = 0, brace = 1, steer = false, k = 1, low = false }) {
  const R = m.wheel * k,
    W = m.wheelW * k,
    fat = !!m.d.fat,
    kit = new Kit(),
    S = m.size * (steer ? 0.7 : 1) * (fat ? 1.1 : 1),
    t = 0.085 * S,
    y = -drop;
  const gap = W * 0.5 + t * 1.5,
    zs = wheels === 1 ? [0] : [-gap, gap],
    xs = axles === 1 ? [0] : [R * 1.12, -R * 1.12];
  // far away they don't turn, so they're part of the strut
  const rolling = low ? kit : new Kit();
  for (const x of low ? xs : [0]) for (const z of zs) wheel(rolling, x, low ? y : 0, z, R, W, fat, low);
  for (const x of xs) kit.rod([x, y, zs[0] - W * 0.3], [x, y, zs.at(-1) + W * 0.3], t * 0.6, STEEL);
  if (axles > 1) kit.rod([xs[0], y, 0], [xs[1], y, 0], t * 0.95, WHITE);
  const half = wheels === 1 ? W * 0.5 + t : 0; // a single wheel hangs in a fork
  const foot = wheels === 1 ? y + R * 1.12 : y;
  if (wheels === 1) for (const s of [-1, 1]) kit.rod([0, y, s * half], [0, foot, s * half * 0.9], t * 0.6, WHITE);
  if (wheels === 1) kit.rod([0, foot, -half], [0, foot, half], t * 0.7, WHITE);
  const mid = foot + (0 - foot) * 0.45;
  if (low) kit.rod([0, foot, 0], [lean, 0.15 * S, 0], t, WHITE, 5);
  if (low) return { strut: kit.geometry(), axles: [] };
  kit.rod([0, foot, 0], [0, mid, 0], t * 0.68, CHROME, 12);
  kit.rod([0, mid, 0], [lean, 0.15 * S, 0], t, WHITE, 12);
  kit.rod([0, mid - t * 0.4, 0], [0, mid + t * 0.4, 0], t * 1.25, STEEL, 12);
  // scissor link that stops the wheel twisting
  const e = [-t * 3.4, (foot + mid) / 2 + t, 0];
  kit.rod([-t * 0.5, mid + t, 0], e, t * 0.3, STEEL, 6);
  kit.rod(e, [-t * 0.5, foot + t * 1.3, 0], t * 0.3, STEEL, 6);
  // drag brace, and a lamp on the nose leg
  kit.rod([0, mid + t * 2, 0], [(steer ? -1 : 1) * -mid * 0.75 * brace, 0, 0], t * 0.42, STEEL, 8);
  if (steer)
    for (const s of [-1, 1]) {
      const l = turned(
        [
          [t * 1.1, t * 0.95],
          [0, t * 1.0],
          [-t * 0.9, t * 0.5],
          [-t, 0.001],
        ],
        14,
      );
      kit.add(l, { ...STEEL, at: [t * 1.1, mid + t * 3, s * t * 1.5] });
      const c = new T.CircleGeometry(t * 0.9, 14);
      c.rotateY(Math.PI / 2);
      kit.add(c, { color: '#fffbe6', rough: 0.05, at: [t * 2.1, mid + t * 3, s * t * 1.5] });
    }
  const shape = rolling.geometry();
  return { strut: kit.geometry(), axles: xs.map((x) => ({ shape, x, y, R })) };
}

const leg = (p, how) => (p.far || !part('wheel_fat') ? simpleLeg(p.m, { ...how, low: p.far }) : model(p, how));

// The bulges on the sides of a high-wing plane that the main legs fold into.
function blister(m, x, side, low) {
  const { r } = m,
    n = low ? 6 : 16,
    round = low ? 8 : 18,
    len = r * 3.6;
  const ring = (i) => {
    const u = (1 - Math.cos((i / n) * Math.PI)) / 2,
      fat = Math.sin(Math.PI * u ** 0.72) ** 0.62 + 0.002;
    return Array.from({ length: round }, (_, j) => {
      const a = (j / round) * Math.PI * 2;
      return [
        x + len * (0.44 - u),
        -r * 0.6 + Math.cos(a) * r * 0.33 * fat,
        side * (r * 0.8 + Math.sin(a) * r * 0.46 * fat),
      ];
    });
  };
  return loft(Array.from({ length: n + 1 }, (_, i) => ring(i)));
}

// All three legs. `fold` is how far each one turns, in radians, to tuck away.
export function addGear(p, bodyPaint) {
  const { m, d, far } = p,
    { L, r, b, H, root, wx } = m,
    gear = p.group(p.plane),
    wheels = [];
  const stand = ({ strut, axles }, x, y, z, fold) => {
    const g = p.group(gear, x, y, z);
    g.add(p.mesh(strut, parts()));
    g.userData = { fold, axles: axles.map((q) => Object.assign(p.mesh(q.shape, parts()), { userData: { R: q.R } })) };
    g.userData.axles.forEach((o, i) => {
      o.position.set(axles[i].x, axles[i].y, 0);
      g.add(o);
    });
    wheels.push(g);
  };
  const x = m.low ? wx - root * 0.42 : wx - L * 0.055,
    z = m.low ? r * 1.42 : r * 1.08,
    y = m.low ? m.wy + m.rise(z / b) - root * 0.02 : -r * 0.58,
    single = r < 1.32 || (d.fat && r < 1.5);
  const main = leg(p, {
    drop: y + H - m.wheel,
    wheels: single ? 1 : 2,
    axles: d.seats > 200 ? 2 : 1,
    brace: m.low ? 0.5 : 1,
  });
  for (const side of [1, -1]) {
    stand(main, x, y, side * z, m.low ? [-side * 1.5, 0, 0] : [0, 0, -1.55]);
    if (!m.low) p.body.add(p.mesh(blister(m, x, side, far), bodyPaint));
  }
  const noseY = -r * 0.74,
    small = 0.78;
  const nose = leg(p, {
    drop: noseY + H - m.wheel * small,
    wheels: r < 1.15 ? 1 : 2,
    steer: true,
    k: small,
  });
  stand(nose, L / 2 - m.nl * 0.98, noseY, 0, [0, 0, 1.6]);
  return { gear, wheels };
}
