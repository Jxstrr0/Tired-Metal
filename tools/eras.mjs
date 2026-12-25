// Plays whole airlines from the first year to the last, to check the tech tree and the money.
//   node tools/eras.mjs          a table of play styles
//   node tools/eras.mjs one      one airline, year by year (or: many, both, frugal, ...)
import * as D from '../src/sim/design.js';
import * as E from '../src/sim/eras.js';
import * as T from '../src/sim/tech.js';
import { ENGINES, trait, BASIC, SKINS } from '../src/sim/parts.js';

// Stand-in places until the real map is on main
export const ROUTES = [
  { name: 'Gravel Lake', dist: 450, strip: 800, soft: true, noFuel: true, want: 78, fare: 98, gust: 1.15, grow: .5 },
  { name: 'Rivertown', dist: 300, strip: 1500, want: 190, fare: 43, gust: .95 },
  { name: 'North Point', dist: 1400, strip: 1200, want: 44, fare: 168, gust: 1.6, grow: .6 },
  { name: 'City', opens: 1985, dist: 750, strip: 1900, want: 230, fare: 74, gust: .9 },
  { name: 'Coast', opens: 1990, dist: 1200, strip: 2100, want: 200, fare: 125, gust: 1.1 },
  { name: 'Quiet city', opens: 1994, dist: 500, strip: 1300, want: 260, fare: 66, gust: .8, quiet: 82 },
  { name: 'Hub', opens: 1997, dist: 2400, strip: 2600, want: 330, fare: 230, gust: .9 },
  { name: 'Ocean', opens: 2003, dist: 5400, strip: 3200, want: 230, fare: 470, gust: 1 },
];
let rng = 1; const rand = () => (rng = (rng * 16807) % 2147483647) / 2147483647;
const statsOf = new WeakMap(), stats = d => { let s = statsOf.get(d); if (!s) statsOf.set(d, s = D.stats(d)); return s; };
const age = (p, y) => Math.max(0, y - p.built - (p.young || 0));
export function planeYear(p, r, year, left, m, pace = 1) {
  const d = p.d, s = stats(d), work = 1 - (p.out || 0), trips = pace * 8 / (2 * (r.dist / s.kmh + s.turn)), room = trips * d.seats, carried = Math.min(room, left), full = carried / room;
  const eng = ENGINES[d.engine || 't80'], old = year > eng.until ? Math.max(.8, .9 - .01 * (year - eng.until)) : 1;
  const ticket = r.fare * m.fare * old * (.85 + .15 * Math.min(1.3, s.kmh / 450)), useful = Math.min(1, .35 + .65 * full * 1.05);
  const income = carried * 2 * 330 * ticket * work / 1e6, fuel = trips * 2 * r.dist / s.kmh * s.burn * 330 * m.fuel * useful * work / 1e6 * 1.05;
  const crew = .2 * Math.max(1, d.seats / 50) ** .8 * trait(d, 'crew') + .0165 * d.seats, care = s.price * .035 * (1 + .22 * age(p, year) / d.frame ** .7) * (1 + Math.max(0, 1 - d.frame) * .8) * s.care * trait(d, 'shop');
  return { carried, room, income, fuel, crew, care, profit: income - fuel - crew - care };
}
const open = (r, y) => (r.opens || 0) <= y, wants = (S, r, y) => r.want * E.market(S, y, r.grow || 1).people * S.name;
function assign(S, y, m) {   // biggest earners first, each to its best place
  const left = ROUTES.map(r => open(r, y) ? wants(S, r, y) : 0);
  for (const p of S.planes) { p.route = null; let best = -.3; ROUTES.forEach((r, i) => { if (left[i] <= 0 || !D.canFly(p.d, r, stats(p.d))) return; const v = planeYear(p, r, y, left[i], m).profit; if (v > best) { best = v; p.route = i; } }); p.est = best; if (p.route != null) left[p.route] -= planeYear(p, ROUTES[p.route], y, left[p.route], m).carried; }
  return left;
}
const pick = a => a[Math.floor(rand() * a.length)], mid = (lo, v, hi) => Math.max(lo, Math.min(hi, v));
// The best plane this airline can draw for one place: guess for a while, then nudge the best guess
export function best(S, r, year, left, m, how, budget = 1e9, tries = 260) {
  const L = T.limits(S, { engine: T.has(S, 'jet1') ? 'jet1' : 't80' }), [lo, hi] = how.frame, slots = ['engine', 'wing', 'skin', 'tip', 'deck', 'flaps', 'radar', 'sensors'], room = mid(14, left * (how.share || 1), L.seats[1]); let b = null;
  for (let i = 0; i < tries; i++) {
    let d;
    if (!b || i < tries * .4) { d = { count: 2, fat: !!r.soft }; for (const k of slots) d[k] = pick(T.choices(S, k)); const jet = ENGINES[d.engine].kind === 'fan'; d.seats = 10 + rand() * (room - 10); d.span = (14 + rand() * 14) * Math.max(1, d.seats / 50) ** .5; d.hp = d.seats * (jet ? 50 + rand() * 70 : 20 + rand() * 50); d.fuel = 300 + D.rangeNeed(r) * d.seats * (.01 + rand() * .04); d.frame = lo + rand() * (hi - lo); }
    else { d = { ...b.d }; for (const k of ['seats', 'span', 'hp', 'fuel', 'frame']) if (rand() < .5) d[k] *= .9 + rand() * .2; if (rand() < .3) { const k = pick(slots); d[k] = pick(T.choices(S, k)); } }
    d.seats = Math.round(Math.min(room, d.seats)); d.frame = mid(lo, d.frame, hi); for (const k of ['seats', 'span', 'hp', 'fuel']) d[k] = mid(L[k][0], d[k], L[k][1]);
    if (T.blocked(S, d)) continue; const s = stats(d); if (s.price > budget || !D.canFly(d, r, s) || D.storm(s, r) * 1.12 > s.limit) continue;
    let v = 0; for (const k of [1, 6, 11]) v += planeYear({ d, built: year }, r, year + k, left, m).profit / 3; const score = v - (tire(d, s, r) * .2 + how.thrift) * s.price;
    if (!b || score > b.score) b = { d, s, v, score, wear: tire(d, s, r) };
  }
  return b;
}
const tire = (d, s, r) => .5 * (D.storm(s, r) / s.limit / .9) ** 5 * SKINS[d.skin || 'alu'].tire;
export function play(how, seed, log) {
  rng = seed; const S = { year: E.SPAN.start, cash: 10, planes: [], tech: [], name: 1, era: seed }, end = how.end || E.SPAN.end, tally = { cracks: 0, torn: 0, refits: 0, built: 0, low: 10, worth: {}, tech: 0 };
  while (S.year <= end) {
    const y = S.year, m = E.market(S), keep = 1.5 + S.planes.length * .25, bought = [];
    for (const t of T.TECH) if (T.techState(S, t) === 'ready' && !how.skip?.includes(t.id) && y >= t.year + (how.wait || 0) && S.cash > T.techCost(t, y) * (how.keen || 3) + keep) { tally.tech += T.techCost(t, y); T.buyTech(S, t.id); bought.push(t.id); }
    let left = assign(S, y, m);
    // refits
    if (how.refit) for (const p of S.planes) if (p.route != null) {
      const r = ROUTES[p.route], now = planeYear(p, r, y, 1e4, m).profit; let best = null;
      for (const f of T.refits(S, p.d, stats(p.d).price)) { if (!D.canFly(f.d, r)) continue; const q = { ...p, d: f.d, young: (p.young || 0) + (f.slot === 'engine' ? age(p, y) * .5 : 0) }, gain = planeYear(q, r, y, 1e4, m).profit - now, v = gain * Math.min(8, end - y) - f.cost - f.out * Math.max(0, now); if (v > (best?.v || f.cost * .5)) best = { v, f, q }; }
      if (best && S.cash > best.f.cost + keep) { S.cash -= best.f.cost; Object.assign(p, { d: best.f.d, young: best.q.young, out: best.f.out }); tally.refits++; }
    }
    // cracks: patch it, or let it go if it's not worth the bill
    for (const p of S.planes) if (p.tired >= 1) { tally.cracks++; const s = stats(p.d), bill = s.price * .14 * SKINS[p.d.skin].fix; if (p.est * Math.min(6, end - y) > bill && S.cash > bill) { S.cash -= bill; p.tired = p.d.brace || !SKINS[p.d.skin].patch ? .35 : 0; if (SKINS[p.d.skin].patch) p.d = { ...p.d, brace: 1 }; p.out = .25; } else p.gone = 1; }
    for (const p of S.planes) if (p.est < 0 && y - p.built > 4 && m.people > .7 * E.market({}, y).people || how.sell && y - p.built > how.sell) p.gone = 1;
    for (const p of S.planes) if (p.gone) S.cash += resale(p, y) * (p.tired >= 1 ? .7 : 1); S.planes = S.planes.filter(p => !p.gone); left = assign(S, y, m);
    // buy what pays back best
    const cash = S.cash - (S.planes.length ? keep : .3), first = !S.planes.length && y === E.SPAN.start, plans = ROUTES.map((r, i) => left[i] < 12 ? null : best(S, r, y, left[i], m, how, first ? Math.min(cash, how.price[1]) : cash));
    for (let n = 0; n < 6 && S.planes.length < how.fleet; n++) {
      let b = null; plans.forEach((q, i) => { if (!q || left[i] < q.d.seats * .5) return; const price = q.s.price * (T.has(S, 'line') && n >= 2 ? .88 : 1), v = planeYear({ d: q.d, built: y - 5 }, ROUTES[i], y, left[i], m).profit - q.wear * price * .2; if (price > S.cash - (S.planes.length ? keep : .3) || v * Math.min(12, end - y + 1) < price * 1.15) return; const score = v - price * how.thrift; if (!b || score > b.score) b = { score, price, d: q.d }; });
      if (!b) break; S.cash -= b.price; S.planes.push({ d: { ...b.d, brace: 0 }, built: y, route: null, tired: 0, out: y > E.SPAN.start ? .3 : 0 }); tally.built++; left = assign(S, y, m);
    }
    // fly it
    let net = -(.3 + .12 * S.planes.length); const wait = ROUTES.map(r => open(r, y) ? wants(S, r, y) : 0);
    for (const p of S.planes) { if (p.route == null) { net -= .15; p.out = 0; continue; } const r = ROUTES[p.route], s = stats(p.d), q = planeYear(p, r, y, wait[p.route], m); wait[p.route] -= q.carried; net += q.profit - q.income * .06; if (D.storm(s, r, .8 + rand() * .32) > s.limit) { tally.torn++; net -= s.price * .22; p.tired = 0; } p.tired += tire(p.d, s, r); p.out = 0; }
    S.cash += net; if (S.cash < 0) S.cash *= 1 + m.loan; tally.low = Math.min(tally.low, S.cash); const worth = S.cash + S.planes.reduce((a, p) => a + resale(p, y + 1), 0); if (y % 10 === 9 || y === end) tally.worth[y] = worth;
    if (log) console.log(y, `net ${net.toFixed(1)}`.padEnd(10), `cash ${S.cash.toFixed(1)}`.padEnd(11), `fuel ${m.fuel.toFixed(2)} people ${m.people.toFixed(2)}`, S.planes.map(p => `${p.d.seats}${p.d.engine[0]}${p.d.engine.slice(-1)}@${p.route ?? '-'}`).join(' '), bought.length ? '+' + bought.join(',') : '', m.news.map(n => n.title).join('; '));
    S.year++; if (S.cash < -5 - worth * .1) { tally.broke = y; break; }
  }
  return { ...tally, S, end: tally.broke ? 0 : Object.values(tally.worth).at(-1) };
}
const resale = (p, y) => stats(p.d).price * .62 * .92 ** (y - p.built);
export const STYLES = {
  one: { frame: [1.2, 1.8], price: [0, 9.7], fleet: 5, refit: true, thrift: .06, skip: ['line'] },
  many: { frame: [.6, .9], price: [0, 3.3], fleet: 16, sell: 16, share: .4, thrift: .1, skip: ['shop'] },
  both: { frame: [.6, 1.8], price: [0, 9.7], fleet: 10, refit: true, thrift: .1 },
  late: { frame: [.6, 1.8], price: [0, 9.7], fleet: 10, refit: true, thrift: .1, wait: 7 },
  notech: { frame: [.6, 1.8], price: [0, 9.7], fleet: 10, refit: true, thrift: .1, skip: T.TECH.map(t => t.id) },
};
if (process.argv[1].endsWith('eras.mjs')) {
  const [, me, name, seed] = process.argv, mid = a => a.sort((x, y) => x - y)[a.length >> 1], RUNS = 8;
  if (seed) play(STYLES[name], +seed, true);
  else if (name) { const runs = Array.from({ length: RUNS }, (_, i) => play(STYLES[name], 101 + i * 37)); console.log(name.padEnd(8), [1989, 1999, 2009, 2019, E.SPAN.end].map(y => `${y} $${mid(runs.map(r => r.worth[y] || 0)).toFixed(0)}M`).join('  '), `| broke ${runs.filter(r => r.broke).length}/${RUNS} low $${mid(runs.map(r => r.low)).toFixed(0)}M`, ['cracks', 'torn', 'refits', 'built', 'tech'].map(k => k + ' ' + mid(runs.map(r => r[k])).toFixed(0)).join(' ')); }
  else { const { spawn } = await import('node:child_process'); for (const k in STYLES) spawn(process.execPath, [me, k], { stdio: 'inherit' }); }
}
