// Wheels and legs. Each leg is its own group with its hinge at the top, so it can fold away.
import * as T from 'three';
import { turned } from './geo.js';

const STEEL = { color: '#c3c8ce', metal: .85, rough: .32 }, WHITE = { color: '#e8e8e4', rough: .38 }, CHROME = { color: '#eef1f4', metal: 1, rough: .08 }, RUBBER = { color: '#17181a', rough: .92 };

function wheel(kit, x, y, z, R, W, fat) {
  const h = W / 2, tread = fat ? 5 : 4, prof = [[-h * .72, R * .56], [-h, R * .70], [-h * .98, R * .86], [-h * .78, R * .965]];
  for (let i = 0; i < tread; i++) { const a = -h * .7 + i / tread * h * 1.4, w = h * 1.4 / tread; prof.push([a + w * .08, R], [a + w * .84, R], [a + w * .88, R * .972], [a + w * 1.02, R * .972]); }
  prof.push([h * .78, R * .965], [h * .98, R * .86], [h, R * .70], [h * .72, R * .56]);
  const g = turned(prof, 32); g.rotateY(Math.PI / 2);                       // axle now runs across the plane
  kit.add(g, { ...RUBBER, at: [x, y, z] });
  const hub = turned([[-h * .70, R * .57], [-h * .80, R * .52], [-h * .5, R * .46], [-h * .42, R * .2], [-h * .8, R * .17], [-h * .84, .001]].concat([[h * .84, .001], [h * .8, R * .17], [h * .42, R * .2], [h * .5, R * .46], [h * .80, R * .52], [h * .70, R * .57]]), 24); hub.rotateY(Math.PI / 2);
  kit.add(hub, { ...WHITE, at: [x, y, z] });
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; kit.add(new T.CylinderGeometry(R * .05, R * .05, h * .1, 8), { color: '#22252a', rough: .7, at: [x + Math.cos(a) * R * .33, y + Math.sin(a) * R * .33, z + s * h * .47], rot: [Math.PI / 2, 0, 0] }); }
}

// One leg. axle: height of the wheel centre below the hinge. pairs: how many axles.
export function leg(Kit, material, m, { drop, wheels = 2, axles = 1, lean = 0, brace = 1, steer = false, k = 1 }) {
  const R = m.wheel * k, W = m.wheelW * k, fat = !!m.d.fat, kit = new Kit(), S = m.size * (steer ? .7 : 1) * (fat ? 1.1 : 1), t = .085 * S, y = -drop;
  const gap = W * .5 + t * 1.5, zs = wheels === 1 ? [0] : [-gap, gap], xs = axles === 1 ? [0] : [R * 1.12, -R * 1.12];
  for (const x of xs) for (const z of zs) wheel(kit, x, y, z, R, W, fat);
  for (const x of xs) kit.rod([x, y, zs[0] - W * .3], [x, y, zs.at(-1) + W * .3], t * .6, STEEL);
  if (axles > 1) kit.rod([xs[0], y, 0], [xs[1], y, 0], t * .95, WHITE);
  const half = wheels === 1 ? W * .5 + t : 0;                                // a single wheel hangs in a fork
  const foot = wheels === 1 ? y + R * 1.12 : y;
  if (wheels === 1) for (const s of [-1, 1]) kit.rod([0, y, s * half], [0, foot, s * half * .9], t * .6, WHITE);
  if (wheels === 1) kit.rod([0, foot, -half], [0, foot, half], t * .7, WHITE);
  const mid = foot + (0 - foot) * .45;
  kit.rod([0, foot, 0], [0, mid, 0], t * .68, CHROME, 12); kit.rod([0, mid, 0], [lean, .15 * S, 0], t, WHITE, 12); kit.rod([0, mid - t * .4, 0], [0, mid + t * .4, 0], t * 1.25, STEEL, 12);
  // scissor link that stops the wheel twisting
  const e = [-t * 3.4, (foot + mid) / 2 + t, 0]; kit.rod([-t * .5, mid + t, 0], e, t * .3, STEEL, 6); kit.rod(e, [-t * .5, foot + t * 1.3, 0], t * .3, STEEL, 6);
  // drag brace, and a lamp on the nose leg
  kit.rod([0, mid + t * 2, 0], [(steer ? -1 : 1) * -mid * .75 * brace, 0, 0], t * .42, STEEL, 8);
  if (steer) for (const s of [-1, 1]) { const l = turned([[t * 1.1, t * .95], [0, t * 1.0], [-t * .9, t * .5], [-t, .001]], 14); kit.add(l, { ...STEEL, at: [t * 1.1, mid + t * 3, s * t * 1.5] }); const c = new T.CircleGeometry(t * .9, 14); c.rotateY(Math.PI / 2); kit.add(c, { color: '#fffbe6', rough: .05, at: [t * 2.1, mid + t * 3, s * t * 1.5] }); }
  const g = new T.Group(), mesh = new T.Mesh(kit.geometry(), material); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
  return g;
}

// A thin curved door panel beside a leg.
export function door(kit, len, h, at, rot = [0, 0, 0]) { kit.add(new T.BoxGeometry(len, h, .025), { color: '#eceae4', rough: .35, at, rot }); }
