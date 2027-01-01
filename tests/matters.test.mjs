// Skipping ahead: a run stops for what matters, and only once.  node --test tests/matters.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { newcomer } from '../tools/newcomer.mjs';

const STRONG = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 1.8 });
// A small airline in a year without news, with everything it could care about seen to
function quiet(more = {}) {
  const game = { ...sim.newGame(), cash: 20, year: 1984, log: [{ year: 1983, net: 1, people: 1 }], seen: { shop: 1984 }, ...more };
  sim.buy(game, STRONG, 2, 1);
  sim.assign(game);
  return game;
}
const fly = (game, run) => sim.timeToStop(game, run, sim.fly(game));
const keys = (run) => run.why.map((x) => x.key).join();

test('a quiet season goes by, and the run adds up to the money it made', () => {
  const game = quiet(),
    run = sim.startRun(game),
    had = game.cash;
  let stop = false;
  for (let i = 0; i < 20 && !stop; i++) stop = fly(game, run);
  assert.ok(run.flights > 1, `stopped at once: ${keys(run)}`);
  const made = run.years.reduce((a, y) => a + y.net, 0);
  assert.ok(Math.abs(made - (game.cash - had)) < 1e-6, `${made} and ${game.cash - had}`);
});

test('a run that starts in fall leaves out what spring brought', () => {
  const game = quiet();
  sim.fly(game);
  const had = game.cash,
    run = sim.startRun(game);
  fly(game, run);
  assert.ok(Math.abs(run.years[0].net - (game.cash - had)) < 1e-6);
  assert.deepEqual([run.from, run.to], [1984.5, 1984.5]);
});

test('looking for reasons to stop never changes how the airline does', () => {
  const a = quiet({ seed: 5, era: 5 }),
    b = structuredClone(a),
    run = sim.startRun(b);
  for (let i = 0; i < 12; i++) sim.fly(a), fly(b, run);
  assert.equal(a.cash, b.cash);
  assert.equal(a.seed, b.seed);
});

test('a crack that could soon give out stops it, and one you knew about does not', () => {
  const crack = (game) => Object.assign(sim.metal(game.planes[0]).wing, { crack: 200, worn: 1, found: true });
  const game = quiet(),
    run = sim.startRun(game);
  crack(game);
  assert.ok(fly(game, run));
  assert.match(keys(run), /crack|broke/);

  const other = quiet();
  crack(other);
  assert.ok(sim.startRun(other).known.has(`crack${other.planes[0].id}wing`));
});

test('a job you could do waits until fall, and one you turned down never stops it', () => {
  const job = { id: 'x', kind: 'team', place: 'point', key: 'seats', need: 20, pay: 2, fine: 1, years: 5, made: 1984 };
  const game = quiet();
  sim.fly(game);
  const run = sim.startRun(game),
    fall = sim.fly(game);
  game.offers = [job]; // they come in January
  sim.timeToStop(game, run, fall);
  assert.doesNotMatch(keys(run), /offerx/);
  assert.ok(fly(game, run), 'this was the last chance to sign');
  assert.match(keys(run), /offerx/);

  const known = quiet({ offers: [job] });
  assert.ok(sim.startRun(known).known.has('offerx'));
});

test('an invention finished on the flight stops it', () => {
  const game = quiet(),
    run = sim.startRun(game);
  assert.ok(sim.timeToStop(game, run, { ...sim.fly(game), made: ['glass'] }));
  assert.match(keys(run), /madeglass/);
});

test('a small airline that skips ahead stops far less often than every season, and never for nothing', () => {
  // Several airlines, because one alone can have an eventful life. Finished inventions stop a run too, so it's a bit under two seasons.
  const played = [1, 2, 3, 4].map((seed) => newcomer(seed, false, 2030, true, true).runs),
    runs = played.flat(),
    seasons = runs.reduce((a, r) => a + r.seasons, 0);
  assert.ok(seasons / runs.length > 1.75, `only ${(seasons / runs.length).toFixed(2)} seasons a run`);
  for (const one of played) assert.ok(one.slice(0, -1).every((r) => r.why.length), 'it should always say why');
});
