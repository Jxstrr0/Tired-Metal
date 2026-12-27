// An overhaul: one visit to the hangar for a plane you own, for new metal, new parts, or both. The plane stays yours.
// `what` is { metal: true or false, parts: [{ slot, to }] }. The parts go on in that order, because each one uses up some of the
// frame's room and so changes what the next one costs.
import { ageing, hasKnownCrack } from './fatigue.js';
import { fit } from './fit.js';
import { routeOf, shop } from './manage.js';
import { choices, fitPart, parkIfStuck, refit } from './tech.js';
import { engineOf, SLOTS } from './parts.js';
import { METAL_OUT, newMetal, newMetalCost } from './repairs.js';

// Why it can't have new metal now, or '' if it can
export function whyNoMetal(game, p) {
  if (hasKnownCrack(p)) return "It's cracked, so fix that first.";
  if (p.shop === game.year) return `It has had its hangar time for ${game.year}.`;
  return (p.tired || 0) > 0.2 ? '' : "The metal doesn't need it yet.";
}

// Newer parts you own that won't go on this plane, and why: [{ name, why }]. One for each kind of part.
export function wontFit(game, d) {
  const out = [];
  for (const slot of ['engine', 'wing', 'skin', 'deck']) {
    const own = choices(game, slot), // the newest one is last
      to = own.at(-1),
      { ok, why } = refit(game, d, slot, to);
    if (ok || own.indexOf(to) <= own.indexOf(d[slot])) continue;
    if (slot === 'engine' && engineOf({ engine: to }).gen <= engineOf(d).gen) continue; // no step forward
    out.push({ name: SLOTS[slot][to].name, why });
  }
  return out;
}

// What it would do to one plane: { cost, out (share of a year away), parts (the ones that fit, with what each needs), d }
function plan(game, p, { metal, parts = [] }) {
  const steps = [];
  let d = p.d;
  for (const { slot, to } of parts) {
    const f = refit(game, d, slot, to);
    if (!f.ok) continue;
    steps.push({ slot, ...f });
    d = f.d;
  }
  const add = (k) => steps.reduce((a, f) => a + f[k], 0);
  return {
    parts: steps,
    d,
    cost: add('cost') + (metal ? newMetalCost(p, ageing(game, p.d)) : 0),
    out: add('out') + (metal ? METAL_OUT : 0),
  };
}

// The same for a plane and any others of its design that get the parts too. The new metal is only for the first one.
//   { cost, out (for the first), away (how many your own hangar has no room for), n (planes that go in), parts, lost }
// `lost` names the places they fly to now and couldn't any more. They'd be parked.
export function overhaulBill(game, planes, what) {
  const { free } = shop(game),
    jobs = planes.map((p, i) => ({ p, ...plan(game, p, { ...what, metal: what.metal && !i }) })).filter((j) => j.out);
  jobs.forEach((j, i) => (j.k = i < free ? 1 : 1.5));
  const first = jobs.find((j) => j.p === planes[0]);
  return {
    jobs,
    n: jobs.length,
    cost: jobs.reduce((a, j) => a + j.cost * j.k, 0),
    out: first?.out || 0,
    parts: first?.parts || [],
    away: Math.max(0, jobs.length - free),
    lost: [...new Set(jobs.filter(({ p, d }) => p.route && fit(p.d, routeOf(p)).ok && !fit(d, routeOf(p)).ok).map(({ p }) => routeOf(p).name))],
  };
}

// Do it. Returns false, and changes nothing, if you can't pay for all of it.
export function overhaul(game, planes, what) {
  const { jobs, cost } = overhaulBill(game, planes, what);
  if (!jobs.length || game.cash < cost) return false;
  for (const { p, parts, k } of jobs) {
    if (what.metal && p === planes[0]) newMetal(game, p, ageing(game, p.d), k);
    for (const f of parts) fitPart(game, p, { ...f, d: { ...f.d, brace: p.d.brace } }, k); // new metal may have added braces
    parkIfStuck(p);
  }
  return true;
}
