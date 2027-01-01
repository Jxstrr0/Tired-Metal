// Two flights a year, and a stop in between.  node --test tests/calendar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const STRONG = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 1.6 });
function airline(more = {}) {
  const game = { ...sim.newGame(), cash: 40, ...more };
  sim.buy(game, STRONG, 2, 1);
  sim.assign(game);
  return game;
}
const near = (a, b, words) => assert.ok(Math.abs(a - b) < 1e-6, `${words || ''} ${a} and ${b}`);

test('a year is two flights, and its report adds them up', () => {
  const game = airline(),
    cash = game.cash;
  assert.equal(sim.flightName(game), 'spring');
  const spring = sim.fly(game);
  assert.deepEqual([game.year, sim.flightName(game), game.log.length, spring.goals], [1980, 'fall', 0, undefined]);
  const half = spring.net,
    fall = sim.fly(game);
  assert.deepEqual([game.year, game.spring, game.log.length], [1981, null, 1]);
  near(game.cash - cash, fall.net, 'the report should match the money');
  near(game.log[0].net, fall.net);
  assert.ok(Math.abs(half / fall.net - 0.5) < 0.15, 'each flight brings about half');
});

const fall = { spring: {} }; // all it takes for the next flight to be the second one
test('the next two flights are what the forecast says for a year', () => {
  for (const spring of [null, {}]) {
    const game = { ...airline({ loan: 3 }), spring },
      after = { ...game, spring: spring ? null : {} };
    near(sim.expected(game, sim.FLIGHT) + sim.expected(after, sim.FLIGHT), sim.expected(game));
  }
});

test('three months in the shop cost the same money as they did in a whole year', () => {
  const game = airline(),
    [p] = game.planes;
  p.out = 0.25;
  const year = sim.forecast(game)[0].profit;
  const spring = sim.forecast(game, 1980, undefined, sim.FLIGHT)[0].profit;
  p.out = 0;
  near(spring + sim.forecast({ ...game, ...fall }, 1980, undefined, sim.FLIGHT)[0].profit, year);
});

test('a long job in the shop runs on into the next flight', () => {
  const game = airline();
  game.planes[0].out = 0.7;
  assert.equal(sim.awayFor(game.planes[0]), 1);
  sim.fly(game);
  near(game.planes[0].out, 0.2);
});

test('two flights tire the metal as much as one year does', () => {
  const r = sim.place('gravel'),
    [a, b] = [1, 1].map((id) => ({ id, mk: 1, d: STRONG, tired: 0 }));
  sim.wearYear(a, r);
  for (let i = 0; i < 2; i++) sim.wearYear(b, r, 1, undefined, 1, sim.FLIGHT);
  for (const id of sim.IDS) near(sim.metal(a)[id].worn, sim.metal(b)[id].worn, id);
});

test('a contract missed in spring can be put right by fall', () => {
  const deal = { id: 'x', kind: 'mail', place: airline().planes[0].route, key: 'trips', need: 99, pay: 1, fine: 1.2, years: 5, from: 1980, until: 1984, strikes: 0 },
    late = airline({ deals: [{ ...deal }] }),
    never = airline({ deals: [{ ...deal }] });
  const spring = sim.fly(late);
  near(spring.deals[0].money, -0.6);
  late.deals[0].need = 0.1;
  near(sim.fly(late).deals[0].money, 0.5);
  assert.equal(late.deals[0].strikes, 0);
  sim.flyYear(never);
  assert.equal(never.deals[0].strikes, 1, 'one a year, not one a flight');
});

test('a save from halfway through a year carries on, and a bent one flies the year again', () => {
  const game = airline();
  sim.fly(game);
  const again = sim.completeGame(JSON.parse(JSON.stringify(game)));
  assert.equal(sim.flightName(again), 'fall');
  assert.equal(sim.fly(again).net, sim.fly(game).net);
  const { spring, ...before } = airline(); // from before there were two flights
  assert.equal(sim.flightName(sim.completeGame(before)), 'spring');
  for (const bad of [7, 'x', {}, { year: 1979, people: 1, lines: {}, routes: {} }, { year: 1980, people: 1, lines: { Routes: 'lots' }, routes: {} }])
    assert.equal(sim.completeGame({ ...before, spring: bad }).spring, null);
});
