// How big every airline is, yours and the others', and who's the biggest. Being the biggest at the end is the point of the game.
//
//   game.firms   what each other airline is worth now, in $ millions: { who: worth }. One that hasn't started yet isn't there.
//   game.sizes   everyone's size at the end of each year: { year, you, and one for each airline }. `guess` marks years from
//                before the game kept them, worked out from what each year brought.
//   game.on      true once you've seen the ending and carried on
//
// The other airlines fly to many places you never see, so they grow by themselves with the crowds. What you do to them on your
// own routes (rivals.js) counts too. None of this changes your money, and it never uses roll(), so it doesn't move your luck.
import { worth } from './economy.js';
import { dice, END_YEAR, market, START_CASH, START_YEAR } from './eras.js';
import { PLACES } from './places.js';
import { flownBy, placesFlown, RIVALS } from './rivals.js';

// What size is made of, and how many points one of each is worth
export const SIZE_PARTS = [
  { id: 'worth', points: 1 }, // $1M, in money and planes, less what you owe
  { id: 'planes', points: 3 }, // flying, not parked
  { id: 'places', points: 5 },
  { id: 'people', points: 1 / 10000 }, // carried last year
  { id: 'sold', points: 2 }, // planes other airlines bought from you
];
const partsOf = (facts) => Object.fromEntries(SIZE_PARTS.map((p) => [p.id, Math.round(Math.max(0, facts[p.id] || 0) * p.points)]));
const sum = (parts) => Object.values(parts).reduce((a, n) => a + n, 0);

const yours = (game) => ({
  worth: worth(game),
  planes: game.planes.filter((p) => p.route != null).length,
  places: placesFlown(game),
  people: game.log.at(-1)?.people || 0,
  sold: game.sold.reduce((a, x) => a + (x.n || 0), 0),
});

// ---- the others ----
// since: its first year.  base: what it would be worth with 1980's crowds.  rise: how well it keeps up as the crowds grow.
// planes, people: how many it has for its money.  swing: how much its luck comes and goes.
const FIRMS = {
  tamarack: { since: 1970, base: 40, rise: 0.75, planes: 1.3, people: 4.5, swing: 0.35 },
  nickel: { since: 1985, base: 56, rise: 1.13, planes: 1.4, people: 7, swing: 0.55 },
  sundog: { since: 1990, base: 36, rise: 1.5, planes: 0.9, people: 4, swing: 0.65 },
};
const PULL = 0.15, // how much of the way to where it should be it gets in a year
  SHOCK = 0.3, // how much of a slump comes out of what it's worth
  LEFT = 0.08, // what giving up on one of your places costs it
  GREW = 0.03; // and what doing well at one brings

// Good and bad stretches, about ten years long, different in every game
function luck(game, who, year) {
  const at = (n) => dice(game.era || 7, 20000 + Object.keys(FIRMS).indexOf(who) * 1000 + n) * 2 - 1,
    t = (year - START_YEAR) / 10,
    n = Math.floor(t);
  return 1 + FIRMS[who].swing * (at(n) + (at(n + 1) - at(n)) * (t - n));
}
const crowds = (game, year) => {
  const m = market(game, year);
  return m.people / m.slump; // without the bad years
};
const aim = (game, who, year) => FIRMS[who].base * crowds(game, year) ** FIRMS[who].rise * luck(game, who, year);
// What it's worth after a year that began with it worth `w`
const grow = (game, who, w, year) =>
  (w + PULL * (aim(game, who, year) - w)) * (1 - SHOCK * (1 - Math.min(1, market(game, year).slump)));

// The rest follows from what it's worth. `year` is the one just flown.
function theirs(game, who, w, year) {
  const f = FIRMS[who];
  return {
    worth: w,
    planes: Math.max(1, Math.round(f.planes * Math.sqrt(w))),
    places: Math.max(flownBy(who, game).length, Math.min(PLACES.length, Math.round(w ** 0.4))),
    people: f.people * w ** 0.6 * 10000 * market(game, year).slump,
    sold: 0,
  };
}
const started = (who, year) => FIRMS[who].since <= year;
const begin = (game, who, year) => aim(game, who, year) * (FIRMS[who].since < START_YEAR ? 1 : 0.4);

// ---- keeping track ----
// Call once at the end of a year, when game.year has moved on. news: from rivalsYear()
export function sizesYear(game, news = []) {
  catchUp(game, game.year - 1);
  const year = game.year - 1;
  for (const who in game.firms) game.firms[who] = grow(game, who, game.firms[who], year);
  for (const { type, s } of news) {
    if (type === 'left') game.firms[s.who] *= 1 - LEFT;
    if (type === 'grew') game.firms[s.who] *= 1 + GREW;
  }
  open(game, game.year);
  write(game, year, sum(partsOf(yours(game))));
}
const open = (game, year) => {
  for (const who in FIRMS) if (started(who, year)) game.firms[who] ??= begin(game, who, year);
};
function write(game, year, you, more = {}) {
  const line = { year, you, ...more };
  for (const who in game.firms) line[who] = sum(partsOf(theirs(game, who, game.firms[who], year)));
  game.sizes.push(line);
}

// A new airline, or one saved before sizes were kept: play the others up to the start of `year`, and guess how big yours was.
export function catchUp(game, year = game.year) {
  if (Object.keys(game.firms).length) return;
  game.sizes = [];
  const guesses = guessYours(game);
  open(game, START_YEAR);
  for (let y = START_YEAR; y < year; y++) {
    for (const who in game.firms) game.firms[who] = grow(game, who, game.firms[who], y);
    open(game, y + 1);
    if (guesses[y] != null) write(game, y, guesses[y], { guess: true });
  }
}
// Its worth grew the way its earnings did, and its planes and places came one after another
function guessYours(game) {
  const now = yours(game),
    { log } = game;
  let earned = START_CASH;
  const total = log.reduce((a, y) => a + y.net, START_CASH);
  return Object.fromEntries(
    log.map(({ year, net, people }, i) => {
      earned += net;
      const k = (i + 1) / log.length,
        part = (n) => Math.round(1 + (n - 1) * k);
      const facts = {
        worth: total > 0 ? (now.worth * Math.max(0, earned)) / Math.max(total, earned) : now.worth,
        ...{ planes: part(now.planes), places: part(now.places), people, sold: now.sold * (k === 1) },
      };
      return [year, sum(partsOf(facts))];
    }),
  );
}
// Is this what we wrote? A bent backup code can hold anything.
const number = Number.isFinite;
export const goodSizes = (game) =>
  Object.entries(game.firms).every(([who, w]) => who in FIRMS && number(w) && w > 0) &&
  game.sizes.every((s) => s && number(s.year) && number(s.you) && Object.keys(FIRMS).every((who) => s[who] === undefined || number(s[who])));

// ---- who's the biggest ----
export const nameOf = (who) => (who === 'you' ? 'You' : RIVALS[who].name);
// Every airline there is, the biggest first: { who, facts, parts (its points), size }
export function standings(game) {
  catchUp(game);
  const row = (who, facts) => ({ who, facts, parts: partsOf(facts), size: sum(partsOf(facts)) });
  return [row('you', yours(game)), ...Object.keys(game.firms).map((who) => row(who, theirs(game, who, game.firms[who], game.year - 1)))].sort(
    (a, b) => b.size - a.size, // you're first in the list, so a tie goes to you
  );
}
// Where you stand: { place (1 is the biggest), of, me, list, above, below (the airlines on either side of you) }
export function yourRank(game) {
  const list = standings(game),
    i = list.findIndex((x) => x.who === 'you');
  return { place: i + 1, of: list.length, me: list[i], list, above: list[i - 1], below: list[i + 1] };
}
// The same for a year gone by, from the book: { place, of, size }, or null
export function rankIn(game, year) {
  const s = game.sizes.find((s) => s.year === year);
  if (!s) return null;
  const others = Object.keys(FIRMS).filter((who) => s[who] != null);
  return { place: 1 + others.filter((who) => s[who] > s.you).length, of: others.length + 1, size: s.you };
}
// Who you passed in the last year, and who passed you
export function overtaken(game) {
  const [was, now] = game.sizes.slice(-2);
  if (!now) return { passed: [], passedBy: [] };
  const both = Object.keys(FIRMS).filter((who) => was[who] != null && now[who] != null);
  return {
    passed: both.filter((who) => was[who] > was.you && now[who] <= now.you),
    passedBy: both.filter((who) => was[who] <= was.you && now[who] > now.you),
  };
}
// How the final result came out, once there is one
export const finalRank = (game) => rankIn(game, END_YEAR);

// What an airline is called, by its size. The ending uses these.
export const RANKS = [
  { least: 0, name: 'It survived, just.' },
  { least: 60, name: 'It made it, and not every airline does.' },
  { least: 200, name: 'A solid little airline.' },
  { least: 450, name: "That's a serious airline." },
  { least: 800, name: 'One of the great airlines.' },
  { least: 1300, name: 'One for the history books.' },
];
export const rankOf = (size) => RANKS.findLast((r) => size >= r.least);
