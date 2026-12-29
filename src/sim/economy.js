// What one plane earns and costs on one route. Owned by the tech tree and eras work.
import { stats } from './design.js';
import { market } from './eras.js';
import { engineOf, storeOf, trait } from './parts.js';
import { openShare, speedPay, trips } from './places.js';

const DAYS = 330; // flying days in a year

// How old a plane feels, in years. A refit takes some off.
export const age = (p, year) => Math.max(0, year - p.built - (p.young || 0));

// Once rivals fly newer engines, a loud old plane has to sell cheaper seats: 4% off, then 8%, and so on down to a fifth. Never all at once, or
// a good route turns bad overnight and nobody can see why.
export function fashion(d, year) {
  const late = year - engineOf(d).until;
  return late > 0 ? Math.max(0.8, 1 - 0.04 * late, 0.9 - 0.01 * late) : 1;
}

// One plane's year on a route that still has `left` people a day waiting each way, flying `daily` round trips a day
// (trips() in places.js knows about the pace and crowded airports). `m` is the year's market (eras.js).
export function planeYear(p, r, year, left, daily = trips(r, [stats(p.d)])[0], m = market(null, year)) {
  const s = stats(p.d),
    d = p.d,
    work = (1 - (p.out || 0)) * openShare(r, year), // share of the year it isn't in the shop and the place is open
    room = daily * d.seats;
  const carried = Math.min(room, left),
    full = carried / room;

  // People pay more for a fast plane.
  const ticket = r.fare * m.fare * fashion(d, year) * speedPay(r, s.kmh, m.usual);
  const useful = Math.min(1, 0.35 + 0.65 * full * 1.05); // empty flights get dropped
  const income = (carried * 2 * DAYS * ticket * work) / 1e6;

  const hours = daily * 2 * DAYS * (r.dist / s.kmh + (engineOf(d).up || 0));
  const fuel = ((hours * s.burn * m[storeOf(d)?.pay || 'fuel'] * useful * work) / 1e6) * 1.05;
  // Airports charge by weight, so a heavy frame costs a little on every flight.
  const fees = (((daily * 2 * DAYS * s.mass) / 1000) * m.landing * useful * work) / 1e6;
  const pilots = 0.2 * Math.max(1, d.seats / 50) ** 0.8 * trait(d, 'crew'),
    crew = pilots + 0.0165 * d.seats;
  // Upkeep climbs with age. A strong frame ages slower, and a light one needs watching from the start.
  const old = 1 + (0.19 * age(p, year)) / d.frame ** 1.2,
    light = 1 + Math.max(0, 1 - d.frame) * 0.8;
  const care = s.price * 0.035 * old * light * (s.care ?? 1) * trait(d, 'shop');
  const cost = fuel + fees + crew + care;
  const people = carried * 2 * DAYS * work; // in the whole year
  return { carried, people, room, income, cost, fuel, fees, crew, care, profit: income - cost };
}

// What it sells for. Parts put in later count from the year they went in: p.fitted is { year, cost }.
const KEEPS = 0.62,
  FADES = 0.92; // a year
export const resale = (p, year) => KEEPS * (stats(p.d).price * FADES ** (year - p.built) + partsWorth(p, year));
const partsWorth = (p, year) => (p.fitted ? p.fitted.cost * FADES ** (year - p.fitted.year) : 0);
export const addParts = (p, year, cost) => (p.fitted = { year, cost: partsWorth(p, year) + cost });
export const worth = (game) => game.planes.reduce((a, p) => a + resale(p, game.year), game.cash - (game.loan || 0));
