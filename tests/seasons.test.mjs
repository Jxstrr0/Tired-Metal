// The busy and the quiet half of the year, and the strip that melts.  node --test tests/seasons.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const D = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 1.2, fat: true });
const airline = (routes, more = {}) => ({
  ...sim.newGame(),
  ...{ year: 1988, cash: 30, open: sim.PLACES.map((r) => r.id) },
  planes: routes.map((route, i) => ({ id: i + 1, d: { ...D }, mk: 1, built: 1986, route, tired: 0, out: 0 })),
  ...more,
});
const fall = {}; // game.spring is there once the first flight has been flown
const next = (game, id) => sim.forecast(game, game.year, [sim.place(id)], sim.FLIGHT)[0];
const light = sim.completeDesign({ seats: 18, span: 24, hp: 900, fuel: 1000, frame: 0.9, fat: true }); // the ice holds it

test('a busy half brings more people, and the two halves average out to what the place says', () => {
  for (const r of sim.PLACES) {
    const [a, b] = [null, fall].map((spring) => next(airline([], { spring }), r.id).want),
      year = sim.forecast(airline([]), 1988, [r])[0].want;
    assert.ok(Math.abs((a + b) / 2 - year) < 1e-9, r.id);
    assert.equal(Math.sign(b - a), Math.sign(r.swing || 0), r.id);
  }
});

test('the strip on the ice is only open in the first flight, and its planes stand by after that', () => {
  const game = airline(['ice', 'river'], { deals: [] });
  assert.ok(sim.fit(light, sim.place('ice')).ok && sim.fit(light, sim.place('river')).ok);
  game.planes.forEach((p) => (p.d = { ...light }));
  assert.ok(next(game, 'ice').income > 0);
  game.spring = fall;
  assert.equal(next(game, 'ice').income, 0);
  game.planes[1].out = 0.5; // the other one misses the whole flight
  const t = next(game, 'river');
  assert.equal(t.cover[0]?.p, game.planes[0]);
  const books = sim.planeBooks(game, sim.forecast(game, 1988, undefined, sim.FLIGHT));
  assert.ok(books[0].income > 0, 'what it brought in is counted');
});

test('a plane on the ice route gets a whole year of wear in the one flight it makes', () => {
  const game = airline(['ice'], { deals: [] });
  game.planes[0].d = { ...light };
  const [p] = game.planes,
    worn = () => sim.IDS.map((id) => sim.metal(p)[id].worn),
    start = worn();
  sim.fly(game);
  const spring = worn();
  assert.ok(spring.every((w, i) => w >= start[i]) && spring.some((w, i) => w > start[i]));
  sim.fly(game);
  assert.deepEqual(worn(), spring, 'nothing flies there in summer');
});

test("easing off when it's quiet is kinder to the metal, and earns more with seats to spare", () => {
  const game = airline(Array(6).fill('river')),
    steady = [sim.expected(game), sim.yearsLeft(game, game.planes[0])];
  sim.setPace(game, 'river', 'ease');
  assert.ok(sim.expected(game) > steady[0] && sim.yearsLeft(game, game.planes[0]) > steady[1]);
  assert.equal(sim.paceAt(game, 'river', true), sim.PACES.steady);
  assert.equal(sim.paceAt(game, 'river', false), sim.PACES.easy);
});

test('hangar work in the quiet half costs less than in the busy one', () => {
  const lost = (spring) => {
    const game = airline(['river'], { spring }),
      well = next(game, 'river').profit;
    game.planes[0].out = 0.25;
    return well - next(game, 'river').profit;
  };
  assert.ok(lost(null) < lost(fall));
});
