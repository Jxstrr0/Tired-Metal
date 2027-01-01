// Inventions you're working on. You pay for one in equal parts, one before each flight, and it's yours when the last of them has flown.
// You can start early enough to have it ready the year it comes out. Work never borrows money: when there isn't enough it waits, and
// nothing you've paid for is ever lost.
//
//   game.works   { id, price (all of it, fixed the day you start), of (flights it takes), paid and done (how many of those are paid
//                for, and how many have flown), held (you've put it aside) }
//   game.made    ids of the ones that are finished, until the player has seen the card
import { FLIGHT, when } from './calendar.js';
import { NEW_TECH, spend } from './spent.js';
import { has, tech, techCost, techState } from './tech.js';

export const AT_ONCE = 2; // how many can be worked on at the same time
const KEEP = 1.5; // $M that work always leaves you with
const near = 1e-9;

export const flightsFor = (t) => (t.cost < 5 ? 2 : t.cost < 15 ? 3 : 4);
// The year one comes out for this airline. One from before the years were moved (places.js has the same) keeps what was already out.
export const outIn = (game, t) => (t.was <= (game?.early || 0) ? t.was : t.year);
export const startsAt = (t, game = null) => outIn(game, t) - flightsFor(t) * FLIGHT; // the first day it can be started: 1990.5 is fall 1990
export const workOn = (game, id) => (game.works || []).find((w) => w.id === id);
export const shareOf = (w) => w.price / w.of; // what each flight's work costs
export const leftToPay = (w) => shareOf(w) * (w.of - w.paid);
export const active = (game) => (game.works || []).filter((w) => !w.held);
export const waits = (w) => !w.held && w.paid === w.done;
export const stalled = (game) => active(game).some(waits); // is any of it waiting for money?

// The same two things for an invention you've started and one you haven't: what you still have to pay, and the years until it's yours
export const stillCosts = (game, t) => {
  const w = workOn(game, t.id);
  return w ? leftToPay(w) : techCost(t, game.year, game);
};
export function yearsToGet(game, t) {
  const w = workOn(game, t.id);
  if (w && !w.held) return (w.of - w.done) * FLIGHT;
  const busy = active(game).map((x) => (x.of - x.done) * FLIGHT);
  return (busy.length < AT_ONCE ? 0 : Math.min(...busy)) + (w ? w.of - w.done : flightsFor(t)) * FLIGHT;
}
export const readyAt = (game, t) => when(game) + yearsToGet(game, t);

// Why you can't start this one now (or pick it up again): 'full', 'grounded' or 'poor'. Nothing if you can.
export function cantWork(game, t) {
  const w = workOn(game, t.id);
  if (!game.planes.length) return 'grounded'; // nothing brings money in, and the last of it is for a plane
  if (!(w && !w.held) && active(game).length >= AT_ONCE) return 'full';
  const part = w ? (w.paid > w.done ? 0 : shareOf(w)) : techCost(t, game.year, game) / flightsFor(t);
  return game.cash < part ? 'poor' : '';
}
export function startWork(game, id) {
  const t = tech(id);
  if (!t || techState(game, t) !== 'ready' || cantWork(game, t)) return false;
  const w = { id, price: techCost(t, game.year, game), of: flightsFor(t), paid: 0, done: 0 };
  (game.works ??= []).push(w);
  payPart(game, w);
  return true;
}
function payPart(game, w) {
  spend(game, NEW_TECH, shareOf(w));
  w.paid++;
}
export const putAside = (game, id) => (workOn(game, id).held = true);
export function carryOn(game, id) {
  const w = workOn(game, id);
  if (cantWork(game, tech(id))) return false;
  delete w.held;
  if (waits(w)) payPart(game, w);
  return true;
}

// Pay for the next flight's work, the one you started first before the others
export function payWorks(game) {
  if (!game.planes.length) return;
  for (const w of active(game)) if (waits(w) && game.cash + near >= shareOf(w) + KEEP) payPart(game, w);
}
// One flight's work, for everything that's paid up. Returns the ids of what's finished.
export function doWorks(game) {
  const made = [];
  for (const w of active(game)) if (w.paid > w.done && ++w.done >= w.of) made.push(w.id);
  if (!made.length) return made;
  game.works = game.works.filter((w) => !made.includes(w.id));
  game.tech.push(...made);
  game.made = [...(game.made || []), ...made];
  return made;
}

// Only whole ones from a save. Anyone can write a save code.
export function goodWorks(game) {
  const whole = (w) =>
    w && typeof w === 'object' && tech(w.id) && !has(game, w.id) && Number.isFinite(w.price) && w.price >= 0 && [w.of, w.paid, w.done].every(Number.isInteger) && w.done >= 0 && w.done <= w.paid && w.paid <= w.of && w.done < w.of;
  const works = Array.isArray(game.works) ? game.works.filter(whole) : [];
  return works.filter((w, i) => works.findIndex((x) => x.id === w.id) === i).map((w) => ({ ...w }));
}
export const goodMade = (game) => (Array.isArray(game.made) ? game.made.filter((id) => tech(id) && has(game, id)) : []);
