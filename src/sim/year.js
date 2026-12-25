// Fly one year, one step at a time. Changes the airline and returns what happened. The screens show it.
// To add something that happens every year, write a step and call it from flyYear.
import { roll } from './airline.js';
import { stats } from './design.js';
import { forecast, OFFICE, PARKED, routeOf } from './manage.js';
import { fatigueYear, saltYear, storm } from './wear.js';

export function flyYear(game) {
  const ev = weather(game); // first, because a broken plane earns less
  const routes = forecast(game);
  const report = pay(game, routes, ev);
  age(game, ev);
  nextYear(game, report);
  return report;
}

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
    } else if (p.cracked && roll(game) < 0.45) {
      p.out = Math.min(0.9, (p.out || 0) + 0.5);
      ev.push({ type: 'failed', p, r, hit: s.limit * 0.8, limit: s.limit, bill: s.price * 0.3 });
      game.name *= 0.88;
    }
  }
  return ev;
}

// Money in and out. Each line is { what, amount }, and the year's result is their sum.
function pay(game, routes, ev) {
  const parked = game.planes.filter((p) => p.route == null).length;
  const bills = ev.reduce((a, e) => a + e.bill, 0);
  const lines = [
    { what: 'Routes', amount: routes.reduce((a, t) => a + t.profit, 0) },
    { what: 'Office', amount: -OFFICE },
    { what: 'Parked planes', amount: -parked * PARKED },
    { what: 'Storm repairs', amount: -bills },
  ];
  const net = lines.reduce((a, l) => a + l.amount, 0);
  game.cash += net;
  return { year: game.year, routes, ev, bills, lines, profit: net + bills, net };
}

// A year of flying tires the metal. A storm repair put in new metal and braces.
function age(game, ev) {
  for (const p of game.planes) {
    if (p.route != null) p.tired = (p.tired || 0) + fatigueYear(stats(p.d), routeOf(p)) + saltYear(p.d, routeOf(p));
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
  game.log.push({ year: report.year, net: report.net });
}
