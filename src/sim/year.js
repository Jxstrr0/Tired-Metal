// Fly one year, one step at a time. Changes the airline and returns what happened. The screens show it.
// To add something that happens every year, write a step and call it from flyYear.
import { roll } from './airline.js';
import { stats } from './design.js';
import { forecast, OFFICE, PARKED, routeOf } from './manage.js';
import { ageing, JOINTS, rebuildJoint, wearYear, wornMost } from './fatigue.js';
import { storm } from './wear.js';

export function flyYear(game) {
  const ev = weather(game); // first, because a broken plane earns less
  const routes = forecast(game);
  const report = pay(game, routes, ev);
  age(game, ev);
  nextYear(game, report);
  return report;
}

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
    const broke = wearYear(p, r, hit / storm(s, r), ageing(game, p.d));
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
function pay(game, routes, ev) {
  const parked = game.planes.filter((p) => p.route == null).length;
  const bills = ev.reduce((a, e) => a + e.bill, 0);
  const lines = [
    { what: 'Routes', amount: routes.reduce((a, t) => a + t.profit, 0) },
    { what: 'Office', amount: -OFFICE },
    { what: 'Parked planes', amount: -parked * PARKED },
    { what: 'Repairs', amount: -bills },
  ];
  const net = lines.reduce((a, l) => a + l.amount, 0);
  game.cash += net;
  return { year: game.year, routes, ev, bills, lines, profit: net + bills, net };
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
  game.log.push({ year: report.year, net: report.net });
}
