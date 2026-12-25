// Everything a design can be made of, and what each choice does to it. Numbers only, no drawing.
// A part is never just better: each one gives something and takes something.
// Traits are multipliers unless they say otherwise, and a missing trait changes nothing:
//   weight, price, drag, lift (grip at low speed), strong (g the wings take), burn, shop (upkeep)

// Bodies come in sizes. One seat past `seats` means the next body up: heavier and dearer, with a deeper wing root.
// span and mass are what that size of wing is built around, so a big plane isn't judged like a bush plane.
export const BODIES = [
  { id: 'small', name: 'Small body', seats: 50, base: 1000, span: 22, mass: 12000, price: .5, crew: .2 },
  { id: 'mid', name: 'Regional body', seats: 110, base: 3500, span: 29, mass: 32000, price: 2.5, crew: .45 },
  { id: 'big', name: 'Long body', seats: 200, base: 8000, span: 36, mass: 66000, price: 6, crew: .8 },
  { id: 'wide', name: 'Wide body', seats: 320, base: 22000, span: 54, mass: 140000, price: 14, crew: 1.5 },
];
export const bodyOf = d => BODIES.find(b => d.seats <= b.seats) || BODIES.at(-1);

// pull: thrust. burn: kg per hp an hour. kg and price: per hp. noise: dB against a T-80. air: how thick it is up where
// it cruises. top: km/h. until: the year rivals make it look old. soft: false can't use gravel. gen: refits only go up.
export const ENGINES = {
  piston: { name: 'Old piston', kind: 'prop', gen: 0, pull: .92, burn: .19, kg: .34, price: .00022, noise: 4, air: .75, top: 460, until: 1984, shop: 1.4 },
  t80: { name: 'T-80 turboprop', kind: 'prop', gen: 1, pull: 1, burn: .165, kg: .24, price: .0004, noise: 0, air: .65, top: 620, until: 1992 },
  q90: { name: 'Q-90 quiet turboprop', kind: 'prop', gen: 2, pull: 1.2, burn: .106, kg: .27, price: .00052, noise: -5, air: .65, top: 640, until: 2024 },
  hybrid: { name: 'H-5 hybrid', kind: 'prop', gen: 3, pull: 1.25, burn: .045, kg: 1.05, price: .0008, noise: -9, air: .65, top: 560, until: 2060, reach: 700 },
  jet1: { name: 'J-30 jet', kind: 'fan', gen: 1, pull: 1, burn: .185, kg: .16, price: .00032, noise: 3, air: .38, top: 860, until: 1996, shop: 1.1, soft: false },
  fan2: { name: 'F-50 big fan', kind: 'fan', gen: 2, pull: 1.05, burn: .138, kg: .19, price: .0004, noise: -4, air: .38, top: 880, until: 2006, soft: false },
  fan3: { name: 'F-70 wide fan', kind: 'fan', gen: 3, pull: 1.1, burn: .115, kg: .21, price: .00046, noise: -8, air: .38, top: 880, until: 2018, soft: false, legs: true },
  gear4: { name: 'G-90 geared fan', kind: 'fan', gen: 4, pull: 1.15, burn: .092, kg: .23, price: .00056, noise: -12, air: .38, top: 880, until: 2060, shop: 1.45, soft: false, legs: true },
};
// slim: wingspan squared over wing area. top: km/h before the air piles up on it.
export const WINGS = {
  straight: { name: 'Straight wing', slim: 11, lift: 1, top: 640 },
  swept: { name: 'Swept wing', slim: 9.5, lift: .86, top: 880, drag: .85, weight: 1.08, strong: .95 },
  slim: { name: 'Long slim wing', slim: 14, lift: .95, top: 860, drag: .74, weight: 1.12, strong: .82, needs: { skin: 'carbon' } },
};
export const TIPS = {
  tank: { name: 'Tip tanks' },
  plain: { name: 'Plain tips', burn: 1.03, strong: 1.03 },
  winglet: { name: 'Winglets', burn: .94, strong: .94 },
  raked: { name: 'Raked tips', burn: .91, strong: .9 },
};
// tire: how fast it wears. grow: how fast a crack runs. hide: how much of one your eyes miss, 0 to 1.
// spread: how many places go at once. fix: what repairs cost. patch: can you bolt a brace on?
export const SKINS = {
  alu: { name: 'Riveted aluminum', tire: 1, grow: 1, hide: .1, spread: 1, fix: 1, patch: true },
  bonded: { name: 'Bonded panels', weight: .94, price: 1.03, tire: .7, grow: 1.1, hide: .35, spread: 4, fix: 1.2, patch: true },
  lithium: { name: 'Lithium alloy', weight: .89, price: 1.12, tire: .85, grow: 2.2, hide: .15, spread: 1, fix: 1.4, patch: true },
  carbon: { name: 'Carbon', weight: .8, price: 1.3, tire: .25, grow: .8, hide: .9, spread: 1, fix: 2.4, patch: false },
};
// crew: share of the usual cockpit pay. gust: share of a storm that reaches the wings.
export const DECKS = {
  dials: { name: 'Dials' },
  glass: { name: 'Screens', crew: .55, price: 1.02 },
  wire: { name: 'Fly-by-wire', crew: .55, gust: .74, price: 1.05 },
};
export const FLAPS = { name: 'Big flaps', lift: 1.2, weight: 1.03, shop: 1.12, price: 1.02 };
export const RADAR = { name: 'Storm radar', gust: .85, slow: .06, price: 1.008 };
export const SENSORS = { name: 'Crack sensors', shop: 1.06, price: 1.015 };

// What a design is made of when it doesn't say
export const BASIC = { engine: 't80', count: 2, mount: 'wing', wing: 'straight', tip: 'tank', skin: 'alu', deck: 'dials', flaps: 0, radar: 0, sensors: 0 };
export const SLOTS = { engine: ENGINES, wing: WINGS, tip: TIPS, skin: SKINS, deck: DECKS, flaps: { 1: FLAPS }, radar: { 1: RADAR }, sensors: { 1: SENSORS } };
export const partsOf = d => Object.entries(SLOTS).map(([k, t]) => t[d[k] ?? BASIC[k]]).filter(Boolean);
// All of a design's parts multiplied together for one trait
export const trait = (d, k) => partsOf(d).reduce((a, p) => a * (p.kind && k === 'burn' ? 1 : k === 'price' && p.kind ? 1 : p[k] ?? 1), 1);
