// Can this design fly this route? Each rule is one reason a place can turn a plane away.
// To add a reason (ice too thin, wings too wide for the gate), add a rule here.
import { stats } from './design.js';
import { storm } from './wear.js';

// How far it must be able to fly, with some to spare. Both ways if there's no fuel there.
export const rangeNeed = (r) => Math.round(r.dist * (r.noFuel ? 2 : 1) * 1.1);

// `check` gets the design, the route and the design's stats, and returns what the plane does and what the place asks.
// `short` is what the route button says when it fails. The first failing rule is the one shown.
export const RULES = [
  {
    id: 'tires',
    short: 'needs fat tires',
    check: (d, r) => ({ value: !!d.fat, limit: !!r.soft, ok: !r.soft || !!d.fat }),
  },
  { id: 'runway', short: 'too short', check: (d, r, s) => atMost(s.need(r), r.strip) },
  { id: 'range', short: 'too far', check: (d, r, s) => atLeast(s.range, rangeNeed(r)) },
];
const atMost = (value, limit) => ({ value, limit, ok: value <= limit });
const atLeast = (value, limit) => ({ value, limit, ok: value >= limit });

// Returns { ok, why, checks, storm }:
//   checks   one { id, short, value, limit, ok } for each rule      why   the first that failed, or null
//   storm    how many g the storms there put on this plane
export function fit(d, r, s = stats(d)) {
  const checks = RULES.map((rule) => ({ id: rule.id, short: rule.short, ...rule.check(d, r, s) }));
  const why = checks.find((c) => !c.ok) || null;
  return { ok: !why, why, checks, storm: storm(s, r) };
}
