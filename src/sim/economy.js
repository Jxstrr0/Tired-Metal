// What one plane earns and costs on one route. Owned by the tech tree and eras work.
import { stats } from './design.js';
import { isOutdated } from './engines.js';
import { fuelPrice } from './eras.js';
import { openShare, speedPay } from './places.js';

const DAYS = 330; // flying days in a year

// One plane's year on a route that still has `left` people a day waiting each way, flying `trips` round trips a day
// (from trips() in places.js, which knows about the pace and crowded airports).
export function planeYear(p, r, year, left, trips) {
  const s = stats(p.d),
    work = (1 - (p.out || 0)) * openShare(r, year), // share of the year it isn't in the shop and the place is open
    room = trips * p.d.seats;
  const carried = Math.min(room, left),
    full = carried / room;

  // Once rivals fly a newer engine, a loud old plane has to sell cheaper seats. People pay more for a fast one.
  const ticket = r.fare * (isOutdated(p.d, year) ? 0.86 : 1) * speedPay(r, s.kmh);
  const useful = Math.min(1, 0.35 + 0.65 * full * 1.05); // empty flights get dropped
  const income = (carried * 2 * DAYS * ticket * work) / 1e6;

  const hours = ((trips * 2 * r.dist) / s.kmh) * DAYS;
  const fuel = ((hours * s.burn * fuelPrice(year) * useful * work) / 1e6) * 1.05;
  const crew = 0.2 + 0.0165 * p.d.seats;
  const care = s.price * 0.035 * s.care * (1 + 0.22 * (year - p.built)) + (p.d.frame < 1 ? (1 - p.d.frame) * 0.3 : 0);
  return { carried, room, income, cost: fuel + crew + care, fuel, care, profit: income - fuel - crew - care };
}

export const resale = (p, year) => stats(p.d).price * 0.62 * 0.92 ** (year - p.built);
export const worth = (game) => game.planes.reduce((a, p) => a + resale(p, game.year), game.cash - (game.loan || 0));
