// Storms and tired metal. Owned by the metal fatigue work.
import { stats } from './design.js';

// How many g a storm puts on the wings. Big, light, fast planes get thrown about more.
export const storm = (s, r, k = 1) => 1 + r.gust * k * (s.kmh / 450) * (255 / (s.mass / s.S)) * (s.trim || 1);

// How much of the metal's life one year on this route uses up. It climbs steeply near the limit.
export const fatigueYear = (s, r) => 0.5 * (storm(s, r) / s.limit / 0.9) ** 5 * (s.grow || 1);

// Sea air eats metal however gently you fly. A thicker frame lasts longer.
export const saltYear = (d, r) => (r.salt || 0) / d.frame;

// Years before the wings crack.
export const lasts = (d, r, s = stats(d)) => 1 / (fatigueYear(s, r) + saltYear(d, r));

export function fixCost(p) {
  const s = stats(p.d);
  return s.price * 0.14 * s.fix;
}

// Planes whose metal gave out since the last look. Marks them as cracked.
export function newlyCracked(game) {
  const found = game.planes.filter((p) => (p.tired || 0) >= 1 && !p.cracked);
  found.forEach((p) => (p.cracked = true));
  return found;
}

export function repair(game, planes) {
  for (const p of planes) {
    game.cash -= fixCost(p);
    p.d = { ...p.d, brace: 1 };
    p.tired = 0;
    p.cracked = false;
    p.out = 0.25;
  }
}
