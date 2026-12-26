// Fly one year, one step at a time. Changes the airline and returns what happened. The screens show it.
// To add something that happens every year, write a step and call it from flyYear.
import { roll } from './airline.js';
import { interest, settle } from './bank.js';
import { remember } from './career.js';
import { newOffers, settleDeals, standing } from './contracts.js';
import { stats } from './design.js';
import { engineTrouble } from './engine-out.js';
import { ageing, JOINTS, rebuildJoint, wearYear, wornMost } from './fatigue.js';
import { reachGoals } from './goals.js';
import { forecast, overheads, routeOf, wearPace } from './manage.js';
import { learnService } from './project.js';
import { rivalsYear } from './rivals.js';
import { newOrders, salesYear } from './sales.js';
import { storm } from './wear.js';

export function flyYear(game) {
  const ev = weather(game); // first, because a broken plane earns less
  const quits = engineTrouble(game);
  const routes = forecast(game);
  const report = pay(game, routes, ev, quits);
  for (const p of game.planes) if (p.route != null) learnService(game, p.d, p.worst); // flying teaches, too
  age(game, ev);
  report.rivals = [...rivalsYear(game, routes), ...salesYear(game)];
  nextYear(game, report);
  report.goals = reachGoals(game, report, report.year);
  return report;
}

// What the coming year should bring, if no storm breaks anything
export function expected(game) {
  const routes = forecast(game),
    costs = overheads(game, routes);
  const deals = (game.deals || [])
    .filter((o) => game.year >= o.from)
    .map((o) => (standing(game, o, routes).ok ? o.pay : -o.fine));
  return (
    routes.reduce((a, t) => a + t.profit, 0) +
    deals.reduce((a, x) => a + x, 0) -
    costs.office -
    costs.parked -
    costs.types -
    interest(game)
  );
}

// The same year with a fifth of the people gone, to see if the airline could take a slump
export const leanYear = (game) => expected({ ...game, name: (game.name ?? 1) * 0.8 });

// The worst storm of the year for each plane, and what a year of flying does to its metal. Returns what broke:
//   torn    the storm was stronger than the wings     failed   a cracked `joint` gave out (an id from JOINTS)
function weather(game) {
  const ev = [];
  for (const p of game.planes) {
    if (p.route == null) continue;
    const r = routeOf(p),
      s = stats(p.d),
      hit = storm(s, r, 0.8 + roll(game) * 0.32);
    p.worst = hit;
    const broke = wearYear(p, r, hit / storm(s, r), ageing(game, p.d), wearPace(game, p));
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

// Money in and out. Each line is { what, amount }, and the year's result is their sum.
function pay(game, routes, ev, quits) {
  const costs = overheads(game, routes);
  const deals = settleDeals(game, routes); // contracts: who paid, and who you let down
  const bills = ev.reduce((a, e) => a + e.bill, 0);
  const lines = [
    { what: 'Routes', amount: routes.reduce((a, t) => a + t.profit, 0) },
    { what: 'Contracts', amount: deals.reduce((a, x) => a + x.money, 0) },
    { what: 'Office', amount: -costs.office },
    { what: 'Parked planes', amount: -costs.parked },
    { what: 'Extra designs', amount: -costs.types },
    { what: 'Interest', amount: -interest(game) },
    { what: 'Repairs', amount: -bills },
    { what: 'Engine failures', amount: -quits.reduce((a, q) => a + q.bill, 0) },
  ];
  const net = lines.reduce((a, l) => a + l.amount, 0);
  game.cash += net;
  return { year: game.year, routes, ev, quits, deals, bills, lines, profit: net + bills, net };
}

// The shop puts new metal in whatever broke, and everyone's paint shows another year.
function age(game, ev) {
  for (const e of ev) rebuildJoint(e.p, e.joint);
  for (const p of game.planes) {
    p.out = 0;
    p.tired = wornMost(p);
  }
}

function nextYear(game, report) {
  game.name = Math.min(1, game.name + 0.04); // people slowly forgive
  game.year++;
  remember(game, report);
  report.called = settle(game); // the bank may want some of its money back
  newOffers(game);
  newOrders(game);
}
