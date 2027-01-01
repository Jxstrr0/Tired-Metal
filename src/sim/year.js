// Fly half a year, one step at a time. Changes the airline and returns what happened. The screens show it.
// Something that happens on every flight is a step in fly(). Something that happens once a year goes in endYear().
//
//   game.spring   what this year's first flight brought, until the second one is flown:
//                 { year, lines: { what: money }, routes: { a place's id: its profit }, people, places (change.js) }
import { roll } from './airline.js';
import { interest, overdraft, settle } from './bank.js';
import { expected } from './books.js';
import { awayFor, FLIGHT, isFall } from './calendar.js';
import { remember } from './career.js';
import { addFacts, facts, keepYear } from './change.js';
import { sizesYear } from './companies.js';
import { newOffers, settleDeals, standing } from './contracts.js';
import { stats } from './design.js';
import { engineTrouble } from './engine-out.js';
import { ageing, JOINTS, rebuildJoint, wearYear, wornMost } from './fatigue.js';
import { reachGoals } from './goals.js';
import { licences } from './licences.js';
import { forecast, grant, overheads, routeOf, wearPace } from './manage.js';
import { flyingIn } from './places.js';
import { learnService } from './project.js';
import { rivalsYear } from './rivals.js';
import { newOrders, salesYear } from './sales.js';
import { FIXING, note } from './spent.js';
import { storm } from './wear.js';
import { doWorks, payWorks } from './works.js';

// The next flight. The report says how it went, and the one in fall adds up the whole year: only that one has `rivals` and `goals`.
export function fly(game) {
  payWorks(game); // what had to wait, if there's money for it now
  const ev = weather(game); // early, because a broken plane earns less
  const quits = engineTrouble(game, FLIGHT);
  const routes = forecast(game, game.year, undefined, FLIGHT);
  const report = pay(game, routes, ev, quits);
  for (const p of game.planes) if (p.route != null) learnService(game, p.d, p.worst); // flying teaches, too
  const people = remember(game, routes),
    places = facts(game, routes, FLIGHT);
  age(game, ev);
  report.made = doWorks(game); // inventions finished on this flight
  if (isFall(game)) endYear(game, report, people, places);
  else endSpring(game, report, people, places);
  payWorks(game); // the next flight's, so the cash you see is what's left
  return report;
}

// Both flights with no stop between them, for the tests
export function flyYear(game) {
  const spring = isFall(game) ? null : fly(game),
    report = fly(game);
  return { ...report, ev: [...(spring?.ev || []), ...report.ev] };
}

// The airline with one plane changed: `how` is what to set on it, such as { route }, or null to sell it
const changed = (game, p, how) => ({
  ...game,
  planes: how ? game.planes.map((q) => (q === p ? { ...q, ...how } : q)) : game.planes.filter((q) => q !== p),
});
// What that does to the whole airline's year, contracts and all
export const changeBy = (game, p, how) => expected(changed(game, p, how)) - expected(game);
// Contracts you're keeping now that it would break
export function breaks(game, p, how) {
  const after = changed(game, p, how);
  return (game.deals || []).filter((o) => standing(game, o).ok && !standing(after, o).ok);
}

// The same year with a fifth of the people gone, to see if the airline could take a slump
export const leanYear = (game) => expected({ ...game, name: (game.name ?? 1) * 0.8 });

// The worst storm each plane meets, and what the flying does to its metal. Returns what broke:
//   torn    the storm was stronger than the wings     failed   a cracked `joint` gave out (an id from JOINTS)
function weather(game) {
  const ev = [];
  for (const p of game.planes) {
    p.worst = 0;
    const r = routeOf(p);
    if (!r || awayFor(p) >= 1 || !flyingIn(r, isFall(game))) continue; // parked, in the shop the whole time, or its strip has melted
    const s = stats(p.d),
      hit = storm(s, r, 0.8 + roll(game) ** 2 * 0.32); // squared, so the worse of two flights is as bad as one year used to be
    p.worst = hit;
    const broke = wearYear(p, r, hit / storm(s, r), ageing(game, p.d), wearPace(game, p), FLIGHT);
    if (hit > s.limit) {
      p.out = Math.min(0.9, (p.out || 0) + 0.45);
      ev.push({ type: 'torn', joint: 'wing', p, r, hit, limit: s.limit, bill: s.price * 0.22 });
    } else if (broke.length) {
      const joint = broke[0];
      p.out = Math.min(0.9, (p.out || 0) + 0.5);
      ev.push({
        type: 'failed',
        joint,
        p,
        r,
        hit: Math.min(hit, s.limit * 0.95),
        limit: s.limit,
        bill: s.price * JOINTS[joint].bill,
      });
      game.name *= 0.88;
    }
  }
  return ev;
}

const total = (lines) => lines.reduce((a, l) => a + l.amount, 0);
// Money in and out. Each line is { what, amount }, and the result is their sum.
function pay(game, routes, ev, quits) {
  const costs = overheads(game, routes, FLIGHT);
  const deals = settleDeals(game, routes, FLIGHT, isFall(game)); // contracts: who paid, and who you let down
  const bills = ev.reduce((a, e) => a + e.bill, 0),
    engines = quits.reduce((a, q) => a + q.bill, 0);
  const fined = deals.reduce((a, x) => a + Math.max(0, -x.money), 0);
  if (fined) game.fines = { ...(game.fines?.[game.year - 1] && { [game.year - 1]: game.fines[game.year - 1] }), [game.year]: (game.fines?.[game.year] || 0) + fined };
  note(game, FIXING, bills + engines); // the total takes the money, below
  const lines = [
    { what: 'Routes', amount: routes.reduce((a, t) => a + t.profit, 0) },
    { what: 'Contracts', amount: deals.reduce((a, x) => a + x.money, 0) },
    { what: 'Licences', amount: licences(game) * FLIGHT },
    { what: 'Small airline grant', amount: grant(routes, FLIGHT, game.year) },
    { what: 'Office', amount: -costs.office },
    { what: 'Parked planes', amount: -costs.parked },
    { what: 'Extra designs', amount: -costs.types },
    { what: 'Interest', amount: -interest(game) * FLIGHT },
    { what: 'Repairs', amount: -bills },
    { what: 'Engine failures', amount: -engines },
  ];
  const net = total(lines);
  game.cash += net;
  return { year: game.year, routes, ev, quits, deals, lines, net };
}

// The shop puts new metal in whatever broke, and everyone's paint shows the miles.
function age(game, ev) {
  for (const e of ev) rebuildJoint(e.p, e.joint);
  for (const p of game.planes) {
    p.out = Math.max(0, (p.out || 0) - FLIGHT);
    if (p.making) p.making = Math.max(0, p.making - FLIGHT);
    p.tired = wornMost(p);
  }
}

// Halfway. The money's in, and there's a stop before the second flight.
function endSpring(game, report, people, places) {
  overdraft(game);
  game.spring = {
    year: game.year,
    lines: Object.fromEntries(report.lines.map((l) => [l.what, l.amount])),
    routes: Object.fromEntries(report.routes.filter((t) => t.planes.length).map((t) => [t.r.id, t.profit])),
    people,
    places,
  };
}

function endYear(game, report, people, places) {
  const { spring } = game;
  for (const l of report.lines) l.amount += spring.lines[l.what] || 0;
  for (const t of report.routes) {
    t.flown = t.planes.length > 0 || t.r.id in spring.routes;
    t.profit += spring.routes[t.r.id] || 0;
  }
  report.net = total(report.lines);
  if (spring.places) keepYear(game, game.year, report.lines, addFacts(spring.places, places));
  else game.flew = [];
  game.spring = null;
  report.rivals = [...rivalsYear(game, report.routes), ...salesYear(game)];
  game.name = Math.min(1, game.name + 0.04); // people slowly forgive
  game.log.push({ year: game.year, net: report.net, people: Math.round(people + spring.people) });
  game.year++;
  report.called = settle(game); // the bank may want some of its money back
  sizesYear(game, report.rivals);
  newOffers(game);
  newOrders(game);
  report.goals = reachGoals(game, report, report.year);
}
