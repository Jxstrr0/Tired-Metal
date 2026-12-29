// The story of your airline: what each year brought, every design you flew, and what to try next time.
// The ending shows it. Nothing here changes how the airline does.
import { age, fashion, worth } from './economy.js';
import { broke, credit } from './bank.js';
import { cheapestPlane } from './cheapest.js';
import { market, START_YEAR } from './eras.js';
import { fleetValue, forecast } from './manage.js';
import { storeOf } from './parts.js';

// Call after each flight, with its routes. Returns how many people flew. game.hall keeps one entry for each design
// (shelve() in shelf.js adds it the day it's built):
//   { mk, d (how it looked last), from, to (its first and last year), people, route (where it flew last) }
export function remember(game, routes) {
  let people = 0;
  for (const t of routes)
    for (const [p, y] of t.planes) {
      people += y.people;
      let h = game.hall.find((h) => h.mk === p.mk);
      if (!h) game.hall.push((h = { mk: p.mk, from: game.year, people: 0 }));
      if (!h.people) h.from = game.year; // its first flight
      const { off, ...d } = p.d; // how it differed from the drawing doesn't show
      if ((d.grown || 0) >= (h.d?.grown || 0)) h.d = d; // sisters may not all have had the same new parts
      Object.assign(h, { to: game.year, people: h.people + y.people, route: t.r.id });
    }
  return people;
}

// Every design you flew, oldest first. An airline saved before the hall was kept shows the planes it still has.
export function designs(game) {
  const flew = game.hall.filter((h) => h.people);
  if (flew.length) return flew.sort((a, b) => a.mk - b.mk);
  const seen = new Map();
  for (const p of game.planes)
    seen.set(p.mk, seen.get(p.mk) || { mk: p.mk, d: p.d, from: p.built, to: game.year - 1, people: 0, route: p.route });
  return [...seen.values()].sort((a, b) => a.mk - b.mk);
}

// Everyone the airline has ever flown
export const carried = (game) => game.log.reduce((a, y) => a + (y.people || 0), 0);

export function lookBack(game, design) {
  const most = (list, of) => list.reduce((a, x) => (!a || of(x) > of(a) ? x : a), null);
  const flown = designs(game);
  return {
    years: game.log,
    worth: worth(game),
    people: carried(game) + (game.spring?.people || 0), // with this spring's flight, which isn't in the log until fall
    best: most(game.log, (y) => y.net),
    worst: most(game.log, (y) => -y.net),
    designs: flown,
    star: most(flown, (h) => h.people), // the one that carried the most people
    advice: advice(game, design),
  };
}

// The biggest thing that held this airline back, in words.
// Fines for missed contracts in the last two years, when the airline would still be flying without them. Or 0.
function sunkBy(game, design) {
  const fines = [game.year, game.year - 1].reduce((a, y) => a + (game.fines?.[y] || 0), 0);
  if (!fines || !broke(game, design)) return 0;
  const purse = game.cash + credit(game),
    gap = game.planes.length ? (game.loan || 0) - game.cash - fleetValue(game) : cheapestPlane(game, design, purse) - purse;
  return fines >= gap ? fines : 0;
}
const OLD = 14; // years: an average fleet this old costs a lot to look after
export function advice(game, design) {
  const { planes, year } = game,
    lines = forecast(game, year).filter((t) => t.planes.length),
    total = (k) => lines.reduce((a, t) => a + t[k], 0),
    old = planes.reduce((a, p) => a + age(p, year), 0) / Math.max(1, planes.length),
    fuel = market(game).fuel / market(game, START_YEAR).fuel,
    tech = game.tech.length,
    fines = sunkBy(game, design);
  const reasons = [
    [
      fines,
      `Missed contracts cost you $${fines.toFixed(1)}M at the end, and without that you'd still be flying. Sign one when you own the planes for it, and send them there before it starts.`,
    ],
    [
      old > OLD,
      `Your planes were ${Math.round(old)} years old on average. Old metal costs more to look after every year, so swap planes out before they get there.`,
    ],
    [
      planes.length && planes.every((p) => fashion(p.d, year - 5) < 1), // old for years, not only at the very end
      'Everyone else had newer, quieter engines, so your seats had to be cheap. Buy an engine from the shop while it still counts.',
    ],
    [
      total('room') && total('carried') / total('room') < 0.6,
      'You flew a lot of empty seats. Try smaller planes, or busier places.',
    ],
    [
      tech < 4,
      `You bought ${tech ? `only ${tech}` : 'no'} new tech. Spend early on it next time, and it pays you back for years.`,
    ],
    [
      total('want') > 2 * total('carried'),
      'Most of the people who wanted to go were left behind. Try bigger planes, or more of them.',
    ],
    [lines.length < 4, 'You flew to only a few places. Try a plane made for somewhere nobody else can land.'],
    [
      fuel > 2 && planes.some((p) => !storeOf(p.d)),
      `By the end, fuel cost ${fuel.toFixed(1)} times what it did in ${START_YEAR}. A thriftier engine would have helped.`,
    ],
  ];
  return reasons.find(([is]) => is)?.[1] || 'Hard to fault. Try it again with one kind of plane, or with none bigger than 40 seats.';
}
