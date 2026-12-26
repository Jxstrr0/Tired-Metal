// Things to aim for. The airline screen shows the next one, and the yearly report makes a fuss when you get there.
// They're only for pride: reaching one changes nothing about how the airline does.
import { placesFlown, rivalAt } from './rivals.js';
import { carried } from './career.js';
import { worth } from './economy.js';
import { engineOf } from './parts.js';

const last = (game) => game.log.at(-1) || { net: 0, people: 0 };
const flying = (game) => game.planes.filter((p) => p.route != null);
const oldest = (game) => Math.max(0, ...game.planes.map((p) => game.year - p.built));
const biggest = (game) => Math.max(0, ...flying(game).map((p) => p.d.seats));
// Weak spots you know about, leaving out ones you only heard of from an airline that bought the design
const foundOne = (game) => Object.keys(game.weak || {}).some((mk) => !game.sold.some((x) => x.mk === +mk));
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
  { id: 'tech', ask: 'Buy something from the workshop', won: 'Something new from the workshop', done: (g) => g.tech.length > 0 },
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
  { id: 'worth200', ask: 'Be worth $200M', won: 'Worth $200M', now: (g) => worth(g), need: 200, say: M },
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

// What an airline is called, by what it's worth. The ending uses these, and the report shows how far off the next one is.
export const RANKS = [
  { least: -Infinity, name: 'It survived, just.' },
  { least: 10, name: 'It made it, and not every airline does.' },
  { least: 25, name: 'A solid little airline.', next: 'a solid little airline' },
  { least: 80, name: "That's a serious airline.", next: 'a serious airline' },
  { least: 200, name: 'One of the great airlines.', next: 'one of the great airlines' },
];
export const rankOf = (value) => RANKS.findLast((r) => value >= r.least);
export const nextRank = (value) => RANKS.find((r) => r.next && value < r.least) || null;
