// The saved airline: starting one, loading an old one, and buying planes.
//
//   year, cash        name    how much people trust you, 0 to 1
//   spring            what this year's first flight brought, or null before it (year.js). Each year has two: spring and fall.
//   planes            { id, d (its design), mk, tail (its letter: 0 is A, see names.js), built (year), route (a place id, or null when parked),
//                       standby (parked on purpose), shop (the last year it had planned work),
//                       tired (0 to 1, how worn it looks), metal (each joint, see fatigue.js),
//                       looked and heard (when you last looked it over, and last heard from its crew: see when()),
//                       out (how much of a year it still has to spend in the shop), worst (hardest storm, g),
//                       making (how much of `out` is still the factory finishing it, for a new plane),
//                       young (years a refit took off its age), fitted (parts put in later: { year, cost }) }
//   nextId            the next plane's id. Ids are never reused.
//   mk                how many designs you've built. Planes of one design share a mk.
//   tech              ids of the tech you own
//   early             the last year that went by an older calendar, so nothing that was already out goes away again (moments.js)
//   works, made       inventions being worked on, and finished ones nobody has looked at yet (works.js)
//   weak              weak spots you've found, by design: { mk: { joint: year } }
//   seen              cards already shown, by id
//   era               0 plays the plain history; any other number shifts the bad years a little (eras.js)
//   lock              fuel bought ahead: { price, until }, or null
//   pace              how hard you fly a place: { its id: 'easy', 'flat' or 'ease' }. Missing means steady.
//   hangars, open     how many hangars, and the ids of places you paid to open
//   loan              what you owe the bank
//   offers, deals     contracts you could sign, and ones you did (see contracts.js)
//   bigJob            the last year somebody came with a big one
//   rivals, quiet     which other airline flies where (rivals.js)
//   firms, sizes, on   how big the other airlines are, everyone's size year by year, and playing on past the ending (companies.js)
//   orders, sold, cross, asked   planes other airlines want from you, and ones you sold them (sales.js)
//   projects          families of planes and what you know about each, home: the one you're redesigning,
//   sheet, tested     a clean sheet you haven't built yet, and the last tested one set aside. See project.js.
//   log               { year, net, people } for each year flown       seed   for the dice
//   goals             what you've reached: { a goal's id: the year }. See goals.js.
//   spent             what went on repairs, new planes and the shop this year and last. See spent.js.
//   flew              the last two whole years, place by place, to say what changed. See change.js.
//   fines             what missed contracts cost: { a year: money }, for the last two years with any. The ending reads it.
//   aim               what the next step says to save for, so it doesn't change its mind while you do. See step.js.
//   hall              every design you've built, for the ending and the factory's shelf. See career.js and shelf.js.
import { goodSpring, when } from './calendar.js';
import { catchUp, goodSizes } from './companies.js';
import { fillFacts, goodFacts, goodFlew } from './change.js';
import { completeDesign, stats } from './design.js';
import { metal } from './fatigue.js';
import { START_CASH, START_YEAR } from './eras.js';
import { reachGoals } from './goals.js';
import { goodAim } from './aim.js';
import { nameAll, nextTail } from './names.js';
import { place } from './places.js';
import { BUYING, goodSpent, spend } from './spent.js';
import { has } from './tech.js';
import { goodMade, goodWorks } from './works.js';

export const newGame = () => ({
  year: START_YEAR,
  spring: null,
  cash: START_CASH,
  planes: [],
  nextId: 1,
  name: 1,
  mk: 0,
  tech: [],
  early: 0,
  works: [],
  made: [],
  weak: {},
  seen: {},
  era: 0,
  lock: null,
  pace: {},
  hangars: 1,
  open: [],
  loan: 0,
  offers: [],
  deals: [],
  bigJob: 0,
  rivals: [],
  quiet: {},
  firms: {},
  sizes: [],
  on: false,
  orders: [],
  sold: [],
  cross: {},
  asked: 0,
  projects: [],
  home: null,
  sheet: null,
  tested: null,
  log: [],
  hall: [],
  goals: {},
  spent: {},
  flew: [],
  fines: {},
  aim: null,
  seed: 7,
});

// Fills in whatever an older save is missing. If you add a field above, a default there is enough.
export function completeGame(old) {
  const game = { ...newGame(), ...old };
  game.planes = game.planes.map((p) => ({
    ...p,
    id: p.id ?? game.nextId++,
    d: completeDesign(p.d),
    route: place(p.route) ? p.route : null, // a place that's gone: park the plane
  }));
  nameAll(game.planes);
  if (!goodSpring(game)) game.spring = null; // fly the whole year instead
  game.flew = structuredClone(game.flew);
  if (game.spring) game.spring = structuredClone(game.spring);
  for (const places of [game.spring?.places, ...(Array.isArray(game.flew) ? game.flew.map((y) => y?.places) : [])]) fillFacts(places);
  if (game.spring && !goodFacts(game.spring.places)) game.spring = { ...game.spring, places: null }; // from before these were kept
  if (!goodSpent(game.spent)) game.spent = {};
  if (!goodFlew(game.flew)) game.flew = [];
  if (!goodFines(game.fines)) game.fines = {};
  if (!goodAim(game.aim)) game.aim = null;
  if (!Number.isFinite(old.early)) game.early = old.log?.length ? game.year : 0;
  game.works = goodWorks(game);
  game.made = goodMade(game);
  if (!game.mk && !game.log.length) game.cash = Math.max(game.cash, START_CASH); // from when test planes cost money before you had a real one
  game.planes.forEach(metal); // so a game that was only looked at still matches its save
  if (!old.goals && game.log.length) reachGoals(game, null, 1); // from before goals: already done, but nobody wrote down when
  if (!goodSizes(game)) game.firms = {};
  if (!old.firms && game.log.length) game.seen = { ...game.seen, longer: false }; // a card says what's new about the ending
  catchUp(game); // from before sizes were kept
  return game;
}

const goodFines = (fines) => !!fines && typeof fines === 'object' && Object.values(fines).every(Number.isFinite);

// The dice. They're part of the save, so reloading doesn't change your luck.
export const roll = (game) => (game.seed = (game.seed * 16807) % 2147483647) / 2147483647;

// What each one costs when you buy `n` at once. A production line makes three or more cheaper.
export const unitPrice = (game, d, n = 1) => stats(d).price * (n >= 3 && has(game, 'line') ? 0.88 : 1);

const BUILDING = 0.3; // years: it takes a few months to build one
export function buy(game, d, n, mk) {
  const price = unitPrice(game, d, n);
  for (let i = 0; i < n && game.cash >= price; i++) {
    spend(game, BUYING, price);
    game.planes.push({
      id: game.nextId++,
      d: { ...d, brace: 0, grown: 0 }, // braces and a filled frame belong to the plane that was repaired or refitted
      mk,
      tail: nextTail(game.planes, mk),
      built: game.year,
      route: null,
      tired: 0,
      ...(when(game) > START_YEAR ? { out: BUILDING, making: BUILDING } : { out: 0 }),
    });
  }
}
