// Does each place still ask for its own plane? Finds the best plane for every place, then sends each one everywhere else.
//   node tools/places.mjs            four years across the game
//   node tools/places.mjs 1992       just one
// Each row is a plane, named after the place it was drawn for. Each number is what it would earn at another place, as a
// share of the best plane there. A word is the reason it can't go. High numbers off the diagonal mean two places are alike.
import { spawn } from 'node:child_process';
import * as sim from '../src/sim/index.js';
import { bestPlane } from './balance.mjs';

const STYLE = { frame: [0.6, 1.8], thrift: 0.07 }, // the thrift is what the money would cost elsewhere
  MOST = 8, // planes on one route
  TRIES = 5000; // drawings per search

// What a place would earn in a year, flown by as many of this plane as pays best
function filled(d, r, year, game) {
  const s = sim.stats(d),
    m = sim.market(game, year),
    want = sim.demand(r, year, game);
  let best = null;
  for (let n = 1; n <= MOST; n++) {
    const each = sim.trips(r, Array(n).fill(s));
    let left = want * sim.turnout(r, n * each[0]),
      earns = 0;
    for (const daily of each) {
      const y = sim.planeYear({ d, built: year - 5 }, r, year, left, daily, m);
      left -= y.carried;
      earns += y.profit;
    }
    const wear = Math.min(1, sim.fatigueYear(s, r)) * sim.fixCost({ d }) * n,
      score = earns - wear - STYLE.thrift * s.price * n;
    if (!best || score > best.score) best = { score, earns: earns - wear, n };
  }
  return best;
}

function table(year) {
  const tech = sim.TECH.filter((t) => t.year <= year).map((t) => t.id), // everything invented by then
    game = { ...sim.newGame(), year, tech },
    places = sim.PLACES.filter((r) => (r.opens || 0) <= year),
    lines = [`\n${year}`];
  const drawn = places.map((r) => {
    const tries = [1, 1, 2, 3, 4, 6, 8] // share the crowd between this many planes
      .map((n) => bestPlane(game, r, sim.demand(r, year, game) / n, STYLE, Infinity, TRIES))
      .filter(Boolean)
      .map((b) => ({ ...b, fleet: filled(b.d, r, year, game) }));
    return tries.sort((a, b) => b.fleet.score - a.fleet.score)[0];
  });
  places.forEach((r, i) => {
    const b = drawn[i];
    lines.push(
      b
        ? `${r.id.padEnd(8)} $${b.fleet.earns.toFixed(1)}M a year from ${b.fleet.n} at $${b.s.price.toFixed(1)}M (${Math.round((100 * b.fleet.earns) / (b.fleet.n * b.s.price))}% back): ${b.d.seats} seats, ${b.d.span.toFixed(0)} m wide, ${b.d.engine} ${b.d.wing}, ${Math.round(b.s.kmh)} km/h, frame ${b.d.frame.toFixed(2)}`
        : `${r.id.padEnd(8)} nothing can fly there`,
    );
  });
  lines.push(' '.repeat(8) + places.map((r) => r.id.slice(0, 7).padStart(8)).join(''));
  const alike = [];
  drawn.forEach((b, i) => {
    if (!b) return;
    const row = places.map((r, k) => {
      const why = sim.fit(b.d, r).why;
      if (why) return why.id;
      if (sim.storm(b.s, r, 1.12) > b.s.limit) return 'storm';
      const share = Math.round((100 * filled(b.d, r, year, game).score) / drawn[k].fleet.score);
      if (k !== i && share > 80) alike.push(`${places[i].id}'s plane earns ${share}% at ${r.id}`);
      return share < 0 ? 'loses' : String(share);
    });
    lines.push(places[i].id.padEnd(8) + row.map((x) => x.padStart(8)).join(''));
  });
  lines.push(alike.length ? `Too alike? ${alike.join(', ')}.` : 'Every place wants its own plane.');
  console.log(lines.join('\n'));
}

const [, me, year] = process.argv;
if (year) table(+year);
else for (const y of [1984, 1994, 2004, 2018]) spawn(process.execPath, [me, y], { stdio: 'inherit' });
