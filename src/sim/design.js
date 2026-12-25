// What a design can do: its weight, speed, range, strength and price.
//
// A design is a plain object, so it can be saved. The sliders set these:
//   seats   span (wing tip to tip, m)   hp (each engine)   fuel (kg)
//   frame   (0.6 built light, 1.8 room to grow)            fat (true for fat tires)
// and these have defaults, below, so an older saved design still works.
import { DECKS, engineOf, FLAPS, RADAR, SENSORS, SKINS, TIPS, WINGS } from './parts.js';
import { airAt, surfaceOf } from './places.js';

export const DEFAULTS = {
  seats: 24,
  span: 18.5,
  hp: 1050,
  fuel: 1300,
  frame: 0.85,
  fat: true,
  engine: 't80', // an id from parts.js
  count: 2, // how many engines
  mount: 'wing', // or 'tail'
  wing: 'straight', // or 'swept', 'slim'
  tip: 'plain', // or 'tank', 'winglet', 'raked'
  skin: 'alu', // or 'bonded', 'lithium', 'carbon'
  deck: 'dials', // or 'glass', 'wire'
  build: 'simple', // how the frame is put together: 'simple', 'spare' or 'open', below
  flaps: 0,
  radar: 0,
  sensors: 0,
  brace: 0, // 1 once a repair has added braces
};
// project.js adds three more to a design that's really being worked on: fam (which family of planes it belongs to),
// sized (how many seats its wings were engineered for) and off (how the real plane differs from the drawing).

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

// How the frame is put together. Always weight and money now against trouble later.
//   grow   how fast a crack spreads          tear   the share of the load a cracked joint still has to carry
//   fix    what a repair costs               look   extra close-up looks an inspection gets
//   turn   hours on the ground each stop     care   upkeep
// The rest work like the traits in parts.js.
export const BUILDS = {
  simple: {
    name: 'Simple',
    what: 'One main spar. Light and cheap, but one crack can take the wing.',
    ...{ grow: 1, tear: 1, fix: 1, look: 0, turn: 0.5, care: 1 },
  },
  spare: {
    name: 'Second spar',
    what: 'If one spar cracks, the other holds. Heavier, so it needs more runway.',
    ...{ weight: 1.07, strong: 1.05, price: 1.06, grow: 0.6, tear: 0.5, fix: 1.15, look: 0, turn: 0.5, care: 1.05 },
  },
  open: {
    name: 'Easy to open',
    what: 'Hatches everywhere. Quick to turn around, cheap to fix, a bit slower.',
    ...{
      weight: 1.03,
      strong: 0.97,
      drag: 1.05,
      price: 1.05,
      grow: 1,
      tear: 1,
      fix: 0.6,
      look: 2,
      turn: 0.35,
      care: 0.75,
    },
  },
};

export const buildOf = (d) => BUILDS[d.build] || BUILDS.simple;
// Every part on a design except the engine, wing first.
export const partsOf = (d) => [
  WINGS[d.wing] || WINGS.straight,
  TIPS[d.tip] || TIPS.plain,
  SKINS[d.skin] || SKINS.alu,
  DECKS[d.deck] || DECKS.dials,
  FLAPS[d.flaps ? 1 : 0],
  RADAR[d.radar ? 1 : 0],
  SENSORS[d.sensors ? 1 : 0],
  buildOf(d),
];

const GRAVITY = 9.81;
const WATTS = 746; // in a horsepower
const DEGREE = Math.PI / 180;

// How big a plane is. Up to 50 seats it's always 1, and nothing below changes with it.
const sizeOf = (seats) => Math.max(1, seats / 50);

// How one design does. `d.off` makes it the real plane instead of the drawing; without it, this is the drawing.
export function stats(d) {
  const engine = engineOf(d),
    fan = engine.kind === 'fan',
    count = d.count || 2,
    parts = partsOf(d),
    off = { heavy: 1, strong: 1, thirst: 1, ...d.off };
  const all = (trait) => parts.reduce((k, part) => k * (part[trait] ?? 1), 1);

  const size = sizeOf(d.seats),
    wingSize = sizeOf(d.sized || d.seats); // a stretched plane keeps the wings of the first one, so it's a little weaker
  const S = d.span ** 2 / (parts[0].slim || 11); // wing area, m²
  const hp = d.hp * count * engine.pull;

  // Weight, kg
  const body = (1000 + d.seats * 150) * (0.72 + 0.28 * d.frame);
  const wing = S * 34 * d.frame ** 0.8 * wingSize ** 0.45;
  const wheels = (d.fat ? 420 : 160) * size;
  const empty = ((body + wing) * all('weight') + d.hp * count * engine.kg + 100 + wheels) * off.heavy;
  const mass = empty + d.seats * 95 + d.fuel;

  // Getting off the ground. Gravel drags at the wheels; thin mountain air means a faster lift-off and weaker engines.
  const vl2 = (2 * mass * GRAVITY) / (1.1 * S * 2.1 * all('lift')); // lift-off speed at sea level, squared
  const vl = Math.sqrt(vl2);
  const thrust = (0.6 * hp * WATTS) / (vl * 0.75);
  const need = (r) => {
    const air = airAt(r),
      push = Math.max(0.12, (thrust * Math.sqrt(air) * air ** 0.8) / mass - surfaceOf(r).roll * GRAVITY);
    return vl2 / air / push; // runway used, with a margin
  };
  const stop = (r) => (surfaceOf(r).brake ? vl2 / airAt(r) / (2 * surfaceOf(r).brake) : 0);

  // Cruise. Fans fly where the air is thin, which is where their speed comes from.
  const cabin = 0.028 * Math.min(50, d.seats) + 0.017 * Math.max(0, d.seats - 50);
  const drag = (0.022 * S + cabin + 0.1 + (d.fat ? 0.28 : 0) * size ** 0.5) * all('drag') * off.thirst;
  const cruise = fan ? Math.sqrt((0.4 * thrust) / (0.27 * drag)) : Math.cbrt((2 * hp * WATTS * 0.67) / (0.65 * drag));
  const kmh = Math.min(engine.top || 620, parts[0].top || Infinity, cruise * 3.6);
  const burn = hp * 0.75 * engine.burn * all('burn') * off.thirst; // kg an hour
  const range = Math.min(engine.reach || Infinity, (d.fuel / burn) * kmh * 0.88);

  // How steeply it climbs, in degrees. Below zero, it's coming down.
  const climbAt = (r, { going = count, speed = 1.25, use = 0.7, extra = 1 } = {}) => {
    const air = airAt(r),
      v = (vl / Math.sqrt(air)) * speed,
      q = 0.55 * air * v * v;
    const pull = (((fan ? thrust * 0.8 : (hp * WATTS * use) / v) * going) / count) * air ** 0.8;
    const hold = q * drag * extra + (mass * GRAVITY) ** 2 / (q * Math.PI * d.span ** 2 * 0.8);
    return Math.asin(Math.max(-0.4, Math.min(0.6, (pull - hold) / (mass * GRAVITY)))) / DEGREE;
  };
  const climb = (r) => climbAt(r);
  // An engine quits just after lift-off, and its dead propeller drags. Can the rest still climb?
  const climb1 = climbAt({}, { going: count - 1, speed: 1.2, use: 0.78, extra: 1.3 });

  // How many g the wings can take. Short wings, a strong frame and a light plane all help.
  const limit =
    3.1 *
    d.frame ** 0.9 *
    (22 / d.span) ** 0.7 *
    (12000 / mass) ** 0.45 *
    wingSize ** 0.5 *
    all('strong') *
    (d.brace ? 1.3 : 1) *
    off.strong;

  const cabinCost = 0.07 * d.seats * (0.5 + 0.5 * d.frame ** 1.3) * size ** 0.25;
  const price =
    (0.5 + cabinCost + 0.022 * S * d.frame * size ** 0.3) * all('price') +
    d.hp * count * (engine.price ?? engine.cost) +
    d.fuel * 0.0001 +
    (d.fat ? 0.2 : 0.05) * size +
    (count - 2) * 0.15 * size;

  const noise = 40 + 13 * Math.log10(d.hp * count) + (engine.noise || 0); // dB at take-off
  const build = buildOf(d);
  return {
    ...{ S, mass, empty, vl, need, stop, kmh, burn, range, climb, climb1, limit, price, noise },
    trim: all('trim'), // share of a storm that reaches the wings
    turn: build.turn, // hours on the ground at each end
    care: build.care * (1 + 0.08 * (count - 2)), // upkeep, 1 is normal
    grow: all('grow'), // how fast cracks grow, 1 is normal
    tear: all('tear'), // how likely a cracked wing is to give out
    fix: all('fix'), // what repairs cost
  };
}

// Swapping in a newer engine: a frame with strength to spare just takes it.
//   room 2: bolts on. room 1: needs bracing. room 0: turned down, and most of a year in the shop.
export function overhaul(d, engine) {
  const room = d.frame >= 1.2 ? 2 : d.frame >= 0.9 ? 1 : 0;
  return {
    room,
    cost:
      d.hp * 2 * (engineOf({ engine }).price ?? engineOf({ engine }).cost) +
      [0.09, 0.05, 0.02][room] * stats(d).price +
      0.2,
    out: [0.6, 0.4, 0.2][room], // share of the year it can't fly
    d: { ...d, engine, hp: Math.round(d.hp * [0.86, 0.93, 1][room]) },
  };
}
