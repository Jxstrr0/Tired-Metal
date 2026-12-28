// Fixing cracks, and new metal before there is one. Owned by the metal fatigue work.
import { age } from './economy.js';
import { ageing, FRESH, metal, PLAIN, PRINTED, REBUILD, rebuildCost, rebuildJoint, SIZE, worstJoint, wornMost } from './fatigue.js';
import { sendToShop, shop } from './manage.js';
import { stats } from './design.js';
import { FIXING, spend } from './spent.js';

// share: cost as a share of the plane's price. out: share of the year in the shop.
const FIXES = {
  drill: { name: 'Drill the ends', share: 0.012, out: 0.01 }, // a round hole stops a sharp crack, for a while
  patch: { name: 'Rivet on a patch', share: 0.05, out: 0.08 }, // full strength, but the edges of the patch tire sooner
  rebuild: { name: 'Rebuild the joint', share: REBUILD, out: 0.25 }, // stronger than new
};
export const HOLD_YEARS = 2; // years a drilled crack stays put

// Drilling works once per crack, and there's no riveting a patch on top of a patch. A bonded patch sticks to carbon too.
export function canFix(g, how, t = PLAIN) {
  if (how === 'drill') return t.patch && g.crack > 0 && !g.drilled;
  if (how === 'patch') return (t.patch || t.glue) && !g.patched;
  return true;
}
// One plane's share of a job. Doing sisters together shares the tools and the drawings.
const each = (ps, id, how, t) =>
  Math.max(0.03, stats(ps[0].d).price * FIXES[how].share * SIZE[id] * t.fix * (how === 'rebuild' && t.print ? PRINTED : 1)) * (ps.length > 1 ? 0.8 : 1);

// The choices for one or more planes of the same design: { how, name, n (planes), cost, out, away }.
// `away` is how many won't fit in your own hangar this year, which costs half as much again. Drilling needs no hangar.
export function repairs(game, ps, id, t = PLAIN) {
  return Object.entries(FIXES)
    .map(([how, f]) => {
      const todo = ps.filter((p) => canFix(metal(p)[id], how, t)),
        away = how === 'drill' ? 0 : Math.max(0, todo.length - shop(game).free);
      return {
        how,
        name: f.name,
        n: todo.length,
        away,
        cost: each(ps, id, how, t) * (todo.length + away / 2),
        out: f.out,
      };
    })
    .filter((job) => job.n);
}
export function mend(game, ps, id, how, t = PLAIN) {
  const job = repairs(game, ps, id, t).find((j) => j.how === how);
  if (!job) return null;
  const cost = each(ps, id, how, t);
  for (const p of ps) {
    const g = metal(p)[id];
    if (!canFix(g, how, t)) continue;
    if (how === 'drill') {
      Object.assign(g, { drilled: true, hold: HOLD_YEARS, told: 0 });
      spend(game, FIXING, cost);
      p.out = Math.min(0.9, (p.out || 0) + job.out);
      continue;
    }
    sendToShop(game, p, cost, job.out);
    if (how === 'rebuild') rebuildJoint(p, id);
    else Object.assign(g, FRESH, { patched: true, glued: t.glue });
    p.tired = wornMost(p);
  }
  return job;
}

// New metal in the joint that needs it most, before it cracks
export const METAL_OUT = FIXES.rebuild.out;
export const newMetalCost = (p, t = PLAIN) => rebuildCost(p, worstJoint(p), t);
// It also takes this much of the plane's age off its upkeep, so an overhaul brings the yearly bills down too
const YOUNGER = 0.4;
export function newMetal(game, p, t = PLAIN, k) {
  p.young = (p.young || 0) + YOUNGER * age(p, game.year);
  sendToShop(game, p, newMetalCost(p, t), METAL_OUT, FIXING, k);
  rebuildJoint(p, worstJoint(p));
}
// The same for several planes, in the order given. The first ones get your own hangar, and `away` is how many won't fit.
export function newMetalBill(game, planes) {
  const { free } = shop(game),
    cost = planes.reduce((a, p, i) => a + newMetalCost(p, ageing(game, p.d)) * (i < free ? 1 : 1.5), 0);
  return { cost, away: Math.max(0, planes.length - free) };
}
export const newMetalForAll = (game, planes) => planes.forEach((p) => newMetal(game, p, ageing(game, p.d)));
