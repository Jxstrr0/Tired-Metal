// The one thing that would help a tiny airline most, for the airline screen. With only a plane or two there's little on that
// screen to act on, and it's easy to sit for years without seeing that a second plane is within reach.
// It never spends anything: it says what, where, what it costs and what it would earn, from what the player knows.
import { creditFor, short } from './bank.js';
import { expected, moveGain } from './books.js';
import { fit } from './fit.js';
import { canOpen, forecast, yearsLeft } from './manage.js';
import { designName, planeName } from './names.js';
import { isOpen, PLACES } from './places.js';
import { drawnPrice, reach } from './project.js';
import { shelf } from './shelf.js';
import { addGain, sketch, tenYears } from './sketch.js';

const TINY = 3; // planes. With more than this the goals take over
const M = (v) => `$${v.toFixed(1)}M`;
const yearsToSave = (game, cost, d) => Math.max(0, cost - game.cash - creditFor(game, d)) / Math.max(0.1, expected(game));
const setup = (game, r) => (isOpen(game, r) ? 0 : r.setup);
const value = (game, x) => tenYears(x.cost, x.gain, yearsToSave(game, x.cost, x.d));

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

// One more plane, where it would do the most for you in ten years: another of a design you have, or a new one from a sketch
function buy(game, places) {
  const again = shelf(game).flatMap((s) => reach(game, s.d, places).sure.map((r) => ({ s, d: s.d, r, cost: drawnPrice(s.d) + setup(game, r), gain: addGain(game, s.d, r.id) }))),
    fresh = places.map((r) => ({ r, ...sketch(game, r) })).filter((x) => x.d);
  const good = [...again, ...fresh].filter((x) => value(game, x) > 0).sort((a, b) => value(game, b) - value(game, a)),
    best = good.find((x) => yearsToSave(game, x.cost, x.d) <= 2) || good[0]; // something you can have soon beats saving for years
  if (!best) return null;
  const { s, d, r, cost, gain } = best,
    opening = setup(game, r) ? `, and opening ${r.name},` : '';
  return {
    title: s ? `Buy ${NTH[game.planes.length]} plane` : `Design a plane for ${r.name}`,
    words: `${s ? `Another ${designName(s)}` : `One with about ${d.seats} seats`}${opening} costs ${s ? '' : 'near '}${M(cost)}. It would make about ${M(gain)} a year${s ? ` at ${r.name}` : ''}, so ${payback(cost, gain)}. ${howFar(game, cost, d)}`,
    share: Math.min(1, Math.max(0, game.cash) / cost),
    go: s && isOpen(game, r) ? ['model', s.mk] : ['place', r.id],
  };
}
const NTH = ['a first', 'a second', 'a third', 'a fourth'];
function payback(cost, gain) {
  const years = Math.max(1, Math.round(cost / gain));
  return `it pays for itself in about ${years === 1 ? 'a year' : `${years} years`}`;
}
// The same for a sketch, good or bad
export const worthIt = (cost, gain) => (gain > 0.05 && cost / gain < 25 ? `About ${M(gain)} a year, so ${payback(cost, gain)}.` : "It wouldn't pay its way yet.");
function howFar(game, cost, d) {
  const gap = cost - game.cash,
    lend = creditFor(game, d),
    years = yearsToSave(game, cost, d);
  if (gap <= 0) return 'You have the money.';
  if (gap <= lend) return `You have ${M(game.cash)}, and the bank would lend the rest.`;
  const wait = years <= 0.5 ? 'half a year' : years <= 1 ? 'a year' : `${Math.ceil(years)} years`;
  return `Save ${M(gap - lend)} more${years < 10 ? `, about ${wait},` : ''} and the bank would lend the rest.`;
}

// What starting at a place takes, for one you don't fly to: { p (a plane you have that can go) }, or else a sketch of a new one,
// { d, cost (with the drawings and opening the place), gain (a year) }. Empty when nothing you could build now would get there.
export function startAt(game, r) {
  const p = game.planes.find((p) => reach(game, p.d, [r]).sure.length);
  return p ? { p } : sketch(game, r) || {};
}

// Up to three places you don't fly to that are worth a look. For a small airline, the ones that would pay it best. For a bigger one,
// the biggest money first, and the ones a plane of yours could fly to today count for more.
export function prospects(game, lines = forecast(game)) {
  const small = game.planes.length && game.planes.length <= TINY;
  const ten = (r) => {
    const { p, d = p?.d, cost = d && drawnPrice(d) + setup(game, r), gain = d && addGain(game, d, r.id) } = startAt(game, r);
    return d ? tenYears(cost, gain) : -Infinity;
  };
  const crowd = (t) => t.want * t.r.fare * (game.planes.some((p) => fit(p.d, t.r).ok) ? 3 : 1);
  return lines
    .filter((t) => !t.planes.length && canOpen(game, t.r))
    .map((t) => ({ t, score: small ? ten(t.r) : crowd(t) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.t);
}

// { title, words, share (of the money you need, if it's something to save for), go: [screen, what] }, or null
export function nextStep(game) {
  if (!game.planes.length || game.planes.length > TINY || !game.log.length || short(game)) return null;
  const places = PLACES.filter((r) => canOpen(game, r));
  return move(game, places) || buy(game, places);
}
