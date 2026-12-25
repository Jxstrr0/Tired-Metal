// DRAFT for the engineering thread: today's formulas, reading the part tables. Balance runs on it until design.js does the same.
import { BASIC, BODIES, DECKS, ENGINES, RADAR, SKINS, WINGS, bodyOf, trait } from './parts.js';
const G = 9.81;
export const completeDesign = d => ({ ...BASIC, ...d });
export function stats(raw) {
  const d = completeDesign(raw), E = ENGINES[d.engine], W = WINGS[d.wing], B = bodyOf(d), S = d.span ** 2 / W.slim, hp = d.hp * d.count * E.pull;
  const kg = trait(d, 'weight'), empty = ((B.base + d.seats * 150) * (.72 + .28 * d.frame) + S * 34 * d.frame ** .8) * kg + d.hp * d.count * E.kg + 100 + (d.fat ? 420 : 160);
  const mass = empty + d.seats * 95 + d.fuel, vl2 = 2 * mass * G / (1.1 * S * 2.1 * trait(d, 'lift')), vl = Math.sqrt(vl2);
  const acc = m => Math.max(.12, .6 * hp * 746 / (vl * .75) / mass - m * G), need = soft => vl2 / acc(soft ? .075 : .03);
  const drag = (.022 * S + .028 * d.seats + .1 + (d.fat ? .28 : 0)) * trait(d, 'drag');
  const free = Math.cbrt(2 * hp * 746 * .67 / (E.air * drag)) * 3.6, kmh = Math.min(E.top, W.top, free);
  const burn = hp * .75 * E.burn * trait(d, 'burn') * Math.max(.5, (kmh / free) ** 3), range = Math.min(E.reach || 1e9, d.fuel / burn * kmh * .88);
  const limit = 3.1 * d.frame ** .9 * (B.span / d.span) ** .7 * (B.mass / mass) ** .45 * trait(d, 'strong') * (d.brace ? 1.3 : 1);
  const price = (B.price + .07 * d.seats * (.5 + .5 * d.frame ** 1.3) + .022 * S * d.frame) * trait(d, 'price') + d.hp * d.count * E.price + d.fuel * .0001 + (d.fat ? .2 : .05);
  const noise = 40 + 13 * Math.log10(d.hp * d.count) + E.noise, shop = trait(d, 'shop');
  return { S, mass, empty, vl, need, kmh, burn, range, limit, price, noise, shop, gust: (DECKS[d.deck].gust || 1) * (d.radar ? RADAR.gust : 1), slow: d.radar ? RADAR.slow : 0, tire: SKINS[d.skin].tire };
}
export const rangeNeed = r => Math.round(r.dist * (r.noFuel ? 2 : 1) * 1.1);
export const storm = (s, r, k = 1) => 1 + r.gust * k * (s.kmh / 450) * (255 / (s.mass / s.S)) * s.gust;
export function fit(d, r, s = stats(d)) {
  const ok = s.need(r.soft) <= r.strip && (!r.soft || (d.fat && ENGINES[d.engine || 't80'].soft !== false)) && s.range >= rangeNeed(r) && (!r.quiet || s.noise <= r.quiet);
  return { ok };
}
export const fatigueYear = (s, r) => .5 * (storm(s, r) / s.limit / .9) ** 5 * s.tire;
