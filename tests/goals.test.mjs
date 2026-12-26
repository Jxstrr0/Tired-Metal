// Goals: things to aim for, reached once each and remembered.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as sim from '../src/sim/index.js';

const started = () => {
  const game = sim.newGame();
  game.cash = 100;
  sim.buy(game, sim.FIRST_DESIGN, 1, 1);
  return game;
};

test('a goal is news once, in the year it was reached', () => {
  const game = started();
  game.tech.push('fat');
  const first = sim.flyYear(game);
  assert.ok(first.goals.some((g) => g.id === 'tech'));
  assert.equal(game.goals.tech, first.year);
  assert.ok(!sim.flyYear(game).goals.some((g) => g.id === 'tech'));
});

test('an airline saved before goals existed gets past them quietly', () => {
  const old = started();
  old.tech.push('fat');
  sim.flyYear(old);
  delete old.goals;
  const game = sim.completeGame(structuredClone(old));
  assert.ok(game.goals.tech, 'already done');
  assert.ok(!sim.flyYear(game).goals.some((g) => g.id === 'tech'), 'so not news');
});

test('a new airline always has a next goal, and one that has done everything has none', () => {
  const game = sim.newGame();
  assert.ok(sim.nextGoal(game).ask);
  for (const goal of sim.GOALS) game.goals[goal.id] = 1990;
  assert.equal(sim.nextGoal(game), null);
});

test("the next goal is never one you've already got to", () => {
  const game = started();
  sim.buy(game, sim.FIRST_DESIGN, 1, 1);
  game.planes[0].route = sim.PLACES[0].id;
  game.planes[1].route = sim.PLACES[1].id;
  assert.notEqual(sim.nextGoal(game).id, 'two');
});

test('every goal can say how far along it is', () => {
  const game = started();
  assert.equal(new Set(sim.GOALS.map((g) => g.id)).size, sim.GOALS.length);
  for (const goal of sim.GOALS) {
    const { share, words } = sim.progress(game, goal);
    assert.ok(share >= 0 && share <= 1, goal.id);
    assert.doesNotMatch(words, /NaN|undefined/, goal.id);
  }
});

test('there is still something to aim for in the second half', () => {
  const game = started();
  game.year = 2010;
  for (const goal of sim.GOALS.slice(0, sim.GOALS.findIndex((g) => g.id === 'ocean'))) game.goals[goal.id] = 1999;
  assert.ok(sim.nextGoal(game));
});

test('goals change nothing about how the airline does', () => {
  const a = started(),
    b = structuredClone(a);
  for (const goal of sim.GOALS) b.goals[goal.id] = 1980;
  for (let i = 0; i < 5; i++) assert.equal(sim.flyYear(a).net, sim.flyYear(b).net);
});

test('an airline is always called something, and the next thing up is always worth more', () => {
  for (const value of [-5, 0, 10, 24.9, 25, 80, 200, 900]) {
    assert.ok(sim.rankOf(value).name);
    const next = sim.nextRank(value);
    assert.ok(!next || next.least > value);
  }
});
