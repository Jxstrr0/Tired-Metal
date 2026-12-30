// How the years go: fuel, how many people fly, what a seat sells for, and the news.
// Shaped after the real decades, not copied from them. Owned by the tech tree and eras work.
//
// To change the span, change these two years. Everything here works for any year, even past the last one.
export const START_YEAR = 1980;
export const END_YEAR = 2050; // the last year that counts: then you see how big your airline got next to the others
export const LAST_YEAR = 2100; // how far you can play on after that
export const lastYear = (game) => (game?.on ? LAST_YEAR : END_YEAR); // the last year this airline flies
export const START_CASH = 10; // all money in the game is in millions of dollars

// The price of fuel in each year named; the years between are filled in.
const FUEL = [
  [1975, 0.6],
  [1978, 0.7],
  [1980, 1.04],
  [1981, 1.08],
  [1983, 0.92],
  [1985, 0.84],
  [1986, 0.5],
  [1989, 0.55],
  [1990, 0.84],
  [1991, 0.96],
  [1993, 0.7],
  [1996, 0.7],
  [1998, 0.45],
  [2000, 0.8],
  [2002, 0.7],
  [2004, 0.88],
  [2007, 1.16],
  [2008, 1.48],
  [2009, 0.92],
  [2011, 1.28],
  [2014, 1.24],
  [2016, 0.7],
  [2018, 0.96],
  [2020, 0.55],
  [2022, 1.4],
  [2025, 1],
  [2027, 1.12],
  [2029, 1],
  [2031, 1.36],
  [2034, 1.32],
  [2036, 1.56],
  [2038, 1.48],
  [2041, 1.8],
  [2044, 1.84],
  [2047, 2.32],
  [2050, 2.48],
];
// Charging a kilo of batteries, and filling a kilo of hydrogen: about 2.8 times as far as a kilo of kerosene, once there's a way to burn it
const POWER = [
  [2026, 0.045],
  [2032, 0.036],
  [2040, 0.03],
  [2050, 0.028],
];
const HYDROGEN = [
  [2026, 7],
  [2032, 4.8],
  [2038, 3.9],
  [2044, 3.1],
  [2050, 2.4],
];
// Bad stretches: how much of the crowd still flies each year, from the first year on.
const SLUMPS = [
  {
    id: 'slump82',
    year: 1982,
    people: [0.86, 0.92],
    title: 'Money is tight',
    text: 'Interest rates are sky high and people are staying home.',
  },
  { id: 'slump91', year: 1991, people: [0.88, 0.93], title: 'A lean year', text: 'Companies have cut their travel.' },
  {
    id: 'slump01',
    year: 2001,
    people: [0.82, 0.86, 0.94],
    title: 'People stop flying',
    text: 'Every airline is hurting, and it could take years to come back.',
  },
  {
    id: 'slump09',
    year: 2009,
    people: [0.86, 0.93],
    title: 'The banks fell over',
    text: 'Business travel dried up almost overnight.',
  },
  {
    id: 'slump20',
    year: 2020,
    people: [0.38, 0.55, 0.82],
    title: 'The borders close',
    text: "Almost nobody can fly. It won't last, but nobody knows how long.",
  },
  {
    id: 'slump32',
    year: 2032,
    people: [0.8, 0.88, 0.95],
    title: 'The smoke summer',
    text: 'Forests burn from coast to coast, and half the flights stay on the ground.',
  },
];
// Fare wars: a new crowd of cheap rivals pushes every ticket down for good.
const WARS = [
  {
    id: 'war88',
    year: 1988,
    fare: 0.95,
    title: 'Anyone can fly anywhere now',
    text: 'The rules on who flies where are gone. Rivals cut their fares, and you have to follow.',
  },
  {
    id: 'war03',
    year: 2003,
    fare: 0.95,
    title: 'Bargain airlines',
    text: 'New rivals sell seats for the price of lunch. Yours have to come down too.',
  },
  {
    id: 'war37',
    year: 2037,
    fare: 0.95,
    title: 'The fast trains open',
    text: 'City to city at 500 km/h, asleep if you like. Tickets have to come down to keep people flying.',
  },
];
// Things everybody hears about that change what planes run on. The prices are in FUEL, POWER and HYDROGEN.
const TURNS = [
  {
    id: 'clean',
    year: 2026,
    title: 'What comes after oil?',
    text: 'Nobody thinks kerosene will stay cheap. Engine makers are trying batteries, hydrogen, and jets with no cover on them.',
  },
  { id: 'toll', year: 2030, title: 'A price on smoke', text: 'From now on, every tonne of kerosene costs extra, and a bit more each year.' },
  { id: 'wells', year: 2038, title: 'Hydrogen gets cheap', text: 'New plants run day and night on wind. It costs half of what it did ten years ago.' },
  { id: 'last', year: 2046, title: 'The last big refinery', text: "Kerosene is a specialty now, and it's priced like one." },
];
const GROWTH = 0.03,
  FARE = 0.9955,
  LATER = [7, 11]; // people a year, fares a year, years between slumps once history runs out
const CROWDED = 2026; // from here airports stop putting their fees up, and tickets stop getting cheaper all by themselves
const QUIET = 0.15; // past END_YEAR the world settles down: crowds, fares and airport fees move this much as fast
const yearsOn = (year) => Math.min(year, END_YEAR) - START_YEAR + QUIET * Math.max(0, year - END_YEAR);

// A steady random number from the game's own seed, so asking twice gives the same answer.
export function dice(seed, n) {
  let x = Math.imul((seed || 0) ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
// How fast people expect to go, km/h. Once everyone has jets, a jet is nothing special and a slow plane feels slow.
const USUAL = [
  [1984, 450],
  [1996, 640],
  [2010, 760],
];
const line = (list, year) => {
  const i = list.findIndex(([y]) => y >= year);
  if (i < 0) return list.at(-1)[1];
  if (!i) return list[0][1];
  const [a, p] = list[i - 1],
    [b, q] = list[i];
  return p + ((q - p) * (year - a)) / (b - a);
};
// Each game shifts the bad years a little, so knowing the history isn't knowing the date.
const shift = (game, e) => (game?.era ? Math.floor(dice(game.era, e.year) * 3) - 1 : 0);
const deep = (game, e) => (game?.era ? 0.8 + dice(game.era, e.year + 5000) * 0.4 : 1);
function slumps(game, year) {
  const list = [...SLUMPS];
  let y = SLUMPS.at(-1).year,
    i = 0;
  while (y < year + 2) {
    y += LATER[0] + Math.floor(dice(game?.era || 7, 9000 + i++) * (LATER[1] - LATER[0] + 1));
    list.push({
      id: 'slump' + y,
      year: y,
      people: [0.84, 0.92],
      title: 'A lean year',
      text: 'People are holding on to their money.',
    });
  }
  return list;
}
export const fuelPrice = (year, game) => {
  const past = FUEL.at(-1)[0],
    base = year <= past ? line(FUEL, year) : FUEL.at(-1)[1] + 0.3 * Math.sin((year - past) * 1.1);
  return game?.era ? base * (0.96 + dice(game.era, year + 7000) * 0.08) : base;
};
// People and fares against the opening year, `usual`, the speed people expect, and
// `landing`, dollars an airport charges for each tonne that lands. grow is for places filling up faster (above 1) or slower.
export function market(game, year = game.year, grow = 1) {
  const people = (1 + GROWTH * grow) ** yearsOn(year);
  let fare = FARE ** Math.min(CROWDED - START_YEAR, yearsOn(year));
  let slump = 1; // the share of the usual crowd still flying, 1 in a normal year
  const news = [];
  for (const e of slumps(game, year)) {
    const i = year - e.year - shift(game, e);
    if (i >= 0 && i < e.people.length) slump *= 1 - (1 - e.people[i]) * deep(game, e);
    if (!i) news.push({ kind: 'slump', ...e });
  }
  for (const e of WARS) {
    const i = year - e.year - shift(game, e);
    if (i >= 0) fare *= e.fare;
    if (!i) news.push({ kind: 'war', ...e });
  }
  for (const e of TURNS) if (e.year === year) news.push({ kind: 'turn', ...e });
  const now = fuelPrice(year, game),
    was = fuelPrice(year - 1, game),
    jump = now / was;
  if (jump > 1.25)
    news.push({
      kind: 'fuel',
      id: 'fuel' + year,
      year,
      up: true,
      title: 'Fuel jumps',
      text: `It costs ${Math.round((jump - 1) * 100)}% more than last year.`,
    });
  if (jump < 0.72)
    news.push({
      kind: 'fuel',
      id: 'fuel' + year,
      year,
      up: false,
      title: 'Fuel is cheap again',
      text: `Down ${Math.round((1 - jump) * 100)}% on last year.`,
    });
  return {
    fuel: game?.lock && year < game.lock.until ? game.lock.price : now,
    power: line(POWER, year),
    hydrogen: line(HYDROGEN, year),
    people: people * slump,
    slump,
    fare,
    news,
    loan: loanRate(year),
    usual: line(USUAL, year),
    landing: 10 * 1.02 ** Math.min(CROWDED - START_YEAR, yearsOn(year)),
  };
}
// What the bank charges a year: steep in the early 80s, almost free in the 2010s
const LOAN = [
  [1980, 0.15],
  [1982, 0.17],
  [1986, 0.11],
  [1990, 0.13],
  [1994, 0.09],
  [2001, 0.07],
  [2009, 0.04],
  [2020, 0.03],
  [2023, 0.07],
  [2025, 0.06],
];
export const loanRate = (year) => line(LOAN, year);
// A hint a year ahead. It's right about the direction, never the size.
export function outlook(game, year = game.year) {
  if (year >= lastYear(game)) return ''; // there's no next year to be ready for
  const up = fuelPrice(year + 1, game) / fuelPrice(year, game),
    next = market({ ...game, lock: null }, year + 1).news.find((n) => n.kind === 'slump');
  return next
    ? 'Bookings for next year look thin.'
    : up > 1.2
      ? 'Oil traders are getting nervous.'
      : up < 0.8
        ? 'There is more oil around than anyone needs.'
        : '';
}
// Buy fuel ahead: three years at a bit over today's price, whatever happens.
export const lockOffer = (game, year = game.year) => ({ price: fuelPrice(year, game) * 1.12, until: Math.min(year + 3, lastYear(game) + 1) });

// People a day who want to fly a route, each way. A place with `grow` fills up faster (above 1) or slower than the rest.
export const demand = (r, year, game) => r.want * market(game, year, r.grow || 1).people * (game?.name ?? 1);
