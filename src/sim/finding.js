// Who knows about which crack: what the mechanics turn up, what they check next, and what to tell the player.
// Owned by the metal fatigue work.
import { ageing, complaints, COMPLAINTS, crackShows, crackYears, IDS, JOINTS, metal } from './fatigue.js';
import { wearPace } from './manage.js';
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

// With nobody looking closely, the mechanics still turn up a crack once it's as long as a thumb. Carbon hides even that.
export function mechanicsLook(game) {
  checkWeakSpots(game);
  for (const p of game.planes)
    for (const id of IDS) {
      const g = metal(p)[id];
      if (g.crack >= 15 && !g.found && crackShows(g, ageing(game, p.d)) === 'see') markFound(game, p, id);
    }
}
// The next cracked joint you have something to decide about: when it's found, and again when it could go this year.
// Returns { id, planes } with the planes of one design together, or null. It won't ask the same thing twice.
export function nextCrack(game) {
  const news = (p, id) => {
    const g = metal(p)[id];
    if (!g.crack || !g.found || g.hold > 0) return 0;
    const now = yearsFor(game, p, id)[0] < 1 ? 2 : 1;
    return now > g.told ? now : 0;
  };
  for (const p of game.planes)
    for (const id of IDS) {
      if (!news(p, id)) continue;
      const planes = game.planes.filter((q) => p.mk === q.mk && news(q, id));
      planes.forEach((q) => (metal(q)[id].told = news(q, id)));
      return { id, planes };
    }
  return null;
}

// How many more years a found crack has where this plane flies now: [if the weather is bad, if it is kind]
export const yearsFor = (game, p, id) =>
  p.route == null ? [30, 30] : crackYears(p, place(p.route), id, ageing(game, p.d), wearPace(game, p));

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
      words: `Cracked at the ${JOINTS[bad].name}. ${soon ? 'It could give out this year.' : 'It will only grow.'}`,
    };
  }
  const [felt] = complaints(p);
  if (felt) return { level: 2, words: COMPLAINTS[felt] };
  return { level: 0, words: known.length ? `Drilled crack at the ${JOINTS[known[0]].name}, holding for now` : '' };
}
