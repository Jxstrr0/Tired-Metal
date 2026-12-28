// A rough drawing of a plane for one place, made from what you own. It answers "what would it take to fly there, and is it worth
// it?" before you've drawn anything, and the player can start from it. It's plain on purpose: a few tries with the sliders beat it.
// It never uses roll(), never changes the airline, and leaves room for the real plane coming out worse than the drawing.
import { expected } from './books.js';
import { completeDesign } from './design.js';
import { fit, rangeNeed } from './fit.js';
import { engineOf } from './parts.js';
import { isOpen } from './places.js';
import { drawnPrice, newSheet } from './project.js';
import { choices, limits, outgrown } from './tech.js';

const SEATS = [14, 18, 24, 32, 40, 50, 70, 100, 140],
  WINGS = [18, 20, 22, 24, 26, 28, 30, 33, 36], // metres
  POWER = { prop: [25, 32, 40, 50, 65, 95], fan: [55, 70, 90, 115] }, // hp a seat
  WORSE = { heavy: 1.08, strong: 0.88, thirst: 1.12 }; // about as badly as a new plane turns out

// What the airline would gain in a year with one more plane like this one
export function addGain(game, d, id) {
  const before = expected(game);
  game.planes.push({ id: -1, d, mk: 0, built: game.year, route: id });
  const gain = expected(game) - before;
  game.planes.pop();
  return gain;
}

// How good a buy is over ten years, in $M: what it brings in once you have it, less what it costs
export const tenYears = (cost, gain, wait = 0) => gain * Math.max(0, 10 - wait) - cost;

// The cheapest plane with this many seats that would surely fly there, or nothing. Finding it takes a while and nothing that
// happens in the airline changes the answer, so it's worked out once.
const found = new Map();
function cheapest(game, r, seats, engine) {
  const lim = limits(game, { engine }),
    key = [r.id, seats, engine, lim.seats[1]].join();
  if (!found.has(key)) found.set(key, seats > lim.seats[1] ? null : search(r, seats, engine, lim));
  return found.get(key);
}
function search(r, seats, engine, lim) {
  const { kind, burn } = engineOf({ engine });
  let best = null;
  for (const span of WINGS)
    for (const hp of POWER[kind].map((n) => Math.max(lim.hp[0], Math.round((n * seats) / 50) * 50))) {
      if (span < lim.span[0] || span > lim.span[1] || hp > lim.hp[1]) continue;
      // fuel for the trip and some to spare: first a guess, then what the plane says it needs
      const d = completeDesign({ seats, span, hp, engine, frame: 1.1, fat: !!r.soft && engineOf({ engine }).soft !== false, fuel: 300 + rangeNeed(r) * hp * burn * 0.004 });
      for (let i = 0; i < 3; i++) {
        const c = fit({ ...d, off: WORSE }, r).checks?.find((c) => c.id === 'range');
        if (c) d.fuel = (d.fuel * c.limit * 1.05) / Math.max(1, c.value);
        d.fuel = Math.ceil(Math.min(lim.fuel[1], Math.max(lim.fuel[0], d.fuel)) / 50) * 50;
      }
      const price = drawnPrice(d);
      if ((!best || price < best.price) && fit({ ...d, off: WORSE }, r).ok && fit(d, r).checks.every((c) => c.ok)) best = { d, price };
    }
  return best;
}

// { d, cost (the plane, its drawings, and opening the place), gain (a year) } for the size that does best there, or nothing.
export function sketch(game, r) {
  const engines = choices(game, 'engine').filter((id) => !engineOf({ engine: id }).store && !outgrown(game, id));
  let best = null;
  for (const x of SEATS.flatMap((n) => engines.map((id) => cheapest(game, r, n, id))).filter(Boolean)) {
    const cost = newSheet(x.price) + (isOpen(game, r) ? 0 : r.setup),
      gain = addGain(game, x.d, r.id);
    if (!best || tenYears(cost, gain) > tenYears(best.cost, best.gain)) best = { d: x.d, cost, gain };
  }
  return best;
}
