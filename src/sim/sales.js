// Selling your designs to rivals. They say what they need, as a design brief. You show them a plane you already fly,
// and promise how long its metal will last. A longer promise pays more. If it cracks sooner, it's your problem.
//
//   game.orders   what a rival is looking for: { id, who, place, n (planes), asks: [{ key, min or max }], made, until }
//   game.sold     what you've sold: { id, who, place, n, mk, d, sold (year), until (the promise), fee,
//                   metal (as on a plane, see fatigue.js), trouble (the joint that cracked, until you deal with it), over }
//   game.asked    the last year a rival came looking
//   game.cross    { who: year } a rival you let down won't buy from you before then
import { roll } from './airline.js';
import { possible, SCORE } from './contracts.js';
import { stats } from './design.js';
import { demand } from './eras.js';
import { ageing, IDS, lasts, metal, rebuildJoint, wearYear } from './fatigue.js';
import { fit } from './fit.js';
import { opensIn, place, PLACES } from './places.js';
import { guess } from './project.js';
import { AFTER_SALE, spend } from './spent.js';
import { arrive, mostRivals, paintOf, RIVALS, rivalAt, weighted } from './rivals.js';

const FIRST_YEAR = 1984,
  OPEN_FOR = 2; // years an order stays open
// years: the promise.  fee: what they pay you for each plane, as a share of its price
export const PROMISES = [
  { years: 5, fee: 0.08 },
  { years: 10, fee: 0.13 },
  { years: 15, fee: 0.2 },
];
export const promiseFee = (o, d, promise) => stats(d).price * promise.fee * o.n;

// ---- what they're looking for ----
// Asks come from a plane you could really build, so nobody asks for the impossible.
export function makeOrder(game) {
  const open = game.rivals || [],
    picks = [];
  for (const r of PLACES) {
    if (opensIn(game, r) > game.year || open.some((s) => s.place === r.id && (s.sold || s.from > game.year))) continue;
    const there = rivalAt(game, r.id);
    for (const who in RIVALS) {
      if (RIVALS[who].from > game.year || (game.cross?.[who] || 0) > game.year) continue;
      if (there ? there.who === who : (game.quiet?.[r.id] || 0) <= game.year)
        picks.push({ who, r, w: RIVALS[who].taste(r) * (there ? 2 : 1) });
    }
  }
  const pick = weighted(game, picks);
  if (!pick) return null;
  const { who, r } = pick,
    key = RIVALS[who].wants,
    cheap = key === 'price';
  const all = possible(game, r)
    .map((x) => ({ seats: x.d.seats, v: SCORE[key](x.d, x.s, r) }))
    .sort((a, b) => a.seats - b.seats);
  if (all.length < 8) return null;
  // of the roomier half, one that's good at what they care about. Few drawings last, so the ones that do are the top few.
  const good = all.slice(all.length >> 1).sort((a, b) => (cheap ? a.v - b.v : b.v - a.v)),
    from = key === 'lasts' ? 0.03 : 0.2,
    model = good[Math.floor(good.length * (from + 0.2 * roll(game)))],
    seats = Math.max(8, Math.floor((model.seats * 0.9) / 2) * 2);
  if (key === 'lasts' && model.v < 6) return null; // nobody can build one that lasts there yet
  const ask = {
    lasts: () => ({ min: Math.min(20, Math.floor(model.v)) }),
    kmh: () => ({ min: Math.floor(model.v / 10) * 10 }),
    price: () => ({ max: Math.ceil(model.v * 1.05 * 2) / 2 }),
  }[key]();
  return {
    ...{ id: `${game.year}-${who}-${r.id}`, who, place: r.id },
    n: Math.max(2, Math.min(6, Math.round(demand(r, game.year, { ...game, name: 1 }) / (seats * 3)))),
    asks: [
      { key: 'seats', min: seats },
      { key, ...ask },
    ],
    ...{ made: game.year, until: game.year + OPEN_FOR },
  };
}
const n0 = (v) => Math.round(v).toLocaleString('en-CA');
export const ASK_WORDS = {
  seats: (a) => `${a.min} seats`,
  kmh: (a) => `${n0(a.min)} km/h`,
  lasts: (a) => `metal good for ${a.min} years`,
  price: (a) => `$${a.max.toFixed(1)}M or less each`,
};
export const askWords = (o) => o.asks.map((a) => ASK_WORDS[a.key](a)).join(', ');
export const orderBrief = (o) => ({
  place: o.place,
  asks: o.asks.map((a) => ({ ...a, words: ASK_WORDS[a.key](a) })),
});

// ---- what you could sell them ----
// They build their own from your drawing, so without the braces a repair added to yours
const asBuilt = (d) => ({ ...d, brace: 0 });
// Does this design do the job? why: the first thing it can't do
export function answers(o, design) {
  const d = asBuilt(design),
    s = stats(d),
    r = place(o.place),
    f = fit(d, r, s);
  if (!f.ok) return { ok: false, why: f.why.short };
  const miss = o.asks.find((a) => {
    const v = SCORE[a.key](d, s, r);
    return a.max == null ? v < a.min - 1e-6 : v > a.max + 1e-6;
  });
  return miss
    ? {
        ok: false,
        why: { seats: 'too few seats', kmh: 'too slow', lasts: 'cracks too soon', price: 'too dear' }[miss.key],
      }
    : { ok: true, why: '' };
}
// Your designs, newest first, one plane of each. They want to see one flying before they buy.
export const showroom = (game) => [...new Map(game.planes.map((p) => [p.mk, p])).values()].sort((a, b) => b.mk - a.mk);
// Years before the metal cracks the way they fly, going by what you know: [low, high]. The low end allows for
// a plane that happens to tire sooner than its sisters (quirk() in fatigue.js).
export function theirYears(game, o, design) {
  const d = asBuilt(design),
    r = place(o.place),
    [low, high] = guess(game, d, (s) => lasts(d, r, s) / RIVALS[o.who].wear);
  return [low / 1.3, high];
}
// How they'd stand at that place once they fly your design
export const bought = (game, o, d, sold) => ({
  ...{ who: o.who, place: o.place, from: game.year, bought: game.year, sold, hold: 4 },
  kmh: Math.round(stats(asBuilt(d)).kmh),
  n: Math.min(3, Math.max(rivalAt(game, o.place)?.n || 0, o.n >= 4 ? 2 : 1)),
});
export function sellTo(game, o, p, promise) {
  const { d, mk } = p,
    fee = promiseFee(o, d, promise),
    id = game.sold.length + 1;
  game.cash += fee;
  game.orders = game.orders.filter((x) => x !== o);
  // no two planes are built quite the same, so theirs get an id of their own
  const x = { id, who: o.who, place: o.place, n: o.n, mk, d: { ...d, brace: 0 }, sold: game.year, fee };
  game.sold.push({ ...x, until: game.year + promise.years });
  arrive(game, o.who, o.place, game.year, bought(game, o, d, id));
  return fee;
}

// ---- when it comes back to you ----
// One of the planes you sold, in the shape fatigue.js and the hangar want. It shares the sale's metal.
export const soldPlane = (x) => ({ ...x, id: 'sold' + x.id, tired: 0.6, route: x.place, paint: paintOf(x.who) });
// Once a year. Returns the news: { type, x } where type is 'cracked' before the promise was up, or 'kept'
export function salesYear(game) {
  const news = [];
  for (const x of game.sold || []) {
    if (x.over || x.trouble) continue;
    x.metal ??= metal({ ...soldPlane(x), tired: 0 }); // the worn look is paint: their metal is new
    wearYear(soldPlane(x), place(x.place), 0.8 + roll(game) * 0.32, ageing(game, x.d), RIVALS[x.who].wear);
    const id = IDS.find((id) => x.metal[id].crack > 0);
    if (id) {
      x.trouble = id;
      // yours are built the same way, so now your mechanics know where to look
      game.weak ??= {};
      (game.weak[x.mk] ??= {})[id] ??= game.year;
      news.push({ type: 'cracked', x });
    } else if (game.year + 1 >= x.until) {
      x.over = true;
      game.name = Math.min(1, (game.name ?? 1) + 0.05);
      news.push({ type: 'kept', x });
    }
  }
  return news;
}
// At the start of a year: orders nobody filled lapse, and maybe a new one comes in. One at a time is plenty.
export function newOrders(game) {
  for (const o of game.orders) {
    const room = game.rivals.length < mostRivals(game) && !game.rivals.some((s) => s.place === o.place);
    if (o.until <= game.year && room && roll(game) < 0.5) arrive(game, o.who, o.place, game.year + 1); // they bought someone else's plane
  }
  game.orders = game.orders.filter((o) => o.until > game.year);
  const lately = game.asked && game.year - game.asked < 3;
  if (game.orders.length || lately || !game.planes.length || game.year < FIRST_YEAR || roll(game) > 0.5) return;
  const o = makeOrder(game);
  if (!o) return;
  game.orders.push(o);
  game.asked = o.made;
}
export const troubled = (game) => (game.sold || []).find((x) => x.trouble) || null;

// pay: share of the bill you take.  name: what it does to yours.  cross: years before they'll buy from you again
export const ANSWERS = {
  all: { pay: 1, name: 1, cross: 0 },
  half: { pay: 0.5, name: 0.95, cross: 4 },
  none: { pay: 0, name: 0.75, cross: 12 },
};
const BILL = 0.25; // of the planes' price: new metal, and the flying they miss
export const troubleBill = (x) => stats(x.d).price * x.n * BILL;
export function answerFor(game, x, how) {
  const a = ANSWERS[how];
  spend(game, AFTER_SALE, troubleBill(x) * a.pay);
  game.name *= a.name;
  if (a.cross) game.cross = { ...game.cross, [x.who]: game.year + a.cross };
  if (how === 'none') x.over = true; // the promise is broken, so there's nothing left to keep
  const p = soldPlane(x);
  for (const id of IDS) rebuildJoint(p, id); // they go over the whole plane while it's apart
  x.d = p.d; // a rebuilt wing is stronger
  x.trouble = null;
}
