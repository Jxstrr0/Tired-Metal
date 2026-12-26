// Works out everything about a place that never moves, from its look and its rules: land, buildings, trees.
// No pictures and nothing drawn, so tools/world/ can ask for it too, to bake the light and the ground.
import * as T from 'three';
import { between, luck, pick, reseed, rnd } from '../kit.js';
import { Builder } from './buildings.js';
import { LAKE, bumps, chart, offLine, shapeOf, smooth } from './land.js';
import { LOOKS, airfield } from './places.js';

const plans = new Map(); // the last few, so going back to a place is quick
export const KEPT = 6;
export const planned = (id) => plans.get(id);
export function layOut(r) {
  const plan = plans.get(r.id) || begin(r);
  addTrees(plan);
  return keep(r, plan);
}
function keep(r, plan) {
  plans.delete(r.id);
  plans.set(r.id, plan);
  if (plans.size > KEPT) plans.delete(plans.keys().next().value);
  return plan;
}
// A plan in two parts, so a phone can answer a tap in between: begin() puts up the buildings, then addTrees()
export function begin(r) {
  const look = LOOKS[r.id] || LOOKS.gravel,
    len = r.strip,
    land = { ...look.land },
    height = shapeOf(land, len),
    water = waterAt(look);
  reseed(11 + ([...r.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973));
  const b = new Builder(water ? (x, z) => Math.max(water, height(x, z)) : height); // ships float
  if (look.hangar !== false) airfield(b, look, r);
  for (let x = 100; x < len; x += 100)
    for (const k of [-1, 1]) b.add(new T.ConeGeometry(0.55, 1.5, 8).translate(0, 0.75, 0), '#e8641c', x, 0, k * 17.6);
  look.build?.(b, len);
  return keep(r, { look, len, height, map: chart(len), b, luck: luck() });
}
export function addTrees(plan) {
  if (plan.trees) return;
  reseed(plan.luck); // another place may have been worked out since
  plan.trees = plant(plan.look, plan.len, plan.height).concat(plan.b.planted);
}

// How high the water stands at a place, or 0 if there isn't any
export const waterAt = ({ sea, land }) => (sea ? -sea : land?.lakes || land?.rivers ? LAKE : 0);

// A short number that changes when anything that throws a shadow does. ground.py keeps it, to know what's out of date.
export function mark({ b, trees, height, len }) {
  let n = len;
  const add = (v) => (n = (Math.imul(n, 31) + Math.round(v * 4)) | 0);
  b.pos.forEach(add);
  trees.forEach(add);
  for (let x = -3000; x < len + 3000; x += 170) for (let z = -3000; z < 3000; z += 170) add(height(x, z));
  return (n >>> 0).toString(36);
}

// How thick the woods are at a spot, 0 to 1. They come in patches, and stay off the strip, the roads and the yards.
export function woods(look, len, x, z) {
  const k = look.trees;
  if (!k || (Math.abs(z) < 50 && x > -90 && x < len + 74) || (k.keep && !k.keep(x, z, len))) return 0;
  const thick = smooth(0, 0.3, bumps(x / 210 + 5, z / 170) + 0.45 * bumps(x / 52, z / 47) - (k.gaps ?? -0.12));
  return thick && thick * smooth(2, 9, offRoads(look, x, z));
}
// Metres from the nearest road or yard's edge, or 9 if there's none that close.
// `paths` (dirt) and `streets` (paved) are [width, x, z, x, z...]. `yards` (dirt) and `lots` (town) are [x, z, half along, half across].
function offRoads(look, x, z) {
  let near = 9;
  for (const [X, Z, a, b] of [...(look.yards || []), ...(look.lots || [])]) near = Math.min(near, Math.max(Math.abs(x - X) - a, Math.abs(z - Z) - b));
  for (const p of [...(look.paths || []), ...(look.streets || [])]) near = Math.min(near, offLine(p, x, z, p[0] / 2 + 9) - p[0] / 2);
  return near;
}
// Where the trees go: six numbers each, see treeCards(). Thick by the strip and thinner far off, where the ground's own
// picture does the rest.
function plant(look, len, height) {
  const k = look.trees,
    out = [],
    water = waterAt(look) || -1.4;
  if (!k) return out;
  const [low, high] = k.tall || [8, 17],
    kinds = k.cards || [0, 0, 1, 1, 2, 3, 4],
    many = k.many ?? 1;
  const put = (x, z, chance) => {
    const luck = rnd() / chance / many;
    if (luck > 1 || luck > woods(look, len, x, z)) return;
    const y = height(x, z);
    if (y < (k.above ?? water + 1) || y > (k.below ?? 1e9)) return;
    out.push(x, y - 0.25, z, between(low, high) * (0.75 + 0.35 * rnd()), pick(kinds), between(0.78, 1.15));
  };
  const step = 7.5,
    big = 21;
  for (let x = -430; x < len + 480; x += step)
    for (let z = -470; z < 470; z += step) {
      const off = Math.max(Math.abs(z), Math.abs(x - len / 2) - len / 2 + 60);
      if (!k.far) put(x + rnd() * step, z + rnd() * step, 0.95 - 0.6 * smooth(90, 420, off));
    }
  for (let x = -1500; x < len + 1500; x += big)
    for (let z = -1500; z < 1500; z += big)
      if (k.far || Math.abs(z) > 460 || x < -430 || x > len + 480) put(x + rnd() * big, z + rnd() * big, 0.75);
  // past the end of a strip in the woods there's always a wall of them, with a gap for the camera
  if (look.end === 'trees')
    for (let i = 0; i < 200; i++) {
      const x = len + 78 + rnd() * 110,
        z = (rnd() - 0.5) * 240;
      if (z < 7 || z > 45 || x > len + 150) out.push(x, height(x, z) - 0.25, z, between(low, high), pick(kinds), between(0.78, 1.1));
    }
  return out;
}
