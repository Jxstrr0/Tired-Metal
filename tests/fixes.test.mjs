// One test for each bug found in play.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const GOOD = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 0.85 }); // flies to gravel and river
let id = 1;
const plane = (route, more = {}) => ({ id: id++, d: { ...GOOD }, mk: 1, built: 1988, route, tired: 0, out: 0, ...more });
const airline = (planes, more = {}) => ({ ...sim.newGame(), year: 1988, mk: 1, planes, ...more });

test('a place cannot be paid for before its year, or twice', () => {
  const game = airline([], { year: 1980, cash: 20 }),
    r = sim.place('capital');
  sim.openPlace(game, r);
  assert.equal(game.cash, 20);
  assert.deepEqual(game.open, []);
  game.year = r.opens;
  sim.openPlace(game, r);
  sim.openPlace(game, r);
  assert.equal(game.cash, 20 - r.setup);
  assert.deepEqual(game.open, ['capital']);
});
