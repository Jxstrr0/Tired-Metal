// What went wrong, why, and a few ways to change the plane so it stops happening.
// Any screen can use it: a failed test, a storm, a crack, or a plane that came out worse than drawn.
import * as sim from '../sim/index.js';
import { showBench } from './bench.js';
import { app } from '../state.js';
import { onTap } from '../ui/sheet.js';
import { money } from '../util.js';

const join = (list) => list.join(', ').replace(/, ([^,]*)$/, ' and $1');
const sentence = (t) => (t ? t[0].toUpperCase() + t.slice(1) + '.' : '');

// Every check at a place, going by what you know, and what a customer asked for if you're designing for one.
export const knownChecks = (d, r) =>
  sim.likely(app.game, d, r, app.brief?.place === r.id ? sim.askChecks(app.brief) : null);

// May you build this design with that part instead? Jets and props need different planes, so a fix never swaps those.
function unlocked(d, part, to) {
  if (part === 'count') return to < (d.count || 2) || (to > (d.count || 2) && sim.limits(app.game, d).seats[1] > 110);
  if (part === 'engine' && sim.engineOf({ engine: to }).kind !== sim.engineOf(d).kind) return false;
  if (part === 'engine' && sim.engineOf({ engine: to }).store !== sim.engineOf(d).store) return false; // nor batteries for fuel
  if (part === 'engine' && sim.outgrown(app.game, to, d.engine)) return false;
  return sim.choices(app.game, part).includes(to) && !sim.blocked(app.game, { ...d, [part]: to });
}

// Ways to fix one check at one place, going by what you know.
//   id   a check from sim/fit.js      solved   your own test instead, given a design
export function findFixes(d, r, id, solved) {
  const judge = (x) => knownChecks(x, r);
  const list = sim.fixes(d, r, solved || ((x) => judge(x).find((c) => c.id === id)?.ok !== false), {
    limits: sim.limits(app.game, d),
    can: (part, to) => unlocked(d, part, to),
    judge,
  });
  for (const f of list) {
    const cost = sim.newSheetCost(app.game, d, f.d);
    if (cost)
      f.warn = [`it's a clean sheet, ${money(cost)} to engineer, so test it again`, f.warn].filter(Boolean).join(', and ');
  }
  return list;
}

// What a fix does to everything else. `gain` goes first, if you have something good to say about it.
export const catchOf = (f) =>
  f.warn ? `but ${f.warn}` : f.costs.length ? `but ${join(f.costs.slice(0, 2))}` : join(f.gains.slice(0, 2));
const small = (f) => (f.gain ? `${f.gain}, ${catchOf(f)}` : catchOf(f));

// The fixes as buttons. Put this in a sheet, then call bindFixes with the same list.
export const fixButtons = (list) =>
  list
    .map((f, i) => `<button class="opt" data-fix="${i}">${f.title}<small>${sentence(small(f))}</small></button>`)
    .join('');

// Tapping one makes the change and goes back to the drawing board, where you can still move it.
// `before` runs first, for a plane that wasn't the one on the board. `later` can put something else on screen first:
// it gets the change to make when it's ready.
export function bindFixes(list, before, later = (change) => change()) {
  onTap('[data-fix]', (b) => {
    const f = list[b.dataset.fix];
    later(() => {
      before?.();
      app.design = { ...f.d, brace: 0, grown: 0 }; // braces and refits were work on one plane
      app.part = f.parts[0] in sim.limits(app.game, f.d) || f.parts[0] === 'fat' ? f.parts[0] : 'frame';
      app.asked = null;
      app.mode = '';
      showBench(`${f.title}. Test it and see.`);
    }, f);
  });
}
