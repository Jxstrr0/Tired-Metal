// Everything a design can be made of, and what each choice does to it. Numbers only, no drawing.
// A part is never just better: each one gives something and takes something.
// Traits are multipliers unless they say otherwise, and a missing trait changes nothing:
//   weight, price, drag, lift (grip at low speed), strong (g the wings take), trim (share of a storm that
//   reaches the wings), crew (cockpit pay), shop (upkeep). design.js turns these into a plane.

// pull: thrust. burn: kg per hp an hour. kg and price: per hp. noise: dB against a T-80. top: km/h.
// until: the year rivals make it look old. soft: false can't use gravel. reach: the farthest it goes, whatever the tanks
// hold. up: extra hours of fuel each flight burns getting up high, so short hops suit props. legs: the fan is so wide it
// needs tall ones. gen: refits only go up.
export const ENGINES = {
  piston: {
    name: 'Old piston',
    kind: 'prop',
    gen: 0,
    pull: 0.92,
    burn: 0.19,
    kg: 0.34,
    price: 0.00022,
    noise: 4,
    top: 460,
    until: 1984,
    shop: 1.4,
  },
  t80: {
    name: 'T-80 turboprop',
    kind: 'prop',
    gen: 1,
    pull: 1,
    burn: 0.165,
    kg: 0.24,
    price: 0.0004,
    noise: 0,
    top: 620,
    until: 1992,
  },
  q90: {
    name: 'Q-90 quiet turboprop',
    kind: 'prop',
    gen: 2,
    pull: 1.2,
    burn: 0.106,
    kg: 0.27,
    price: 0.00052,
    noise: -5,
    top: 640,
    until: 2024,
  },
  hybrid: {
    name: 'H-5 hybrid',
    kind: 'prop',
    gen: 3,
    pull: 1.25,
    burn: 0.045,
    kg: 1.05,
    price: 0.0008,
    noise: -9,
    top: 560,
    until: 2060,
    reach: 700,
  },
  jet1: {
    name: 'J-30 jet',
    kind: 'fan',
    up: 0.25,
    gen: 1,
    pull: 1,
    burn: 0.185,
    kg: 0.16,
    price: 0.00032,
    noise: 3,
    top: 860,
    until: 1996,
    shop: 1.1,
    soft: false,
  },
  fan2: {
    name: 'F-50 big fan',
    kind: 'fan',
    up: 0.25,
    gen: 2,
    pull: 1.05,
    burn: 0.138,
    kg: 0.19,
    price: 0.0004,
    noise: -4,
    top: 880,
    until: 2006,
    soft: false,
  },
  fan3: {
    name: 'F-70 wide fan',
    kind: 'fan',
    up: 0.25,
    gen: 3,
    pull: 1.1,
    burn: 0.115,
    kg: 0.21,
    price: 0.00046,
    noise: -8,
    top: 880,
    until: 2018,
    soft: false,
    legs: true,
  },
  gear4: {
    name: 'G-90 geared fan',
    kind: 'fan',
    up: 0.25,
    gen: 4,
    pull: 1.15,
    burn: 0.092,
    kg: 0.23,
    price: 0.00056,
    noise: -12,
    top: 880,
    until: 2060,
    shop: 1.45,
    soft: false,
    legs: true,
  },
};
// top: km/h before the air piles up on it
export const WINGS = {
  straight: { name: 'Straight wing', top: 750 },
  swept: {
    name: 'Swept wing',
    lift: 0.88,
    weight: 1.05,
    drag: 0.85,
    strong: 0.95,
    price: 1.03,
    top: 900,
    needs: { kind: 'fan' },
  },
  slim: {
    name: 'Long slim wing',
    lift: 0.95,
    weight: 1.05,
    drag: 0.7,
    strong: 0.84,
    price: 1.12,
    top: 880,
    needs: { skin: 'carbon' },
  },
};
export const TIPS = {
  plain: { name: 'Plain tips' },
  tank: { name: 'Tip tanks', drag: 1.05, strong: 1.05, price: 1.01 },
  winglet: { name: 'Winglets', drag: 0.87, strong: 0.95 },
  raked: { name: 'Raked tips', drag: 0.82, strong: 0.91 },
};
// tire: how fast it wears. grow: how fast a crack runs. hide: how much of one your eyes miss, 0 to 1.
// spread: how many places go at once. fix: what repairs cost. patch: can you bolt a brace on?
export const SKINS = {
  alu: { name: 'Riveted aluminum', tire: 1, grow: 1, hide: 0.1, spread: 1, fix: 1, patch: true },
  bonded: {
    name: 'Bonded panels',
    weight: 0.94,
    price: 1.03,
    shop: 0.92,
    tire: 0.7,
    grow: 1.1,
    hide: 0.35,
    spread: 4,
    fix: 1.2,
    patch: true,
  },
  lithium: {
    name: 'Lithium alloy',
    weight: 0.84,
    price: 1.05,
    tire: 0.85,
    grow: 2.2,
    hide: 0.15,
    spread: 1,
    fix: 1.4,
    patch: true,
  },
  carbon: {
    name: 'Carbon',
    weight: 0.8,
    price: 1.2,
    shop: 0.7,
    tire: 0.25,
    grow: 0.8,
    hide: 0.9,
    spread: 1,
    fix: 2.4,
    patch: false,
  },
};
export const DECKS = {
  dials: { name: 'Dials' },
  glass: { name: 'Screens', crew: 0.55, price: 1.02 },
  wire: { name: 'Fly-by-wire', crew: 0.55, trim: 0.74, price: 1.05 },
};
export const FLAPS = [
  { name: 'Plain flaps' },
  { name: 'Big flaps', lift: 1.2, weight: 1.03, drag: 1.02, shop: 1.12, price: 1.02 },
];
// late: hours a flight loses going around the weather
export const RADAR = [{}, { name: 'Storm radar', trim: 0.85, late: 0.08, price: 1.008 }];
export const SENSORS = [{}, { name: 'Crack sensors', shop: 1.06, price: 1.015 }];

// What a design is made of when it doesn't say
export const BASIC = {
  engine: 't80',
  count: 2,
  mount: 'wing',
  wing: 'straight',
  tip: 'plain',
  skin: 'alu',
  deck: 'dials',
  flaps: 0,
  radar: 0,
  sensors: 0,
};
export const SLOTS = {
  engine: ENGINES,
  wing: WINGS,
  tip: TIPS,
  skin: SKINS,
  deck: DECKS,
  flaps: FLAPS,
  radar: RADAR,
  sensors: SENSORS,
};
// One yearly trait (crew or shop) multiplied across every part, engine included
export const trait = (d, k) =>
  Object.entries(SLOTS).reduce((a, [slot, t]) => a * (t[d[slot] ?? BASIC[slot]]?.[k] ?? 1), 1);

export const engineOf = (d) => ENGINES[d.engine] || ENGINES[BASIC.engine];
