// Who knows about which crack: what the mechanics turn up, what they check next, and what to tell the player.
// Owned by the metal fatigue work.
import { when } from './calendar.js';
import { ageing, complaintOf, crackShows, crackYears, deaf, IDS, jointOf, metal } from './fatigue.js';
import { stats } from './design.js';
import { wearPace } from './manage.js';
import { HOLD_YEARS } from './repairs.js';
import { place } from './places.js';

// Mark a crack as found. Your mechanics then know where to look on every plane of that design, so you hunt for each weak spot once.
export function markFound(game, p, id, year = game.year) {
  game.weak ??= {};
  (game.weak[p.mk] ??= {})[id] ??= year;
  metal(p)[id].found = true;
  return checkWeakSpots(game)
    .filter((c) => c.p !== p && c.p.mk === p.mk && c.id === id)
    .map((c) => c.p);
}
// Every year the mechanics check the weak spots you already know about. Returns what they turned up.
export function checkWeakSpots(game) {
  const out = [];
  for (const p of game.planes)
    for (const id of Object.keys(game.weak?.[p.mk] || {})) {
      const g = metal(p)[id];
      if (g.crack && !g.found) {
        g.found = true;
        out.push({ p, id });
      }
    }
  return out;
}

// Paying the mechanics to go over one plane is the shortcut. Looking yourself is free and finds more, so keep this dear:
// it costs about as much as a patch (Kelbo picked "I inspect them myself").
export const lookCost = (p) => Math.max(0.15, stats(p.d).price * 0.05);
// The joints where they'd find a crack: only the ones that show. They don't knock.
export const mechanicsSee = (game, p) =>
  IDS.filter((id) => !metal(p)[id].found && crackShows(metal(p)[id], ageing(game, p.d)) === 'see');

// The next cracked joint you have something to decide about: when it's found, and again when it could go within a year.
// Returns { id, planes } with the planes of one design together, or null. It won't ask the same thing twice.
export function nextCrack(game) {
  checkWeakSpots(game);
  for (const p of game.planes)
    for (const id of IDS) {
      if (!news(game, p, id)) continue;
      const planes = game.planes.filter((q) => p.mk === q.mk && news(game, q, id));
      asked(game, planes, id);
      return { id, planes };
    }
  return null;
}
function news(game, p, id) {
  const g = metal(p)[id];
  if (!g.crack || !g.found || g.hold > 0) return 0;
  const now = yearsFor(game, p, id)[0] < 1 ? 2 : 1;
  return now > g.told ? now : 0;
}
// What a crew or the mechanics would bring up before the next flight, as nextCrack() and nextComplaint() would, but only looking: nobody
// counts as asked. [{ p, id, years (the soonest it could break), found (false for a complaint) }]
export function wouldHear(game) {
  checkWeakSpots(game);
  const now = when(game);
  return game.planes.flatMap((p) => {
    const cracks = IDS.filter((id) => news(game, p, id)).map((id) => ({ p, id, years: yearsFor(game, p, id)[0], found: true })),
      [felt] = p.route != null && now - (p.heard || 0) >= 1 ? complaints(game, p) : [];
    return felt ? [...cracks, { p, id: felt, years: yearsFor(game, p, felt)[0], found: false }] : cracks;
  });
}
// You've seen this crack on these planes, so don't bring it up again until it gets worse.
export const asked = (game, planes, id) =>
  planes.forEach((p) => (metal(p)[id].told = Math.max(metal(p)[id].told, news(game, p, id))));

// What the crew feels: a hidden crack that's a finger long, or one that could go within two years. So there's always a
// warning before anything breaks. Worst first.
export function complaints(game, p) {
  const m = metal(p),
    long = p.d.sensors ? 8 : deaf(p.d) ? 45 : 25,
    soon = deaf(p.d) && !p.d.sensors ? 1 : 2; // a pilot alone notices later
  return IDS.filter((id) => m[id].crack && !m[id].found && (m[id].crack >= long || yearsFor(game, p, id)[0] < soon)).sort(
    (a, b) => yearsFor(game, p, a)[0] - yearsFor(game, p, b)[0],
  );
}
// The next plane whose crew has something to say, or null. Each plane is brought up once a year at most, and only the most
// urgent few before each flight: a big airline would never get off the ground. The rest wait on the "need a look" line.
const HEARD = 3;
export function nextComplaint(game) {
  const now = when(game);
  if (game.planes.filter((p) => p.heard === now).length >= HEARD) return null;
  const urgent = (p) => {
    const [id] = complaints(game, p);
    return yearsFor(game, p, id)[0] - metal(p)[id].crack / 1000; // the longer crack first when they're as close
  };
  const [p] = game.planes.filter((p) => p.route != null && now - (p.heard || 0) >= 1 && complaints(game, p).length).sort((a, b) => urgent(a) - urgent(b));
  if (p) p.heard = now;
  return p || null;
}

// How many more years a found crack has where this plane flies now: [if the weather is bad, if it is kind]
export const yearsFor = (game, p, id) =>
  p.route == null ? [30, 30] : crackYears(p, place(p.route), id, ageing(game, p.d), wearPace(game, p));

// Years a crack would last in bad weather with its ends drilled today
export function drilledYears(game, p, id) {
  const m = metal(p),
    copy = { ...p, metal: { ...m, [id]: { ...m[id], hold: HOLD_YEARS } } };
  return yearsFor(game, copy, id)[0];
}

// How worried to be about a plane, going only by what the player knows, never by the hidden truth. 2 is urgent.
export function worry(game, p) {
  const m = metal(p),
    known = IDS.filter((id) => m[id].found && m[id].crack).sort((a, b) => m[b].crack - m[a].crack),
    bad = known.find((id) => !(m[id].hold > 0));
  if (bad) {
    const soon = yearsFor(game, p, bad)[0] < 1;
    return {
      level: soon ? 2 : 1,
      id: bad,
      words: `Cracked at the ${jointOf(p.d, bad).name}. ${soon ? 'It could give out any time now.' : 'It will only grow.'}`,
    };
  }
  // drilling stops a crack growing, not breaking: a long one can still give out in a bad storm
  const risky = known.find((id) => yearsFor(game, p, id)[0] < 1);
  if (risky) return { level: 1, id: risky, words: `Drilled crack at the ${jointOf(p.d, risky).name}. A bad storm could still finish it.` };
  const [felt] = complaints(game, p);
  if (felt) return { level: 2, words: complaintOf(p.d, felt) };
  if (p.tired >= 1 && !known.length) return { level: 1, words: 'Worn right through somewhere. Time to look it over.' };
  return { level: 0, words: known.length ? `Drilled crack at the ${jointOf(p.d, known[0]).name}, holding for now` : '' };
}
