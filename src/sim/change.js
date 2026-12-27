// Why a route made more or less than the year before.
//
//   game.flew   the last two whole years, oldest first: [{ year, lines: { what: money }, places: { a place's id: its facts } }]
//
// The facts of a place are plain numbers from its forecast (manage.js), added up over both flights. Two years of them side by side
// say how much of a change came from fuel, how much from a plane in the hangar, and so on.
import { fashion } from './economy.js';
import { market } from './eras.js';
import { planeName } from './names.js';
import { storeOf } from './parts.js';
import { paceAt } from './manage.js';

const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);

// What this flight (or the year ahead) looks like at every place you fly. `part` is how much of a year `routes` covers.
export function facts(game, routes, part) {
  const m = market(game);
  const of = (t) => {
    const n = t.planes.length,
      k = part / n,
      all = (key) => sum(t.planes, ([, y]) => y[key]) + sum(t.cover, (c) => c[key] || 0),
      fuel = all('fuel');
    return {
      part,
      made: t.profit,
      income: t.income,
      fuel,
      burn: sum(t.planes, ([p, y]) => y.fuel / m[storeOf(p.d)?.pay || 'fuel']) + sum(t.cover, (c) => c.fuel / m[storeOf(c.p.d)?.pay || 'fuel']),
      fees: all('fees'),
      care: all('care') + all('crew'),
      carried: t.carried * part,
      lost: t.missed, // what planes in the hangar would have carried
      rival: t.rival * part,
      trust: (game.name ?? 1) * part,
      fare: m.fare * part,
      style: sum(t.planes, ([p]) => fashion(p.d, game.year)) * k,
      pace: paceAt(game, t.r.id).flights * part,
      planes: Object.fromEntries(t.planes.map(([p, y]) => [p.id, { name: planeName(p), made: y.profit, away: Math.min(part, p.out || 0) }])),
    };
  };
  return Object.fromEntries(routes.filter((t) => t.planes.length).map((t) => [t.r.id, of(t)]));
}

// Both flights of a year as one
export function addFacts(a = {}, b = {}) {
  const out = structuredClone(a);
  for (const [id, f] of Object.entries(b)) {
    const to = out[id];
    if (!to) {
      out[id] = structuredClone(f);
      continue;
    }
    for (const [k, v] of Object.entries(f)) if (k !== 'planes') to[k] += v;
    for (const [p, x] of Object.entries(f.planes)) {
      const y = (to.planes[p] ??= { name: x.name, made: 0, away: 0 });
      y.made += x.made;
      y.away += x.away;
    }
  }
  return out;
}

// The year is over: keep it, and the one before
export function keepYear(game, year, lines, places) {
  game.flew = [...(game.flew || []).filter((y) => y.year === year - 1), { year, lines: Object.fromEntries(lines.map((l) => [l.what, l.amount])), places }];
}

// What moved a place's profit from `was` to `now` (two sets of facts): { was, now, change, reasons: [{ id, amount, ... }] }, with at most
// two reasons, the biggest first. They all pull the same way as the change itself, so none of them needs a "but".
export function compare(was, now) {
  const change = now.made - was.made,
    way = Math.sign(change),
    out = { was: was.made, now: now.made, change, reasons: [] },
    add = (id, amount, more) => out.reasons.push({ id, amount, ...more });

  // Planes that came or went. That moves everything else too, so it's the reason by itself.
  const names = (a, b) => Object.entries(a.planes).filter(([id]) => !(id in b.planes)).map(([, x]) => x.name),
    came = names(now, was),
    went = names(was, now);
  if (came.length || went.length) return { ...out, reasons: [{ id: 'planes', amount: change, came, went }] };
  if (Math.abs(was.part - now.part) > 0.01) return { ...out, reasons: [{ id: 'half', amount: change, first: was.part < now.part }] };

  // What each would have made with every plane flying all the time
  const share = (f) => Math.min(0.95, f.lost / Math.max(1e-6, f.carried)),
    [lostWas, lostNow] = [share(was), share(now)],
    income = was.income / (1 - lostWas),
    flying = (was.fuel + was.fees) / (1 - lostWas),
    away = Object.keys(now.planes)
      .map((id) => ({ name: now.planes[id].name, was: was.planes[id].away, now: now.planes[id].away }))
      .sort((a, b) => way * (a.now - a.was - b.now + b.was))[0];
  add('away', (lostWas - lostNow) * (income - flying), { plane: away.name, share: way < 0 ? away.now : away.was });

  const price = (f) => f.fuel / Math.max(1e-6, f.burn);
  add('fuel', -flying * (was.fuel / Math.max(1e-6, was.fuel + was.fees)) * (price(now) / price(was) - 1), { by: price(now) / price(was) - 1 });
  add('care', was.care - now.care);

  // More or fewer people on board, and which of these did the most of it
  const crowd = now.carried / was.carried - 1,
    moved = (k) => Math.log(Math.max(1e-6, now[k]) / Math.max(1e-6, was[k])) * way,
    top = (list) => list.sort((a, b) => b[1] - a[1])[0][0],
    rival = way * Math.log((now.part - now.rival) / (was.part - was.rival));
  const known = rival + moved('trust') + moved('pace'),
    people = way * Math.log(now.carried / was.carried) - known;
  add(top([['people', people], ['rival', rival], ['trust', moved('trust')], ['pace', moved('pace')]]), crowd * (income - flying * 0.65));

  // What each of them paid: fares everywhere, engines people think are old, or slow planes
  const each = now.income / (1 - lostNow) / now.carried / (income / was.carried);
  add(top([['fares', moved('fare')], ['style', moved('style')], ['slow', way * Math.log(each) - moved('fare') - moved('style')]]), income * (each - 1));

  out.reasons = out.reasons.filter((x) => x.amount * way > Math.abs(change) * 0.25).sort((a, b) => way * (b.amount - a.amount)).slice(0, 2);
  return out;
}

// Is it worth saying? Only when a route starts or stops losing money, or moves by a fifth.
const worthSaying = (c) => Math.abs(c.change) >= 0.1 && (c.was < 0 !== c.now < 0 || Math.abs(c.change) > Math.abs(c.was) * 0.2);

// The year just flown beside the one before: [{ id (a place), was, now, change, reasons }], the biggest change first.
// When none of them is big by itself, the biggest is still here if it's real money.
export function changes(game) {
  const [was, now] = game.flew || [];
  if (!now) return [];
  const all = Object.keys(now.places)
      .filter((id) => was.places[id])
      .map((id) => ({ id, ...compare(was.places[id], now.places[id]) }))
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change)),
    big = all.filter(worthSaying);
  return big.length ? big : all.slice(0, 1).filter((c) => Math.abs(c.change) >= 0.3);
}

// The year ahead beside the last one, by place: { its id: { was, now, change, reasons } }. `routes` is a forecast of a whole year.
export function ahead(game, routes) {
  const last = game.flew?.at(-1);
  if (last?.year !== game.year - 1) return {};
  const next = facts(game, routes, 1),
    list = Object.keys(next)
      .filter((id) => last.places[id])
      .map((id) => [id, compare(last.places[id], next[id])]);
  return Object.fromEntries(list.filter(([, c]) => worthSaying(c)));
}

// What moved the whole year's result the most: { what (a line of the report), change }, or null in your first years
export function mainChange(game) {
  const [was, now] = game.flew || [];
  if (!now) return null;
  const all = Object.keys(now.lines).map((what) => ({ what, change: now.lines[what] - (was.lines[what] || 0) })),
    way = Math.sign(sum(all, (l) => l.change));
  return all.sort((a, b) => way * (b.change - a.change))[0];
}

// Is what a save says about past years whole? If not, start again with none.
const numbers = (table) => !!table && typeof table === 'object' && Object.values(table).every(Number.isFinite);
const KEYS = ['part', 'made', 'income', 'fuel', 'burn', 'fees', 'care', 'carried', 'lost', 'rival', 'trust', 'fare', 'style', 'pace'];
const goodPlace = (f) =>
  !!f && KEYS.every((k) => Number.isFinite(f[k])) && !!f.planes && Object.values(f.planes).every((x) => x && /^Mk\u00a0\d+[A-Z]*$/.test(x.name) && Number.isFinite(x.made) && Number.isFinite(x.away));
export const goodFacts = (places) => !!places && typeof places === 'object' && Object.values(places).every(goodPlace);
export const goodFlew = (flew) => Array.isArray(flew) && flew.length <= 2 && flew.every((y) => y && Number.isFinite(y.year) && numbers(y.lines) && goodFacts(y.places)) && (flew.length < 2 || flew[1].year === flew[0].year + 1);
