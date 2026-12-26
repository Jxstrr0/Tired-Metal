// Tired metal: where a plane cracks, how fast the crack grows, and what can be done about it.
// Owned by the metal fatigue work.
//
// A joint is a group of places on the plane that wears out because of one design choice. That is the point of the game:
// a crack should send you back to the bench knowing which slider did it.
import { FLIGHT } from './calendar.js';
import { buildOf, stats } from './design.js';
import { engineOf, SKINS } from './parts.js';
import { trips } from './places.js';
import { saltYear, storm } from './wear.js';

// `bill` is what it costs when it breaks, as a share of the plane's price.
// `places` are the spot ids on the 3D plane, without the L or R side letter.
export const JOINTS = {
  wing: {
    name: 'wing',
    cause: 'wings',
    places: ['root', 'spar'],
    why: 'The wings bend in every storm, and it all lands on this joint.',
    breaks: 'A wing cracked through in a storm',
    bill: 0.3,
  },
  engine: {
    name: 'engine mount',
    cause: 'engines',
    places: ['mount'],
    why: 'That much power shakes the frame every time it takes off.',
    breaks: 'An engine shook loose',
    bill: 0.24,
  },
  gear: {
    name: 'wheel leg',
    cause: 'tires',
    places: ['gear'],
    why: 'It lands fast, and the wheel legs take every hit.',
    breaks: 'A wheel leg folded on landing',
    bill: 0.18,
  },
  body: {
    name: 'body skin',
    cause: 'seats',
    places: ['door', 'window', 'belly'],
    why: 'There are a lot of seats in there for so little metal.',
    breaks: 'The cabin lost its air',
    bill: 0.22,
  },
  tank: {
    name: 'fuel joint',
    cause: 'fuel',
    places: ['tank'],
    why: 'All that fuel hangs off the wing and tugs at the joint.',
    breaks: 'A fuel tank tore away',
    bill: 0.2,
  },
  tail: {
    name: 'tail base',
    cause: 'speed',
    places: ['tail', 'stab'],
    why: 'It flies fast through rough air, and the tail takes the slap.',
    breaks: 'The tail cracked through',
    bill: 0.26,
  },
};
export const IDS = Object.keys(JOINTS);
const ONE_OF = ['door', 'belly', 'tail', 'stab']; // places with no left and right
// What to call a place in a sentence, from its spot id
const PLACES = {
  root: 'wing root',
  spar: 'mid wing',
  mount: 'engine mount',
  gear: 'wheel leg',
  door: 'door',
  window: 'window',
  belly: 'belly',
  cockpit: 'cockpit',
  tank: 'fuel tank',
  tail: 'tail base',
  stab: 'tailplane',
};
export const placeName = (id) => PLACES[id] || PLACES[id.slice(0, -1)];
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
// The numbers for one design in this airline
export const ageing = (game, d) => mixAgeing(SKINS[d.skin], buildOf(d), game.tech);
const onPaper = (d) => mixAgeing(SKINS[d.skin], buildOf(d)); // the same, for a design nobody owns yet

const FIRST = 4; // mm: how long a crack is when it starts
const STRONG = 1.3; // a rebuilt joint takes this much more, the same as the wing brace in design.js

// How hard each group works, as a share of what it can take. 0.5 lasts decades, 0.9 lasts about two years.
export function jointStrain(d, r, s = stats(d)) {
  const tough = d.frame ** 0.45, // a light frame hurts the wings most; the wing number has its own share in s.limit
    gust = storm(s, r),
    power = (d.hp * (d.count || 2) * engineOf(d).pull) / s.mass;
  return {
    wing: gust / s.limit,
    engine: (0.49 * (power / 0.24) ** 0.9) / tough,
    gear: (0.45 * (s.vl / 38) ** 0.6 * (r.soft ? 1.15 : 1) * (d.fat ? 1 : 1.15)) / tough,
    body: (0.6 * ((d.seats * 95) / s.empty / 0.36) ** 0.6) / tough,
    tank: (0.58 * (d.fuel / s.mass / 0.15) ** 0.4 * (gust / 2.1) ** 0.6) / tough,
    tail: (0.55 * (s.kmh / 470) ** 0.5 * (gust / 2.1) ** 0.6) / tough,
  };
}
// The wheels and the cabin tire with every flight. Storms and engines tire the rest with every year.
const laps = (id, r, s) => (id === 'gear' || id === 'body' ? trips(r, [s])[0] / 2.6 : 1);
const wearRate = (x, lap, t) => 0.5 * lap * (x / 0.9) ** 5 * t.tire;
// Sea air gets into the cabin's skin and the wheel legs, however gently you fly
const salt = (id, d, r) => (id === 'gear' || id === 'body' ? saltYear(d, r) : 0);
// Why this joint is tiring on this route, in one line
export const because = (d, r, id) =>
  r && salt(id, d, r) * 2 * jointLasts(d, r, id) > 1
    ? 'Sea air gets under the paint and eats the metal from inside.'
    : JOINTS[id].why;
// Years until this joint cracks on this route.
export const jointLasts = (d, r, id, t = onPaper(d), s = stats(d)) =>
  1 / (wearRate(jointStrain(d, r, s)[id], laps(id, r, s), t) + salt(id, d, r) * t.tire);
// Years until the first crack anywhere.
export const lasts = (d, r, s = stats(d)) => Math.min(...IDS.map((id) => jointLasts(d, r, id, undefined, s)));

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
  const x = jointStrain(p.d, r, s),
    m = metal(p);
  for (const id of IDS) if (m[id].strong && id !== 'wing') x[id] /= STRONG;
  return x;
}

// How much of a joint's life one year uses up. The edges of a riveted patch tire sooner.
const yearOf = (p, id, x, r, s, t, pace) => {
  const g = metal(p)[id];
  return (wearRate(x[id], laps(id, r, s), t) * pace + salt(id, p.d, r) * t.tire) * (g.patched && !g.glued ? 1.6 : 1);
};

// One plane's year. `luck` is how the worst storm compared with a normal one (about 0.8 to 1.12).
// `pace` is how hard the route is flown (1 is normal), and `part` how much of a year this is. Returns the groups that broke. The caller turns those into bills and scenes.
export function wearYear(p, r, luck = 1, t = PLAIN, pace = 1, part = 1) {
  const s = stats(p.d),
    x = strainOf(p, r, s),
    m = metal(p),
    broke = [];
  for (const id of IDS) {
    const g = m[id];
    // A crack never breaks on the flight it starts, so there is always a chance to find it first.
    if (!g.crack) {
      g.worn += yearOf(p, id, x, r, s, t, pace) * quirk(p, id) * part;
      if (g.worn >= 1) {
        g.worn = 1;
        g.crack = FIRST;
      }
      continue;
    }
    if (g.hold > 0) g.hold -= part;
    else g.crack *= Math.exp(growth(x[id], t) * pace * part);
    if (breaks(x[id] * luck, g.crack, t)) broke.push(id);
  }
  return broke;
}
// How worn the most tired joint is, 0 to 1. The paint and the wear bar show this. It doesn't say which joint.
export const wornMost = (p) => Math.max(...IDS.map((id) => metal(p)[id].worn));
export const hasKnownCrack = (p) => IDS.some((id) => metal(p)[id].crack > 0 && metal(p)[id].found);
// How many more years this crack has on this route: [if the weather is bad, if it is kind]. 0 means it could go on the next flight.
export function crackYears(p, r, id, t = PLAIN, pace = 1) {
  const s = stats(p.d),
    x = strainOf(p, r, s)[id],
    g = metal(p)[id];
  const until = (luck) => {
    let mm = g.crack,
      hold = g.hold,
      y = 0;
    for (; y < 30; y += FLIGHT) {
      if (hold > 0) hold -= FLIGHT;
      else mm *= Math.exp(growth(x, t) * pace * FLIGHT);
      if (breaks(x * luck, mm, t)) break;
    }
    return y;
  };
  return g.crack ? [until(1.12), until(0.8)] : [30, 30];
}

// Years before the most worn joint should crack on this route. An estimate: no two planes are quite the same.
export function yearsToCrack(p, r, t = PLAIN, pace = 1) {
  const s = stats(p.d),
    x = strainOf(p, r, s),
    m = metal(p);
  return Math.min(...IDS.map((id) => (1 - m[id].worn) / yearOf(p, id, x, r, s, t, pace)));
}
// What a year of flying this route takes out of the metal, in the money it would cost to put back
export function metalUsed(p, r, t = PLAIN, pace = 1) {
  const s = stats(p.d),
    x = strainOf(p, r, s);
  return IDS.reduce((a, id) => a + Math.min(3, yearOf(p, id, x, r, s, t, pace)) * rebuildCost(p, id, t), 0);
}

// ---- new metal ----
export const SIZE = { wing: 1, engine: 0.7, gear: 0.6, body: 0.8, tank: 0.6, tail: 0.8 }; // how big a job each one is, next to the wing
export const REBUILD = 0.14; // share of the plane's price for the biggest joint
export const rebuildCost = (p, id, t = PLAIN) => stats(p.d).price * REBUILD * SIZE[id] * t.fix;
export const FRESH = {
  crack: 0,
  worn: 0,
  hold: 0,
  found: false,
  drilled: false,
  patched: false,
  glued: false,
  told: 0,
};
export function rebuildJoint(p, id) {
  Object.assign(metal(p)[id], FRESH, { strong: true });
  if (id === 'wing') p.d = { ...p.d, brace: 1 };
  p.tired = wornMost(p);
}
// The joint that most needs work: the longest crack, or else the most worn
export function worstJoint(p) {
  const m = metal(p);
  return [...IDS].sort((a, b) => m[b].crack - m[a].crack || m[b].worn - m[a].worn)[0];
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
// What a buyer pays, as a share of the normal price. They can see patches and any crack you've found.
export const saleShare = (p) =>
  Object.values(metal(p)).reduce((k, g) => k * (g.crack && g.found ? 0.7 : g.patched ? 0.95 : 1), 1);

// ---- back to the bench ----
// How long a joint has to last before you'd call it fixed: a good dozen years, or twice what it does now.
export const cured = (d, r, id) => {
  const want = Math.max(12, jointLasts(d, r, id) * 2);
  return (x) => jointLasts(x, r, id) >= want;
};
