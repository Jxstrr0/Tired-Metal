// The one thing that would help a tiny airline most, for the airline screen. With only a plane or two there's little on that
// screen to act on, and it's easy to sit for years without seeing that a second plane is within reach.
// It never spends anything: it says what, where, what it costs and what it would earn, from what the player knows.
import { creditFor, creditForParts, short, spare, without } from './bank.js';
import { expected, moveGain, planeBooks } from './books.js';
import { engineFrom } from './current.js';
import { fit } from './fit.js';
import { canOpen, forecast, saleValue, yearsLeft } from './manage.js';
import { designName, planeName } from './names.js';
import { isOpen, PLACES } from './places.js';
import { ENGINES } from './parts.js';
import { drawnPrice, reach } from './project.js';
import { shelf } from './shelf.js';
import { addGain, bestOf, rough, sketch, footing, tenYears, yearsToSave } from './sketch.js';
import { choices, tech, techCost, techState, TECH } from './tech.js';
import { rateUpgrade, upgrade } from './upgrade.js';

const TINY = 5; // planes. With more than this the goals take over
const M = (v) => `$${v.toFixed(1)}M`;
const setup = (game, r) => (isOpen(game, r) ? 0 : r.setup);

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

// Inventions that could let you draw a better plane: a newer engine, a bigger hall, or swept wings for a jet
function inventions(game) {
  const newest = ({ kind, store }) => Math.max(0, ...choices(game, 'engine').filter((id) => ENGINES[id].kind === kind && ENGINES[id].store === store).map((id) => ENGINES[id].gen));
  const useful = TECH.filter((t) => techState(game, t) === 'ready').filter((t) => {
    const e = ENGINES[engineFrom(t)];
    return t.seats || (e && e.gen > newest(e));
  });
  const swept = techState(game, tech('swept')) === 'ready' ? ['swept'] : [],
    jet = (t) => ENGINES[engineFrom(t)]?.kind === 'fan';
  return [...useful.map((t) => [t.id]), ...(swept.length ? [swept, ...useful.filter(jet).map((t) => [t.id, 'swept'])] : [])];
}

// One more plane, where it would do the most for you in ten years: another of a design you have, or a new one from a sketch,
// with an invention or two first if that pays
function buy(game, places) {
  const now = footing(game),
    sets = [[], ...inventions(game)];
  const again = shelf(game).flatMap((s) =>
    reach(game, s.d, places).sure.map((r) => {
      const cost = drawnPrice(s.d) + setup(game, r),
        gain = addGain(game, s.d, r.id, now.earns),
        wait = yearsToSave(game, cost, s.d, now.earns);
      return { s, d: s.d, r, more: [], cost, gain, wait, value: tenYears(cost, gain, wait) };
    }),
  );
  // the best few with each set of inventions, so a slow phone doesn't work out a whole year for every size at every place
  const fresh = sets.map((more) => bestOf(game, places.flatMap((r) => rough(game, r, now, more)).sort((a, b) => b.value - a.value).slice(0, 4), now));
  const good = [...again, ...fresh, ...newEngines(game, now.earns), ...renew(game, now.earns, places)].filter((x) => x?.value > 0).sort((a, b) => b.value - a.value),
    top = good.find((x) => x.wait <= 2) || good[0]; // something you can have soon beats saving for years
  return top ? tell(game, top) : null;
}

const tell = (game, x) => (x.old ? sayRenew(game, x) : x.p ? sayEngine(game, x) : say(game, x));

// A new plane in an old one's place. Old planes earn a little less every year, so it's easy to miss when one has had its day.
const OLD = 10, // years
  LITTLE = 0.3; // $M a year: a younger plane that makes less than this has had its day too
function renew(game, earns, places, most = 3) {
  const old = planeBooks(game)
    .filter((b) => b.r && !b.p.out && (game.year - b.p.built >= OLD || b.profit < LITTLE))
    .sort((a, b) => a.profit - b.profit)
    .slice(0, most);
  return old.flatMap(({ p }, i) => {
    const rest = without(game, [p]),
      now = footing(rest),
      sets = i ? [[]] : [[], ...inventions(game)]; // with an invention first, for the one that needs it most
    const [best] = sets
      .map((more) => bestOf(rest, places.flatMap((r) => rough(rest, r, now, more)).sort((a, b) => b.value - a.value).slice(0, 4), now))
      .filter(Boolean)
      .sort((a, b) => b.value - a.value);
    if (!best) return [];
    const cost = best.cost - saleValue(game, p),
      gain = now.earns + best.gain - earns,
      wait = yearsToSave(game, cost, best.d, earns, creditFor(rest, best.d));
    return [{ ...best, old: p, rest, cost, gain, wait, value: tenYears(cost, gain, wait) }];
  });
}
function sayRenew(game, { old, rest, r, d, more, cost, gain }) {
  const b = planeBooks(game).find((b) => b.p === old),
    makes = b.profit < -0.05 ? `loses ${M(-b.profit)}` : `makes ${M(b.profit)}`;
  return {
    title: `Replace ${planeName(old)}`,
    words: `It's ${game.year - old.built} years old and ${makes} a year. ${more.length ? `Get the ${more.map((id) => inSentence(tech(id).name)).join(' and the ')} first, and a` : 'A'} new plane with about ${d.seats} seats for ${r.name} would bring you ${M(gain)} a year more. ${more.length ? 'All of it' : 'It'} costs near ${M(cost)} with the old one traded in, so ${payback(cost, gain)}. ${howFar(game, cost, d, creditFor(rest, d))}`,
    share: Math.min(1, Math.max(0, game.cash) / cost),
    go: more.length ? ['item', more[0]] : ['draw', { r: r.id, d, old: old.id }],
  };
}

// A newer engine for a plane you have, from what you own or what's in the shop
function newEngines(game, earns) {
  const own = choices(game, 'engine').map((id) => [id]),
    shop = TECH.filter((t) => techState(game, t) === 'ready' && engineFrom(t)).map((t) => [engineFrom(t), t]);
  return [...own, ...shop].flatMap(([id, t]) =>
    game.planes
      .filter((p) => p.route != null && !p.out)
      .map((p) => upgrade(game, p, 'engine', id, earns))
      .filter(Boolean)
      .map((u) => ({ ...rateUpgrade(game, u, t ? techCost(t, game.year, game) : 0, earns), t })),
  );
}
function sayEngine(game, { p, to, name, t, cost, first, gain, saves }) {
  const now = gain > 0.05 ? `It would make about ${M(gain)} a year more` : '',
    later = saves > 0.05 ? `${now ? ', and without it' : 'Without it,'} old engines cost you ${M(saves)} more a year by ${game.year + 5}` : '';
  return {
    title: t ? `Get the ${inSentence(t.name)}` : `Put the ${name} in ${planeName(p)}`,
    words: `${t ? `Then put it in ${planeName(p)}. Both cost near ${M(cost)}. ` : `You own it already. Fitting it costs ${M(cost)}. `}${now}${later}. ${howFar(game, cost, null, creditForParts(game, cost - first))}`,
    share: Math.min(1, Math.max(0, game.cash) / cost),
    go: t ? ['item', t.id] : ['engine', { id: p.id, to }],
  };
}
const inSentence = (name) => name.replace(/^The /, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()); // "swept wing", but "F-50 big fan"
function say(game, { s, d, r, more, cost, gain }) {
  const opening = setup(game, r) ? `, and opening ${r.name},` : '',
    first = more.map((id) => inSentence(tech(id).name)).join(' and the '),
    earns = `It would make about ${M(gain)} a year`,
    share = Math.min(1, Math.max(0, game.cash) / cost);
  if (first)
    return {
      title: `Get the ${first}`,
      words: `Then design a ${ENGINES[d.engine].kind === 'fan' ? 'jet' : 'plane'} with about ${d.seats} seats for ${r.name}. All of it costs near ${M(cost)}. ${earns}, so ${payback(cost, gain)}. ${howFar(game, cost, d)}`,
      share,
      go: ['item', more[0]],
    };
  return {
    title: s ? `Buy ${NTH[game.planes.length]} plane` : `Design a plane for ${r.name}`,
    words: `${s ? `Another ${designName(s)}` : `One with about ${d.seats} seats`}${opening} costs ${s ? '' : 'near '}${M(cost)}. ${earns}${s ? ` at ${r.name}` : ''}, so ${payback(cost, gain)}. ${howFar(game, cost, d)}`,
    share,
    go: s && isOpen(game, r) ? ['model', s.mk] : ['place', r.id],
  };
}
const NTH = ['a first', 'a second', 'a third', 'a fourth', 'a fifth', 'a sixth'];
function payback(cost, gain) {
  const years = Math.max(1, Math.round(cost / gain));
  return `it pays for itself in about ${years === 1 ? 'a year' : `${years} years`}`;
}
// The same for a sketch, good or bad
export const worthIt = (cost, gain) => (gain > 0.05 && cost / gain < 25 ? `About ${M(gain)} a year, so ${payback(cost, gain)}.` : "It wouldn't pay its way yet.");
function howFar(game, cost, d, lend = creditFor(game, d)) {
  const gap = cost - game.cash,
    more = gap + spare(cost) - lend, // enough to fly on, too
    years = yearsToSave(game, cost, d, undefined, lend);
  if (gap <= 0) return 'You have the money.';
  if (more <= 0) return `You have ${M(game.cash)}, and the bank would lend the rest.`;
  const wait = years <= 0.5 ? 'half a year' : years <= 1 ? 'a year' : `${Math.ceil(years)} years`;
  return `Save ${M(more)} more${years < 10 ? `, about ${wait},` : ''} and the bank would lend the rest.`;
}

// What starting at a place takes, for one you don't fly to: { p (a plane you have that can go) }, or else a sketch of a new one,
// { d, cost (with the drawings and opening the place), gain (a year) }. Empty when nothing you could build now would get there.
export function startAt(game, r, now) {
  const p = game.planes.find((p) => reach(game, p.d, [r]).sure.length);
  return p ? { p } : sketch(game, r, now) || {};
}

// Up to three places you don't fly to that are worth a look. For a small airline, the ones that would pay it best. For a bigger one,
// the biggest money first, and the ones a plane of yours could fly to today count for more.
export function prospects(game, lines = forecast(game)) {
  const small = game.planes.length && game.planes.length <= TINY,
    now = small && footing(game);
  const ten = (r) => {
    const { p, d = p?.d, cost = d && drawnPrice(d) + setup(game, r), gain = d && addGain(game, d, r.id) } = startAt(game, r, now);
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
// A bigger airline only hears about a plane that has had its day. The goals say the rest.
export function nextStep(game) {
  if (!game.planes.length || !game.log.length || short(game)) return null;
  const places = PLACES.filter((r) => canOpen(game, r));
  if (game.planes.length > TINY) {
    const earns = expected(game),
      [top] = renew(game, earns, places, 2).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
    return top ? tell(game, top) : null;
  }
  return move(game, places) || buy(game, places);
}
