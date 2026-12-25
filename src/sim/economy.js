// What one plane earns and costs on one route. Owned by the tech tree and eras work.
import { stats } from './design.js';
import { market } from './eras.js';
import { engineOf, trait } from './parts.js';

const DAYS = 330; // flying days in a year

// Round trips a day: eight flying hours, with half an hour on the ground at each end. `pace` flies them harder.
export const flights = (s, r, pace = 1) => (8 * pace) / (2 * (r.dist / s.kmh + (s.turn ?? 0.5)));

// How old a plane feels, in years. A refit takes some off.
export const age = (p, year) => Math.max(0, year - p.built - (p.young || 0));

// Once rivals fly newer engines, a loud old plane has to sell cheaper seats, and cheaper again every year.
export function fashion(d, year) {
  const late = year - engineOf(d).until;
  return late > 0 ? Math.max(0.8, 0.9 - 0.01 * late) : 1;
}

// One plane's year on a route that still has `left` people a day waiting each way. `m` is the year's market (eras.js).
export function planeYear(p, r, year, left, pace = 1, m = market(null, year)) {
  const s = stats(p.d),
    d = p.d,
    work = 1 - (p.out || 0), // share of the year it isn't in the shop
    trips = flights(s, r, pace),
    room = trips * d.seats;
  const carried = Math.min(room, left),
    full = carried / room;

  // People pay a bit more for a fast plane.
  const ticket = r.fare * m.fare * fashion(d, year) * (0.85 + 0.15 * Math.min(1.3, s.kmh / 450));
  const useful = Math.min(1, 0.35 + 0.65 * full * 1.05); // empty flights get dropped
  const income = (carried * 2 * DAYS * ticket * work) / 1e6;

  const hours = ((trips * 2 * r.dist) / s.kmh) * DAYS;
  const fuel = ((hours * s.burn * m.fuel * useful * work) / 1e6) * 1.05;
  const pilots = 0.2 * Math.max(1, d.seats / 50) ** 0.8 * trait(d, 'crew'),
    crew = pilots + 0.0165 * d.seats;
  // Upkeep climbs with age. A strong frame ages slower, and a light one needs watching from the start.
  const old = 1 + (0.22 * age(p, year)) / d.frame ** 0.7,
    light = 1 + Math.max(0, 1 - d.frame) * 0.8;
  const care = s.price * 0.035 * old * light * (s.care ?? 1) * trait(d, 'shop');
  return { carried, room, income, cost: fuel + crew + care, fuel, crew, care, profit: income - fuel - crew - care };
}

export const resale = (p, year) => stats(p.d).price * 0.62 * 0.92 ** (year - p.built);
export const worth = (game) => game.planes.reduce((a, p) => a + resale(p, game.year), game.cash - (game.loan || 0));
