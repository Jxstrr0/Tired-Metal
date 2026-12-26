// One visit to the hangar for a plane you own.  node --test tests/overhaul.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

function airline(n = 1, tired = 0.6) {
  const game = { ...sim.newGame(), year: 1995, cash: 100, tech: ['q90', 'glass'] };
  sim.buy(game, sim.completeDesign({ seats: 26, span: 25.5, hp: 1200, frame: 1.3 }), n, 1);
  for (const p of game.planes) {
    Object.assign(p, { built: 1985, out: 0, route: 'gravel', tired });
    sim.metal(p).wing.worn = tired;
  }
  return game;
}
const BOTH = { metal: true, parts: [{ slot: 'engine', to: 'q90' }, { slot: 'deck', to: 'glass' }] };

test('metal and parts in one visit cost what the bill said, and the plane stays', () => {
  const game = airline(),
    [p] = game.planes,
    had = game.cash,
    bill = sim.overhaulBill(game, [p], BOTH);
  assert.ok(sim.overhaul(game, [p], BOTH));
  assert.ok(Math.abs(had - game.cash - bill.cost) < 1e-9);
  assert.ok(Math.abs(p.out - bill.out) < 1e-9);
  assert.deepEqual([p.id, p.route, p.d.engine, p.d.deck, p.d.brace], [1, 'gravel', 'q90', 'glass', 1]);
  assert.equal(sim.metal(p).wing.worn, 0);
  const spent = Object.fromEntries(sim.spentIn(game, 1995).map((l) => [l.what, l.amount]));
  assert.ok(spent[sim.FIXING] > 0 && spent[sim.PARTS] > 0, 'upkeep and extras are written down apart');
});

test('one visit takes one place in the hangar, and planes past that cost half as much again', () => {
  const game = airline(3),
    parts = BOTH.parts,
    one = sim.overhaulBill(game, game.planes.slice(0, 1), { parts }).cost,
    all = sim.overhaulBill(game, game.planes, { parts });
  assert.deepEqual([all.n, all.away], [3, 1]);
  assert.ok(Math.abs(all.cost - one * 3.5) < 1e-9);
});

test('new metal is only for the plane you picked', () => {
  const game = airline(2);
  sim.overhaul(game, game.planes, BOTH);
  assert.deepEqual(game.planes.map((p) => sim.metal(p).wing.worn), [0, 0.6]);
  assert.ok(game.planes.every((p) => p.d.engine === 'q90'));
});

test('parts that ground a plane say where, and leave it parked', () => {
  const game = airline(2);
  Object.assign(game, { year: 2022, tech: sim.TECH.map((t) => t.id) });
  for (const p of game.planes) p.d = { ...p.d, engine: 'q90' };
  const f = sim.refits(game, game.planes[0].d).find((f) => !sim.fit(f.d, sim.place('gravel')).ok);
  assert.deepEqual(sim.overhaulBill(game, game.planes, { parts: [f] }).lost, ['Gravel Lake']);
  sim.overhaul(game, game.planes, { parts: [f] });
  assert.deepEqual(game.planes.map((p) => p.route), [null, null]);
});

test('it changes nothing if you cannot pay', () => {
  const game = { ...airline(), cash: 0.1 },
    before = JSON.stringify(game);
  assert.equal(sim.overhaul(game, game.planes, BOTH), false);
  assert.equal(JSON.stringify(game), before);
});

test('when something cannot be done, there is a reason', () => {
  const game = airline(1, 0),
    [p] = game.planes;
  assert.match(sim.whyNoMetal(game, p), /doesn't need it/);
  Object.assign(sim.metal(p).wing, { crack: 20, found: true });
  assert.match(sim.whyNoMetal(game, p), /crack/);
  assert.deepEqual(sim.wontFit(game, p.d), []);
  game.tech.push('jet1', 'carbon');
  assert.deepEqual(sim.wontFit(game, p.d).map((x) => x.why), ['New metal means a new plane.']);
});
