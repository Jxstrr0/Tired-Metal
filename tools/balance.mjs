// Plays whole airlines from the first year to the last, by the real rules, to see which ways of running one work.
// A guide, not proof that it's fair.
//   node tools/balance.mjs               every play style, side by side
//   node tools/balance.mjs both          one style       node tools/balance.mjs both 11   one airline, year by year
//   node tools/balance.mjs planes 1994   the best plane for each place that year, and what each tech item is worth
//   node tools/balance.mjs quick         a short run that checks nothing breaks
import { spawn } from 'node:child_process';
import * as sim from '../src/sim/index.js';

export const STYLES = {
  one: { frame: [1.2, 1.8], first: 9.7, fleet: 40, refit: true, thrift: 0.06 }, // few planes, built to last, refitted
  many: { frame: [0.6, 0.9], first: 3.3, fleet: 40, sell: 16, share: 0.4, thrift: 0.1 }, // cheap ones, sold at 16
  both: { frame: [0.6, 1.8], first: 9.7, fleet: 40, refit: true, thrift: 0.1 }, // whatever pays
  wise: { frame: [0.6, 1.8], first: 9.7, fleet: 40, refit: true, thrift: 0.1, pays: 2 }, // only planes that pay for themselves twice over
  late: { frame: [0.6, 1.8], first: 9.7, fleet: 40, refit: true, thrift: 0.1, wait: 7 }, // buys tech seven years late
  debt: { frame: [0.6, 1.8], first: 9.7, fleet: 40, refit: true, thrift: 0.1, loan: 0.8 }, // whatever pays, on borrowed money
  notech: { frame: [0.6, 1.8], first: 9.7, fleet: 40, refit: true, thrift: 0.1, wait: 999 }, // never buys any
  stop: { frame: [0.6, 1.8], first: 9.7, fleet: 40, refit: true, thrift: 0.1, pays: 2, stop: 2010 }, // buys and designs nothing after 2010, only mends
  casual: { frame: [0.8, 1.4], first: 7, fleet: 8, refit: true, thrift: 0.1, wait: 3, tries: 24, every: 3 }, // rough designs, a new plane now and then
};
const SLOTS = ['engine', 'wing', 'skin', 'tip', 'deck', 'flaps', 'radar', 'sensors'];

const SERVICE = process.env.SERVICE === 'on'; // new metal for every plane that's wearing out, before it cracks
const noRivals = process.env.RIVALS === 'off'; // to see what rivals do to the money
let dice = 1;
const rand = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
export const reseed = (seed) => (dice = seed);
const pick = (list) => list[Math.floor(rand() * list.length)];
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
const sum = (list) => list.reduce((a, x) => a + x, 0);
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const open = (r, year) => (r.opens || 0) <= year;
const reach = (game, r) => sim.isOpen(game, r) || (open(r, game.year) && game.cash > 4 * r.setup);

// The best plane this airline could draw for one place: guess for a while, then nudge the best guess.
// With a `job` (a contract), only planes that can do it count.
// `only` is the one engine it may use.
export function bestPlane(game, r, left, style, budget = Infinity, tries = style.tries || 220, job = null, only = null) {
  const m = sim.market(game);
  let best = null;
  for (let i = 0; i < tries; i++) {
    const guess = !best || i < tries * 0.4;
    const d = guess ? { ...sim.FIRST_DESIGN, fat: !!r.soft } : { ...best.d };
    if (guess || rand() < 0.3) for (const k of guess ? SLOTS : [pick(SLOTS)]) d[k] = pick(k === 'engine' ? sim.choices(game, k).filter((id) => !sim.outgrown(game, id, d.engine)) : sim.choices(game, k));
    if (only) d.engine = only;
    const lim = sim.limits(game, d),
      room = Math.min(lim.seats[1], Math.max(14, left * (style.share || 1)));
    if (guess) {
      const jet = sim.engineOf(d).kind === 'fan';
      d.seats = 10 + rand() * (room - 10);
      d.span = (14 + rand() * 14) * Math.max(1, d.seats / 50) ** 0.5;
      d.hp = d.seats * (jet ? 50 + rand() * 70 : 20 + rand() * 50);
      // batteries weigh many times what the same trip takes in kerosene, and hydrogen a third
      d.fuel = 300 + sim.rangeNeed(r) * d.seats * (0.01 + rand() * 0.04) * ({ cell: 8, cold: 0.35 }[sim.engineOf(d).store] || 1);
      d.frame = style.frame[0] + rand() * (style.frame[1] - style.frame[0]);
    } else for (const k of ['seats', 'span', 'hp', 'fuel', 'frame']) if (rand() < 0.5) d[k] *= 0.9 + rand() * 0.2;
    for (const k in lim) d[k] = clamp(d[k], lim[k]);
    d.seats = Math.round(Math.min(room, d.seats));
    d.frame = clamp(d.frame, style.frame);
    if (sim.blocked(game, d)) continue;
    const s = sim.stats(d);
    if (s.price > budget || !sim.fit(d, r, s).ok || sim.storm(s, r, 1.12) > s.limit) continue;
    if (job && !sim.suits(job, d, s).ok) continue;
    const years = [1, 6, 11].map(
      (k) => sim.planeYear({ d, built: game.year }, r, game.year + k, left, undefined, m).profit,
    );
    const wear = Math.min(1, 1 / sim.lasts(d, r, s)),
      earns = sum(years) / 3 - sim.metalUsed({ d, id: 0, mk: 0 }, r, sim.ageing(game, d)),
      score = earns - style.thrift * s.price;
    if (!best || score > best.score) best = { d, s, earns, wear, score };
  }
  return best;
}

// Each place's share of what the routes made, and how many planes were flying there
const LOOK = [1990, 2000, 2010, 2022, 2035, 2048];
function shares(routes) {
  const all = sum(routes.map((t) => Math.max(0, t.profit)));
  return routes
    .filter((t) => t.planes.length)
    .map((t) => ({ id: t.r.id, planes: t.planes.length, share: all ? Math.max(0, t.profit) / all : 0 }));
}

// Plays one airline. Stops before flying `until` if you want it part way through: it's in the answer as `game`.
export function play(style, seed, log, until = sim.END_YEAR + 1) {
  dice = seed;
  const game = { ...sim.newGame(), seed, era: seed },
    out = {
      game,
      fees: 0,
      comebacks: 0,
      left: 0,
      cracks: 0,
      broke: 0,
      refits: 0,
      built: 0,
      tech: 0,
      called: 0,
      jobs: 0,
      worth: {},
      places: {},
      fleet: {},
      cash: {},
      spent: {}, // what went on top of flying, by year
    };
  while (game.year < until) {
    const { year } = game,
      spare = () => game.cash - (game.planes.length ? 1.5 + 0.25 * game.planes.length : 0.3),
      done = year > (style.stop || Infinity),
      bought = [];
    for (const t of sim.tree()) {
      const cost = sim.techCost(t, year, game);
      if (done || (style.wait && year < t.year + style.wait) || spare() < cost * 3 || !sim.startWork(game, t.id)) continue;
      out.tech += cost;
      bought.push(t.id);
    }
    fixCracks(game, out);
    if (!noRivals) out.fees += trade(game);
    else Object.assign(game, { rivals: [], orders: [] });
    assign(game);
    if (SERVICE) sim.newMetalForAll(game, sim.wearingOut(game).map((x) => x.p));
    if (style.loan) lend(game, style, spare);
    if (style.refit && !done) out.refits += refitFleet(game, spare);
    retire(game, style);
    if (JOBS && !done) out.jobs += bigJobs(game, style, spare);
    if (!done && !((year - sim.START_YEAR) % (style.every || 1))) out.built += expand(game, style, spare);

    out.broke += sim.fly(game).ev.length;
    fixCracks(game, out); // halfway: mend what cracked. It saves up and buys once a year, because buying twice means smaller planes
    assign(game);
    const report = sim.fly(game);
    out.broke += report.ev.length;
    out.spent[year] = game.spent[year] || {};
    if (LOOK.includes(year)) out.places[year] = shares(report.routes);
    if (report.called) out.called++;
    if (year % 10 === 9 || year === sim.END_YEAR) {
      out.worth[year] = sim.worth(game);
      out.fleet[year] = game.planes.length;
      out.cash[year] = game.cash;
    }
    for (const n of report.rivals) {
      if (n.type === 'cracked') out.comebacks++;
      if (n.type === 'left') out.left++;
    }
    if (log)
      console.log(
        `${year} net ${report.net.toFixed(1).padStart(6)}  cash ${game.cash.toFixed(1).padStart(6)}  ${game.planes.map((p) => `${p.d.seats} ${p.d.engine} ${p.route || 'parked'}`).join(', ')} ${bought.map((id) => '+' + id).join(' ')} ${sim
          .market(game, year)
          .news.map((n) => n.title)
          .join('. ')}`,
      );
    if (game.cash < -5 || sim.noWayBack(game)) {
      out.bust = year;
      break;
    }
  }
  return out;
}

// Send every plane where it does best, but keep one that can do each big job where the job is.
function assign(game) {
  sim.assign(game, true);
  for (const o of game.deals.filter((o) => sim.KINDS[o.kind].big)) {
    const able = game.planes.filter((p) => sim.suits(o, p.d).ok);
    if (able.length && !able.some((p) => p.route === o.place)) able[0].route = o.place;
  }
}
// Design and build a plane for a big job, when the pay and the tickets cover it, then sign. JOBS=off turns them all down.
const JOBS = process.env.JOBS !== 'off';
function bigJobs(game, style, spare) {
  const o = game.offers.find((o) => sim.KINDS[o.kind].big),
    r = o && sim.place(o.place);
  if (!o || game.deals.length >= sim.MAX_DEALS || sim.roomLeft(game) < 1) return 0;
  const b = bestPlane(game, r, demandAt(game, r), style, spare(), 600, o);
  if (!b || (b.earns + o.pay) * o.years < b.s.price * 0.5) return 0;
  const d = engineer(game, b.d, r, o);
  if (!d) return 0;
  sim.buy(game, d, 1, ++game.mk);
  if (game.planes.at(-1).d.fam !== d.fam) return 0; // the engineering used up the money
  game.planes.at(-1).route = r.id;
  sim.sign(game, o);
  return 1;
}

// Look a plane over by hand when its crew complains, which is free, and fix what's there: a patch if it takes one, or else a rebuild.
// FIX=rebuild or drill does only that, and FIX=none ignores every crack.
const FIX = process.env.FIX || 'patch';
function fixCracks(game, out) {
  // every plane on the "need a look" list, not only the few that get a card
  for (const p of game.planes.filter((p) => p.route != null && sim.complaints(game, p).length)) {
    const t = sim.ageing(game, p.d),
      cracked = (id) => sim.crackShows(sim.metal(p)[id], t);
    sim.IDS.filter(cracked).forEach((id) => sim.markFound(game, p, id));
  }
  for (let c; (c = sim.nextCrack(game));) {
    out.cracks += c.planes.length;
    const t = sim.ageing(game, c.planes[0].d),
      patchable = (p) => sim.canFix(sim.metal(p)[c.id], 'patch', t);
    if (FIX !== 'patch') sim.mend(game, c.planes, c.id, FIX, t);
    else
      for (const how of ['patch', 'rebuild']) {
        const planes = c.planes.filter((p) => patchable(p) === (how === 'patch') && sim.metal(p)[c.id].crack);
        if (planes.length) sim.mend(game, planes, c.id, how, t);
      }
  }
}

// Borrow a share of what the bank would lend while there's something to grow into, and pay it back late in the game.
function lend(game, style, spare) {
  const want = game.year < sim.END_YEAR - 12 ? sim.loanLimit(game) * style.loan : 0;
  if (want > game.loan) sim.borrow(game, want - game.loan);
  else sim.repay(game, Math.min(game.loan - want, Math.max(0, spare())));
}

// Sell a plane it already flies to any rival that wants one, for as long as it dares to promise. And make good on it.
function trade(game) {
  let won = 0;
  for (let x; (x = sim.troubled(game));) {
    const how = game.cash > sim.troubleBill(x) * 2 ? 'all' : 'none';
    won -= sim.troubleBill(x) * sim.ANSWERS[how].pay;
    sim.answerFor(game, x, how);
  }
  for (const o of [...game.orders]) {
    const p = sim.showroom(game).find((p) => sim.answers(o, p.d).ok),
      promise = p && sim.PROMISES.findLast((x) => x.years <= sim.theirYears(game, o, p.d)[0]);
    if (promise) won += sim.sellTo(game, o, p, promise);
  }
  return won;
}

// New parts on old planes, where they'd pay for themselves twice over within eight years.
function refitFleet(game, spare) {
  let done = 0;
  const m = sim.market(game);
  for (const p of game.planes) {
    const r = sim.routeOf(p);
    if (!r) continue;
    const now = sim.planeYear(p, r, game.year, 1e4, undefined, m).profit;
    let best = null;
    for (const f of sim.refits(game, p.d)) {
      if (!sim.fit(f.d, r).ok || sim.storm(sim.stats(f.d), r, 1.12) > sim.stats(f.d).limit) continue;
      const gain = sim.planeYear({ ...p, d: f.d }, r, game.year, 1e4, undefined, m).profit - now,
        value = gain * Math.min(8, sim.END_YEAR - game.year) - f.cost - f.out * Math.max(0, now);
      if (value > (best?.value ?? f.cost)) best = { ...f, value };
    }
    if (!best || spare() < best.cost) continue;
    sim.doRefit(game, [p], best.slot, best.to);
    done++;
  }
  return done;
}

function retire(game, style) {
  const m = sim.market(game);
  for (const p of [...game.planes]) {
    const age = game.year - p.built,
      r = sim.routeOf(p),
      loses = !r || sim.planeYear(p, r, game.year, demandAt(game, r), undefined, m).profit < 0;
    if ((style.sell && age > style.sell) || (age > 4 && loses && m.people > 1)) sim.sell(game, p);
  }
}
// People there who aren't already flying with another airline
const demandAt = (game, r) => sim.demand(r, game.year, game) * (1 - sim.forecast(game, game.year, [r])[0].rival);
// Landings a crowded airport still has free for this airline
const slotsFree = (game, r) => {
  if (!r.slots) return Infinity;
  const there = game.planes.filter((p) => p.route === r.id).map((p) => sim.stats(p.d));
  return r.slots - sum(sim.trips(r, there));
};

// Turn a drawing into a plane: pay for the engineering, and test and adjust it until the real one can do the job.
function engineer(game, drawn, r, job = null) {
  const fits = (d) => (!job || sim.suits(job, d).ok) && sim.fit(d, r).ok && sim.stats(d).limit > sim.storm(sim.stats(d), r, 1.12);
  const from = game.projects.filter((f) => f.first).find((f) => !sim.whyNew(f, drawn));
  let d = sim.joinFamily(game, drawn, from);
  for (let i = 0; i < 12 && !fits(d); i++) {
    const s = sim.stats(d),
      short = sim
        .checks(d, r, s)
        .filter((c) => !c.ok)
        .map((c) => c.id);
    d = {
      ...d,
      hp: d.hp * (short.some((id) => ['runway', 'climb'].includes(id)) ? 1.05 : 1),
      fuel: d.fuel * (short.includes('range') ? 1.05 : 1),
      frame: d.frame * (short.includes('wings') ? 1.05 : 1),
      seats: short.some((id) => ['ice', 'stop'].includes(id)) ? d.seats - 1 : d.seats,
    };
  }
  if (!fits(d)) return null;
  game.cash -= sim.engineering(game, d);
  sim.built(game, d);
  return d;
}

// Buy what pays back best. With no room left, a better plane takes the place of the worst one.
function expand(game, style, spare) {
  if (sim.roomLeft(game) < 1 && sim.fleetRoom(game) < style.fleet && spare() > sim.hangarCost(game) * 3)
    sim.buyHangar(game);
  const max = Math.min(style.fleet, sim.fleetRoom(game)),
    first = !game.planes.length,
    left = sim.ROUTES.map((r, i) =>
      reach(game, r) && slotsFree(game, r) > 1 ? demandAt(game, r) - sim.forecast(game)[i].carried : 0,
    ),
    yearsLeft = sim.END_YEAR - game.year + 1,
    m = sim.market(game),
    trouble = first ? 0 : sim.bother(sim.forecast(game), sim.perPlane(game)); // what one more plane costs the office
  const plans = sim.ROUTES.map((r, i) =>
    left[i] < 12 ? null : bestPlane(game, r, left[i], style, first ? style.first : spare()),
  );
  let built = 0;
  for (let n = 0; n < 5; n++) {
    let best = null;
    plans.forEach((b, i) => {
      if (!b || left[i] < b.d.seats * 0.5) return;
      const earns = sim.planeYear(
        { d: b.d, built: game.year - 5 },
        sim.ROUTES[i],
        game.year,
        left[i],
        undefined,
        m,
      ).profit - trouble;
      if (b.s.price > (first ? style.first : spare()) || earns * Math.min(12, yearsLeft) < b.s.price * (style.pays || 1.2)) return;
      if (!best || earns - b.s.price * style.thrift > best.score)
        best = { ...b, i, earns, score: earns - b.s.price * style.thrift };
    });
    if (!best) break;
    if (game.planes.length >= max) {
      const worst = game.planes
        .map((p) => ({
          p,
          earns: p.route
            ? sim.planeYear(p, sim.routeOf(p), game.year, demandAt(game, sim.routeOf(p)), undefined, m).profit - trouble
            : -1,
        }))
        .sort((a, b) => a.earns - b.earns)[0];
      if ((best.earns - worst.earns) * Math.min(10, yearsLeft) < best.s.price * (style.pays || 1.2) * 0.8) break;
      sim.sell(game, worst.p);
    }
    const d = engineer(game, best.d, sim.ROUTES[best.i]);
    if (!d) {
      left[best.i] = 0; // the real plane can't do it, so try somewhere else
      continue;
    }
    sim.buy(game, d, 1, ++game.mk);
    if (game.planes.at(-1)?.d.fam !== d.fam) break; // the engineering used up the money
    if (!sim.isOpen(game, sim.ROUTES[best.i])) sim.openPlace(game, sim.ROUTES[best.i]);
    game.planes.at(-1).route = sim.ROUTES[best.i].id;
    left[best.i] -= sim.planeYear(
      game.planes.at(-1),
      sim.ROUTES[best.i],
      game.year,
      left[best.i],
      undefined,
      m,
    ).carried;
    built++;
  }
  assign(game);
  return built;
}

// ---- what to print ----
const mid = (runs, what, year) => middle(runs.map((r) => r[what][year] || 0)).toFixed(0);
function showStyle(name, count) {
  const runs = Array.from({ length: count }, (_, i) => play(STYLES[name], 101 + i * 37)),
    years = [1989, 1999, 2009, 2019, 2029, 2039, sim.END_YEAR].filter((y) => y >= sim.START_YEAR && y <= sim.END_YEAR);
  const worth = [...new Set(years)].map(
      (y) => `${y} $${mid(runs, 'worth', y)}M (${mid(runs, 'fleet', y)} planes, $${mid(runs, 'cash', y)}M idle)`,
    ),
    count2 = ['cracks', 'broke', 'refits', 'built', 'tech', 'called', 'jobs', 'left', 'fees', 'comebacks'].map(
      (k) => `${k} ${middle(runs.map((r) => r[k])).toFixed(0)}`,
    );
  console.log(
    `${name.padEnd(7)} ${worth.join('  ')} | bust ${runs.filter((r) => r.bust).length} of ${count}, ${count2.join(', ')}`,
  );
  if (count > 1) showPlaces(runs);
}

// Who earns what along the way, averaged over the runs: how much of the money each place makes, and how often it's flown
function showPlaces(runs) {
  for (const year of LOOK) {
    const all = runs.map((r) => r.places[year]).filter(Boolean),
      mean = (id, of) => sum(all.map((list) => list.find((t) => t.id === id)?.[of] || 0)) / all.length;
    const line = sim.PLACES.map((r) => ({ id: r.id, share: mean(r.id, 'share'), planes: mean(r.id, 'planes') }))
      .filter((t) => t.planes)
      .sort((a, b) => b.share - a.share)
      .map((t) => `${t.id} ${Math.round(100 * t.share)}% (${t.planes.toFixed(1)})`);
    console.log(`        ${year} ${line.join(', ')}`);
  }
}

// The best plane for each place, then the same with one tech item missing at a time.
function showPlanes(year) {
  const all = sim.tree().filter((t) => t.year <= year),
    places = sim.ROUTES.filter((r) => open(r, year)),
    style = { frame: [0.6, 1.8], thrift: 0.07 };
  const best = (tech, r) => {
    const game = { ...sim.newGame(), year, tech };
    let top = null;
    for (let k = 0; k < 3; k++) {
      dice = 5 + k * 999;
      const b = bestPlane(game, r, demandAt(game, r), style, Infinity, 1000);
      if (b && (!top || b.score > top.score)) top = b;
    }
    return top;
  };
  const m = sim.market({ year });
  console.log(`${year}: fuel ${m.fuel.toFixed(2)}, people ${m.people.toFixed(2)}, fares ${m.fare.toFixed(2)}`);
  const full = places.map((r) =>
    best(
      all.map((t) => t.id),
      r,
    ),
  );
  places.forEach((r, i) => {
    const b = full[i];
    console.log(
      `  ${r.name.padEnd(13)}${b ? `$${b.earns.toFixed(1)}M a year on $${b.s.price.toFixed(1)}M: ${b.d.seats} seats, ${SLOTS.map((k) => b.d[k]).join(' ')}, frame ${b.d.frame.toFixed(2)}, ${Math.round(b.s.kmh)} km/h, wear ${b.wear.toFixed(2)}` : 'nothing can fly there'}`,
    );
  });
  const lost = all.map((t) => {
    const tech = all.filter((u) => u !== t && !u.needs?.includes(t.id)).map((u) => u.id);
    return `${t.id} ${sum(places.map((r, i) => Math.max(0, full[i]?.score || 0) - Math.max(0, best(tech, r)?.score || 0))).toFixed(1)}`;
  });
  console.log(`  worth a year ($M): ${lost.join(', ')}`);
}

if (process.argv[1].endsWith('balance.mjs')) {
  const [, me, what, more] = process.argv;
  if (what === 'planes') showPlanes(+more || sim.END_YEAR);
  else if (what === 'quick') showStyle('both', 1);
  else if (more) play(STYLES[what], +more, true);
  else if (what) showStyle(what, 8);
  else for (const name in STYLES) spawn(process.execPath, [me, name], { stdio: 'inherit' });
}
