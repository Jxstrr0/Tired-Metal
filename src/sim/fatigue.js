// Tired metal: where a plane cracks, how fast the crack grows, and what can be done about it.
// Owned by the metal fatigue work.
//
// A joint is a group of places on the plane that wears out because of one design choice. That is the point of the game:
// a crack should send you back to the bench knowing which slider did it.
import { stats, LIMITS } from './design.js';
import { flights } from './economy.js';
import { engineOf } from './engines.js';
import { fit } from './fit.js';
import { place } from './places.js';
import { storm } from './wear.js';

// `bill` is what it costs when it breaks, as a share of the plane's price.
// `places` are the spot ids on the 3D plane, without the L or R side letter. `parts` are the sliders to blame, worst first.
export const JOINTS = {
  wing: {
    name: 'wing root',
    cause: 'wings',
    places: ['root', 'spar'],
    parts: ['frame', 'span'],
    why: 'The wings bend in every storm, and it all lands on this joint.',
    breaks: 'A wing cracked through in a storm',
    bill: 0.3,
  },
  engine: {
    name: 'engine mount',
    cause: 'engines',
    places: ['mount'],
    parts: ['hp', 'frame'],
    why: 'That much power shakes the frame every time it takes off.',
    breaks: 'An engine shook loose',
    bill: 0.24,
  },
  gear: {
    name: 'wheel leg',
    cause: 'tires',
    places: ['gear'],
    parts: ['span', 'fat', 'frame'],
    why: 'It lands fast, and the wheel legs take every hit.',
    breaks: 'A wheel leg folded on landing',
    bill: 0.18,
  },
  body: {
    name: 'body skin',
    cause: 'seats',
    places: ['door', 'window', 'belly'],
    parts: ['seats', 'frame'],
    why: 'There are a lot of seats in there for so little metal.',
    breaks: 'The cabin lost its air',
    bill: 0.22,
  },
  tank: {
    name: 'fuel joint',
    cause: 'fuel',
    places: ['tank'],
    parts: ['fuel', 'frame'],
    why: 'All that fuel hangs off the wing and tugs at the joint.',
    breaks: 'A fuel tank tore away',
    bill: 0.2,
  },
  tail: {
    name: 'tail base',
    cause: 'speed',
    places: ['tail', 'stab'],
    parts: ['hp', 'frame'],
    why: 'It flies fast through rough air, and the tail takes the slap.',
    breaks: 'The tail cracked through',
    bill: 0.26,
  },
};
const IDS = Object.keys(JOINTS);
const sameDesign = (a, b) => a.mk === b.mk;
const ONE_OF = ['door', 'belly', 'tail', 'stab']; // places with no left and right
const spotId = (place, side) => (place === 'door' ? 'doorL' : ONE_OF.includes(place) ? place : place + side);

// How a plane ages: its skin, how its frame is built, and the tools the airline owns, as one set of numbers.
// tire: how fast wear builds. grow: how fast a crack spreads. hide: 0 to 1, 0.8 or more can't be seen at all.
// spread: cracks that start at once. fix: repair cost. patch: false means only a full rebuild works.
// tear: share of the load a cracked joint still carries. look: extra close-up looks in an inspection.
// eyes: 0 plain eyes, 1 a probe that finds tiny cracks, 2 a scanner that sees inside carbon. glue: bonded patches.
export const PLAIN = {
  tire: 1,
  grow: 1,
  hide: 0,
  spread: 1,
  fix: 1,
  patch: true,
  tear: 1,
  look: 0,
  eyes: 0,
  glue: false,
};
export const mixAgeing = (skin = {}, build = {}, tech = []) => ({
  ...PLAIN,
  ...skin,
  tear: build.tear ?? 1,
  look: build.look ?? 0,
  grow: (skin.grow ?? 1) * (build.grow ?? 1),
  fix: (skin.fix ?? 1) * (build.fix ?? 1),
  eyes: tech.includes('scan') ? 2 : tech.includes('probe') ? 1 : 0,
  glue: tech.includes('patch'),
});
// The numbers for one design in this airline. The tech tree's skins and the bench's frame types plug in here.
export const ageing = (game, _d) => mixAgeing({}, {}, game.tech);

const FIRST = 4; // mm: how long a crack is when it starts
const STRONG = 1.3; // a rebuilt joint takes this much more, the same as the wing brace in design.js

// How hard each group works, as a share of what it can take. 0.5 lasts decades, 0.9 lasts about two years.
export function strain(d, r, s = stats(d)) {
  const tough = d.frame ** 0.45, // a light frame hurts the wings most; the wing number has its own share in s.limit
    gust = storm(s, r),
    power = (d.hp * 2 * engineOf(d).pull) / s.mass;
  return {
    wing: gust / s.limit,
    engine: (0.54 * (power / 0.24) ** 0.9) / tough,
    gear: (0.5 * (s.vl / 38) * (r.soft ? 1.15 : 1) * (d.fat ? 1 : 1.15)) / tough,
    body: (0.7 * ((d.seats * 95) / s.empty / 0.36) ** 1.2) / tough,
    tank: (0.55 * (d.fuel / s.mass / 0.15) ** 0.6 * (gust / 2.1) ** 0.6) / tough,
    tail: (0.6 * (s.kmh / 470) * (gust / 2.1) ** 0.6) / tough,
  };
}
// The wheels and the cabin tire with every flight. Storms and engines tire the rest with every year.
const laps = (id, r, s) => (id === 'gear' || id === 'body' ? flights(s, r) / 2.6 : 1);
const wearRate = (x, lap, t) => 0.5 * lap * (x / 0.9) ** 5 * t.tire;
// Years until this joint cracks on this route.
export const jointLasts = (d, r, id, t = PLAIN, s = stats(d)) => 1 / wearRate(strain(d, r, s)[id], laps(id, r, s), t);
// Years until the first crack anywhere.
export const lasts = (d, r, s = stats(d)) => Math.min(...IDS.map((id) => jointLasts(d, r, id, PLAIN, s)));

// No two planes are built quite the same, so sisters crack in the same place but not in the same year.
function chance(...keys) {
  let h = 2166136261;
  for (const c of keys.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
const quirk = (p, id) => 0.7 + 0.6 * chance(p.id ?? 0, id);

// The metal of one plane. Made on first use, so old saved games still load.
export function metal(p) {
  p.metal ??= {};
  for (const id of IDS)
    if (!p.metal[id]) {
      const places = JOINTS[id].places,
        place = places[Math.floor(chance(p.mk ?? 0, id) * places.length)]; // same place on every plane of a design
      p.metal[id] = {
        worn: id === 'wing' ? Math.min(1, p.tired || 0) : 0,
        crack: id === 'wing' && p.cracked ? 20 : 0,
        spot: spotId(place, chance(p.id ?? 0, id, 'side') < 0.5 ? 'L' : 'R'),
        found: id === 'wing' && !!p.cracked,
        hold: 0,
        patched: false,
        drilled: false,
        strong: false,
        told: 0,
      };
    }
  return p.metal;
}
// How much of its strength is left with a crack this long. Many small cracks in a row act like one long one.
export const strengthLeft = (mm, t = PLAIN) => 1 / (1 + (mm * Math.sqrt(t.spread)) / 180);
const breaks = (load, mm, t) => load * t.tear > strengthLeft(mm, t);
const growth = (x, t) => Math.min(1.5, 0.15 + 0.8 * x * x) * t.grow; // e-folds a year, more when it works harder
// The strain on this one plane, with any rebuilt joints. The wing's rebuild is already in stats(), as d.brace.
function strainOf(p, r, s) {
  const x = strain(p.d, r, s),
    m = metal(p);
  for (const id of IDS) if (m[id].strong && id !== 'wing') x[id] /= STRONG;
  return x;
}

// One plane's year. `luck` is how the year's worst storm compared with a normal one (about 0.8 to 1.12).
// `pace` is how hard the route is flown (1 is normal). Returns the groups that broke. The caller turns those into bills and scenes.
export function wearYear(p, r, luck = 1, t = PLAIN, pace = 1) {
  const s = stats(p.d),
    x = strainOf(p, r, s),
    m = metal(p),
    broke = [];
  for (const id of IDS) {
    const g = m[id];
    // A crack never breaks in the year it starts, so there is always a chance to find it first.
    if (!g.crack) {
      g.worn += wearRate(x[id], laps(id, r, s), t) * quirk(p, id) * pace * (g.patched && !g.glued ? 1.6 : 1);
      if (g.worn >= 1) {
        g.worn = 1;
        g.crack = FIRST;
      }
      continue;
    }
    if (g.hold > 0) g.hold--;
    else g.crack *= Math.exp(growth(x[id], t) * pace);
    if (breaks(x[id] * luck, g.crack, t)) broke.push(id);
  }
  return broke;
}
// How worn the most tired joint is, 0 to 1. The paint and the wear bar show this. It doesn't say which joint.
export const wornMost = (p) => Math.max(...IDS.map((id) => metal(p)[id].worn));
export const hasKnownCrack = (p) => IDS.some((id) => metal(p)[id].crack > 0 && metal(p)[id].found);
// How many more years this crack has on this route: [if the weather is bad, if it is kind]. 0 means it could go this year.
export function yearsLeft(p, r, id, t = PLAIN) {
  const s = stats(p.d),
    x = strainOf(p, r, s)[id],
    g = metal(p)[id];
  const until = (luck) => {
    let mm = g.crack,
      hold = g.hold,
      y = 0;
    for (; y < 30; y++) {
      if (hold > 0) hold--;
      else mm *= Math.exp(growth(x, t));
      if (breaks(x * luck, mm, t)) break;
    }
    return y;
  };
  return g.crack ? [until(1.12), until(0.8)] : [30, 30];
}

// ---- finding them ----
// What an inspector gets at one spot: 'see' it, only 'hear' it with a knock, or nothing yet.
export function crackShows(g, t = PLAIN) {
  if (!g.crack) return null;
  const inside = t.hide >= 0.8; // the damage is under the surface
  if (t.eyes === 2 || (t.eyes === 1 && !inside) || (!inside && g.crack >= 7 / (1 - t.hide))) return 'see';
  return g.crack >= 7 ? 'hear' : null;
}
export const COMPLAINTS = {
  wing: 'The pilot says it creaks when it banks.',
  engine: 'The pilot feels a shake at full power.',
  gear: 'The last few landings had a clunk in them.',
  body: 'Passengers hear a whistle in the cabin.',
  tank: 'There is a smell of fuel after rough trips.',
  tail: 'The pilot says the tail feels loose in rough air.',
};
// A crack nobody has found starts to be felt once it's a finger long. Sensors feel it sooner.
export function complaints(p) {
  const m = metal(p);
  return IDS.filter((id) => m[id].crack >= (p.d.sensors ? 8 : 25) && !m[id].found).sort(
    (a, b) => m[b].crack - m[a].crack,
  );
}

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
    const now = p.route != null && yearsLeft(p, place(p.route), id, ageing(game, p.d))[0] < 1 ? 2 : 1;
    return now > g.told ? now : 0;
  };
  for (const p of game.planes)
    for (const id of IDS) {
      if (!news(p, id)) continue;
      const planes = game.planes.filter((q) => sameDesign(p, q) && news(q, id));
      planes.forEach((q) => (metal(q)[id].told = news(q, id)));
      return { id, planes };
    }
  return null;
}

// How worried to be about a plane, going only by what the player knows, never by the hidden truth. 2 is urgent.
export function worry(game, p) {
  const m = metal(p),
    bad = IDS.filter((id) => m[id].found && m[id].crack && !(m[id].hold > 0)).sort(
      (a, b) => m[b].crack - m[a].crack,
    )[0];
  if (bad) return { level: 2, id: bad, words: `Cracked at the ${JOINTS[bad].name}, still flying` };
  const [felt] = complaints(p);
  if (felt) return { level: 2, words: COMPLAINTS[felt] };
  const held = IDS.find((id) => m[id].found && m[id].crack);
  if (held) return { level: 1, id: held, words: `Drilled crack at the ${JOINTS[held].name}, holding for now` };
  const since = game.year - (p.looked ?? p.built);
  return since >= 5
    ? {
        level: 1,
        words: p.looked == null ? `Flown ${since} years, never looked over` : `Not looked over for ${since} years`,
      }
    : { level: 0, words: '' };
}
// What a buyer pays, as a share of the normal price. They can see patches and any crack you've found.
export const saleShare = (p) =>
  Object.values(metal(p)).reduce((k, g) => k * (g.crack && g.found ? 0.7 : g.patched ? 0.95 : 1), 1);

// ---- repairs ----
// share: cost as a share of the plane's price. out: share of the year in the shop.
const FIXES = {
  drill: { name: 'Drill the ends', share: 0.012, out: 0.01 }, // a round hole stops a sharp crack, for a while
  patch: { name: 'Rivet on a patch', share: 0.05, out: 0.08 }, // full strength, but the edges of the patch tire sooner
  rebuild: { name: 'Rebuild the joint', share: 0.14, out: 0.25 }, // stronger than new
};
const SIZE = { wing: 1, engine: 0.7, gear: 0.6, body: 0.8, tank: 0.6, tail: 0.8 }; // how big a job each one is, next to the wing
export const HOLD_YEARS = 2; // years a drilled crack stays put
// Drilling works once per crack, and there's no riveting a patch on top of a patch. A bonded patch sticks to carbon too.
export function canFix(g, how, t = PLAIN) {
  if (how === 'drill') return t.patch && g.crack > 0 && !g.drilled;
  if (how === 'patch') return (t.patch || t.glue) && !g.patched;
  return true;
}
// The choices for one or more planes of the same design. Doing sisters together shares the tools and the drawings.
export function repairs(ps, id, t = PLAIN) {
  const price = stats(ps[0].d).price,
    bulk = ps.length > 1 ? 0.8 : 1;
  return Object.entries(FIXES)
    .filter(([how]) => ps.some((p) => canFix(metal(p)[id], how, t)))
    .map(([how, f]) => {
      const n = ps.filter((p) => canFix(metal(p)[id], how, t)).length;
      return { how, name: f.name, n, cost: Math.max(0.03, price * f.share * SIZE[id] * t.fix) * n * bulk, out: f.out };
    });
}
const FRESH = { crack: 0, worn: 0, hold: 0, found: false, drilled: false, patched: false, glued: false, told: 0 };
export function rebuildJoint(p, id) {
  Object.assign(metal(p)[id], FRESH, { strong: true });
  if (id === 'wing') p.d = { ...p.d, brace: 1 };
}
export function mend(game, ps, id, how, t = PLAIN) {
  const job = repairs(ps, id, t).find((j) => j.how === how);
  if (!job) return null;
  for (const p of ps) {
    const g = metal(p)[id];
    if (!canFix(g, how, t)) continue;
    if (how === 'drill') {
      g.drilled = true;
      g.hold = HOLD_YEARS;
      g.told = 0;
    } else if (how === 'rebuild') rebuildJoint(p, id);
    else Object.assign(g, FRESH, { patched: true, glued: t.glue });
    p.out = Math.min(0.9, (p.out || 0) + job.out);
  }
  game.cash -= job.cost;
  return job;
}

// ---- back to the bench ----
// What would have saved it: the smallest move of each guilty slider that makes this spot last, and still flies the route.
export function lesson(d, r, id, t = PLAIN) {
  const now = jointLasts(d, r, id, t),
    want = Math.max(12, now * 2),
    out = [];
  for (const part of JOINTS[id].parts) {
    if (part === 'fat') {
      if (!d.fat) {
        const e = { ...d, fat: true };
        if (fit(e, r).ok && jointLasts(e, r, id, t) > now * 1.5)
          out.push({ part, to: true, years: jointLasts(e, r, id, t) });
      }
      continue;
    }
    const [lo, hi, step] = LIMITS[part];
    let best = null;
    for (let k = 1; k * step <= hi - lo; k++)
      for (const sign of [1, -1]) {
        const to = +(d[part] + sign * k * step).toFixed(2);
        if (to < lo || to > hi || best?.years >= want) continue;
        const e = { ...d, [part]: to };
        if (!fit(e, r).ok) continue;
        const years = jointLasts(e, r, id, t);
        if (years > now * 1.5 && (!best || years > best.years)) best = { part, to, years };
      }
    if (best) out.push(best);
  }
  return { now, fixes: out.sort((a, b) => b.years - a.years) };
}
