// Plays the first years the way a new player might, mistakes and all, to see how long they wait for the next new thing.
// The airlines in balance.mjs know what every plane would earn. This one goes by what the screens say.
//   node tools/newcomer.mjs            48 airlines, in the middle      node tools/newcomer.mjs 5   one of them, flight by flight
// UNTIL=2026 plays to the end instead of stopping after 1994.
// STYLE=lab plays the way Kelbo does: inventions first, a change of plan every few years, and one to three planes from about 2000 on.
// SKIP=on taps Skip ahead every time instead of flying one season, and says how long each run lasted and what stopped it.
import * as sim from '../src/sim/index.js';
import { bestPlane, reseed } from './balance.mjs';

const UNTIL = +process.env.UNTIL || 1995;
const LAB = process.env.STYLE === 'lab';
const SKIP = process.env.SKIP === 'on';
const ROUGH = { frame: [0.7, 1.4], thrift: 0.1, tries: 25 }; // a few goes with the sliders, not hundreds
const sorted = (list) => [...list].sort((a, b) => a - b);
const middle = (list) => sorted(list)[list.length >> 1];

export function newcomer(seed, log = false, until = UNTIL, lab = LAB, skip = SKIP) {
  let dice = seed * 7919 + 13;
  const rand = () => (dice = (dice * 16807) % 2147483647) / 2147483647,
    maybe = (chance) => rand() < chance,
    pick = (list) => list[Math.floor(rand() * list.length)];
  reseed(seed + 1);
  const game = { ...sim.newGame(), seed: seed + 1, era: seed + 1 },
    out = { game, at: {}, flights: 0, quiet: 0, longest: 0, red: 0, short: 0, bust: 0, worth: {}, planes: {}, net: {}, tech: 0, runs: [] };
  let news = [], // what was new before this flight
    dry = 0; // flights since anything was
  const first = (what) => (out.at[what] ??= sim.when(game));
  const did = (what) => {
    news.push(what);
    first(what);
  };

  // What someone who plays for the inventions is up to these few years: 'lab' (all of it into the Shop), 'grow' (planes too) or 'save'
  let mood = 'grow',
    turn = 0,
    few = 4;
  function change() {
    if (game.year < turn) return;
    turn = game.year + 3 + Math.floor(rand() * 5);
    mood = pick(['lab', 'lab', 'grow', 'save']);
    few = game.year < 1998 ? 2 + Math.floor(rand() * 4) : 1 + Math.floor(rand() * 3); // the most planes they want to look after
  }
  function invent() {
    const list = sim.TECH.filter((t) => sim.techState(game, t) === 'ready').map((t) => ({ t, cost: sim.techCost(t, game.year, game) }));
    for (const { t, cost } of list.sort((a, b) => b.cost - a.cost))
      if (game.cash > cost / sim.flightsFor(t) + 1 && maybe(mood === 'lab' ? 0.8 : 0.25) && sim.startWork(game, t.id)) {
        out.tech += cost;
        did('shop');
      }
  }
  // More planes than they care to look after: the one that earns least goes, though not at once
  function thin() {
    if (game.planes.length <= few || !maybe(0.3)) return;
    const [b] = sim.planeBooks(game).sort((a, b) => a.profit - b.profit);
    sim.sell(game, b.p);
  }

  // Break `n` test planes finding out what this design can do
  const wreck = (d, n) => {
    for (; n > 0; n--) sim.spend(game, sim.DRAWING, sim.testCost(game, d));
  };
  function deliver(d, r, n = 1, again) {
    const mk = again || ++game.mk,
      had = game.planes.length;
    if (!again) {
      sim.spend(game, sim.DRAWING, sim.engineering(game, d));
      sim.shelve(game, d, mk);
      sim.built(game, d);
    }
    sim.buy(game, d, n, mk);
    sim.learnService(game, d);
    for (const p of game.planes.slice(had)) if (sim.fit(p.d, r).ok) p.route = r.id;
    sim.assign(game);
    news.push(`plane for ${r.id}`);
    for (const k of [2, 3, 5]) if (game.planes.length >= k) first(k + ' planes');
    if (new Set(game.planes.map((p) => p.route)).size > 1) first('2nd place');
  }

  // Look into complaints and mend cracks, most of the time and not always the cheapest way
  function upkeep() {
    for (let p; (p = sim.nextComplaint(game)); ) {
      if (!maybe(0.7)) continue;
      const t = sim.ageing(game, p.d);
      for (const id of sim.IDS) if (sim.crackShows(sim.metal(p)[id], t)) sim.markFound(game, p, id);
    }
    for (let c; (c = sim.nextCrack(game)); ) {
      const t = sim.ageing(game, c.planes[0].d),
        jobs = sim.repairs(game, c.planes, c.id, t).filter((j) => j.cost < game.cash);
      if (jobs.length && maybe(0.85)) sim.mend(game, c.planes, c.id, pick(jobs).how, t);
    }
    for (const { p } of sim.wearingOut(game))
      if (maybe(0.3) && game.cash > sim.newMetalCost(p) * 2) sim.newMetal(game, p, sim.ageing(game, p.d));
  }

  // While they are small, half of them take the bank's offer when one plane is just out of reach, as the Build screen does
  const lend = (d, bill) => bill > game.cash && game.planes.length <= 6 && bill - game.cash <= sim.creditFor(game, d) && maybe(0.5) && sim.borrow(game, bill - game.cash + 1e-6, Infinity);

  // A plane for a crowd left behind, for the place that looks biggest, or for one they just fancy
  function grow() {
    if (sim.roomLeft(game) < 1) {
      if (game.cash < sim.hangarCost(game) * 2) return;
      sim.buyHangar(game);
      return did('hangar');
    }
    const lines = sim.forecast(game).filter((t) => sim.canOpen(game, t.r)),
      wanted = lines.filter((t) => !t.planes.length || t.want - t.carried > Math.max(15, t.want * 0.35)),
      money = (t) => (t.want - t.carried) * t.r.fare;
    // an old plane that hardly earns any more makes way for a new one at the same place
    const tired = sim.planeBooks(game).filter((b) => b.r && game.year - b.p.built > 11 && b.profit < sim.drawnPrice(b.p.d) * 0.15)[0];
    if (tired && maybe(0.6)) return replace(tired);
    if (!wanted.length) return;
    const t = maybe(0.5) ? pick(wanted) : wanted.sort((a, b) => money(b) - money(a))[0],
      open = sim.isOpen(game, t.r) ? 0 : t.r.setup,
      begin = () => {
        if (!open) return;
        sim.openPlace(game, t.r);
        did('new place');
      };
    const same = sim.shelf(game).find((s) => sim.fit(s.d, t.r).ok && s.d.seats < (t.want - t.carried) * 2.5);
    if (same && maybe(0.6)) {
      lend(same.d, sim.drawnPrice(same.d) + open);
      if (game.cash < sim.drawnPrice(same.d) + open) return;
      begin();
      return deliver(same.d, t.r, 1, same.mk);
    }
    const b = bestPlane(game, t.r, Math.max(14, t.want - t.carried), ROUGH, Math.max(0, game.cash - open));
    if (!b) return;
    const from = game.projects.filter((f) => f.first).find((f) => !sim.whyNew(f, b.d)),
      d = sim.joinFamily(game, b.d, from),
      bill = sim.drawnPrice(d) + sim.engineering(game, d) + open,
      wrecks = Math.floor(rand() * 3);
    if (game.cash < bill + wrecks * 0.25) return;
    wreck(d, wrecks);
    if (game.cash < bill || !sim.fit(d, t.r).ok) return; // the drawing didn't work out this time
    begin();
    deliver(d, t.r);
  }

  function replace({ p, r }) {
    const [t] = sim.forecast(game, game.year, [r]),
      b = bestPlane(game, r, Math.max(14, t.want - t.carried + p.d.seats * 3), ROUGH, game.cash + sim.saleValue(game, p));
    if (!b) return;
    const d = sim.joinFamily(game, b.d, game.projects.filter((f) => f.first).find((f) => !sim.whyNew(f, b.d)));
    if (!sim.fit(d, r).ok || game.cash + sim.saleValue(game, p) < sim.drawnPrice(d) + sim.engineering(game, d)) return;
    sim.sell(game, p);
    deliver(d, r);
  }

  // The opening: change the first plane until it flies from the gravel, which most people manage, and buy as many as the money allows
  const lake = sim.place('gravel');
  let opening = sim.joinFamily(game, sim.completeDesign({ span: 24, frame: 0.85 + rand() * 0.45 }));
  for (let i = maybe(0.85) ? 0 : 99; i < 20 && !sim.fit(opening, lake).ok; i++)
    opening = sim.joinFamily(game, { ...opening, ...pick([{ span: Math.min(28, opening.span + 1) }, { hp: opening.hp + 60 }]) });
  wreck(opening, Math.floor(rand() * 4));
  deliver(opening, lake, Math.max(1, Math.floor(game.cash / sim.drawnPrice(opening))));

  while (game.year < until) {
    if (sim.broke(game)) {
      out.bust = game.year;
      break;
    }
    while (sim.short(game) && game.planes.length) {
      out.short++;
      sim.sell(game, game.planes.reduce((a, p) => (sim.saleValue(game, p) < sim.saleValue(game, a) ? p : a)));
      sim.overdraft(game);
    }
    upkeep();
    if (lab) change(), invent(), thin();
    else for (const t of sim.newInShop(game))
      if (maybe(0.25) && game.cash > sim.techCost(t, game.year, game) * 3 && sim.startWork(game, t.id)) did('shop');
    // Jobs they already do, or nearly. And a plane that loses money goes once they've noticed
    for (const o of [...game.offers])
      if (game.deals.length < sim.MAX_DEALS && (sim.standing(game, o).ok || maybe(0.1))) sim.sign(game, o), did('job');
    for (const b of sim.planeBooks(game)) if (game.planes.length > 1 && b.profit < -0.05 && !b.p.out && maybe(0.3)) sim.sell(game, b.p);
    sim.assign(game);
    if (game.loan > 0.05 && (sim.strain(game) > 0.9 || maybe(0.3))) sim.repay(game, game.cash - 1); // most of the time only once the airline screen says so
    if (lab ? (game.planes.length < few || maybe(0.4)) && maybe({ grow: 0.8, save: 0.15, lab: 0.1 }[mood]) : maybe(0.8)) grow();

    if (skip) sim.keepAim(game, sim.nextStep(game)); // the airline screen does this
    const run = skip && sim.startRun(game);
    let more = true;
    while (more) {
      const at = sim.when(game),
        report = sim.fly(game),
        { net, ev, quits } = report;
      out.flights++;
      dry = news.length ? 0 : dry + 1;
      if (dry) out.quiet++;
      out.longest = Math.max(out.longest, dry);
      if (!sim.isFall(game)) {
        if (net < 0) out.red++;
        out.worth[game.year] = sim.worth(game);
        out.planes[game.year] = game.planes.length;
        out.net[game.year] = net;
      }
      if (log) {
        const fleet = game.planes.map((p) => `${p.d.seats}@${p.route || 'parked'}`).join(' '),
          trouble = [...ev.map((e) => e.type), ...quits.map((q) => (q.down ? 'forced down' : 'engine quit'))].join(', ');
        console.log(`${at}  net ${net.toFixed(1)}  cash ${game.cash.toFixed(1)}  loan ${game.loan.toFixed(1)}  ${fleet} | ${news.join(', ')} | ${trouble}`);
      }
      news = report.made.map((id) => `finished ${id}`);
      more = run && !sim.timeToStop(game, run, report) && game.year < until;
    }
    if (run) out.runs.push({ seasons: run.flights, from: run.from, planes: game.planes.length, why: run.why.map((x) => x.key) });
  }
  return out;
}

function show(count) {
  const runs = Array.from({ length: count }, (_, i) => newcomer(i * 3 + 1)),
    mid = (of) => middle(runs.map(of)),
    at = (list, share) => sorted(list)[Math.floor(share * list.length)];
  const when = (what) => {
    const years = runs.map((r) => r.at[what] ?? Infinity);
    return `${what} ${[0.25, 0.5, 0.75].map((q) => at(years, q)).map((y) => (Number.isFinite(y) ? y : 'never')).join('/')}`;
  };
  console.log(`First one, for the quick, the middle and the slow: ${['2 planes', '2nd place', '3 planes', '5 planes', 'new place', 'shop', 'hangar'].map(when).join(', ')}`);
  console.log(`In ${mid((r) => r.flights)} flights, ${mid((r) => r.quiet)} had nothing new before them, the longest wait was ${mid((r) => r.longest)}, and ${mid((r) => r.red)} years lost money`);
  console.log(`Of ${count}, ${runs.filter((r) => r.short).length} had to sell a plane to pay the bills and ${runs.filter((r) => r.bust).length} went broke`);
  if (SKIP)
    for (const [name, is] of [['1 to 3 planes', (r) => r.planes < 4], ['4 to 8 planes', (r) => r.planes > 3 && r.planes < 9], ['9 or more', (r) => r.planes > 8]]) {
      const list = runs.flatMap((r) => r.runs).filter(is),
        seasons = list.map((r) => r.seasons),
        by = {};
      if (!list.length) continue;
      for (const r of list) for (const what of new Set(r.why.map((k) => k.match(/^(crack|deal|offer|order|opens|shop|broke|made|stalled|[a-z]+)/)[0]))) by[what] = (by[what] || 0) + 1;
      console.log(`Skipping ahead with ${name}: ${(seasons.reduce((a, n) => a + n, 0) / list.length).toFixed(1)} seasons a run, the longest ${Math.max(...seasons)}, ${Math.round((100 * seasons.filter((n) => n === 1).length) / list.length)}% only one. Stopped by ${Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} ${Math.round((100 * n) / list.length)}%`).join(', ')}`);
    }
  for (const y of [1982, 1984, 1986, 1988, 1990, 1995, 2000, 2010, 2020, 2026, 2035, 2049].filter((y) => y <= UNTIL)) {
    const worth = runs.map((r) => r.worth[y] ?? 0);
    console.log(`  ${y}: worth $${[0.1, 0.25, 0.5, 0.75].map((q) => at(worth, q).toFixed(0)).join('/')}M (worst tenth, slow, middle, quick), ${mid((r) => r.planes[y] ?? 0)} planes`);
  }
}

if (process.argv[1].endsWith('newcomer.mjs')) {
  if (process.argv[2]) newcomer(+process.argv[2], true);
  else show(48);
}
