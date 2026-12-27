// Can this design fly this route? Each rule is one reason a place can turn a plane away.
// To add a reason, add a rule here. The design screen, the test flight and the fix finder all pick it up.
import { stats } from './design.js';
import { engineOf, TIPS } from './parts.js';
import { storm } from './wear.js';

// How far it must be able to fly, with some to spare. Both ways if there's no fuel there.
export const rangeNeed = (r) => Math.round(r.dist * (r.noFuel ? 2 : 1) * 1.1);

const atMost = (value, limit) => ({ value, limit, ok: value <= limit, less: true });
const atLeast = (value, limit) => ({ value, limit, ok: value >= limit });
const goodTires = (d) => !!d.fat && engineOf(d).soft !== false; // some engines swallow gravel

// `check` gets the design, the route and the design's stats, and returns what the plane does and what the place asks.
// `when` says which places care; without it, they all do.
// `short` is what the route button says when it fails. The first failing rule is the one shown.
// A `worry` doesn't stop you flying there. It's just asking for trouble.
export const RULES = [
  {
    id: 'tires',
    short: 'needs fat tires',
    check: (d, r) => ({
      ...{ value: goodTires(d), limit: !!r.soft, ok: !r.soft || goodTires(d) },
      ...(engineOf(d).soft === false && { gulps: true, short: 'engines swallow gravel' }), // fat tires won't help
    }),
  },
  { id: 'runway', short: 'too short', check: (d, r, s) => atMost(s.need(r), r.strip) },
  { id: 'stop', short: "can't stop", when: (r) => r.surface === 'ice', check: (d, r, s) => atMost(s.stop(r), r.strip) },
  { id: 'range', short: 'too far', check: (d, r, s) => atLeast(s.range, rangeNeed(r)) },
  { id: 'climb', short: 'too steep', when: (r) => r.climb, check: (d, r, s) => atLeast(s.climb(r), r.climb) },
  { id: 'ice', short: 'too heavy', when: (r) => r.ice, check: (d, r, s) => atMost(s.mass / 1000, r.ice) },
  { id: 'noise', short: 'too loud', when: (r) => r.quiet, check: (d, r, s) => atMost(s.noise, r.quiet) },
  { id: 'gate', short: 'too wide', when: (r) => r.gate, check: (d, r) => atMost(d.span * (TIPS[d.tip]?.gate || 1), r.gate) },
  { id: 'wings', short: 'too weak', worry: true, check: (d, r, s) => atLeast(s.limit, storm(s, r)) },
  { id: 'engine', short: 'sinks on one engine', worry: true, check: (d, r, s) => atLeast(s.climb1, 0) },
];

// One { id, short, worry, value, limit, ok } for each rule this place cares about.
// `less` is true when the plane has to stay under the limit.
export const checks = (d, r, s = stats(d)) =>
  RULES.filter((rule) => !rule.when || rule.when(r)).map(({ id, short, worry, check }) => ({
    id,
    short,
    worry: !!worry,
    ...check(d, r, s),
  }));

// Returns { ok, why, checks, storm }:
//   why     the first rule that keeps it away, or null       storm   how many g the storms there put on this plane
export function fit(d, r, s = stats(d)) {
  const all = checks(d, r, s);
  const why = all.find((c) => !c.ok && !c.worry) || null;
  return { ok: !why, why, checks: all, storm: storm(s, r) };
}
