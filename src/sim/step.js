// The one thing that would help a tiny airline most, for the airline screen. With only a plane or two there's little on that
// screen to act on, and it's easy to sit for years without seeing that a second plane is within reach.
// It never spends anything: it says what, where, what it costs and what it would earn, from what the player knows.
import { aimOf } from './aim.js';
import { creditFor, creditForParts, short, spare, without } from './bank.js';
import { expected, jobsAt, moveGain, planeBooks, sellGain } from './books.js';
import { engineFrom } from './current.js';
import { market } from './eras.js';
import { fit } from './fit.js';
import { canOpen, forecast, saleValue, yearsLeft } from './manage.js';
import { designName, planeName } from './names.js';
import { isOpen, PLACES } from './places.js';
import { ENGINES } from './parts.js';
import { drawnPrice, reach } from './project.js';
import { shelf } from './shelf.js';
import { addGain, bestOf, priced, rough, sketch, footing, tenYears, waitFor, yearsToSave } from './sketch.js';
import { choices, tech, techState, TECH } from './tech.js';
import { rateUpgrade, upgrade } from './upgrade.js';
import { readyAt, stillCosts, workOn } from './works.js';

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
    p,
    gain,
    title: `Try ${planeName(p)} at ${r.name}`,
    words: `It would make about ${M(gain)} a year more there.${cost ? ` It costs ${M(cost)} to open.` : ''}`,
    go: ['place', r.id],
  };
}

// Inventions that could let you draw a better plane: a newer engine, a bigger hall, or swept wings for a jet. The ones you're working on count
const coming = (game, t) => ['ready', 'working'].includes(techState(game, t));
function inventions(game) {
  const newest = ({ kind, store }) => Math.max(0, ...choices(game, 'engine').filter((id) => ENGINES[id].kind === kind && ENGINES[id].store === store).map((id) => ENGINES[id].gen));
  const useful = TECH.filter((t) => coming(game, t)).filter((t) => {
    const e = ENGINES[engineFrom(t)];
    return t.seats || (e && e.gen > newest(e));
  });
  const swept = coming(game, tech('swept')) ? ['swept'] : [],
    jet = (t) => ENGINES[engineFrom(t)]?.kind === 'fan';
  return [...useful.map((t) => [t.id]), ...(swept.length ? [swept, ...useful.filter(jet).map((t) => [t.id, 'swept'])] : [])];
}

// One more plane, where it would do the most for you in ten years: another of a design you have, or a new one from a sketch,
// with an invention or two first if that pays
function buy(game, places) {
  const now = footing(game),
    sets = [[], ...inventions(game)];
  const again = shelf(game).flatMap((s) => reach(game, s.d, places).sure.map((r) => another(game, s, r, now.earns)));
  // the best few with each set of inventions, so a slow phone doesn't work out a whole year for every size at every place
  const fresh = sets.map((more) => bestOf(game, places.flatMap((r) => rough(game, r, now, more)).sort((a, b) => b.value - a.value).slice(0, 4), now));
  const good = [...again, ...fresh, ...newEngines(game, now.earns), ...renew(game, now.earns, places)].filter((x) => x?.value > 0).sort((a, b) => b.value - a.value),
    top = good.find((x) => x.wait <= 2) || good[0]; // something you can have soon beats saving for years
  return stay(game, top, now);
}
function another(game, s, r, earns) {
  const cost = drawnPrice(s.d) + setup(game, r),
    gain = addGain(game, s.d, r.id, earns),
    wait = yearsToSave(game, cost, s.d, earns);
  return { s, d: s.d, r, more: [], cost, gain, wait, value: tenYears(cost, gain, wait) };
}

const tell = (game, x) => ({ ...(x.old ? sayRenew(game, x) : x.p ? sayEngine(game, x) : say(game, x)), aim: aimOf(game, x), wait: x.wait, value: x.value });

// ---- what you're saving for ----
// The plan it had before (game.aim), with today's prices. Null when it's done, can't be done any more, or a plane was bought since.
export function planned(game, now = footing(game)) {
  const a = game.aim;
  if (!a || a.next !== game.nextId) return null;
  const more = a.more.filter((id) => !game.tech.includes(id)),
    r = PLACES.find((r) => r.id === a.r);
  if (more.length && !coming(game, tech(more[0]))) return null;
  if (a.p != null) {
    const p = game.planes.find((p) => p.id === a.p && p.route != null && !p.out),
      u = p && upgrade(game, p, 'engine', a.to, now.earns),
      t = tech(more[0]);
    return u ? { ...rateUpgrade(game, u, t, now.earns), t } : null;
  }
  if (a.mk != null) {
    const s = shelf(game).find((s) => s.mk === a.mk);
    return s ? another(game, s, r, now.earns) : null;
  }
  if (a.old == null) return priced(game, { r, d: a.d, more }, now);
  const old = game.planes.find((p) => p.id === a.old && p.route != null && !p.out),
    rest = old && without(game, [old]);
  return old ? inPlaceOf(game, old, rest, priced(rest, { r, d: a.d, more }), now.earns) : null;
}
// Keep to that plan while you save. Something you can have now may take its place if it's better, but another thing to save for has to be far
// better, or the plan has slipped out of reach. Once you can buy it, it doesn't send you back to saving.
function stay(game, top, now) {
  const was = top && planned(game, now);
  if (!top) return null;
  const beats = (times, more) => top.value > was.value * times + more,
    ready = top.wait <= 0;
  const drop = !(was?.value > 0) || (was.wait <= 0 ? ready && beats(1.3, 1) : ready ? beats(1, 0) : was.wait > Math.max(3, top.wait + 1) || beats(1.5, 2));
  return tell(game, drop ? top : was);
}

// ---- a plane that only loses money ----
// { p, gain (a year, for the whole airline), value }, for the one it's best to be rid of, or null. Never the last one, and not because of one
// bad year for everybody, unless there's no money to sit it out.
const WORTH_IT = 0.15; // $M a year
function burden(game, earns) {
  if (game.planes.length < 2 || (market(game).slump < 0.95 && game.cash + 2 * earns > 0)) return null;
  return (
    planeBooks(game)
      .filter((b) => b.r && !b.p.out && b.profit < LITTLE)
      .sort((a, b) => a.profit - b.profit)
      .slice(0, 4)
      .map(({ p }) => ({ p, gain: sellGain(game, p) }))
      .filter((x) => x.gain > WORTH_IT)
      .map((x) => ({ ...x, value: tenYears(-saleValue(game, x.p), x.gain) }))
      .sort((a, b) => b.value - a.value)[0] ?? null
  );
}
const saySell = (game, { p, gain }) => ({
  title: `Sell ${planeName(p)}`,
  words: `${howItDoes(game, p)}. Selling it brings in ${M(saleValue(game, p))} now, and leaves you ${M(gain)} a year better off.`,
  go: ['plane', p.id],
});
// Its age, and what it makes where it flies
function howItDoes(game, p) {
  const { r, profit } = planeBooks(game).find((b) => b.p === p),
    years = game.year - p.built,
    on = r && jobsAt(game, r.id, forecast(game)) > 0 ? ' in tickets' : '';
  return `It's ${years < 1 ? 'new' : years === 1 ? 'a year old' : `${years} years old`} and ${Math.abs(profit) < 0.05 ? 'only breaks even' : `${profit < 0 ? 'loses' : 'makes'} ${M(Math.abs(profit))} a year`}${on}`;
}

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
    return [inPlaceOf(game, p, rest, best, earns, now.earns)];
  });
}
// `x` is a new plane for the airline without the old one (`rest`): what the swap costs, and what it brings in
function inPlaceOf(game, old, rest, x, earns, without = expected(rest)) {
  const cost = x.cost - saleValue(game, old),
    gain = without + x.gain - earns,
    wait = waitFor(game, cost, x.d, x.more, earns, creditFor(rest, x.d));
  return { ...x, old, rest, cost, gain, wait, value: tenYears(cost, gain, wait) };
}
function sayRenew(game, { old, rest, r, d, more, cost, gain }) {
  return {
    title: `Replace ${planeName(old)}`,
    words: `${howItDoes(game, old)}. ${more.length ? `${getFirst(game, more)} A` : 'A'} new plane with about ${d.seats} seats for ${r.name} would bring you ${M(gain)} a year more. ${more.length ? (underway(game, more) ? 'What\'s left' : 'All of it') : 'It'} costs near ${M(cost)} with the old one traded in, so ${payback(cost, gain)}. ${howFar(game, cost, creditFor(rest, d), priceOf(game, more))}`,
    share: Math.min(1, Math.max(0, game.cash) / cost),
    go: more.length ? ['item', more[0]] : ['draw', { r: r.id, d, old: old.id }],
  };
}

// A newer engine for a plane you have, from what you own or what's in the shop
function newEngines(game, earns) {
  const own = choices(game, 'engine').map((id) => [id]),
    shop = TECH.filter((t) => coming(game, t) && engineFrom(t)).map((t) => [engineFrom(t), t]);
  return [...own, ...shop].flatMap(([id, t]) =>
    game.planes
      .filter((p) => p.route != null && !p.out)
      .map((p) => upgrade(game, p, 'engine', id, earns))
      .filter(Boolean)
      .map((u) => ({ ...rateUpgrade(game, u, t, earns), t })),
  );
}
function sayEngine(game, { p, to, name, t, cost, first, gain, saves }) {
  const now = gain > 0.05 ? `It would make about ${M(gain)} a year more` : '',
    later = saves > 0.05 ? `${now ? ', and without it' : 'Without it,'} old engines cost you ${M(saves)} more a year by ${game.year + 5}` : '';
  return {
    title: t ? `${underway(game, [t.id]) ? 'Save to fit' : 'Get'} the ${inSentence(t.name)}` : `Put the ${name} in ${planeName(p)}`,
    words: `${t ? `${underway(game, [t.id]) ? `${getFirst(game, [t.id])} Putting it in ${planeName(p)} brings what's left to near` : `Then put it in ${planeName(p)}. Both cost near`} ${M(cost)}. ` : `You own it already. Fitting it costs ${M(cost)}. `}${now}${later}. ${howFar(game, cost, creditForParts(game, cost - first), first)}`,
    share: Math.min(1, Math.max(0, game.cash) / cost),
    go: t ? ['item', t.id] : ['engine', { id: p.id, to }],
  };
}
// The inventions that have to come first, and when they're ready once you've started on them
const underway = (game, more) => more.every((id) => workOn(game, id));
export const season = (at) => `${at % 1 ? 'fall' : 'spring'} ${Math.floor(at)}`;
function getFirst(game, more) {
  const names = more.map((id) => inSentence(tech(id).name)).join(' and the ');
  if (!underway(game, more)) return `Get the ${names} first.`;
  return `The ${names} should be ready in ${season(Math.max(...more.map((id) => readyAt(game, tech(id)))))}.`;
}
export const inSentence = (name) => name.replace(/^The /, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()); // "swept wing", but "F-50 big fan"
function say(game, { s, d, r, more, cost, gain }) {
  const opening = setup(game, r) ? `, and opening ${r.name},` : '',
    first = more.map((id) => inSentence(tech(id).name)).join(' and the '),
    earns = `It would make about ${M(gain)} a year`,
    share = Math.min(1, Math.max(0, game.cash) / cost);
  if (first)
    return {
      title: `${underway(game, more) ? 'Plan for' : 'Get'} the ${first}`,
      words: `${underway(game, more) ? `${getFirst(game, more)} ` : ''}Then design a ${ENGINES[d.engine].kind === 'fan' ? 'jet' : 'plane'} with about ${d.seats} seats for ${r.name}. ${underway(game, more) ? "What's left" : 'All of it'} costs near ${M(cost)}. ${earns}, so ${payback(cost, gain)}. ${howFar(game, cost, creditFor(game, d), priceOf(game, more))}`,
      share,
      go: ['item', more[0]],
    };
  return {
    title: s ? `Buy ${NTH[game.planes.length]} plane` : `Design a plane for ${r.name}`,
    words: `${s ? `Another ${designName(s)}` : `One with about ${d.seats} seats`}${opening} costs ${s ? '' : 'near '}${M(cost)}. ${earns}${s ? ` at ${r.name}` : ''}, so ${payback(cost, gain)}. ${howFar(game, cost, creditFor(game, d))}`,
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
const priceOf = (game, more) => more.reduce((a, id) => a + stillCosts(game, tech(id)), 0);
// How far off it is. `lend` is what the bank would really put in, and `first` is what inventions cost, which it won't lend for.
function howFar(game, cost, lend, first = 0) {
  const gap = cost - game.cash,
    more = Math.max(gap + spare(cost) - lend, first - game.cash), // enough to fly on, too
    earns = expected(game),
    years = earns > 0.1 ? more / earns : Infinity;
  if (gap <= 0) return 'You have the money.';
  if (more <= 0) return `You have ${M(game.cash)}, and the bank would lend the rest.`;
  const wait = years <= 0.5 ? 'half a year' : years <= 1 ? 'a year' : `${Math.ceil(years)} years`,
    save = `Save ${M(more)} more${years < 10 ? `, about ${wait}` : ''}`;
  if (gap - more > 0.05) return `${save}${years < 10 ? ',' : ''} and the bank would lend the rest.`;
  return `${save}. That leaves a little to fly on.${lend < 0.05 && game.loan > 0.05 ? " The bank won't lend more until you've paid some back." : ''}`;
}

// What starting at a place takes, for one you don't fly to: { p (a plane you have that can go) }, or else a sketch of a new one,
// { d, cost (with the drawings and opening the place), gain (a year) }. Empty when nothing you could build now would get there.
export function startAt(game, r, now) {
  const p = game.planes.find((p) => reach(game, p.d, [r]).sure.length),
    { aim } = game;
  if (p) return { p };
  // the plane you're saving for, if it's for here, so this page and the next step talk about the same one
  const was = aim?.r === r.id && aim.d && aim.old == null && aim.more.every((id) => game.tech.includes(id)) ? planned(game, now) : null;
  return was || sketch(game, r, now) || {};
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

// { title, words, share (of the money you need, if it's something to save for), go: [screen, what], aim }, or null. Whoever shows it keeps
// `aim` in game.aim (keepAim), so the next look sticks to the same plan. Asking changes nothing.
// A bigger airline only hears about a plane that has had its day. The goals say the rest.
export function nextStep(game) {
  if (!game.planes.length || !game.log.length || short(game)) return null;
  const places = PLACES.filter((r) => canOpen(game, r)),
    small = game.planes.length <= TINY,
    earns = expected(game),
    drop = burden(game, earns),
    better = small && move(game, places);
  if (better && !(drop?.p === better.p && drop.gain > better.gain)) return better;
  const top = small ? buy(game, places) : swap(game, places, earns);
  // selling costs nothing, so it comes before anything you'd have to save for
  return drop && !(top?.wait <= 0 && top.value > drop.value) ? saySell(game, drop) : top;
}
export const keepAim = (game, step) => step?.aim && (game.aim = step.aim);
function swap(game, places, earns) {
  const [top] = renew(game, earns, places, 2).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  return stay(game, top, { earns });
}
