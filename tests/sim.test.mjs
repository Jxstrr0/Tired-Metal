// The rules, checked without a browser.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const STRONG = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 1.3 });

test('the first plane cannot clear the trees, and bigger wings fix it', () => {
  const strip = sim.place('gravel');
  assert.equal(sim.fit(sim.FIRST_DESIGN, strip).why.id, 'runway');
  assert.ok(sim.fit({ ...sim.FIRST_DESIGN, span: 25.5 }, strip).ok);
});

test('each choice pulls two ways', () => {
  const base = sim.stats(STRONG),
    but = (change) => sim.stats({ ...STRONG, ...change });
  const strip = sim.place('gravel');
  assert.ok(but({ span: 30 }).need(strip) < base.need(strip), 'bigger wings lift off sooner');
  assert.ok(but({ span: 30 }).limit < base.limit, 'but they are weaker');
  assert.ok(but({ frame: 1.7 }).limit > base.limit, 'a stronger frame takes more');
  assert.ok(but({ frame: 1.7 }).price > base.price, 'but it costs more');
  assert.ok(but({ fuel: 2500 }).range > base.range, 'more fuel goes farther');
  assert.ok(but({ fuel: 2500 }).need(strip) > base.need(strip), 'but it needs more runway');
});

test('every place can be reached by some plane at the end of the game', () => {
  const [lo, hi] = [0, 1].map((i) =>
    Object.fromEntries(Object.entries(sim.limits(sim.newGame())).map(([k, r]) => [k, r[i]])),
  );
  const { engine } = sim.newest({ tech: ['q90'] }, sim.completeDesign({}));
  for (const r of sim.ROUTES) {
    let ok = false;
    for (let i = 0; i < 20000 && !ok; i++) {
      const d = sim.completeDesign({ engine, fat: true });
      for (const k in lo) d[k] = lo[k] + Math.random() * (hi[k] - lo[k]);
      ok = sim.fit(d, r).ok;
    }
    assert.ok(ok, `nothing can fly to ${r.name}`);
  }
});

test('places and engines have ids that are unique', () => {
  const ids = sim.ROUTES.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.equal(sim.place(id).id, id);
});

test('the year adds up', () => {
  const game = sim.newGame();
  sim.buy(game, STRONG, 1, 1);
  sim.assign(game);
  const before = game.cash,
    report = sim.flyYear(game);
  assert.ok(Math.abs(game.cash - before - report.net) < 1e-9);
  assert.ok(Math.abs(report.lines.reduce((a, l) => a + l.amount, 0) - report.net) < 1e-9);
  assert.equal(game.year, sim.START_YEAR + 1);
});

test('a saved airline survives the trip to JSON and back, and plays on the same', () => {
  const game = sim.newGame();
  sim.buy(game, STRONG, 1, 1);
  sim.assign(game);
  sim.flyYear(game);
  const copy = sim.completeGame(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(copy, game);
  assert.equal(sim.flyYear(copy).net, sim.flyYear(game).net);
});

test('a save from an older version still loads', () => {
  const old = {
    year: 1990,
    cash: 3,
    mk: 1,
    planes: [
      { mk: 1, built: 1988, route: 'gravel', d: { seats: 20, span: 24, hp: 1000, fuel: 1200, frame: 1, fat: true } },
    ],
  };
  const game = sim.completeGame(old);
  assert.ok(game.planes[0].id);
  assert.ok(Number.isFinite(sim.flyYear(game).net));
});

test('a plane at a place that no longer exists is parked, not lost', () => {
  const game = sim.completeGame({ year: 1990, cash: 3, mk: 1, planes: [{ mk: 1, built: 1988, route: 'atlantis', d: {} }] });
  assert.equal(game.planes[0].route, null);
});

test('plane ids are never reused', () => {
  const game = { ...sim.newGame(), cash: 100 };
  sim.buy(game, STRONG, 2, 1);
  game.planes = [];
  sim.buy(game, STRONG, 1, 2);
  assert.equal(game.planes[0].id, 3);
});
