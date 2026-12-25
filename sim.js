// The rules: what a design can do, and how a year of flying goes. No drawing in here,
// so tools/balance.mjs can play thousands of years in a second.
export const YEARS = [1988, 1994], NEW_ENGINE = 1991, START = 10;   // money is in $ millions
export const ROUTES = [
  { id: 'gravel', name: 'Gravel Lake', what: 'Mining camp', dist: 450, strip: 800, soft: true, noFuel: true, want: 78, fare: 98, gust: 1.15 },
  { id: 'river', name: 'Rivertown', what: 'Busy city hop', dist: 300, strip: 1500, want: 190, fare: 43, gust: .95 },
  { id: 'point', name: 'North Point', what: 'Far, few people', dist: 1400, strip: 1200, want: 44, fare: 168, gust: 1.6 },
];
export const LIMITS = { seats: [10, 50, 1], span: [14, 34, .5], hp: [600, 2600, 50], fuel: [300, 3200, 50], frame: [.6, 1.8, .05] };
export const ENGINES = [
  { name: 'T-80 turboprop', pull: 1, burn: .165, kg: .24 },
  { name: 'Q-90 quiet turboprop', pull: 1.2, burn: .106, kg: .27 },
];
const G = 9.81;
// d = { seats, span, hp (each of two), fuel kg, frame, fat tires?, eng 0|1, brace 0|1 }
export function stats(d) {
  const E = ENGINES[d.eng || 0], S = d.span ** 2 / 11, hp = d.hp * 2 * E.pull;
  const empty = (1000 + d.seats * 150) * (.72 + .28 * d.frame) + S * 34 * d.frame ** .8 + d.hp * 2 * E.kg + 100 + (d.fat ? 420 : 160);
  const mass = empty + d.seats * 95 + d.fuel;
  const vl2 = 2 * mass * G / (1.1 * S * 2.1), vl = Math.sqrt(vl2);                 // lift-off speed, squared
  const acc = m => Math.max(.12, .6 * hp * 746 / (vl * .75) / mass - m * G);
  const need = soft => vl2 / acc(soft ? .075 : .03);                              // runway used, with a margin
  const drag = .022 * S + .028 * d.seats + .1 + (d.fat ? .28 : 0);
  const v = Math.cbrt(2 * hp * 746 * .67 / (.65 * drag)), kmh = Math.min(620, v * 3.6);
  const burn = hp * .75 * E.burn, range = d.fuel / burn * kmh * .88;
  const limit = 3.1 * d.frame ** .9 * (22 / d.span) ** .7 * (12000 / mass) ** .45 * (d.brace ? 1.3 : 1);   // g the wings can take
  const price = .5 + .07 * d.seats * (.5 + .5 * d.frame ** 1.3) + .022 * S * d.frame + d.hp * 2 * (d.eng ? .00052 : .0004) + d.fuel * .0001 + (d.fat ? .2 : .05);
  return { S, mass, empty, vl, need, kmh, burn, range, limit, price };
}
export const rangeNeed = r => Math.round(r.dist * (r.noFuel ? 2 : 1) * 1.1);
export const storm = (s, r, k = 1) => 1 + r.gust * k * (s.kmh / 450) * (255 / (s.mass / s.S));   // big light wings get thrown about more
export function fit(d, r, s = stats(d)) {
  const need = s.need(r.soft), rn = rangeNeed(r);
  return { need, rn, runway: need <= r.strip, tires: !r.soft || d.fat, range: s.range >= rn, storm: storm(s, r), ok: need <= r.strip && (!r.soft || d.fat) && s.range >= rn };
}
export const demand = (r, year, name = 1) => r.want * 1.05 ** (year - YEARS[0]) * name;
export const fuelPrice = year => year >= 1991 ? 1 : year >= 1990 ? .75 : .5;
export function flights(s, r) { return 8 / (2 * (r.dist / s.kmh + .5)); }   // round trips a day
// One plane's year on a route that still has `left` people a day waiting each way
export function planeYear(p, r, year, left) {
  const s = stats(p.d), work = 1 - (p.out || 0), trips = flights(s, r), room = trips * p.d.seats;
  const carried = Math.min(room, left), full = carried / room;
  // once rivals fly the new engine, a loud old plane has to sell cheaper seats
  const ticket = r.fare * (year > NEW_ENGINE && !p.d.eng ? .86 : 1) * (.85 + .15 * Math.min(1.3, s.kmh / 450));                 // people pay a bit more for a fast plane
  const useful = Math.min(1, .35 + .65 * full * 1.05);                             // empty flights get dropped
  const income = carried * 2 * 330 * ticket * work / 1e6;
  const fuel = trips * 2 * r.dist / s.kmh * s.burn * 330 * fuelPrice(year) * useful * work / 1e6 * 1.05;
  const crew = .2 + .0165 * p.d.seats, care = s.price * .035 * (1 + .22 * (year - p.built)) + (p.d.frame < 1 ? (1 - p.d.frame) * .3 : 0);
  return { carried, room, income, cost: fuel + crew + care, fuel, care, profit: income - fuel - crew - care };
}
export const resale = (p, year) => stats(p.d).price * .62 * .92 ** (year - p.built);
export const fatigueYear = (s, r) => .5 * (storm(s, r) / s.limit / .9) ** 5;
export const lasts = (d, r, s = stats(d)) => 1 / fatigueYear(s, r);   // years before the wings crack
export const fixCost = p => stats(p.d).price * .14;
// Swapping in the new engine: a frame with strength to spare just takes it
export function overhaul(d) {
  const p = stats(d).price, room = d.frame >= 1.2 ? 2 : d.frame >= .9 ? 1 : 0;
  return { room, cost: d.hp * 2 * .00052 + [.09, .05, .02][room] * p + .2, out: [.6, .4, .2][room], d: { ...d, eng: 1, hp: Math.round(d.hp * [.86, .93, 1][room]) } };
}
export const newGame = () => ({ year: YEARS[0], cash: START, planes: [], name: 1, mk: 0, log: [], seed: 7 });
export const roll = S => (S.seed = (S.seed * 16807) % 2147483647) / 2147483647;
export function forecast(S, year = S.year) {
  return ROUTES.map((r, i) => {
    let left = demand(r, year, S.name), t = { r, want: left, carried: 0, profit: 0, planes: [] };
    for (const p of S.planes.filter(p => p.route === i && fit(p.d, r).ok)) { const y = planeYear(p, r, year, left); left -= y.carried; t.carried += y.carried; t.profit += y.profit; t.planes.push([p, y]); }
    return t;
  });
}
// Fly the year. Returns what happened; the caller shows it.
export function flyYear(S) {
  const ev = [];
  for (const p of S.planes) {
    if (p.route == null) continue;
    const r = ROUTES[p.route], s = stats(p.d), hit = storm(s, r, .8 + roll(S) * .32);
    p.worst = hit;
    if (hit > s.limit) { p.out = Math.min(.9, (p.out || 0) + .45); ev.push({ type: 'torn', p, r, hit, limit: s.limit, bill: s.price * .22 }); }
    else if (p.cracked && roll(S) < .45) { p.out = Math.min(.9, (p.out || 0) + .5); ev.push({ type: 'failed', p, r, hit: s.limit * .8, limit: s.limit, bill: s.price * .3 }); S.name *= .88; }
  }
  const routes = forecast(S), parked = S.planes.filter(p => p.route == null).length * .15;
  const bills = ev.reduce((a, e) => a + e.bill, 0), profit = routes.reduce((a, t) => a + t.profit, 0) - .3 - parked;
  S.cash += profit - bills;
  const rep = { year: S.year, routes, ev, bills, profit, net: profit - bills };
  for (const p of S.planes) {
    if (p.route != null) p.tired = (p.tired || 0) + fatigueYear(stats(p.d), ROUTES[p.route]);
    p.out = 0; const e = ev.find(e => e.p === p); if (e) { p.tired = 0; p.cracked = false; if (!p.d.brace) p.d = { ...p.d, brace: 1 }; }
  }
  S.name = Math.min(1, S.name + .04); S.year++; S.log.push({ year: rep.year, net: rep.net });
  return rep;
}
export const newlyCracked = S => { const c = S.planes.filter(p => (p.tired || 0) >= 1 && !p.cracked); c.forEach(p => p.cracked = true); return c; };
export function repair(S, ps) { for (const p of ps) { S.cash -= fixCost(p); p.d = { ...p.d, brace: 1 }; p.tired = 0; p.cracked = false; p.out = .25; } }
export function doOverhaul(S, ps) { for (const p of ps) { const o = overhaul(p.d); S.cash -= o.cost; p.d = o.d; p.out = o.out; } }
export const worth = S => S.cash + S.planes.reduce((a, p) => a + resale(p, S.year), 0);
export function buy(S, d, n, mk) { const c = stats(d).price; for (let i = 0; i < n && S.cash >= c; i++) { S.cash -= c; S.planes.push({ d: { ...d }, built: S.year, route: null, tired: 0, out: S.year > YEARS[0] ? .3 : 0, mk }); } }
// Put parked planes where they earn the most
export function assign(S, all) {
  if (all) S.planes.forEach(p => p.route = null);
  for (const p of S.planes) if (p.route == null) {
    let best = 0, at = null, base = forecast(S).reduce((a, t) => a + t.profit, 0);
    ROUTES.forEach((r, i) => { if (!fit(p.d, r).ok) return; p.route = i; const v = forecast(S).reduce((a, t) => a + t.profit, 0) - base; if (v > best || at == null) { best = v; at = i; } });
    p.route = at;
  }
}
