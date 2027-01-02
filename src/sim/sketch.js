// A rough drawing of a plane for one place. It answers "what would it take to fly there, and is it worth it?" before you've drawn
// anything, and the player can start from it. It can also try inventions you don't own yet, to see if one is worth buying.
// It's plain on purpose: a few tries with the sliders beat it. It never uses roll(), never changes the airline, and only counts
// planes that would get there even if the real one comes out worse than the drawing.
import { creditFor, lender, spare } from './bank.js';
import { expected } from './books.js';
import { completeDesign } from './design.js';
import { planeYear } from './economy.js';
import { demand, market } from './eras.js';
import { fit, rangeNeed } from './fit.js';
import { forecast } from './manage.js';
import { ENGINES, STORES } from './parts.js';
import { isOpen } from './places.js';
import { drawnPrice, newSheet } from './project.js';
import { choices, limits, tech } from './tech.js';
import { stillCosts, yearsToGet } from './works.js';

const SEATS = [14, 18, 24, 32, 40, 50, 65, 80, 110, 150, 200, 260, 320],
  SPANS = [2.6, 2.9, 3.3, 3.8, 4.3, 5, 5.8], // metres, times the square root of the seats
  BIG = 80, // seats
  POWER = { prop: [25, 32, 40, 50, 65, 95], fan: [50, 65, 80, 100] }, // hp a seat
  FRAMES = [1.1, 1.4, 1.7], // how strong the metal is
  WORSE = { heavy: 1.08, strong: 0.88, thirst: 1.12 }, // about as badly as a new plane turns out
  USUAL = { heavy: 1.025, strong: 0.98, thirst: 1.04 }; // and how most do

// What the airline would gain in a year with one more plane like this one
export function addGain(game, d, id, before = expected(game)) {
  game.planes.push({ id: -1, d, mk: 0, built: game.year, route: id });
  const gain = expected(game) - before;
  game.planes.pop();
  return gain;
}

// How good a buy is over ten years, in $M: what it brings in once you have it, less what it costs
export const tenYears = (cost, gain, wait = 0) => gain * Math.max(0, 10 - wait) - cost;
// Years of flying before you could pay for it, with the bank's help and a little left to fly on. For ever, if nothing is coming in.
export function yearsToSave(game, cost, d, earns = expected(game), lend = creditFor(game, d)) {
  const gap = cost + spare(cost) - game.cash - lend;
  return gap <= 0 ? 0 : earns > 0.1 ? gap / earns : Infinity;
}

// ---- finding a plane ----
// The best plain plane with this many seats that would surely fly there, or null. Trying them all takes a while, and nothing that
// happens in the airline changes the answer, so each one is worked out once, for the crowds and prices of an ordinary year.
const found = new Map();
const ORDINARY = 1995,
  AFTER_OIL = 2040; // the same for batteries and hydrogen
function plain(r, seats, engine, wings, tip, skin, lim) {
  const key = [r.id, seats, engine, wings, tip, skin, lim.seats[1]].join();
  if (!found.has(key)) found.set(key, seats > lim.seats[1] ? null : search(r, seats, engine, wings, tip, skin, lim));
  return found.get(key);
}
function search(r, seats, engine, wings, tip, skin, lim) {
  const { kind, burn, soft, store } = ENGINES[engine];
  if (r.soft && soft === false) return null;
  const year = store ? AFTER_OIL : ORDINARY,
    m = market(null, year),
    crowd = demand(r, year);
  let top = null;
  for (const wing of wings)
    for (const k of SPANS)
      for (const n of POWER[kind]) {
        const span = Math.round(k * Math.sqrt(seats) * 2) / 2,
          hp = Math.max(lim.hp[0], Math.round((n * seats) / 50) * 50);
        if (span < lim.span[0] || span > lim.span[1] || span > (r.gate || 99) || hp > lim.hp[1]) continue;
        // the lightest frame its wings will stand is the cheapest one
        const d = FRAMES.map((frame) => fuelled(r, completeDesign({ seats, span, hp, engine, wing, tip, skin, frame, fat: !!r.soft }), burn, lim)).find((d) => sure(d, r));
        if (!d) continue;
        const price = drawnPrice(d),
          v = planeYear({ d, built: year }, r, year, crowd, undefined, m).profit * 6 - price;
        if (!top || v > top.v) top = { d, price, v };
      }
  return top;
}
const sure = (d, r) => fit({ ...d, off: WORSE }, r).ok && fit(d, r).checks.every((c) => c.ok);
// Fuel for the trip and some to spare: first a guess, then what the plane says it needs
function fuelled(r, d, burn, lim) {
  d.fuel = 300 + rangeNeed(r) * d.hp * burn * 0.004;
  for (let i = 0; i < 3; i++) {
    const { value, limit } = fit({ ...d, off: WORSE }, r).checks.find((c) => c.id === 'range');
    d.fuel = Math.ceil(Math.min(lim.fuel[1], Math.max(lim.fuel[0], (d.fuel * limit * 1.06) / Math.max(1, value))) / 50) * 50;
  }
  return d;
}
// One for each size, with the newest engines (of every kind of fuel), wings and tips on this list of inventions
function sizes(own, r) {
  const kinds = ['prop', 'fan'].flatMap((kind) => [undefined, ...Object.keys(STORES)].map((store) => ({ kind, store })));
  const engines = kinds.flatMap(({ kind, store }) => {
    const all = choices(own, 'engine').filter((id) => ENGINES[id].kind === kind && ENGINES[id].store === store).sort((a, b) => ENGINES[b].gen - ENGINES[a].gen);
    return [all.find((id) => !ENGINES[id].reach), all.find((id) => ENGINES[id].reach >= rangeNeed(r))].filter(Boolean);
  });
  const skins = choices(own, 'skin'),
    carbon = ['heal', 'thermo', 'carbon'].find((id) => skins.includes(id)) || 'alu', // dearer, but a big jet flies farther on less
    tip = choices(own, 'tip').includes('winglet') ? 'winglet' : 'plain',
    jetWings = choices(own, 'wing').includes('swept') ? ['straight', 'swept'] : ['straight'];
  return engines.flatMap((id) => SEATS.map((n) => plain(r, n, id, ENGINES[id].kind === 'fan' ? jetWings : ['straight'], tip, n >= BIG ? carbon : 'alu', limits(own, { engine: id })))).filter(Boolean);
}

// ---- for this airline ----
// What it has and earns now, worked out once for all the places
export const footing = (game) => ({ m: market(game), lines: forecast(game), earns: expected(game), lends: lender(game) });
const rate = (x, gain) => ({ ...x, gain, value: tenYears(x.cost, gain, x.wait) });

// What comes on top of the plane and its drawings: opening the place, and the inventions to buy first
const extras = (game, r, more) => (isOpen(game, r) ? 0 : r.setup) + more.reduce((a, id) => a + stillCosts(game, tech(id)), 0);
// and how long it is until you could build it: saving and working on the inventions go on side by side
export const waitFor = (game, cost, d, more, earns, lend) => Math.max(yearsToSave(game, cost, d, earns, lend), ...more.map((id) => yearsToGet(game, tech(id))));
// One plane you've already drawn or been shown, with what it costs and brings in today
export function priced(game, { r, d, more = [] }, now = footing(game)) {
  const cost = newSheet(drawnPrice(d), game) + extras(game, r, more);
  return rate({ r, d, more, cost, wait: waitFor(game, cost, d, more, now.earns) }, addGain(game, { ...d, off: USUAL }, r.id, now.earns));
}

// The two sizes that look best at a place, from a quick look at what each would earn. `more` is inventions you'd buy for it first.
export function rough(game, r, now, more = []) {
  const own = more.length ? { ...game, tech: [...game.tech, ...more] } : game,
    extra = extras(game, r, more),
    t = now.lines.find((t) => t.r === r);
  return sizes(own, r)
    .map(({ d, price }) => {
      const cost = newSheet(price, game) + extra,
        year = planeYear({ d: { ...d, off: USUAL }, built: game.year }, r, game.year, Math.max(0, t.want - t.carried), undefined, now.m);
      return rate({ r, d, more, cost, wait: waitFor(game, cost, d, more, now.earns, now.lends(d)) }, year.profit);
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, 2);
}
// The best of those, by the whole airline's year with it: { r, d, more, value, wait (years to save),
// cost (the plane, its drawings, opening the place, and the inventions), gain (a year) }
export const bestOf = (game, list, now) =>
  list.map((x) => rate(x, addGain(game, { ...x.d, off: USUAL }, x.r.id, now.earns))).sort((a, b) => b.value - a.value)[0] ?? null;

// The size that would do the most for you at a place in ten years, counting the time to save for it, or null
export const sketch = (game, r, now = footing(game)) => bestOf(game, rough(game, r, now), now);
