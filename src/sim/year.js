// Fly one year, one step at a time. Changes the airline and returns what happened. The screens show it.
// To add something that happens every year, write a step and call it from flyYear.
import { roll } from './airline.js';
import { interest, settle } from './bank.js';
import { remember } from './career.js';
import { newOffers, settleDeals, standing } from './contracts.js';
import { stats } from './design.js';
import { engineTrouble } from './engine-out.js';
import { forecast, overheads, routeOf, wearPace } from './manage.js';
import { learnService } from './project.js';
import { fatigueYear, saltYear, storm } from './wear.js';

export function flyYear(game) {
  const ev = weather(game); // first, because a broken plane earns less
  const quits = engineTrouble(game);
  const routes = forecast(game);
  const report = pay(game, routes, ev, quits);
  for (const p of game.planes) if (p.route != null) learnService(game, p.d, p.worst); // flying teaches, too
  age(game, ev);
  nextYear(game, report);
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

// The worst storm of the year for each plane. Returns the ones that broke something:
//   torn    the storm was stronger than the wings     failed   a cracked wing gave out
function weather(game) {
  const ev = [];
  for (const p of game.planes) {
    if (p.route == null) continue;
    const r = routeOf(p),
      s = stats(p.d),
      hit = storm(s, r, 0.8 + roll(game) * 0.32);
    p.worst = hit;
    if (hit > s.limit) {
      p.out = Math.min(0.9, (p.out || 0) + 0.45);
      ev.push({ type: 'torn', p, r, hit, limit: s.limit, bill: s.price * 0.22 });
    } else if (p.cracked && roll(game) < 0.45 * s.tear) {
      p.out = Math.min(0.9, (p.out || 0) + 0.5);
      ev.push({ type: 'failed', p, r, hit: s.limit * 0.8, limit: s.limit, bill: s.price * 0.3 });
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
    { what: 'Storm repairs', amount: -bills },
    { what: 'Engine failures', amount: -quits.reduce((a, q) => a + q.bill, 0) },
  ];
  const net = lines.reduce((a, l) => a + l.amount, 0);
  game.cash += net;
  return { year: game.year, routes, ev, quits, deals, bills, lines, profit: net + bills, net };
}

// A year of flying tires the metal. A storm repair put in new metal and braces.
function age(game, ev) {
  for (const p of game.planes) {
    if (p.route != null)
      p.tired = (p.tired || 0) + fatigueYear(stats(p.d), routeOf(p)) * wearPace(game, p) + saltYear(p.d, routeOf(p));
    p.out = 0;
    if (!ev.some((e) => e.p === p)) continue;
    p.tired = 0;
    p.cracked = false;
    if (!p.d.brace) p.d = { ...p.d, brace: 1 };
  }
}

function nextYear(game, report) {
  game.name = Math.min(1, game.name + 0.04); // people slowly forgive
  game.year++;
  remember(game, report);
  report.called = settle(game); // the bank may want some of its money back
  newOffers(game);
}
