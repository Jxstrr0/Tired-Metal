// Contracts: someone wants a job done for a few years, and says what the plane must be able to do.
// Each one is a design brief. You can sign before you own a plane that fits; it starts next year.
import { roll } from './airline.js';
import { credit } from './bank.js';
import { completeDesign, stats } from './design.js';
import { limits } from './tech.js';
import { demand } from './eras.js';
import { lasts } from './fatigue.js';
import { fit } from './fit.js';
import { forecast } from './manage.js';
import { openPlaces, place, trips } from './places.js';
import { storm } from './wear.js';

const nice = (v, step) => Math.round(v / step) * step;
// how a design scores on the thing being asked for
export const SCORE = {
  kmh: (d, s) => s.kmh,
  seats: (d) => d.seats,
  limit: (d, s, r) => s.limit / storm(s, r),
  lasts: (d, s, r) => lasts(d, r, s), // years before the metal cracks there
  price: (d, s) => s.price,
};
// tag: who has to live there (places.js lists them). sure: missed flights count against you too.
export const KINDS = {
  mine: {
    who: 'The mine',
    tag: 'mine',
    key: 'daily',
    step: 5,
    pay: 0.17,
    years: 5,
    sure: true,
    say: (v) => `${v} seats every day`,
    why: 'The shifts change whether you fly or not.',
  },
  mail: {
    who: 'The post office',
    tag: 'mail',
    key: 'trips',
    step: 1,
    pay: 0.12,
    years: 6,
    sure: true,
    say: (v) => `${v} round trips a day`,
    why: 'The mail goes out every morning and every night.',
  },
  clinic: {
    who: 'The clinic',
    tag: 'clinic',
    key: 'limit',
    step: 0.05,
    pay: 0.2,
    years: 5,
    sure: true,
    say: (v) => `Wings good for ${v.toFixed(2)} times the worst storm`,
    why: "Doctors can't wait for the weather.",
  },
  lodge: {
    who: 'The lodge',
    tag: 'lodge',
    key: 'kmh',
    step: 10,
    pay: 0.13,
    years: 4,
    say: (v) => `A plane that does ${v} km/h`,
    why: 'The guests only have a weekend.',
  },
  team: {
    who: 'The hockey team',
    tag: 'town',
    key: 'seats',
    step: 1,
    pay: 0.1,
    years: 3,
    say: (v) => `${v} seats in one plane`,
    why: 'The team travels together, sticks and all.',
  },
  office: {
    who: 'The bank',
    tag: 'office',
    key: 'kmh',
    step: 10,
    pay: 0.14,
    years: 3,
    say: (v) => `A plane that does ${v} km/h`,
    why: 'They want to be home for supper.',
  },
};
const MISS = 0.12; // the share of a year's flights a "can't miss" customer forgives

// Look at designs you could really build for this place, so nobody asks for the impossible.
// Goes through the save's own dice, so a saved game always gets the same offers.
export function possible(game, r, n = 260) {
  const lim = limits(game),
    out = [],
    cap = Math.max(4, game.cash + credit(game) + 1);
  const last = game.planes.at(-1)?.d;
  for (let i = 0; i < n; i++) {
    const d = completeDesign({ ...last, brace: 0, fat: !!r.soft || roll(game) < 0.3 });
    for (const k of ['seats', 'span', 'hp', 'fuel', 'frame']) d[k] = lim[k][0] + roll(game) * (lim[k][1] - lim[k][0]);
    d.seats = Math.round(d.seats);
    const s = stats(d);
    if (s.price > cap || !fit(d, r, s).ok || storm(s, r) > s.limit) continue;
    out.push({ d, s });
  }
  return out;
}
export function makeOffer(game) {
  const taken = new Set([...(game.deals || []), ...(game.offers || [])].map((o) => o.place + o.kind));
  const spots = [];
  for (const r of openPlaces(game))
    for (const k in KINDS) {
      if (r.people && !r.people.includes(KINDS[k].tag)) continue;
      if (!taken.has(r.id + k)) spots.push([r, k]);
    }
  if (!spots.length) return null;
  const [r, kind] = spots[Math.floor(roll(game) * spots.length)],
    K = KINDS[kind],
    hard = roll(game); // hard: 0 easy, 1 a stretch
  const worth = (r.want * 2 * 330 * r.fare) / 1e6;
  let need;
  if (K.key === 'daily') need = nice(demand(r, game.year, { ...game, name: 1 }) * (0.4 + 0.4 * hard), K.step);
  else if (K.key === 'trips') need = Math.max(2, Math.round(trips(r, [{ kmh: 440 }])[0] * (0.9 + 1.3 * hard)));
  else {
    const all = possible(game, r)
      .map((x) => SCORE[K.key](x.d, x.s, r))
      .sort((a, b) => a - b);
    if (all.length < 8) return null;
    need = nice(all[Math.floor(all.length * (0.5 + 0.4 * hard))], K.step);
  }
  const pay = nice(worth * K.pay * (0.8 + 0.5 * hard), 0.05);
  return {
    id: `${game.year}-${kind}-${r.id}`,
    kind,
    place: r.id,
    key: K.key,
    need,
    pay,
    fine: nice(pay * 1.2, 0.05),
    years: K.years,
    made: game.year,
  };
}
// Once a year: old offers lapse and maybe a new one or two arrive. A good name brings more.
export function newOffers(game) {
  game.offers = (game.offers || []).filter((o) => o.made >= game.year);
  if (game.offersFor === game.year) return game.offers;
  game.offersFor = game.year;
  if (!game.planes.length) return game.offers;
  for (let i = 0; i < 2; i++)
    if (roll(game) < (i ? 0.25 : 0.5) * (game.name ?? 1)) {
      const o = makeOffer(game);
      if (o) game.offers.push(o);
    }
  return game.offers;
}
export const MAX_DEALS = 3;
export function sign(game, o) {
  game.offers = game.offers.filter((x) => x !== o);
  game.deals = [...(game.deals || []), { ...o, from: game.year + 1, until: game.year + o.years, strikes: 0 }];
}
// Can this design do the job? Seats and trips a day are asked of all your planes there together,
// so any plane that can get there helps.
const SHARED = ['daily', 'trips'];
export function suits(o, d, s = stats(d)) {
  const r = place(o.place),
    f = fit(d, r, s);
  if (!f.ok) return { ok: false, off: null };
  if (SHARED.includes(o.key)) return { ok: true, off: 0 };
  const v = SCORE[o.key](d, s, r);
  return { ok: v >= o.need - 1e-6, v, off: o.need - v };
}
// How a signed contract, or an offer you're thinking about, stands with the fleet as it is
export function standing(game, o, fc = forecast(game)) {
  const t = fc.find((x) => x.r.id === o.place),
    there = t.planes.map(([p]) => p),
    K = KINDS[o.kind];
  const missed = t.carried ? t.missed / t.carried : 0,
    shared = SHARED.includes(o.key);
  const got = o.key === 'daily' ? t.room : t.planes.reduce((a, [p, y]) => a + y.room / p.d.seats, 0);
  const good = there.filter((p) => suits(o, p.d).ok),
    have = game.planes.filter((p) => suits(o, p.d).ok);
  const able = shared ? got >= o.need - 0.05 : good.length > 0,
    ok = able && (!K.sure || missed <= MISS);
  const why = ok
    ? ''
    : !there.length
      ? 'Nobody flies there'
      : able
        ? 'Too many missed flights. A standby would cover them'
        : o.key === 'daily'
          ? `${Math.ceil(o.need - got)} seats a day short`
          : shared
            ? `Only ${got.toFixed(1)} of ${o.need} trips a day`
            : 'No plane there can do it';
  return { ok, able, why, have, got };
}
// After a flight: who pays and who's angry. Each flight brings its share of the pay, or of the fine. What counts against you is
// how the year ends, so there's time to put a bad spring right. One bad year is forgiven; a second ends it.
export function settleDeals(game, fc, part = 1, yearEnds = true) {
  const out = [];
  for (const o of game.deals || []) {
    if (game.year < o.from) continue;
    const st = standing(game, o, fc);
    if (st.ok) out.push({ o, ok: true, money: o.pay * part });
    else {
      if (yearEnds) o.strikes++;
      const lost = o.strikes >= 2;
      if (lost) game.name *= 0.94;
      out.push({ o, ok: false, money: -o.fine * part, why: st.why, lost });
    }
  }
  if (yearEnds) game.deals = (game.deals || []).filter((o) => o.strikes < 2 && o.until > game.year);
  return out;
}
// What the design screen should aim for
export const brief = (o) => ({ place: o.place, asks: [{ key: o.key, min: o.need, words: KINDS[o.kind].say(o.need) }] });
// A brief as extra checks for likely() in project.js. Seats and trips a day depend on the whole fleet, so they're left out.
export const askChecks = (b) => (d, s) =>
  b.asks
    .filter((a) => !SHARED.includes(a.key))
    .map((a, i) => {
      const value = SCORE[a.key](d, s, place(b.place)),
        less = a.max != null; // most asks are for at least this much, a price is for at most
      return {
        ...{ id: 'ask' + (i || ''), key: a.key, worry: true, value, less, limit: less ? a.max : a.min },
        ok: less ? value <= a.max + 1e-6 : value >= a.min - 1e-6,
      };
    });
