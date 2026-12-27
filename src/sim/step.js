// The one thing that would help a tiny airline most, for the airline screen. With only a plane or two there's little on that
// screen to act on, and it's easy to sit for years without seeing that a second plane is within reach.
// It never spends anything: it says what, where, what it costs and what it would earn, from what the player knows.
import { creditFor, short } from './bank.js';
import { expected, moveGain } from './books.js';
import { completeDesign } from './design.js';
import { fit } from './fit.js';
import { canOpen, yearsLeft } from './manage.js';
import { designName, planeName } from './names.js';
import { isOpen, PLACES } from './places.js';
import { drawnPrice, reach } from './project.js';
import { shelf } from './shelf.js';

const TINY = 2; // planes. With more than this the goals take over
const M = (v) => `$${v.toFixed(1)}M`;
// The one that has paid for itself first, counting the years of saving before you can buy it
function soonest(game) {
  const years = (x) => yearsToSave(game, x.cost, x.d) + x.cost / x.gain;
  return (a, b) => years(a) - years(b);
}
const yearsToSave = (game, cost, d) => Math.max(0, cost - game.cash - creditFor(game, d)) / Math.max(0.1, expected(game));
const setup = (game, r) => (isOpen(game, r) ? 0 : r.setup);

// What the airline would gain in a year with one more plane like this one
function addGain(game, d, id) {
  const before = expected(game);
  game.planes.push({ id: -1, d, mk: 0, built: game.year, route: id });
  const gain = expected(game) - before;
  game.planes.pop();
  return gain;
}

// A plane you have that would do much better somewhere else, if you can pay to start there
function move(game, places) {
  const best = game.planes
    .filter((p) => p.route != null && !p.out)
    .flatMap((p) =>
      reach(game, p.d, places)
        .sure.filter((r) => r.id !== p.route && setup(game, r) <= game.cash && yearsLeft(game, p, r) > 3)
        .map((r) => ({ p, r, gain: moveGain(game, p, r.id) })),
    )
    .filter((x) => x.gain > 0.4 && x.gain > setup(game, x.r))
    .sort((a, b) => b.gain - a.gain)[0];
  if (!best) return null;
  const { p, r, gain } = best,
    cost = setup(game, r);
  return {
    title: `Try ${planeName(p)} at ${r.name}`,
    words: `It would make about ${M(gain)} a year more there.${cost ? ` It costs ${M(cost)} to open.` : ''}`,
    go: ['place', r.id],
  };
}

// Another of a design you already have, where it would pay for itself soonest
function another(game, places) {
  const best = shelf(game)
    .flatMap((s) => reach(game, s.d, places).sure.map((r) => ({ s, d: s.d, r, cost: drawnPrice(s.d) + setup(game, r), gain: addGain(game, s.d, r.id) })))
    .filter((x) => x.gain * 6 > x.cost)
    .sort(soonest(game))[0];
  if (!best) return null;
  const { s, r, cost, gain } = best;
  return {
    title: `Buy a ${game.planes.length > 1 ? 'third' : 'second'} plane`,
    words: `Another ${designName(s)}${setup(game, r) ? `, and opening ${r.name},` : ''} costs ${M(cost)}. It would make about ${M(gain)} a year at ${r.name}. ${howFar(game, cost, s.d)}`,
    share: Math.min(1, Math.max(0, game.cash) / cost),
    go: isOpen(game, r) ? ['model', s.mk] : ['place', r.id],
  };
}
function howFar(game, cost, d) {
  const gap = cost - game.cash,
    lend = creditFor(game, d),
    years = yearsToSave(game, cost, d);
  if (gap <= 0) return 'You have the money.';
  if (gap <= lend) return `You have ${M(game.cash)}, and the bank would lend the rest.`;
  const wait = years <= 0.5 ? 'half a year' : years <= 1 ? 'a year' : `${Math.ceil(years)} years`;
  return `Save ${M(gap - lend)} more${years < 10 ? `, about ${wait},` : ''} and the bank would lend the rest.`;
}

// Nothing you've drawn would pay its way, so it takes a new design. These small, plain planes only say where one would do
// well and roughly what it costs. Drawing it is up to the player.
const PLAIN = [
  { seats: 20, span: 20, hp: 600, fuel: 600, frame: 0.9, fat: false }, // quiet, for Old Harbour
  { seats: 14, span: 20, hp: 750 },
  { seats: 18, span: 23, hp: 950 }, // gets off gravel
  { seats: 20, span: 18, hp: 1150, fuel: 600, frame: 0.9, fat: false }, // light enough for ice
  { seats: 24, span: 20, hp: 2300, fuel: 900, frame: 0.9, fat: false }, // climbs, for High Notch
].map((d) => completeDesign({ frame: 1, ...d }));
const DRAWINGS = 0.4; // what engineering one that small comes to
function draw(game, places) {
  const best = PLAIN.flatMap((d) => places.filter((r) => fit(d, r).ok).map((r) => ({ d, r, cost: drawnPrice(d) + DRAWINGS + setup(game, r), gain: addGain(game, d, r.id) })))
    .filter((x) => x.gain * 6 > x.cost)
    .sort(soonest(game))[0];
  if (!best) return null;
  const { d, r, cost, gain } = best;
  return {
    title: `Design a small plane for ${r.name}`,
    words: `One with about ${d.seats} seats would cost near ${M(cost)}${setup(game, r) ? ` with opening ${r.name}` : ''}, and make about ${M(gain)} a year. ${howFar(game, cost, d)}`,
    share: Math.min(1, Math.max(0, game.cash) / cost),
    go: ['place', r.id],
  };
}

// What starting at a place takes, for one you don't fly to: { p (a plane you have that can go), cost (or else roughly what a small
// new one comes to, with the drawings and opening the place) }. No cost means a small one can't do it: that's a place to save for.
export function startAt(game, r) {
  const p = game.planes.find((p) => reach(game, p.d, [r]).sure.length);
  if (p) return { p };
  const d = PLAIN.filter((d) => fit(d, r).ok).sort((a, b) => drawnPrice(a) - drawnPrice(b))[0];
  return { cost: d && drawnPrice(d) + DRAWINGS + setup(game, r) };
}

// { title, words, share (of the money you need, if it's something to save for), go: [screen, what] }, or null
export function nextStep(game) {
  if (!game.planes.length || game.planes.length > TINY || !game.log.length || short(game)) return null;
  const places = PLACES.filter((r) => canOpen(game, r));
  return move(game, places) || another(game, places) || draw(game, places);
}
