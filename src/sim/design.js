// What a design can do: its weight, speed, range, strength and price.
//
// A design is a plain object, so it can be saved. The sliders set these:
//   seats   span (wing tip to tip, m)   hp (each engine)   fuel (kg)
//   frame   (0.6 built light, 1.8 room to grow)            fat (true for fat tires)
// and these have defaults, below, so an older saved design still works.
import { engineOf } from './engines.js';

export const DEFAULTS = {
  seats: 24,
  span: 18.5,
  hp: 1050,
  fuel: 1300,
  frame: 0.85,
  fat: true,
  engine: 't80', // an id from engines.js
  count: 2, // how many engines
  mount: 'wing', // or 'tail'
  wing: 'straight', // or 'swept', 'slim'
  tip: 'plain', // or 'tank', 'winglet', 'raked'
  skin: 'alu', // or 'bonded', 'lithium', 'carbon'
  deck: 'dials', // or 'glass'
  flaps: 0,
  radar: 0,
  sensors: 0,
  brace: 0, // 1 once a repair has added braces
};

// The plane the game opens with. It can't clear the trees, on purpose.
export const FIRST_DESIGN = { ...DEFAULTS };

export const completeDesign = (d) => ({ ...DEFAULTS, ...d });

// Slider ranges: [smallest, biggest, step]. It takes the saved airline so a bigger factory can allow bigger planes.
export const LIMITS = {
  seats: [10, 50, 1],
  span: [14, 34, 0.5],
  hp: [600, 2600, 50],
  fuel: [300, 3200, 50],
  frame: [0.6, 1.8, 0.05],
};
export const limits = (_game) => LIMITS;

const GRAVITY = 9.81;

export function stats(d) {
  const engine = engineOf(d);
  const S = d.span ** 2 / 11; // wing area, m²
  const hp = d.hp * 2 * engine.pull;

  const body = (1000 + d.seats * 150) * (0.72 + 0.28 * d.frame);
  const wing = S * 34 * d.frame ** 0.8;
  const empty = body + wing + d.hp * 2 * engine.kg + 100 + (d.fat ? 420 : 160);
  const mass = empty + d.seats * 95 + d.fuel;

  // Runway used, with a margin. Gravel drags at the wheels.
  const vl2 = (2 * mass * GRAVITY) / (1.1 * S * 2.1); // lift-off speed, squared
  const vl = Math.sqrt(vl2);
  const push = (grip) => Math.max(0.12, (0.6 * hp * 746) / (vl * 0.75) / mass - grip * GRAVITY);
  const need = (route) => vl2 / push(route.soft ? 0.075 : 0.03);

  const drag = 0.022 * S + 0.028 * d.seats + 0.1 + (d.fat ? 0.28 : 0);
  const kmh = Math.min(620, Math.cbrt((2 * hp * 746 * 0.67) / (0.65 * drag)) * 3.6);
  const burn = hp * 0.75 * engine.burn; // kg an hour
  const range = (d.fuel / burn) * kmh * 0.88;

  // How many g the wings can take. Short wings, a strong frame and a light plane all help.
  const limit = 3.1 * d.frame ** 0.9 * (22 / d.span) ** 0.7 * (12000 / mass) ** 0.45 * (d.brace ? 1.3 : 1);

  const price =
    0.5 +
    0.07 * d.seats * (0.5 + 0.5 * d.frame ** 1.3) +
    0.022 * S * d.frame +
    d.hp * 2 * engine.cost +
    d.fuel * 0.0001 +
    (d.fat ? 0.2 : 0.05);
  return { S, mass, empty, vl, need, kmh, burn, range, limit, price };
}

// Swapping in a newer engine: a frame with strength to spare just takes it.
//   room 2: bolts on. room 1: needs bracing. room 0: turned down, and most of a year in the shop.
export function overhaul(d, engine) {
  const room = d.frame >= 1.2 ? 2 : d.frame >= 0.9 ? 1 : 0;
  return {
    room,
    cost: d.hp * 2 * engineOf({ engine }).cost + [0.09, 0.05, 0.02][room] * stats(d).price + 0.2,
    out: [0.6, 0.4, 0.2][room], // share of the year it can't fly
    d: { ...d, engine, hp: Math.round(d.hp * [0.86, 0.93, 1][room]) },
  };
}
