// Things to aim for. The airline screen shows the next one, and the yearly report makes a fuss when you get there.
// They're only for pride: reaching one changes nothing about how the airline does.
import { carried } from './career.js';
import { KINDS } from './contracts.js';
import { worth } from './economy.js';
import { market } from './eras.js';
import { canOpen } from './manage.js';
import { engineOf } from './parts.js';
import { place, PLACES } from './places.js';
import { placesFlown, rivalAt } from './rivals.js';

const last = (game) => game.log.at(-1) || { net: 0, people: 0 };
const flying = (game) => game.planes.filter((p) => p.route != null);
const oldest = (game) => Math.max(0, ...game.planes.map((p) => game.year - p.built));
const biggest = (game) => Math.max(0, ...flying(game).map((p) => p.d.seats));
// Weak spots you know about, leaving out ones you only heard of from an airline that bought the design
const foundOne = (game) => Object.keys(game.weak || {}).some((mk) => !game.sold.some((x) => x.mk === +mk));
const bigJob = (o) => !!KINDS[o.kind].big;
// Places a rival has given up on (rivals.js keeps the list)
const sentHome = (game) => Object.keys(game.quiet || {}).length;
// The borders close once, and it's far worse than any other bad year
const closed = (game, year) => market({ ...game, lock: null }, year).slump < 0.65;
const short = (v) => v.toFixed(1).replace('.0', ''); // 25, 17.4
const M = (v) => `$${short(Math.max(0, v))}M`,
  people = (v) => (v < 1e6 ? `${Math.floor(v / 1000)}k` : `${short(v / 1e6)}M`);

// In the order they usually come. `ask` is what to do and `won` what the report says once it's done.
//   now, need   how far along you are, for the bar, and `say` reads both out
//   done        instead of those, when it's a yes or a no. It gets the airline and the year's report
//   when        only suggest it once there's a chance to do it. Reaching it counts at any time
export const GOALS = [
  { id: 'profit', ask: 'Finish a year ahead', won: 'Your first year in the black', done: (g) => last(g).net > 0 },
  { id: 'two', ask: 'Fly to two places', won: 'Two places on the map', now: placesFlown, need: 2 },
  { id: 'crowd', ask: 'Carry 100,000 people in a year', won: '100,000 people in one year', now: (g) => last(g).people || 0, need: 1e5, say: people },
  { id: 'tech', ask: 'Finish an invention from the shop', won: 'Your first invention', done: (g) => g.tech.length > 0 },
  { id: 'five', ask: 'Own five planes', won: 'A fleet of five', now: (g) => g.planes.length, need: 5 },
  { id: 'net5', ask: 'Make $5M in a year', won: '$5M in one year', now: (g) => last(g).net, need: 5, say: M },
  { id: 'crack', ask: 'Find a crack before it breaks', won: 'Found a crack before it broke', when: () => false, done: foundOne },
  { id: 'jet', ask: 'Fly a jet', won: 'Your first jet', done: (g) => flying(g).some((p) => engineOf(p.d).kind === 'fan') },
  {
    id: 'job',
    ask: 'See a contract through to the end',
    won: 'A contract kept to the last day',
    when: (g) => g.offers.length + g.deals.length > 0,
    done: (g, report) => !!report?.deals.some((x) => x.ok && x.o.until <= report.year),
  },
  { id: 'worth25', ask: 'Be worth $25M', won: 'Worth $25M', now: (g) => worth(g), need: 25, say: M },
  { id: 'million', ask: 'Carry a million people in all', won: 'A million people carried', now: carried, need: 1e6, say: people },
  { id: 'six', ask: 'Fly to six places', won: 'Six places on the map', now: placesFlown, need: 6 },
  { id: 'sold', ask: 'Sell a design to another airline', won: 'Another airline flies your design', when: (g) => g.orders.length > 0, done: (g) => g.sold.length > 0 },
  { id: 'beat', ask: 'Outlast a rival', won: 'A rival gave up and went home', when: (g) => flying(g).some((p) => rivalAt(g, p.route)), done: (g, report) => !!report?.rivals?.some((n) => n.type === 'left') },
  { id: 'old', ask: 'Keep a plane flying for 20 years', won: 'Twenty years on the same metal', now: oldest, need: 20, when: (g) => oldest(g) >= 8 },
  { id: 'net25', ask: 'Make $25M in a year', won: '$25M in one year', now: (g) => last(g).net, need: 25, say: M },
  { id: 'worth80', ask: 'Be worth $80M', won: 'Worth $80M', now: (g) => worth(g), need: 80, say: M },
  { id: 'hundred', ask: 'Fly a plane with 100 seats', won: 'A hundred seats in one plane', now: biggest, need: 100 },
  { id: 'ten', ask: 'Fly to ten places', won: 'Ten places on the map', now: placesFlown, need: 10 },
  { id: 'crowds', ask: 'Carry ten million people in all', won: 'Ten million people carried', now: carried, need: 1e7, say: people },
  // For the second half of the game, once most of the ones above are done
  { id: 'ocean', ask: 'Fly across the ocean', won: 'You crossed the ocean', when: (g) => canOpen(g, place('shore')), done: (g) => flying(g).some((p) => p.route === 'shore') },
  { id: 'bigjob', ask: 'See a big job through to the end', won: 'A big job, done to the last day', when: (g) => [...g.offers, ...g.deals].some(bigJob), done: (g, report) => !!report?.deals.some((x) => x.ok && bigJob(x.o) && x.o.until <= report.year) },
  { id: 'home5', ask: 'See rivals off at five places', won: 'Rivals have given up on five places', now: sentHome, need: 5, when: (g) => sentHome(g) >= 2 },
  { id: 'old30', ask: 'Keep a plane flying for 30 years', won: 'Thirty years on the same metal', now: oldest, need: 30, when: (g) => oldest(g) >= 20 },
  { id: 'net50', ask: 'Make $50M in a year', won: '$50M in one year', now: (g) => last(g).net, need: 50, say: M },
  { id: 'worth200', ask: 'Be worth $200M', won: 'Worth $200M', now: (g) => worth(g), need: 200, say: M },
  { id: 'closed', ask: 'Make money while the borders are closed', won: 'You made money while the borders were closed', when: (g) => closed(g, g.year), done: (g, report) => !!report && report.net > 0 && closed(g, report.year) },
  { id: 'crowd30', ask: 'Carry 30 million people in all', won: '30 million people carried', now: carried, need: 3e7, say: people },
  { id: 'worth350', ask: 'Be worth $350M', won: 'Worth $350M', now: (g) => worth(g), need: 350, say: M },
  // For the years after oil
  { id: 'cell', ask: 'Fly a plane that runs on batteries', won: 'Your first battery plane', when: (g) => g.year >= 2027, done: (g) => flying(g).some((p) => engineOf(p.d).store === 'cell') },
  { id: 'water', ask: 'Fly a plane that leaves only water behind', won: 'Your first hydrogen plane', when: (g) => g.year >= 2031, done: (g) => flying(g).some((p) => engineOf(p.d).store === 'cold') },
  { id: 'worth700', ask: 'Be worth $700M', won: 'Worth $700M', now: (g) => worth(g), need: 700, say: M },
  { id: 'coldsea', ask: 'Cross the ocean on hydrogen', won: 'You crossed the ocean and burned no oil', when: (g) => g.year >= 2039, done: (g) => flying(g).some((p) => p.route === 'shore' && engineOf(p.d).store === 'cold') },
  { id: 'clean', ask: 'Fly ten planes, and not one on kerosene', won: 'The end of oil, at your airline', when: (g) => g.year >= 2035 && flying(g).some((p) => engineOf(p.d).store), done: (g) => flying(g).length >= 10 && flying(g).every((p) => engineOf(p.d).store) },
  { id: 'all', ask: 'Fly to every place at once', won: 'Every place on the map', now: placesFlown, need: PLACES.length },
];

const reached = (goal, game, report) => (goal.done ? goal.done(game, report) : goal.now(game) >= goal.need);

// How far along, from 0 to 1, and in words: "3 of 5". A yes or no goal has no words.
export function progress(game, goal) {
  if (goal.done) return { share: 0, words: '' };
  const say = goal.say || String,
    now = Math.min(goal.now(game), goal.need);
  return { share: Math.max(0, now / goal.need), words: `${say(now)} of ${say(goal.need)}` };
}

// Marks what this airline has reached, and returns the new ones. game.goals is { id: the year }, or 1 if nobody knows when.
export function reachGoals(game, report, year = game.year) {
  const fresh = GOALS.filter((goal) => !game.goals[goal.id] && reached(goal, game, report));
  for (const goal of fresh) game.goals[goal.id] = year;
  return fresh;
}

// The one to show: whichever you're closest to, out of the next three you could do something about. Null once they're all done.
// One you've reached since the last report is left for the next report to celebrate.
export function nextGoal(game) {
  const left = GOALS.filter((goal) => !game.goals[goal.id] && !reached(goal, game) && (!goal.when || goal.when(game))).slice(0, 3);
  return left.reduce((a, b) => (!a || progress(game, b).share > progress(game, a).share ? b : a), null);
}
