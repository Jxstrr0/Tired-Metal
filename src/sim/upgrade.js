// What an invention would do for the planes you already own: which one it suits best, what putting it in costs, and what that
// brings in. The shop shows it before you buy, because an engine you can't afford to fit earns nothing.
import { creditForParts, spare } from './bank.js';
import { expected, planeBooks } from './books.js';
import { fashion } from './economy.js';
import { licenceFor } from './licences.js';
import { overhaulBill } from './overhaul.js';
import { SLOTS } from './parts.js';
import { tenYears, yearsToSave } from './sketch.js';
import { refit } from './tech.js';
import { stillCosts, yearsToGet } from './works.js';

const SOON = 5; // years: old engines lose a little more of their fares each year, so look ahead when weighing a new one

// One new part in one plane: { p, slot, to, name, cost, gain (a year, now), saves (a year in SOON years, in fares it won't lose) }.
// Null when it won't go in, or the plane couldn't fly its route any more.
export function upgrade(game, p, slot, to, before = expected(game)) {
  const bill = overhaulBill(game, [p], { parts: [{ slot, to }] }),
    [f] = bill.parts;
  if (!f || bill.lost.length) return null;
  const { d } = f, // the real engine may turn out a little thirstier: nobody knows yet
    after = { ...game, planes: game.planes.map((q) => (q === p ? { ...p, d, out: 0 } : q)) },
    { income } = planeBooks(game).find((b) => b.p === p),
    falls = (d) => fashion(d, game.year) - fashion(d, game.year + SOON);
  return { p, slot, to, name: SLOTS[slot][to].name, cost: bill.cost, gain: expected(after) - before, saves: Math.max(0, income * (falls(p.d) - falls(d))) };
}

// How good that is over ten years, like any other buy. `t` is the invention to get first, if you don't own it.
export function rateUpgrade(game, u, t, earns = expected(game)) {
  const first = t ? stillCosts(game, t) : 0,
    cost = u.cost + first,
    wait = Math.max(yearsToSave(game, cost, null, earns, creditForParts(game, u.cost)), t ? yearsToGet(game, t) : 0);
  return { ...u, first, cost, wait, value: tenYears(cost, u.gain + u.saves / 2, wait) };
}

// What a shop item would do for this airline: { best (the upgrade that brings in the most, or null), gain (a year, for one that
// works by itself, like the self-running office) }
export function useOf(game, t) {
  const before = expected(game);
  const all = (t.gives || []).flatMap((g) => {
    const [slot, id] = g.split(':'),
      to = isNaN(id) ? id : +id;
    return SLOTS[slot]?.[to] ? game.planes.map((p) => upgrade(game, p, slot, to, before)) : [];
  });
  const best = all.filter((u) => u?.gain + u?.saves > 0.05).sort((a, b) => b.gain + b.saves - a.gain - a.saves)[0] ?? null;
  const fee = licenceFor(t, game.year); // what others would pay for it isn't what it does for your planes
  return { best, fee, gain: expected({ ...game, tech: [...game.tech, t.id] }) - before - fee };
}

// True when no plane you own could have it
export const fitsNone = (game, t) => !(t.gives || []).some((g) => {
  const [slot, id] = g.split(':');
  return game.planes.some((p) => refit(game, p.d, slot, isNaN(id) ? id : +id).ok);
});

// Could you pay for these parts? { ok, lend (what the bank would have to put in, with a little to fly on) }
export function payForParts(game, cost) {
  const most = creditForParts(game, cost),
    gap = cost - game.cash;
  return { ok: gap <= most, lend: gap > 0 ? Math.min(most, gap + spare(cost)) : 0 };
}
