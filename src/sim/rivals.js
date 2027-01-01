// Other airlines. One of them at most flies against you at any place, and takes part of the crowd there.
// How much depends on things you decide: how fast your planes are, how often they go, and how far people trust you.
//
// game.rivals is a list, one line for each place a rival flies to:
//   { who, place, from (its first year there; next year means it's on its way), kmh, n (planes), bought (year it got these planes),
//     hold (how well it's dug in, 0 and it leaves), sold (the id of the sale, if it flies your design; see sales.js) }
// game.quiet    { place: year } no rival comes back before then, after one gave up
import { roll } from './airline.js';
import { stats } from './design.js';
import { market } from './eras.js';
import { quietYear } from './moments.js';
import { opensIn, place, PLACES, trips } from './places.js';

// speed: against what people expect that year.  trust: how people feel about it, as yours is game.name.
// taste: how much it likes a place.  wants: what it asks of a plane when it buys one of yours (sales.js).
// wear: how hard it flies its planes.  colors: its paint, in the same order as a livery in view/plane.js.
// The names can change, the ids can't: saves point at them.
export const RIVALS = {
  tamarack: {
    name: 'Plainsong Air',
    from: 1983,
    what: 'Old, careful, and in no hurry. It buys planes that last.',
    ...{ speed: 0.95, trust: 1, wear: 1, wants: 'lasts' },
    taste: (r) => (r.gust >= 1.2 ? 3 : 1),
    colors: ['#5d6b3a', '#e3b23c', '#2c331a'],
  },
  nickel: {
    name: 'Nickel Air',
    from: 1988,
    what: 'Cheap seats, and lots of them. It wants the cheapest plane that will do.',
    ...{ speed: 0.9, trust: 0.95, wear: 1.5, wants: 'price' },
    taste: (r) => (r.want >= 150 ? 3 : 1),
    colors: ['#2b2f36', '#b9c0c7', '#111419'],
  },
  sundog: {
    name: 'Hotfoot',
    from: 1996,
    what: 'New jets and people with somewhere to be. It pays for speed.',
    ...{ speed: 1.2, trust: 0.9, wear: 1.2, wants: 'kmh' },
    taste: (r) => (r.hurry || r.dist >= 900 ? 3 : 1),
    colors: ['#f2b51d', '#e8762d', '#7a3b00'],
  },
};
export const rivalOf = (s) => RIVALS[s.who];
export const paintOf = (who) => ({ colors: RIVALS[who].colors, name: RIVALS[who].name.split(' ')[0].toUpperCase() });

// ---- who gets the crowd ----
const MOST = 0.45; // of the people at a place, how many a rival could win if you never turned up
const pull = (r, kmh, daily, trust, usual) => (kmh / usual) ** (r.hurry ? 2.5 : 1.3) * Math.sqrt(daily) * trust;

export const rivalAt = (game, id) => (game.rivals || []).find((s) => s.place === id && s.from <= game.year) || null;
export const comingTo = (game, id) => (game.rivals || []).find((s) => s.place === id && s.from > game.year) || null;
const flights = (r, s) => trips(r, Array(s.n).fill({ kmh: s.kmh })).reduce((a, n) => a + n, 0);

// The share of the people at this place a rival takes. yours: { kmh, daily } for your planes there, all together.
export function taken(game, r, s, yours, m = market(game).usual) {
  if (!s) return 0;
  const theirs = pull(r, s.kmh, flights(r, s), rivalOf(s).trust, m),
    mine = yours.daily ? pull(r, yours.kmh, yours.daily, game.name ?? 1, m) : 0;
  return (MOST * theirs) / (theirs + mine);
}
// Your planes at a place as passengers see them: how fast on average, and how often. planes: stats(), daily: trips()
export function service(planes, daily) {
  const all = daily.reduce((a, n) => a + n, 0);
  return { daily: all, kmh: all ? planes.reduce((a, s, i) => a + s.kmh * daily[i], 0) / all : 0 };
}
// Everything the screens say about a rival at one place. `line` is that place's line from forecast().
export function contest(game, line, s = rivalAt(game, line.r.id) || comingTo(game, line.r.id)) {
  if (!s) return null;
  const { r } = line,
    planes = line.planes.map(([p]) => stats(p.d)),
    yours = service(
      planes,
      line.planes.map(([p, y]) => y.room / p.d.seats),
    );
  const share = taken(game, r, s, yours),
    slower = yours.daily > 0 && yours.kmh < s.kmh * 0.98,
    theirs = { kmh: s.kmh, daily: flights(r, s) };
  return {
    ...{ s, share, yours, theirs, slower, coming: s.from > game.year },
    fewer: yours.daily > 0 && yours.daily < theirs.daily * 0.98,
    drift: drift(share),
  };
}

// ---- how they come and go ----
const DUG_IN = 5;
// Two airlines as good as each other end up at half of MOST. Much under that doesn't pay for the counter, and well
// over it brings more planes.
const drift = (share) => {
  const k = share / MOST;
  return k < 0.3 ? -2 : k < 0.43 ? -1 : k > 0.57 ? 1 : 0;
};
export const placesFlown = (game) => new Set(game.planes.map((p) => p.route).filter((id) => id != null)).size;
// They follow success. Fly to three places or fewer and they leave you alone; past that, they fight you for more of them.
export const mostRivals = (game) => {
  return Math.max(0, Math.floor((placesFlown(game) - 2) * 0.6));
};
const stockSpeed = (who, year) => Math.round(market(null, year).usual * RIVALS[who].speed);
export const arrive = (game, who, id, from, more = {}) => {
  const s = { who, place: id, from, kmh: stockSpeed(who, from), n: 1, bought: from, hold: 3, ...more };
  game.rivals = [...(game.rivals || []).filter((x) => x.place !== id), s];
  return s;
};

// Once a year, after the flying. Takes the year's routes and returns the news: { type, s } where type is
//   'left' gave up    'grew' sent another plane    'new' got faster planes    'coming' starts next year
export function rivalsYear(game, routes) {
  const news = [],
    year = game.year, // the year just flown
    slump = market(game).slump < 0.9;
  for (const s of [...(game.rivals || [])]) {
    if (s.from > year) continue;
    const line = routes.find((t) => t.r.id === s.place);
    s.hold = Math.min(DUG_IN, s.hold + drift(contest(game, line, s).share) - (slump ? 1 : 0));
    if (s.hold <= 0) {
      game.rivals = game.rivals.filter((x) => x !== s);
      game.quiet = { ...game.quiet, [s.place]: year + 7 };
      news.push({ type: 'left', s });
    } else if (s.hold === DUG_IN && s.n < 3 && roll(game) < 0.3) {
      s.n++;
      s.hold = 4;
      news.push({ type: 'grew', s });
    } else if (year - s.bought >= (s.sold ? 15 : 9)) {
      const kmh = stockSpeed(s.who, year + 1);
      if (kmh > s.kmh * 1.05) news.push({ type: 'new', s });
      Object.assign(s, { kmh, bought: year + 1, sold: undefined });
    }
  }
  const s = somebodyComes(game);
  if (s) news.push({ type: 'coming', s });
  return news;
}
// They pick rich places, mostly ones where you've shown there's money. A year with no other news is when they like to say so.
const DARES = { quiet: 0.85, busy: 0.4 };
function somebodyComes(game) {
  const next = game.year + 1,
    all = game.rivals || [];
  if (all.some((s) => s.from > game.year) || all.length >= mostRivals(game) || roll(game) > DARES[quietYear(game, next) ? 'quiet' : 'busy']) return null;
  const picks = [];
  for (const r of PLACES) {
    if (opensIn(game, r) > game.year || all.some((s) => s.place === r.id) || (game.quiet?.[r.id] || 0) > next) continue;
    const yours = game.planes.some((p) => p.route === r.id);
    for (const who in RIVALS)
      if (RIVALS[who].from <= next)
        picks.push({ who, id: r.id, w: Math.sqrt(r.want * r.fare) * RIVALS[who].taste(r) * (yours ? 2 : 1) });
  }
  const one = weighted(game, picks);
  return one && arrive(game, one.who, one.id, next + 1); // a whole year's warning
}
// One of the list, by weight w
export function weighted(game, list) {
  let x = roll(game) * list.reduce((a, p) => a + p.w, 0);
  return list.find((p) => (x -= p.w) <= 0) || list.at(-1) || null;
}
export const flownBy = (who, game) => (game.rivals || []).filter((s) => s.who === who).map((s) => place(s.place));
