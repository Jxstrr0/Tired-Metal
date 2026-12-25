// Plays thousands of airlines by formula and says which plans win. A guide, not proof that it's fair.
//   node tools/balance.mjs          every group
//   node tools/balance.mjs ONE      just one good plane (or TWO, THREE)
//   node tools/balance.mjs quick    a short run that checks nothing breaks
import * as sim from '../src/sim/index.js';

const between = ([lo, hi, step]) => Math.round((lo + Math.random() * (hi - lo)) / step) * step;
const FIX = process.env.FIX || 'rebuild'; // or patch, drill, or none to ignore every crack
const sum = (list) => list.reduce((a, x) => a + x, 0);

function randomDesign() {
  const d = sim.completeDesign({ fat: Math.random() < 0.75, engine: sim.newestEngine(sim.START_YEAR) });
  for (const [k, range] of Object.entries(sim.limits(sim.newGame()))) d[k] = between(range);
  return d;
}

// Fly one airline to the end. `plan` is what it does when a new engine arrives: overhaul, replace or keep.
export function play(first, count, plan) {
  const game = sim.newGame();
  game.seed = 1 + Math.floor(Math.random() * 1e6);
  let d = first;
  const out = { broke: 0, cracks: 0, nets: [] };

  sim.buy(game, d, count, 1);
  if (game.planes.length < count) return null; // couldn't afford them
  while (game.year <= sim.END_YEAR) {
    fixCracks(game, out);

    const newest = sim.newestEngine(game.year);
    if (sim.ENGINES[newest].from === game.year && game.year > sim.START_YEAR) {
      if (plan === 'overhaul') {
        sim.doOverhaul(game, game.planes, newest);
        d = sim.overhaul(d, newest).d;
      } else if (plan === 'replace') {
        game.cash += sum(game.planes.map((p) => sim.resale(p, game.year)));
        game.planes = [];
        d = { ...d, engine: newest };
        sim.buy(game, d, count, 2);
      }
    }
    buyOneMore(game, d);
    sim.assign(game, true);
    const report = sim.flyYear(game);
    out.broke += report.ev.length;
    out.nets.push(report.net.toFixed(1));
  }
  return { ...out, worth: sim.worth(game), planes: game.planes.length };
}

// Look at a plane when its crew complains, and fix what's there.
function fixCracks(game, out) {
  for (let p; (p = sim.nextComplaint(game));) {
    game.cash -= sim.lookCost(p);
    sim.mechanicsSee(game, p).forEach((id) => sim.markFound(game, p, id));
  }
  for (let c; (c = sim.nextCrack(game));) {
    out.cracks += c.planes.length;
    sim.mend(game, c.planes, c.id, FIX);
  }
}

// Buy another plane if it would earn back half its price before the end.
function buyOneMore(game, d) {
  const price = sim.stats(d).price;
  if (game.cash <= price + 0.5 || game.planes.length >= sim.fleetRoom(game)) return;
  const before = sim.routeProfit(game);
  sim.buy(game, d, 1, 1);
  sim.assign(game);
  const gain = sim.routeProfit(game) - before;
  if (gain * (sim.END_YEAR - game.year + 1) >= price * 0.5) return;
  game.planes.pop();
  game.cash += price;
}

const GROUPS = [
  { name: 'ONE GOOD', count: 1, from: 6.2, to: 10 },
  { name: 'TWO', count: 2, from: 4, to: 5 },
  { name: 'THREE CHEAP', count: 3, from: 0, to: 3.33 },
];

function runGroup({ name, count, from, to }, size) {
  const results = [];
  for (let i = 0; i < 60000 && results.length < size; i++) {
    const d = randomDesign(),
      price = sim.stats(d).price;
    if (price < from || price > to || !sim.openPlaces(sim.newGame()).some((r) => sim.fit(d, r).ok)) continue;
    const out = play(d, count, 'overhaul');
    if (out) results.push({ d, worth: out.worth });
  }
  results.sort((a, b) => b.worth - a.worth);
  const at = (k) => results[Math.floor(results.length * k)].worth.toFixed(1);
  console.log(`\n${name}: middle $${at(0.5)}M, top tenth $${at(0.1)}M`);

  for (const { d } of results.slice(0, 3)) {
    const s = sim.stats(d);
    console.log(
      `${d.seats} seats, ${d.span} m wide, ${d.hp} hp, ${d.fuel} kg, frame ${d.frame.toFixed(2)}, ${d.fat ? 'fat' : 'skinny'} tires | $${s.price.toFixed(1)}M, ${s.limit.toFixed(1)} g, ${Math.round(s.kmh)} km/h, flies to ${sim
        .openPlaces(sim.newGame())
        .filter((r) => sim.fit(d, r).ok)
        .map((r) => r.id)}`,
    );
    for (const plan of ['overhaul', 'replace', 'keep']) {
      const runs = Array.from({ length: 12 }, () => play(d, count, plan)),
        last = runs.at(-1);
      console.log(
        `    ${plan.padEnd(9)} $${(sum(runs.map((r) => r.worth)) / 12).toFixed(1)}M, ${last.planes} planes, ${last.cracks} cracked, ${last.broke} broke in storms, by year ${last.nets.join(' ')}`,
      );
    }
  }
}

if (process.argv[1].endsWith('balance.mjs')) {
  const only = process.argv[2];
  const quick = only === 'quick';
  for (const g of GROUPS) if (!only || quick || g.name.startsWith(only)) runGroup(g, quick ? 100 : 1500);
}
