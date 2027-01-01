// Running the airline: which plane goes where, how hard it's flown, the standby, the hangars
// and what a year should earn. Rules only, no drawing, so the simulated airlines can play it.
import { planeYear, resale } from './economy.js';
import { isFall } from './calendar.js';
import { demand, market } from './eras.js';
import { ageing, hasKnownCrack, metalUsed, saleShare, yearsToCrack } from './fatigue.js';
import { stats } from './design.js';
import { fit } from './fit.js';
import { rivalAt, service, taken } from './rivals.js';
import { storeOf } from './parts.js';
import { busyIn, crowdIn, fareIn, flyingIn, opensIn, openPlaces, place, PLACES, trips, turnout } from './places.js';
import { FIXING, GROUND, spend } from './spent.js';

// ---- how hard you fly a place ----
// Flat out carries more people, but it means overtime for the crews and no time to look after
// the plane, so the metal tires faster. Easy is cheap and kind to the metal, and a few people
// go elsewhere. crew multiplies what the crews and upkeep cost.
export const PACES = {
  easy: { name: 'Easy', flights: 0.75, wear: 0.55, people: 0.92, crew: 0.8 },
  steady: { name: 'Steady', flights: 1, wear: 1, people: 1, crew: 1 },
  flat: { name: 'Flat out', flights: 1.25, wear: 1.8, people: 1.03, crew: 1.35 },
};
// Easing off is steady in the busy half of the year and easy in the quiet one, so this is what it comes to over a year. (Flat out and easy
// was tried: it wore the metal more than steady does, and mostly earned less.)
const mean = (a, b) => (a + b) / 2;
export const EASE = { name: "Ease off when it's quiet", ...Object.fromEntries(['flights', 'wear', 'people', 'crew'].map((k) => [k, mean(PACES.easy[k], PACES.steady[k])])) };
// How hard you fly a place: over the whole year, or in one half of it when you say which
export function paceAt(game, id, fall) {
  const key = game.pace?.[id];
  if (key !== 'ease') return PACES[key] || PACES.steady;
  return fall == null ? EASE : PACES[busyIn(place(id), fall) > 0 ? 'steady' : 'easy'];
}
export function setPace(game, id, key) {
  game.pace = { ...game.pace, [id]: key };
  if (key === 'steady') delete game.pace[id];
}
export const wearPace = (game, p) => (p.route == null ? 0 : paceAt(game, p.route, isFall(game)).wear * flyingIn(place(p.route), isFall(game)));
// Years until this plane is due to crack at a place, from how worn it is today
export const yearsLeft = (game, p, r = place(p.route)) =>
  yearsToCrack(p, r, ageing(game, p.d), paceAt(game, r.id).wear);
// Planes whose metal is due to crack within about a year where they fly, the soonest first. It leaves out ones with a crack
// already, and ones that were in the hangar this year, because they've had their turn.
export const wearingOut = (game) =>
  game.planes
    .filter((p) => p.route != null && p.shop !== game.year && !(p.tired >= 1) && !hasKnownCrack(p))
    .map((p) => ({ p, years: yearsLeft(game, p) }))
    .filter((x) => x.years < 1.5)
    .sort((a, b) => a.years - b.years);

// ---- the fleet ----
export const routeOf = (p) => place(p.route);
export const PER_HANGAR = 6; // planes that fit in a hangar
export const BAYS = 2; // planes one hangar can work on in a year
export const hangars = (game) => game.hangars || 1;
// A small airline is one with a single hangar's worth of planes or fewer. It pays half for inventions and drawings, because it only
// needs them for a few planes. Every plane after that adds to it, and from 12 planes on it's the full price.
export const isSmall = (game) => game.planes.length <= PER_HANGAR;
const FULL_PRICE = 12; // planes
export const smallShare = (game) => (game.planes ? Math.min(1, 0.5 + (0.5 * Math.max(0, game.planes.length - PER_HANGAR)) / (FULL_PRICE - PER_HANGAR)) : 1);
export const fleetRoom = (game) => hangars(game) * PER_HANGAR; // the most planes you can own
export const roomLeft = (game) => fleetRoom(game) - game.planes.length;
// Each hangar costs more than the last, and it has to be big enough for your biggest plane.
export const hangarCost = (game) => 1 + 0.07 * hangars(game) * Math.max(20, ...game.planes.map((p) => p.d.seats));
export function buyHangar(game) {
  spend(game, GROUND, hangarCost(game));
  game.hangars = hangars(game) + 1;
}
// Planned work fits in your own hangar until the bays are full. After that another shop does it
// for half as much again, so a tired plane can always be fixed, but it pays to spread the work out.
export function shop(game) {
  const busy = game.planes.filter((p) => p.shop === game.year).length,
    free = Math.max(0, hangars(game) * BAYS - busy);
  return { free, k: free ? 1 : 1.5 };
}
// `what` is the line it's written down under (spent.js). `k` is 1 in your own hangar and 1.5 in somebody else's.
export function sendToShop(game, p, cost, out, what = FIXING, k = shop(game).k) {
  spend(game, what, cost * k);
  p.out = Math.min(0.9, (p.out || 0) + out);
  p.shop = game.year;
  return cost * k;
}
// What someone would pay today. Worn metal is worth less, and cracks have to be owned up to.
// In a slump everyone is selling, so prices drop, and with them what the bank will lend.
export const saleValue = (game, p) =>
  resale(p, game.year) * Math.sqrt(market(game).slump) * (1 - 0.35 * Math.min(1, p.tired || 0)) * saleShare(p);
export const fleetValue = (game) => game.planes.reduce((a, p) => a + saleValue(game, p), 0);
export function sell(game, p) {
  game.cash += saleValue(game, p);
  game.planes = game.planes.filter((q) => q !== p);
}

// Every design needs its own spare parts and training, so each one past the first costs money
// a year. Versions of one plane (the same d.fam) share both. The biggest family counts as the first.
export function typeCosts(game) {
  const by = {};
  for (const p of game.planes) (by[p.d.fam ?? 'mk' + p.mk] ||= []).push(p);
  return Object.values(by)
    .sort((a, b) => b.length - a.length)
    .slice(1)
    .map((ps) => ({ mk: ps[0].mk, cost: 0.1 + 0.03 * stats(ps[0].d).price }));
}

// ---- what a year should bring ----
// One line for each place:
//   { r, want, rival (share of the crowd another airline takes, already out of want), carried, room (seats a day), income, profit, missed (people a day), planes: [[plane, its year]], cover }
// Planes in the shop miss part of the year, and a parked plane that can fly the same trip steps
// in for them. Each time it does is a line in `cover`: { p, for, share (of the year), won (money), and the income, fuel and fees it comes from }.
// `part` is how much of a year to work out: 1, or FLIGHT for just the next flight. Money, people carried in all and missed
// people are for that long. Everything else is a day's worth. The next flight is in one half of the year, with that half's crowds.
// Planes whose strip has melted stand by until winter.
export function forecast(game, year = game.year, places = PLACES, part = 1) {
  const now = isFall(game),
    halves = part < 1 ? [now] : [false, true];
  const away = (p) => Math.min(1, (p.out || 0) / part),
    idle = (p) => p.route == null || (part < 1 && !flyingIn(place(p.route), now));
  const spare = game.planes.filter(idle).map((p) => ({ p, time: 1 - away(p) }));
  const m = market(game, year);
  return places.map((r) => {
    const planes = game.planes.filter((p) => p.route === r.id && fit(p.d, r).ok),
      specs = planes.map((p) => stats(p.d)),
      same = !r.swing && !r.season; // then one half says it all
    const sides = (same ? halves.slice(0, 1) : halves).map((fall) => half(game, r, year, planes, specs, m, fall)),
      over = (f) => sides.reduce((a, s) => a + f(s), 0) / sides.length;
    // what a plane does there with the seats of plane number i
    const flown = (p, i) => {
      const years = sides.map(({ daily, left, pace, pays, open }) => {
        const y = planeYear(p, r, year, left[i], daily[i], m);
        for (const k of ['income', 'fuel', 'fees', 'people']) y[k] *= open;
        y.income *= pays;
        y.crew *= pace.crew;
        y.care *= pace.crew;
        return y;
      });
      return Object.fromEntries(Object.keys(years[0]).map((k) => [k, years.reduce((a, y) => a + y[k], 0) / years.length]));
    };
    const t = { r, want: over((s) => s.want), rival: over((s) => s.rival), carried: 0, room: 0, income: 0, profit: 0, missed: 0, planes: [], cover: [] },
      open = over((s) => s.open);
    for (const [i, p] of planes.entries()) {
      const y = flown({ ...p, out: away(p) }, i);
      y.cost = y.fuel + y.fees + y.crew + y.care;
      y.profit = y.income - y.cost;
      for (const k of ADD_UP) y[k] *= part;
      t.carried += y.carried;
      t.room += y.room;
      t.income += y.income;
      t.profit += y.profit;
      t.planes.push([p, y]);
      let gap = away(p);
      for (const s of spare) {
        const share = Math.min(gap, s.time);
        if (share < 0.02 || !fit(s.p.d, r).ok) continue;
        const c = flown({ ...s.p, out: 0 }, i),
          time = share * part,
          won = (c.income - c.fuel - c.fees) * time;
        if (won <= 0) continue;
        gap -= share * Math.min(1, c.room / y.carried);
        s.time -= share;
        t.income += c.income * time;
        t.profit += won;
        t.cover.push({ p: s.p, for: p, share, won, income: c.income * time, fuel: c.fuel * time, fees: c.fees * time });
      }
      t.missed += Math.max(0, gap) * y.carried * part * open;
    }
    return t;
  });
}
// One place in one half of the year: how many people want to go, how often each plane flies, and how many of the people it gets
function half(game, r, year, planes, specs, m, fall) {
  const pace = paceAt(game, r.id, fall),
    daily = trips(r, specs, pace.flights),
    rival = taken(game, r, rivalAt(game, r.id), service(specs, daily), m.usual), // the share another airline takes
    often = daily.reduce((a, n) => a + n, 0);
  // an empty place is judged by the crowd it would draw with plenty of flights
  const want = demand(r, year, game) * crowdIn(r, fall) * pace.people * (often ? turnout(r, often) : 1) * (1 - rival),
    seats = planes.map((p, i) => daily[i] * p.d.seats);
  // everyone on the route gets a fair share of the people, so no plane looks bad just for being last in line
  const full = Math.min(1, want / Math.max(1e-6, seats.reduce((a, n) => a + n, 0)));
  return { pace, daily, rival, want, left: seats.map((n) => n * full), pays: fareIn(r, fall), open: flyingIn(r, fall) };
}
const ADD_UP = ['income', 'cost', 'fuel', 'fees', 'crew', 'care', 'profit', 'people']; // what a plane does over a whole year
export const PARKED = 0.1; // a year of keeping an idle plane ready to go
// The office takes a share of ticket sales, and the share grows with every plane that flies: more crews to
// place, more things to go wrong. So a dozen good planes can beat forty dull ones.
const OFFICE = 0.02,
  PER_PLANE = 0.0039,
  BIG_FLEET = 12, // from here on each plane is nearly twice the trouble
  MORE = 0.8;
const trouble = (n) => n + MORE * Math.max(0, n - BIG_FLEET);
const flying = (routes) => routes.reduce((a, t) => a + t.planes.length, 0);
const sales = (routes) => routes.reduce((a, t) => a + t.income, 0);
// `each` is what one plane adds for this airline: perPlane(game). Computers can do the rosters, once somebody has written the program.
export const perPlane = (game) => PER_PLANE * (game.tech?.includes('roster') ? 0.5 : 1);
export const officeShare = (routes, each = PER_PLANE) => OFFICE + each * trouble(flying(routes));
export const office = (routes, part = 1, each = PER_PLANE) => 0.1 * part + officeShare(routes, each) * sales(routes);
// Help from the government, so small airlines can keep flying to far places: half of the first $3M a year in tickets. From 1990 on
// the share climbs to three quarters, because tickets get cheaper and fees don't. It fades as the airline grows past $6M and is gone at
// $18M: a second plane doesn't cost you any of it, and it does nothing for a big airline. From 1995 on all of those amounts
// grow by 5% of that a year, so a small airline still counts as small when planes and crowds have grown.
const HELP = { share: 0.5, climbs: [1990, 2005], most: 0.75, full: 3, fades: 6, gone: 18, grows: 0.05, from: 1995 };
export function grant(routes, part, year) {
  const scale = 1 + HELP.grows * Math.max(0, year - HELP.from),
    sold = sales(routes) / part / scale,
    [from, to] = HELP.climbs,
    share = HELP.share + (HELP.most - HELP.share) * Math.min(1, Math.max(0, (year - from) / (to - from))),
    fade = (HELP.gone - sold) / (HELP.gone - HELP.fades);
  return share * Math.min(sold, HELP.full) * Math.min(1, Math.max(0, fade)) * part * scale;
}
// What one more plane adds to the office bill. A plane that earns less than this isn't worth the trouble.
export const bother = (routes, each = PER_PLANE) => each * (trouble(flying(routes) + 1) - trouble(flying(routes))) * sales(routes);
// What the airline costs to run in a year, on top of its flights. Takes the forecast, for the same `part` of a year.
export function overheads(game, routes, part = 1) {
  return {
    office: office(routes, part, perPlane(game)),
    parked: game.planes.filter((p) => p.route == null).length * PARKED * part,
    types: typeCosts(game).reduce((a, t) => a + t.cost, 0) * part,
  };
}

// What the year's kerosene comes to, for the choice to buy it ahead
export const fuelBill = (game) =>
  forecast(game)
    .flatMap((t) => t.planes)
    .filter(([p]) => !storeOf(p.d))
    .reduce((a, [, y]) => a + y.fuel, 0);
export const routeProfit = (game) => forecast(game).reduce((a, t) => a + t.profit, 0);

// ---- putting planes where they do best ----
// Worth of a plane at a place: what it adds, less the metal it uses up getting it
export function placeValue(game, p, id) {
  const was = p.route,
    all = game.planes,
    r = place(id),
    profit = () => forecast(game, game.year, [r])[0].profit;
  if (!fit(p.d, r).ok) return null;
  game.planes = all.filter((q) => q !== p); // without it altogether: parked, it would still count as a free standby
  const base = profit();
  game.planes = all;
  p.route = id;
  const adds = profit() - base;
  p.route = was;
  return {
    adds,
    years: yearsLeft(game, p, r),
    worth: adds - metalUsed(p, r, ageing(game, p.d), paceAt(game, id).wear),
  };
}
export function bestPlace(game, p) {
  let best = null;
  for (const r of openPlaces(game)) {
    const v = placeValue(game, p, r.id);
    if (v && (!best || v.worth > best.worth)) best = { id: r.id, ...v };
  }
  return best;
}
// Send out the planes given, best earner first. Returns the ones that found work.
export function dispatch(game, planes) {
  const todo = [...planes],
    sent = [];
  todo.forEach((p) => {
    p.route = null;
    p.standby = false;
  });
  while (todo.length) {
    const c = todo
      .map((p) => ({ p, b: bestPlace(game, p) }))
      .filter((x) => x.b)
      .sort((a, b) => b.b.worth - a.b.worth)[0];
    if (!c || (c.b.worth <= 0 && sent.length)) break;
    c.p.route = c.b.id;
    sent.push(c.p);
    todo.splice(todo.indexOf(c.p), 1);
  }
  return sent;
}
// Send out every parked plane that isn't on standby. With `all`, start again with the whole fleet.
export const assign = (game, all) =>
  dispatch(
    game,
    game.planes.filter((p) => !p.standby && (all || p.route == null)),
  );

// ---- opening places ----
// The first plane you send somewhere pays to set the place up. After that it stays open.
export const canOpen = (game, r) => opensIn(game, r) <= game.year;
export function openPlace(game, r) {
  if (!canOpen(game, r) || game.open.includes(r.id)) return;
  spend(game, GROUND, r.setup);
  game.open.push(r.id);
}
