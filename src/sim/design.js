// What a design can do. These are the rules of the drawing board: no drawing, no money made here.
//
// Every number a part carries (an engine's pull, a wing's drag) lives in parts.js. This file only
// knows how those numbers add up to a plane.
import { ENGINES, WINGS, TIPS, FLAPS, SKINS, DECKS, RADAR, SENSORS } from './parts.js';
import { surfaceOf, airAt } from './places.js';

const G = 9.81, WATTS = 746;
const deg = Math.PI / 180;

// How the frame is put together. The trade is always weight now against trouble later.
//   grow: how fast a crack spreads.  tear: the share of the load a cracked joint still has to carry.
//   fix: what a repair costs.  look: extra close-up looks an inspection gets.
//   turn: hours on the ground between flights.  care: upkeep.
export const BUILDS = {
  simple: { name: 'Simple', what: 'One main spar. Light and cheap.', catch: 'If a crack reaches it, the wing goes.', weight: 1, strong: 1, drag: 1, price: 1, grow: 1, tear: 1, fix: 1, look: 0, turn: .5, care: 1 },
  spare: { name: 'Second spar', what: 'One can crack and the other holds the wing on.', catch: 'Heavier, so it needs more runway.', weight: 1.07, strong: 1.05, drag: 1, price: 1.06, grow: .6, tear: .5, fix: 1.15, look: 0, turn: .5, care: 1.05 },
  open: { name: 'Easy to open', what: 'Hatches everywhere. Quick to turn around, inspect and fix.', catch: 'A bit heavier and slower.', weight: 1.03, strong: .97, drag: 1.05, price: 1.05, grow: 1, tear: 1, fix: .6, look: 2, turn: .35, care: .75 },
};

const DEFAULTS = { engine: 't80', count: 2, mount: 'wing', wing: 'straight', tip: 'tank', skin: 'alu', deck: 'dials', flaps: 0, build: 'simple' };
const pick = (table, id, fallback) => table[id] || table[fallback];

// All the parts on a design, looked up once
export function partsOf(d) {
  return {
    engine: pick(ENGINES, d.engine, DEFAULTS.engine), wing: pick(WINGS, d.wing, DEFAULTS.wing), tip: pick(TIPS, d.tip, DEFAULTS.tip),
    flaps: FLAPS[d.flaps ? 1 : 0], skin: pick(SKINS, d.skin, DEFAULTS.skin), deck: pick(DECKS, d.deck, DEFAULTS.deck), build: pick(BUILDS, d.build, DEFAULTS.build),
    radar: RADAR[d.radar ? 1 : 0], sensors: SENSORS[d.sensors ? 1 : 0],
  };
}
const times = (P, trait) => ['wing', 'tip', 'flaps', 'skin', 'deck', 'build', 'radar', 'sensors'].reduce((k, p) => k * (P[p][trait] ?? 1), 1);

// How big a plane this is. Up to 50 seats it's always 1, and nothing below changes with it.
const size = d => Math.max(1, d.seats / 50);
// The size its wings were engineered for. Stretch a plane and it keeps the wings of the first
// version (d.sized, set in project.js), so a stretch is always a little weaker.
const sizedFor = d => Math.max(1, (d.sized || d.seats) / 50);

// d.off is how the real plane differs from the drawing: heavier, stronger, thirstier. See project.js.
export function stats(d) {
  const P = partsOf(d), E = P.engine, off = d.off || {}, n = d.count || 2, big = size(d);
  const S = d.span ** 2 / (P.wing.slim || 11), hp = d.hp * n * E.pull, fan = E.kind === 'fan';

  // Weight, in kg
  const cabin = (1000 + d.seats * 150) * (.72 + .28 * d.frame), wing = S * 34 * d.frame ** .8 * sizedFor(d) ** .45;
  const empty = ((cabin + wing) * times(P, 'weight') + d.hp * n * E.kg + 100 + (d.fat ? 420 : 160) * big) * (off.heavy || 1);
  const mass = empty + d.seats * 95 + d.fuel;

  // Getting off the ground
  const lift = 2.1 * times(P, 'lift'), vl2 = 2 * mass * G / (1.1 * S * lift), vl = Math.sqrt(vl2);
  const push = v => .6 * hp * WATTS / (v * .75);                                   // newtons, near take-off speed
  const roll = (drag, air) => { const v2 = vl2 / air; return v2 / Math.max(.12, push(Math.sqrt(v2)) * air ** .8 / mass - drag * G); };
  const need = r => roll(surfaceOf(r).roll, airAt(r));                             // runway used at a place, with a margin
  const stop = r => surfaceOf(r).brake ? vl2 / airAt(r) / (2 * surfaceOf(r).brake) : 0;   // and to pull up again, where it's slippery

  // Cruise. Fans fly up where the air is thin, which is where their speed comes from.
  const drag = (.022 * S * (P.wing.drag ?? 1) * (P.tip.drag ?? 1) + .028 * Math.min(50, d.seats) + .017 * Math.max(0, d.seats - 50) + .1 + (d.fat ? .28 : 0) * big ** .5 + (E.drag || 0) * n)
    * (P.flaps.drag ?? 1) * P.build.drag * (P.skin.drag ?? 1) * (P.radar.drag ?? 1) * (P.sensors.drag ?? 1) * (off.thirst || 1);
  const v = fan ? Math.sqrt(2 * push(vl) * .2 / (.27 * drag)) : Math.cbrt(2 * hp * WATTS * .67 / (.65 * drag));
  const kmh = Math.min(E.top || 620, P.wing.top || 620 * (fan ? 1.15 : 1), v * 3.6);
  const burn = hp * .75 * E.burn * times(P, 'burn') * (off.thirst || 1), range = Math.min(E.reach || Infinity, d.fuel / burn * kmh * .88);

  // Climbing, in degrees, below zero is down. Thin air takes both lift and power away.
  const climb = (r, going = n, slow = 1.25, use = .7, extra = 1) => {
    const air = airAt(r), v = vl / Math.sqrt(air) * slow, q = .55 * air * v * v, part = air ** .8 * going / n;
    const pull = (fan ? push(vl) * .8 : hp * WATTS * use / v) * part, hold = q * drag * extra + (mass * G) ** 2 / (q * Math.PI * d.span ** 2 * .8);
    return Math.asin(Math.max(-.4, Math.min(.6, (pull - hold) / (mass * G)))) / deg;
  };
  // One engine quits just after take-off, with a dead propeller dragging. Can the rest still climb?
  const climb1 = climb({}, n - 1, 1.2, .78, 1.3);

  // How many g the wings take
  const limit = 3.1 * d.frame ** .9 * (22 / d.span) ** .7 * (12000 / mass) ** .45 * sizedFor(d) ** .6
    * times(P, 'strong') * (d.brace ? 1.3 : 1) * (off.strong || 1);

  const price = (.5 + .07 * d.seats * (.5 + .5 * d.frame ** 1.3) * big ** .25 + .022 * S * d.frame * big ** .3) * times(P, 'price')
    + d.hp * n * E.price + d.fuel * .0001 + (d.fat ? .2 : .05) * big + (n - 2) * .15 * big;
  return {
    S, mass, empty, vl, need, kmh, burn, range, limit, price,
    stop, climb, climb1,
    noise: 40 + 13 * Math.log10(d.hp * n) + (E.noise || 0),
    trim: times(P, 'trim'), turn: P.build.turn, care: P.build.care * (1 + .08 * (n - 2)),
  };
}

export const rangeNeed = r => Math.round(r.dist * (r.noFuel ? 2 : 1) * 1.1);
// How hard storms hit. Big, light, fast planes get thrown about more.
export const storm = (s, r, k = 1) => 1 + r.gust * k * (s.kmh / 450) * (255 / (s.mass / s.S)) * (s.trim || 1);

// Everything a place asks of a plane. Each check is { id, ok, value, limit, must }.
// must: false means the plane may still fly there, it's just a bad idea.
// Places add their own by carrying the field a check looks for.
export const CHECKS = [
  { id: 'tires', of: (d, s, r) => r.soft && { value: d.fat ? 1 : 0, limit: 1, ok: !!d.fat && partsOf(d).engine.soft !== false } },
  { id: 'runway', of: (d, s, r) => ({ value: s.need(r), limit: r.strip, less: true }) },
  { id: 'stop', of: (d, s, r) => surfaceOf(r).brake && { value: s.stop(r), limit: r.strip, less: true } },
  { id: 'range', of: (d, s, r) => ({ value: s.range, limit: rangeNeed(r) }) },
  { id: 'climb', of: (d, s, r) => r.climb && { value: s.climb(r), limit: r.climb } },
  { id: 'ice', of: (d, s, r) => r.ice && { value: s.mass / 1000, limit: r.ice, less: true } },
  { id: 'noise', of: (d, s, r) => r.quiet && { value: s.noise, limit: r.quiet, less: true } },
  { id: 'gate', of: (d, s, r) => r.gate && { value: d.span, limit: r.gate, less: true } },
  { id: 'wings', must: false, of: (d, s, r) => ({ value: s.limit, limit: storm(s, r) }) },
  { id: 'engine', must: false, of: (d, s) => ({ value: s.climb1, limit: 0 }) },
];
export function checks(d, r, s = stats(d)) {
  const out = [];
  for (const c of CHECKS) {
    const k = c.of(d, s, r);
    if (k) out.push({ id: c.id, must: c.must !== false, ok: k.less ? k.value <= k.limit : k.value >= k.limit, ...k });
  }
  return out;
}
export const canFly = (d, r, s) => checks(d, r, s).every(c => c.ok || !c.must);
