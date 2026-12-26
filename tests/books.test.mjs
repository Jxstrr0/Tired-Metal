// The rules for what earns and what costs.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const GOOD = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 0.85 }); // flies to gravel and river
let id = 1;
const plane = (route, more = {}) => ({ id: id++, d: { ...GOOD }, mk: 1, built: 1988, route, tired: 0, out: 0, ...more });
const airline = (planes, more = {}) => ({ ...sim.newGame(), year: 1988, cash: 20, planes, ...more });
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} and ${b}`);
const busy = () =>
  airline([plane('river'), plane('river', { mk: 2 }), plane('gravel', { out: 0.3 }), plane(null, { standby: true })], {
    pace: { river: 'flat' },
    loan: 3,
    deals: [
      { id: 'a', kind: 'mine', place: 'gravel', key: 'daily', need: 5, pay: 0.8, fine: 1, from: 1985, until: 1995 },
      { id: 'b', kind: 'mine', place: 'gravel', key: 'daily', need: 9999, pay: 0.8, fine: 1, from: 1985, until: 1995 },
    ],
  });

test('the planes add up to the routes, and every cost to what is left', () => {
  const game = busy(),
    books = sim.planeBooks(game),
    sum = (list, k) => list.reduce((a, x) => a + x[k], 0);
  assert.equal(books.length, game.planes.length);
  near(sum(books, 'profit'), sim.routeProfit(game) - sim.PARKED, 'planes and routes');
  const cost = sim.RUNNING.reduce((a, { id }) => a + sum(books, id), 0);
  near(cost + sim.PARKED, sum(books, 'cost'), 'kinds of cost and the whole');
  assert.ok(books[3].income > 0, 'a standby should be credited for stepping in');
  // the same sum as the money that really comes in, before any storm
  const over = sim.overheads(game, sim.forecast(game));
  near(sim.expected(game), sim.routeProfit(game) - over.office - over.parked - over.types - sim.interest(game) + 0.8 - 1, 'the year ahead');
});
test('moving a plane says what the whole airline gains, even when it was covering for another', () => {
  const game = airline([plane('river', { out: 0.5 }), plane(null, { standby: true })]),
    [, p] = game.planes,
    before = sim.expected(game),
    gain = sim.moveGain(game, p, 'gravel');
  assert.equal(p.route, null);
  p.route = 'gravel';
  near(sim.expected(game) - before, gain, 'the gain');
  near(sim.moveGain(game, p, null), -gain, 'and back');
  assert.ok(sim.placeValue(game, p, 'gravel').adds + sim.PARKED - gain > 0.05, 'the cover it gave up should count');
});
test('money spent is written down for this year and the last', () => {
  const game = airline([]);
  sim.buy(game, GOOD, 1, 1);
  const had = game.cash;
  sim.sendToShop(game, game.planes[0], 1, 0.1);
  sim.openPlace(game, sim.place('money'));
  near(had - game.cash, 1 + sim.place('money').setup, 'the cash');
  assert.deepEqual(sim.spentIn(game, 1988).map((l) => l.what).sort(), [sim.FIXING, sim.GROUND, sim.BUYING].sort());
  game.year = 1990;
  sim.spend(game, sim.FIXING, 1);
  assert.deepEqual(Object.keys(game.spent), ['1990']);
  assert.deepEqual(sim.completeGame({ ...game, spent: { 1990: { x: 'lots' } } }).spent, {});
  assert.deepEqual(sim.completeGame({ year: 1990 }).spent, {});
});
