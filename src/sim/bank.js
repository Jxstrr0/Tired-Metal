// The bank. It lends against the planes, so worn-out metal means less money.
import { loanRate } from './eras.js';
import { fleetValue, saleValue } from './manage.js';

const LENDS = 0.6, // share of what the fleet would sell for
  CALLS = 0.75; // owe more than this share and the bank wants some back
export const rate = (game) => loanRate(game.year);
export const loanLimit = (game) => fleetValue(game) * LENDS;
export const credit = (game) => Math.max(0, loanLimit(game) - (game.loan || 0));
// What it would lend toward one more plane like `d`. For a small airline that owes nothing, the new plane counts too, so it never
// needs all the money first. Bigger ones borrow against what they have, or debts pile up (tools/newcomer.mjs shows it).
const SMALL = 3; // planes
export function creditFor(game, d) {
  const n = game.planes.length;
  if (!n || n > SMALL || game.loan > 0.05) return credit(game);
  return loanLimit(game) + LENDS * saleValue(game, { d, built: game.year, tired: 0 });
}
export function borrow(game, n, most = credit(game)) {
  n = Math.min(n, most);
  game.loan = (game.loan || 0) + n;
  game.cash += n;
  return n;
}
export function repay(game, n) {
  n = Math.min(n, game.loan || 0, Math.max(0, game.cash));
  game.loan -= n;
  game.cash -= n;
  return n;
}
export const interest = (game) => (game.loan || 0) * rate(game);
// An overdraft becomes a loan while there's room
export const overdraft = (game) => game.cash < 0 && borrow(game, -game.cash);
// At the start of a year: the bank wants its money back if the planes no longer cover the loan. Returns what it took, for the card.
export function settle(game) {
  // a little slack between the two, so a loan isn't called in the year it was taken
  const over = (game.loan || 0) - fleetValue(game) * CALLS;
  let called = 0;
  if (over > 0.05) {
    called = over;
    game.cash -= over;
    game.loan -= over;
  }
  overdraft(game);
  return called;
}
// How close the bank is to calling the loan: 1 and it does. Planes lose value every year, so this creeps up.
export const strain = (game) => (game.loan > 0.05 ? game.loan / Math.max(0.01, fleetValue(game) * CALLS) : 0);
// The smallest plane that can fly anywhere costs about this much. With no planes and less than this, nothing can start again.
const CHEAPEST = 1.6;
// Short: you have to sell something before you can fly. Broke: selling everything wouldn't cover it, or there's nothing left to fly or sell.
export const short = (game) => (game.cash < -0.005 ? -game.cash : 0);
export const broke = (game) =>
  game.planes.length ? short(game) > 0 && game.cash + fleetValue(game) < (game.loan || 0) : game.cash < CHEAPEST;
