// The factory's shelf of designs.  node --test tests/shelf.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

function build(game, d, n = 1) {
  const x = sim.joinFamily(game, sim.completeDesign({ span: 25.5, frame: 1.3, ...d }));
  sim.buy(game, x, n, ++game.mk);
  sim.shelve(game, x, game.mk);
  sim.built(game, x);
  return x;
}
const rich = () => ({ ...sim.newGame(), cash: 200 });

test('a design stays on the shelf after its planes are gone, even if they never flew', () => {
  const game = rich(),
    d = build(game, { seats: 24 }, 2);
  build(game, { seats: 30 });
  game.planes = game.planes.filter((p) => p.mk === 2);
  const [newest, old] = sim.shelf(game);
  assert.deepEqual([newest.mk, newest.planes.length, old.mk, old.planes.length], [2, 1, 1, 0]);
  assert.deepEqual(old.d.off, d.off, 'it flies like the ones you had');
  assert.equal(sim.drawnPrice(old.d), sim.drawnPrice(d));
});

test('a design that never carried anybody is left out of the ending', () => {
  const game = rich();
  build(game, { seats: 24 });
  sim.assign(game);
  sim.flyYear(game);
  build(game, { seats: 30 });
  assert.deepEqual(sim.designs(game).map((h) => h.mk), [1]);
  assert.equal(sim.shelf(game).length, 2);
});

test('the shelf shows the newest parts, but not the braces from a repair', () => {
  const game = { ...rich(), year: 1995, tech: ['q90'] };
  build(game, { seats: 24 }, 2);
  const [a, b] = game.planes;
  sim.overhaul(game, [a], { metal: true, parts: [{ slot: 'engine', to: 'q90' }] });
  for (const p of game.planes) Object.assign(p, { out: 0, route: 'river' });
  sim.flyYear(game);
  assert.equal(b.d.engine, 't80');
  const [s] = sim.shelf(game);
  assert.deepEqual([s.d.engine, s.d.brace], ['q90', 0]);
  game.planes = [];
  assert.equal(sim.shelf(game)[0].d.engine, 'q90');
});

test('an airline from before the shelf still has one', () => {
  const game = rich();
  build(game, { seats: 24 });
  sim.assign(game);
  sim.flyYear(game);
  const { hall, projects, ...before } = JSON.parse(JSON.stringify(game));
  assert.equal(sim.shelf(sim.completeGame(before)).length, 1);
  assert.equal(sim.shelf(sim.completeGame({ ...before, hall })).length, 1);
});
