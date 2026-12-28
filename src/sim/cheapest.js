// The cheapest plane you could still build: what decides whether an airline with no planes can go on.
// It tries the design screen's own sliders and choices, and asks what the Build button asks: does the plane fly to a
// place that's open, as far as you know, and what does it cost with the engineering? Every design on the factory's shelf
// counts too, to order again as it is or to start a new version from.
import { completeDesign, FIRST_DESIGN, stats } from './design.js';
import { BASIC, SLOTS } from './parts.js';
import { canOpen } from './manage.js';
import { isOpen, PLACES } from './places.js';
import { engineering, joinFamily, newSheet, reach, whyNew } from './project.js';
import { shelf } from './shelf.js';
import { blocked, choices, limits, outgrown, techCost, techState, tree } from './tech.js';

const DIALS = ['frame', 'seats', 'span', 'hp', 'fuel'];
const helps = (part) => part.lift > 1 || part.weight < 1 || part.drag < 1; // the rest only add to the price

// What it costs, in $M. `from` is the design on the drawing board. Stops looking once it finds one for `enough` or less,
// and leaves out anything that costs `most` or more.
export function cheapestPlane(game, from = FIRST_DESIGN, enough = 0, most = Infinity) {
  from = completeDesign({ ...from, brace: 0, grown: 0 });
  const kept = structuredClone(game.projects || []), // looking changes nothing
    flown = kept.filter((f) => f.last), // families you've built, each with a design to start a version from
    started = kept.some((f) => f.first);
  let best = most;

  // Is it cheaper than the best so far, and would the Build screen build it?
  const weigh = (d, home = kept.find((f) => f.id === game.home)) => {
    const S = { ...game, projects: kept },
      x = joinFamily(S, d, home);
    ask(x, stats(x).price + engineering(S, x));
  };
  const ask = (x, cost) => {
    for (const r of PLACES) {
      const all = cost + (isOpen(game, r) ? 0 : r.setup); // somewhere it could fly, paying to open it if that has to come first
      if (!(isOpen(game, r) || canOpen(game, r)) || all >= best) continue;
      const { sure, maybe } = reach({ ...game, projects: kept }, x, [r]);
      if (sure.length || maybe.length) best = all;
    }
  };
  // Every setting of the sliders, cheapest first. More on any of them costs more, so it stops at the first that's too dear.
  const slide = (d, lists, home, i = 0) => {
    const old = home?.last;
    if (i === DIALS.length) return weigh(d, home);
    const key = DIALS[i],
      later = old && Object.fromEntries(DIALS.slice(i + 1).map((k) => [k, old[k]]));
    for (const v of lists[key]) {
      const x = { ...d, [key]: v },
        price = stats(x).price;
      if (best <= enough || (old || !started ? price : newSheet(price, game)) >= best) return;
      // a version of the last one costs more the further it is from it
      if (old) {
        const near = { ...x, ...later, fam: home.id },
          size = Math.min(1, price / stats({ ...near, off: undefined }).price); // smaller planes are cheaper to draw, by no more than its cube
        if (whyNew(home, near) || price + engineering(game, near) * size ** 3 >= best) continue;
      }
      slide(x, lists, home, i + 1);
    }
  };
  // Every mix of parts, from a clean sheet or as a version of `home`. The basic part comes first, and all the others cost more.
  const search = (home) => {
    const old = home?.last;
    const options = (slot) =>
      choices(game, slot).filter((to) =>
        slot === 'engine' ? !outgrown(game, to, from.engine) : to === BASIC[slot] || to === (old || from)[slot] || helps(SLOTS[slot][to]),
      );
    const parts = Object.keys(SLOTS).map((slot) => [slot, options(slot)]);
    const mix = (d, lists, i = 0) => {
      if (i === parts.length) {
        if (blocked(game, d) || (old && whyNew(home, d))) return; // too new to be a version is a clean sheet, which has its own turn
        for (const build of new Set(['simple', old?.build || 'simple']))
          for (const fat of [false, true]) slide({ ...d, build, fat }, lists, home);
        return;
      }
      const [slot, list] = parts[i];
      for (const to of list) {
        const x = { ...d, [slot]: to };
        if (slot === 'engine') {
          lists = dials(x, old && home);
          for (const key of DIALS) x[key] = lists[key][0];
        }
        const price = stats({ ...x, build: 'simple', fat: false }).price;
        if ((old || !started ? price : newSheet(price, game)) < best) mix(x, lists, i + 1);
      }
    };
    mix({ ...from, ...BASIC, count: old?.count || 2, mount: (old || from).mount }, null);
  };
  // What each slider could be set to, least first. A slider left on an odd number can stay there.
  const dials = (d, home) => {
    const old = home?.last,
      lists = {};
    for (const [key, [lo, hi, step]] of Object.entries(limits(game, d))) {
      let list = [from[key], old?.[key]].filter((v) => v >= lo && v <= hi);
      for (let v = lo; v <= hi + 1e-9; v += step) list.push(+v.toFixed(4));
      list.sort((a, b) => a - b);
      // seats and frame only add weight, so more than the least never helps, except to stay close to the last one
      if (key === 'seats' || key === 'frame') list = old ? list.filter((v) => v <= old[key]) : [lo];
      if (old) list = list.filter((v) => !whyNew(home, { ...old, [key]: v }));
      lists[key] = list.length ? list : [lo];
    }
    return lists;
  };
  for (const s of shelf(game)) if (!blocked(game, s.d)) ask(s.d, stats(s.d).price); // the drawings are paid for
  for (const f of flown) weigh(completeDesign(f.last), f);
  search();
  flown.forEach(search);
  // in case an engine you could buy first is cheaper. The old ones have always won so far, and no other invention makes a plane cheaper.
  for (const t of tree('engines').filter((t) => techState(game, t) === 'ready')) {
    const cost = techCost(t, game.year, game);
    if (cost < best) best = cost + cheapestPlane({ ...game, tech: [...(game.tech || []), t.id] }, from, enough - cost, best - cost);
  }
  return best;
}
