// How big every airline is, and who's the biggest.  node --test tests/companies.test.mjs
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
const you = (game) => sim.yourRank(game).me;

test('the parts add up to the size, and everything you can grow makes you bigger', () => {
  const game = airline(3),
    { parts, size } = you(game);
  assert.equal(size, Object.values(parts).reduce((a, n) => a + n, 0));
  assert.ok(you({ ...game, cash: game.cash + 10 }).size >= size + 10);
  assert.ok(you({ ...game, sold: [{ n: 3 }] }).size === size + 6);
  assert.ok(you({ ...game, planes: game.planes.map((p) => ({ ...p, route: null })) }).size < size, 'parked planes');
  assert.equal(you({ ...game, cash: -500 }).parts.worth, 0, 'never less than nothing');
});
test('everyone is written down once a year, and the book matches the list', () => {
  const game = airline(12);
  assert.deepEqual(game.sizes.map((s) => s.year), game.log.map((y) => y.year));
  for (const { who, size } of sim.standings(game)) assert.ok(Math.abs(size - game.sizes.at(-1)[who]) <= 1, who);
  const { place, of } = sim.yourRank(game);
  assert.deepEqual([place, of], [sim.rankIn(game, 1991).place, sim.rankIn(game, 1991).of]);
  assert.equal(of, 4);
});
test("keeping track of the others never touches your money or your luck", () => {
  const game = airline(1),
    { cash, seed } = game;
  game.firms = {};
  sim.standings(game);
  sim.sizesYear(game);
  assert.deepEqual([game.cash, game.seed], [cash, seed]);
});
test('a rival you see off gets smaller', () => {
  const a = airline(8),
    b = structuredClone(a);
  sim.sizesYear(a);
  sim.sizesYear(b, [{ type: 'left', s: { who: 'nickel' } }]);
  assert.ok(b.firms.nickel < a.firms.nickel * 0.95);
  assert.equal(b.firms.tamarack, a.firms.tamarack);
});
test('an airline from before sizes were kept carries on, with the same rivals it would have had', () => {
  const game = airline(9),
    { firms, sizes, on, ...before } = structuredClone(game);
  const old = sim.completeGame(before);
  for (const who in firms) assert.ok(Math.abs(old.firms[who] - firms[who]) < 1e-9, who);
  assert.equal(old.sizes.length, sizes.length);
  assert.ok(old.sizes.every((s) => s.guess));
  assert.ok(Math.abs(old.sizes.at(-1).you - sizes.at(-1).you) <= 2);
  assert.equal(old.seen.longer, false);
  assert.deepEqual(sim.completeGame(structuredClone(old)), old, 'the second time changes nothing');
});
test('one that finished in 2025 can fly again, and one that carries on past the ending stops for good later', () => {
  const { firms, sizes, on, ...done } = airline(2);
  const old = sim.completeGame({ ...done, year: 2026, log: [...done.log, { year: 2025, net: 1, people: 9 }] });
  assert.ok(old.year <= sim.lastYear(old));
  assert.equal(sim.lastYear({ ...old, on: true }), sim.LAST_YEAR);
  const year = old.year;
  sim.flyYear(old);
  assert.equal(old.sizes.at(-1).year, year);
});
test('a bent save gets its rivals worked out again', () => {
  const game = airline(3);
  for (const bad of [{ firms: { nobody: 4 } }, { firms: { tamarack: 'x' } }, { sizes: [null] }, { sizes: [{ year: 1980, you: 'x' }] }]) {
    const fixed = sim.completeGame({ ...structuredClone(game), ...bad });
    assert.ok(sim.goodSizes(fixed) && fixed.firms.tamarack > 0);
  }
});
test('passing somebody is noticed, both ways', () => {
  const sizes = [{ year: 1, you: 5, tamarack: 9, nickel: 3 }, { year: 2, you: 10, tamarack: 9, nickel: 11, sundog: 1 }];
  assert.deepEqual(sim.overtaken({ sizes }), { passed: ['tamarack'], passedBy: ['nickel'] });
  assert.deepEqual(sim.overtaken({ sizes: [] }), { passed: [], passedBy: [] });
});
test('the others grow for the whole game and never disappear', () => {
  for (const era of [3, 77, 4021]) {
    const game = { ...sim.newGame(), era, year: sim.LAST_YEAR + 1 };
    game.log = Array.from({ length: 121 }, (_, i) => ({ year: 1980 + i, net: 0, people: 0 }));
    sim.catchUp(game);
    for (const who of ['tamarack', 'nickel', 'sundog']) {
      const at = (y) => game.sizes.find((s) => s.year === y)[who];
      assert.ok(at(1995) > 30 && at(2050) > at(1995) && Number.isFinite(at(2100)), who);
    }
  }
});
