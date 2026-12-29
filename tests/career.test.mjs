// The look back at the end.  node --test tests/career.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const STRONG = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 1.3 });
function airline(years) {
  const game = sim.newGame();
  sim.buy(game, STRONG, 1, 1);
  sim.assign(game);
  for (let i = 0; i < years; i++) sim.flyYear(game);
  return game;
}

test('the hall remembers a design after its planes are sold', () => {
  const game = airline(3);
  sim.sell(game, game.planes[0]);
  const [h] = sim.lookBack(game).designs;
  assert.deepEqual([h.mk, h.from, h.to, h.d.seats], [1, 1980, 1982, 24]);
  assert.ok(sim.place(h.route));
});

test('people carried add up, and the busiest design is the star', () => {
  const game = airline(2);
  sim.buy(game, { ...STRONG, seats: 20 }, 1, 2);
  sim.assign(game);
  sim.flyYear(game);
  const story = sim.lookBack(game),
    byDesign = story.designs.reduce((a, h) => a + h.people, 0);
  assert.ok(Math.abs(story.people - byDesign) < 3, `${story.people} and ${byDesign}`);
  assert.ok(story.designs.every((h) => h.people <= story.star.people));
  assert.ok(story.best.net >= story.worst.net);
});

test("an ending halfway through a year counts that spring's people", () => {
  const game = airline(2);
  sim.fly(game);
  const story = sim.lookBack(game);
  assert.ok(game.spring.people > 0);
  assert.ok(story.people + 2 >= story.star.people, `${story.people} and ${story.star.people}`);
  assert.equal(story.people, sim.carried(game) + game.spring.people);
});

test('advice fits what went wrong', () => {
  const old = airline(1);
  old.year = 2010;
  assert.match(sim.advice(old), /years old on average/);
  assert.match(sim.advice(airline(2)), /no new tech/);
});

test('an airline saved before the hall existed still gets an ending', () => {
  const { hall, ...before } = airline(2);
  before.log = before.log.map(({ year, net }) => ({ year, net }));
  const story = sim.lookBack(sim.completeGame(before));
  assert.equal(story.designs.length, 1);
  assert.equal(story.star.mk, 1);
  assert.ok(sim.lookBack(sim.newGame()).advice);
});

test('when a missed contract is what sank it, the ending says so', () => {
  const game = airline(2);
  game.cash = -sim.fleetValue(game) - 2;
  assert.doesNotMatch(sim.advice(game), /contract/);
  game.fines = { [game.year]: 6.4 };
  assert.ok(sim.broke(game));
  assert.match(sim.advice(game), /Missed contracts cost you \$6\.4M/);
  game.cash = -sim.fleetValue(game) - 20; // it would have gone under anyway
  assert.doesNotMatch(sim.advice(game), /contract/);
});
test('fines are written down as they come', () => {
  const game = airline(1);
  game.deals = [{ id: 'x', kind: 'team', place: game.planes[0].route, key: 'seats', need: 99, pay: 1, fine: 2, years: 5, from: game.year, until: game.year + 4, strikes: 0 }];
  const { year } = game;
  sim.flyYear(game);
  assert.equal(game.fines[year], 2);
});
