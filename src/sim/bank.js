// The bank. It lends against the planes, so worn-out metal means less money.
import { cheapestPlane } from './cheapest.js';
import { lastYear, loanRate } from './eras.js';
import { fleetValue, saleValue } from './manage.js';

const LENDS = 0.6, // share of what the fleet would sell for
  CALLS = 0.75; // owe more than this share and the bank wants some back
export const rate = (game) => loanRate(game.year);
export const loanLimit = (game) => fleetValue(game) * LENDS;
export const credit = (game) => Math.max(0, loanLimit(game) - (game.loan || 0));
// What it would lend toward one more plane like `d`. For a small airline that owes nothing, the new plane counts too, so it never
// needs all the money first. Bigger ones borrow against what they have, or debts pile up (tools/newcomer.mjs shows it).
const SMALL = 6; // planes, one hangar full
const trusted = (game) => (game.trading || game.planes.length > 0) && game.planes.length <= SMALL && !(game.loan > 0.05);
export const creditFor = (game, d) => lender(game)(d);
// The same as a function of `d`, for asking about many planes: what the whole fleet is worth is only worked out once
export function lender(game) {
  const most = trusted(game) ? loanLimit(game) : credit(game);
  return trusted(game) ? (d) => most + LENDS * saleValue(game, { d, built: game.year, tired: 0 }) : () => most;
}
// The same toward new parts for a plane it has, because they add to what the plane would sell for
export const creditForParts = (game, cost) => (trusted(game) ? loanLimit(game) + LENDS * 0.6 * cost : credit(game));
// What to keep back when spending this much. With the last dollar gone, one crack while the new plane is still at the factory ends it all.
export const spare = (cost) => 0.12 * cost;
// The airline as it would be with these planes traded in: a copy, for working out what it could buy. Even its last plane can go.
export const without = (game, planes) => ({
  ...game,
  trading: true,
  cash: game.cash + planes.reduce((a, p) => a + saleValue(game, p), 0),
  planes: game.planes.filter((q) => !planes.includes(q)),
});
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
// Short: you have to sell something before you can fly. Broke: selling everything wouldn't cover it.
export const short = (game) => (game.cash < -0.005 ? -game.cash : 0);
// Or it has no planes, and not enough for the cheapest one it could still build. `design` is what's on the drawing board.
export const broke = (game, design) => noWayBack(game, design) || (short(game) > 0 && game.cash + fleetValue(game) < (game.loan || 0));
export function noWayBack(game, design) {
  const purse = game.cash + credit(game);
  // past the last year it has reached the real ending instead
  return !game.planes.length && game.year <= lastYear(game) && cheapestPlane(game, design, purse) > purse;
}
// Would selling this plane end it all?
export const lastHope = (game, p, design) =>
  noWayBack({ ...game, cash: game.cash + saleValue(game, p), planes: game.planes.filter((q) => q !== p) }, design);
// Would paying for this end it all? `pay` does it to an airline, and gets a copy to try it on.
export function lastStraw(game, pay, design) {
  if (game.planes.length) return false;
  const after = structuredClone(game);
  pay(after);
  return noWayBack(after, design);
}
