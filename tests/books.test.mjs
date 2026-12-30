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
  near(sim.expected(game), sim.routeProfit(game) - over.office - over.parked - over.types - sim.interest(game) + 0.8 - 1 + sim.grant(sim.forecast(game), 1, game.year) + sim.licences(game), 'the year ahead');
  near(sim.yearAhead(game).help, sim.grant(sim.forecast(game), 1, game.year), 'the grant, for the Money screen');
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
  sim.openPlace(game, sim.place('ridge'));
  near(had - game.cash, 1 + sim.place('ridge').setup, 'the cash');
  assert.deepEqual(sim.spentIn(game, 1988).map((l) => l.what).sort(), [sim.FIXING, sim.GROUND, sim.BUYING].sort());
  game.year = 1990;
  sim.spend(game, sim.FIXING, 1);
  assert.deepEqual(Object.keys(game.spent), ['1990']);
  assert.deepEqual(sim.completeGame({ ...game, spent: { 1990: { x: 'lots' } } }).spent, {});
  assert.deepEqual(sim.completeGame({ year: 1990 }).spent, {});
});

test('the grant carries a small airline, fades as it grows, and is gone for a big one', () => {
  const sells = (income, year = 1980) => sim.grant([{ income }], 1, year);
  assert.equal(sells(0), 0);
  assert.ok(sells(2) > 0.7 && sells(3) > sells(2));
  assert.equal(sells(6), sells(3), 'a second plane keeps all of it');
  assert.ok(sells(10) < sells(3) && sells(10) > 0);
  assert.equal(sells(18), 0);
  assert.ok(sells(3, 2005) > sells(3, 1990) + 0.4, 'more as tickets get cheaper');
  assert.ok(sells(9, 2005) > sells(9, 1995) * 1.5, 'and what counts as small grows with the years');
  assert.equal(sells(90), 0);
  for (const y of [1980, 2005]) for (let v = 0; v < 18; v += 0.5) assert.ok(v + 0.5 + sells(v + 0.5, y) > v + sells(v, y) + 0.4, 'selling more tickets should always leave you with more');
  near(sim.grant([{ income: 1 }], sim.FLIGHT, 1980) * 2, sells(2), 'half a year brings half of it');
});
test('other airlines pay for your inventions while they are new', () => {
  const t = sim.tech('fan3'),
    game = { ...sim.newGame(), year: t.year, tech: [] };
  const before = sim.expected(game);
  assert.equal(sim.licences(game), 0, 'nothing for what you do not own');
  game.tech.push(t.id);
  near(sim.expected(game) - before, sim.licenceFor(t, t.year), 'the number on the Shop is what the airline gets');
  near(sim.yearAhead(game).fees, sim.licences(game), 'and it is on the Money screen');
  assert.ok(sim.licenceFor(t, t.year + 1) < sim.licenceFor(t, t.year), 'less each year');
  assert.equal(sim.licenceFor(t, sim.licenceEnds(t)), 0);
  assert.equal(sim.licenceFor(t, t.year - 1), 0);
  // It has to make R&D worth doing, and never a machine for making money: over its whole life it brings in less than a small airline paid
  for (const t of sim.TECH) {
    let all = 0;
    for (let y = t.year; y <= sim.licenceEnds(t); y++) all += sim.licenceFor(t, y);
    const paid = t.cost / 2;
    assert.ok(all < paid && all > paid * 0.7, `${t.id}: ${all} for ${paid}`);
  }
});
test('crashing test planes can never leave you with no way to start', () => {
  const game = sim.newGame();
  assert.equal(sim.testCost(game, GOOD), 0);
  sim.buy(game, GOOD, 1, 1);
  assert.ok(sim.testCost(game, GOOD) > 0);
  assert.equal(sim.completeGame({ year: 1980, cash: 0.3 }).cash, sim.START_CASH, 'an airline that got stuck gets its money back');
  assert.equal(sim.completeGame({ year: 1981, cash: 0.3, mk: 1, log: [{ year: 1980, net: 1, people: 1 }] }).cash, 0.3);
  assert.equal(sim.broke(sim.newGame()), false);
  assert.equal(sim.broke({ ...sim.newGame(), cash: 1 }), true, 'no planes and too little for any is the end');
});
test('drawing a small plane costs far less than a big one, and a new version less than a clean sheet', () => {
  const game = sim.newGame(),
    d = sim.joinFamily(game, GOOD);
  sim.built(game, d);
  const cost = (change) => sim.engineering(game, sim.joinFamily(game, { ...d, ...change }, game.projects[0]));
  assert.ok(cost({ seats: 14 }) < 0.5);
  const big = { seats: 100, hp: 4000, span: 32 },
    small = cost(big);
  assert.ok(cost({ seats: 28, span: 27 }) < cost({ seats: 40 }));
  game.planes = Array.from({ length: 16 }, () => ({}));
  assert.ok(cost(big) > 3);
  assert.ok(Math.abs(small - cost(big) / 2) < 1e-9, 'a small airline pays half');
});
