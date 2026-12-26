// The cheapest plane you could still build: what decides whether an airline with no planes can go on.
// It tries the design screen's own sliders and choices, and asks what the Build button asks: does the plane fly to a
// place that's open, as far as you know, and what does it cost with the engineering?
import { completeDesign, FIRST_DESIGN, stats } from './design.js';
import { SLOTS } from './parts.js';
import { canOpen } from './manage.js';
import { isOpen, PLACES } from './places.js';
import { engineering, joinFamily, newSheet, reach, whyNew } from './project.js';
import { blocked, choices, limits, outgrown, techCost, techState, tree } from './tech.js';

const DIALS = ['frame', 'seats', 'span', 'hp', 'fuel'];
const helps = (part) => part.lift > 1 || part.weight < 1 || part.drag < 1; // the rest only add to the price

// What it costs, in $M. `from` is the design on the drawing board. Stops looking once it finds one for `enough` or less,
// and leaves out anything that costs `most` or more.
export function cheapestPlane(game, from = FIRST_DESIGN, enough = 0, most = Infinity) {
  from = completeDesign({ ...from, brace: 0, grown: 0 });
  const kept = structuredClone(game.projects || []), // looking changes nothing
    home = kept.find((f) => f.id === game.home),
    last = home?.last,
    started = kept.some((f) => f.first);
  let best = most;

  // Is it cheaper than the best so far, and would the Build screen build it?
  const weigh = (d) => {
    const S = { ...game, projects: kept },
      x = joinFamily(S, d, home),
      cost = stats(x).price + engineering(S, x);
    for (const r of PLACES) {
      const all = cost + (isOpen(game, r) ? 0 : r.setup); // somewhere it could fly, paying to open it if that has to come first
      if (!canOpen(game, r) || all >= best) continue;
      const { sure, maybe } = reach(S, x, [r]);
      if (sure.length || maybe.length) best = all;
    }
  };
  // Every setting of the sliders, cheapest first. More on any of them costs more, so it stops at the first that's too dear.
  const slide = (d, lists, old, i = 0) => {
    if (i === DIALS.length) return weigh(d);
    const key = DIALS[i],
      later = old && Object.fromEntries(DIALS.slice(i + 1).map((k) => [k, old[k]]));
    for (const v of lists[key]) {
      const x = { ...d, [key]: v },
        price = stats(x).price;
      if (best <= enough || (old || !started ? price : newSheet(price)) >= best) return;
      // a version of the last one costs more the further it is from it
      if (old) {
        const near = { ...x, ...later, fam: home.id };
        if (whyNew(home, near) || price * (1 + engineering(game, near) / stats({ ...near, off: undefined }).price) >= best) continue;
      }
      slide(x, lists, old, i + 1);
    }
  };
  const search = (old) => {
    const options = (slot) =>
      choices(game, slot).filter((to) =>
        slot === 'engine' ? !outgrown(game, to, from.engine) : !to || to === (old || from)[slot] || helps(SLOTS[slot][to]) || SLOTS[slot][to] === Object.values(SLOTS[slot])[0],
      );
    let designs = [{ ...from, count: old?.count || 2 }];
    for (const slot in SLOTS) designs = designs.flatMap((d) => options(slot).map((to) => ({ ...d, [slot]: to })));
    const builds = [...new Set(['simple', old?.build || 'simple'])];
    designs = designs.filter((d) => !blocked(game, d)).flatMap((d) => builds.flatMap((build) => [false, true].map((fat) => ({ ...d, build, fat }))));
    for (const d of designs) {
      const lists = {};
      for (const [key, [lo, hi, step]] of Object.entries(limits(game, d))) {
        lists[key] = [from[key], old?.[key]].filter((v) => v >= lo && v <= hi);
        for (let v = lo; v <= hi + 1e-9; v += step) lists[key].push(+v.toFixed(4));
        lists[key].sort((a, b) => a - b);
        // seats and frame only add weight, so more than the least never helps, except to stay close to the last one
        if (key === 'seats' || key === 'frame') lists[key] = old ? lists[key].filter((v) => v <= old[key]) : [lo];
        d[key] = lists[key][0];
      }
      slide(d, lists, old);
    }
  };
  if (last) weigh(completeDesign(last)); // the same one again needs no engineering
  search();
  if (last) search(last);
  // an engine you could buy first might be cheaper. No other invention makes a plane cheaper.
  for (const t of tree('engines').filter((t) => techState(game, t) === 'ready')) {
    const cost = techCost(t, game.year);
    if (cost < best) best = cost + cheapestPlane({ ...game, tech: [...(game.tech || []), t.id] }, from, enough - cost, best - cost);
  }
  return best;
}
