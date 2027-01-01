// "Fly until something matters": what's worth stopping for, when the quiet seasons go by on their own.
//
// A run stops when something turns up that wasn't there when it started. What you already knew when you tapped the button doesn't count, so
// a job you turned down never stops it twice. Small things don't stop it. They're told when it does.
// A run is the same fly() as always, only without the stop in between, so it never changes what happens in a flight.
import { expected } from './books.js';
import { isFall, when } from './calendar.js';
import { nameOf, overtaken } from './companies.js';
import { crewFor, KINDS, standing } from './contracts.js';
import { engineFrom, nowCurrent } from './current.js';
import { desk, orderLines } from './desk.js';
import { market, outlook } from './eras.js';
import { complaintOf, jointOf } from './fatigue.js';
import { wouldHear } from './finding.js';
import { isSmall } from './manage.js';
import { mkNames, planeName } from './names.js';
import { opensIn, place, PLACES } from './places.js';
import { rivalOf } from './rivals.js';
import { answers, showroom } from './sales.js';
import { planned } from './step.js';
import { newInShop, tech } from './tech.js';
import { active, cantWork, waits } from './works.js';

// Each rule gets the airline and the flight that just landed (nothing when a run starts), and returns what it sees: { key, title, words }.
// The same key means the same thing as before. `small` ones don't stop a run. They're in the order you'd want to hear them.
const STOPS = [
  function broke(game, report) {
    const planes = (report?.ev || []).map((e) => ({ key: 'broke' + e.p.id, title: `${planeName(e.p)} broke at ${e.r.name}`, words: "It's in the hangar for repairs." })),
      down = (report?.quits || []).filter((q) => q.down);
    return [...planes, ...down.map((q) => ({ key: 'down' + q.p.id, title: `An engine failure brought ${planeName(q.p)} down`, words: 'Everyone walked away.' }))];
  },
  // A crack that could go within a year. With more than a hangar full of planes there's always one of those, so then it's the ones
  // that could go on the next flight, and all the others get looked at in the same stop.
  function cracks(game) {
    return wouldHear(game)
      .filter((x) => x.years < (isSmall(game) ? 1 : 0.55))
      .map(({ p, id, found }) => ({
        key: `crack${p.id}${id}`,
        title: `${planeName(p)} ${found ? 'is cracked' : 'needs a look'}`,
        words: found ? `At the ${jointOf(p.d, id).name}, and it could soon give out.` : complaintOf(p.d, id),
      }));
  },
  // What the airline screen would put on its list: money, contracts, jobs a plane of yours could do, rivals on their way
  function needs(game) {
    const earns = expected(game);
    return desk(game, { max: Infinity })
      .filter(({ key, rank }) => /^(short|loan|deal)/.test(key) || (key.startsWith('rival') && rank > 50) || couldDo(game, key, earns))
      .map(({ key, rank, title, words }) => ({
        ...{ title, words },
        key: key.startsWith('deal') ? key + rank : key, // a contract you're about to lose is news again
        small: key.startsWith('offer') && rank < 55 && !isFall(game), // it's open all year, so it can wait until fall
      }));
  },
  function losing(game) {
    return expected(game) < 0 ? [{ key: 'losing', title: "You're losing money", words: 'A year as things are now would leave you with less than you have.' }] : [];
  },
  function orders(game) {
    const sold = game.sold.filter((x) => x.trouble).map((x) => ({ key: 'trouble' + x.id, title: `The planes you sold ${rivalOf(x).name} have cracked`, words: 'They want to know what you will do about it.' })),
      fits = (o) => showroom(game).some((p) => answers(o, p.d).ok);
    return [...sold, ...orderLines({ ...game, orders: game.orders.filter(fits) })];
  },
  // Inventions that got finished on this flight (works.js). An engine is something to do right away, and so is an empty workshop. Anything else can
  // wait for a better reason while there's still work going on.
  function made(game, report) {
    return (report?.made || []).map((id) => ({ key: 'made' + id, title: `${tech(id).name}: it's ready`, words: tech(id).gives ? 'New planes can have it from now on.' : tech(id).what, small: active(game).length > 0 && !tech(id).gives?.some((g) => g.startsWith('engine:')) }));
  },
  // ... and ones that have to wait for money
  function stalled(game) {
    return active(game).filter(waits).map((w) => ({ key: 'stalled' + w.id, title: `Work on ${tech(w.id).name} is waiting`, words: "There isn't enough money to go on with it. Nothing you've paid for is lost." }));
  },
  function news(game) {
    const { year } = game,
      behind = nowCurrent(game).flatMap((c) => c.behind),
      jump = outlook(game).startsWith('Oil') && !(game.lock?.until > year + 1);
    return [
      ...market(game).news.map((n) => ({ key: n.id + year, title: n.title, words: n.text, small: passing(n) })),
      ...(jump ? [{ key: 'oil' + year, title: 'Fuel could jump next year', words: 'The Money screen can fix your price before it does.' }] : []), // the year before is when you can do something
      ...(behind.length ? [{ key: 'old' + year, title: 'Your engines are going out of date', words: `The other airlines have newer ones than ${mkNames(behind, 3)}.` }] : []),
    ];
  },
  function afford(game) {
    const plan = planned(game);
    return plan?.wait <= 0 && plan.value > 0 ? [{ key: 'afford', title: 'You have the money', words: "What you've been saving for is within reach." }] : [];
  },
  function places(game) {
    return PLACES.filter((r) => opensIn(game, r) === game.year).map((r) => ({ key: 'opens' + r.id, title: `You can fly to ${r.name} now`, words: `${r.what}.` }));
  },
  // A new engine you could start work on, if nothing else is in the works: what's finished next stops it anyway. Other inventions wait
  // until there are a few
  function shop(game) {
    return newInShop(game).map((t) => {
      const ready = !active(game).length && !cantWork(game, t);
      return { key: 'shop' + t.id, title: `New to work on: ${t.name}`, words: t.what, small: !engineFrom(t) || !ready, few: ready };
    });
  },
];
const passing = (n) => n.kind === 'fuel' || n.kind === 'war'; // news you can only read about
const FEW = 3; // new inventions you could start on
const LITTLE = 0.04; // of what the airline makes in a year: a job that pays less than this isn't worth stopping for

// A job on the list that planes you own could do, and a big job always
function couldDo(game, key, earns) {
  const o = key.startsWith('offer') && game.offers.find((o) => 'offer' + o.id === key);
  if (!o || KINDS[o.kind].big) return !!o;
  return o.pay > LITTLE * earns && standing(game, o).have.length > 0 && (crewFor(game, o)?.ok ?? true);
}

const matters = (game, report) => STOPS.flatMap((rule) => rule(game, report));

// ---- a run ----
// { from and to (years, .5 is fall), flights, years: [{ year, net }], won: [words] (goals), along: [words] (other news),
//   why (the reasons it stopped), small (by key), known (keys), half (what this year's first flight brought) }.
// It's never saved: closing the game only ends the run.
export const startRun = (game) => ({
  ...{ from: when(game), to: when(game), flights: 0, years: [], won: [], along: [], why: [], small: {} },
  known: new Set(matters(game).map((x) => x.key)),
  half: Object.values(game.spring?.lines || {}).reduce((a, v) => a + v, 0),
});

// After each flight of a run: writes it down, and says if it's time to stop.
export function timeToStop(game, run, report) {
  const now = matters(game, report).filter((x) => !run.known.has(x.key)),
    { year } = report,
    fall = !isFall(game); // the flight that just landed was the one in fall
  for (const x of now) if (x.small) run.small[x.key] = x;
  const few = Object.values(run.small).filter((x) => x.few);
  run.why = [...now.filter((x) => !x.small), ...(few.length >= FEW ? few : [])];
  run.to = year + (fall ? 0.5 : 0);
  run.flights++;
  if (run.years.at(-1)?.year !== year) run.years.push({ year, net: 0 });
  run.years.at(-1).net += report.net - (fall ? run.half : 0); // the report in fall is for the whole year
  run.half = fall ? 0 : report.net;
  if (fall) run.won.push(...wins(game, report));
  run.along.push(...told(game, report, fall));
  return run.why.length > 0;
}

// What the year's report would make a fuss of
const wins = (game, report) => [...report.goals.map((g) => g.won), ...overtaken(game).passed.map((who) => `You're bigger than ${nameOf(who)}`)];

// Other things you'd want to hear about, that nobody has to do anything about
function told(game, report, fall) {
  const limped = report.quits.filter((q) => !q.down).map((q) => `An engine quit on ${planeName(q.p)}, and it flew home on what was left.`);
  if (!fall) return limped;
  const mine = (id) => game.planes.some((p) => p.route === id);
  return [
    ...limped,
    ...overtaken(game).passedBy.map((who) => `${nameOf(who)} is bigger than you now.`),
    ...report.rivals.filter((n) => n.type === 'left' && mine(n.s.place)).map((n) => `${rivalOf(n.s).name} gave up on ${place(n.s.place).name}.`),
    ...report.deals.filter((x) => x.ok && x.o.until <= report.year).map((x) => `The contract at ${place(x.o.place).name} ran to its end.`),
    ...market(game).news.filter(passing).map((n) => `${n.title}.`),
  ];
}
