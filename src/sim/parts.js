// Everything a design can be made of, and what each choice does to it. Numbers only, no drawing.
// A part is never just better: each one gives something and takes something.
// Traits are multipliers unless they say otherwise, and a missing trait changes nothing:
//   weight, price, drag, lift (grip at low speed), strong (g the wings take), trim (share of a storm that
//   reaches the wings), crew (cockpit pay), shop (upkeep). design.js turns these into a plane.

// pull: thrust. burn: kg per hp an hour. kg and price: per hp. noise: dB against a T-80. top: km/h.
// until: the year rivals make it look old. soft: false can't use gravel. reach: the farthest it goes, whatever the tanks
// hold. legs: the fan is so wide it needs tall ones. gen: refits only go up.
export const ENGINES = {
  piston: { name: 'Old piston', kind: 'prop', gen: 0, pull: .92, burn: .19, kg: .34, price: .00022, noise: 4, top: 460, until: 1984, shop: 1.4 },
  t80: { name: 'T-80 turboprop', kind: 'prop', gen: 1, pull: 1, burn: .165, kg: .24, price: .0004, noise: 0, top: 620, until: 1992 },
  q90: { name: 'Q-90 quiet turboprop', kind: 'prop', gen: 2, pull: 1.2, burn: .106, kg: .27, price: .00052, noise: -5, top: 640, until: 2024 },
  hybrid: { name: 'H-5 hybrid', kind: 'prop', gen: 3, pull: 1.25, burn: .045, kg: 1.05, price: .0008, noise: -9, top: 560, until: 2060, reach: 700 },
  jet1: { name: 'J-30 jet', kind: 'fan', gen: 1, pull: 1, burn: .185, kg: .16, price: .00032, noise: 3, top: 860, until: 1996, shop: 1.1, soft: false },
  fan2: { name: 'F-50 big fan', kind: 'fan', gen: 2, pull: 1.05, burn: .138, kg: .19, price: .0004, noise: -4, top: 880, until: 2006, soft: false },
  fan3: { name: 'F-70 wide fan', kind: 'fan', gen: 3, pull: 1.1, burn: .115, kg: .21, price: .00046, noise: -8, top: 880, until: 2018, soft: false, legs: true },
  gear4: { name: 'G-90 geared fan', kind: 'fan', gen: 4, pull: 1.15, burn: .092, kg: .23, price: .00056, noise: -12, top: 880, until: 2060, shop: 1.45, soft: false, legs: true },
};
// top: km/h before the air piles up on it
export const WINGS = {
  straight: { name: 'Straight wing' },
  swept: { name: 'Swept wing', lift: .88, weight: 1.05, drag: .85, strong: .95, price: 1.03, top: 900, needs: { kind: 'fan' } },
  slim: { name: 'Long slim wing', lift: .95, weight: 1.05, drag: .7, strong: .84, price: 1.12, top: 880, needs: { skin: 'carbon' } },
};
export const TIPS = {
  plain: { name: 'Plain tips' },
  tank: { name: 'Tip tanks', drag: 1.05, strong: 1.05, price: 1.01 },
  winglet: { name: 'Winglets', drag: .89, strong: .94 },
  raked: { name: 'Raked tips', drag: .84, strong: .9 },
};
// tire: how fast it wears. grow: how fast a crack runs. hide: how much of one your eyes miss, 0 to 1.
// spread: how many places go at once. fix: what repairs cost. patch: can you bolt a brace on?
export const SKINS = {
  alu: { name: 'Riveted aluminum', tire: 1, grow: 1, hide: .1, spread: 1, fix: 1, patch: true },
  bonded: { name: 'Bonded panels', weight: .94, price: 1.03, shop: .92, tire: .7, grow: 1.1, hide: .35, spread: 4, fix: 1.2, patch: true },
  lithium: { name: 'Lithium alloy', weight: .86, price: 1.06, tire: .85, grow: 2.2, hide: .15, spread: 1, fix: 1.4, patch: true },
  carbon: { name: 'Carbon', weight: .8, price: 1.2, shop: .7, tire: .25, grow: .8, hide: .9, spread: 1, fix: 2.4, patch: false },
};
export const DECKS = {
  dials: { name: 'Dials' },
  glass: { name: 'Screens', crew: .55, price: 1.02 },
  wire: { name: 'Fly-by-wire', crew: .55, trim: .74, price: 1.05 },
};
export const FLAPS = [{ name: 'Plain flaps' }, { name: 'Big flaps', lift: 1.2, weight: 1.03, drag: 1.02, shop: 1.12, price: 1.02 }];
// late: hours a flight loses going around the weather
export const RADAR = [{}, { name: 'Storm radar', trim: .85, late: .08, price: 1.008 }];
export const SENSORS = [{}, { name: 'Crack sensors', shop: 1.06, price: 1.015 }];

// What a design is made of when it doesn't say
export const BASIC = { engine: 't80', count: 2, mount: 'wing', wing: 'straight', tip: 'plain', skin: 'alu', deck: 'dials', flaps: 0, radar: 0, sensors: 0 };
export const SLOTS = { engine: ENGINES, wing: WINGS, tip: TIPS, skin: SKINS, deck: DECKS, flaps: FLAPS, radar: RADAR, sensors: SENSORS };
// One yearly trait (crew or shop) multiplied across every part, engine included
export const trait = (d, k) => Object.entries(SLOTS).reduce((a, [slot, t]) => a * (t[d[slot] ?? BASIC[slot]]?.[k] ?? 1), 1);

export const engineOf = (d) => ENGINES[d.engine] || ENGINES[BASIC.engine];
