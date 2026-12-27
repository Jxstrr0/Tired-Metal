// Which plane is which, and why a route makes more or less than the year before.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const design = () => sim.completeDesign({ seats: 20, span: 26, hp: 1300, frame: 1.6 });
function airline(n = 2, place = 'gravel') {
  const game = { ...sim.newGame(), cash: 200 };
  sim.buy(game, design(), n, 1);
  game.mk = 1;
  for (const p of game.planes) Object.assign(p, { route: place, out: 0 });
  return game;
}
const row = (game, id = 'gravel') => sim.forecast(game).find((t) => t.r.id === id);

test('every plane has a name of its own, and keeps it', () => {
  const game = airline(3);
  assert.deepEqual(game.planes.map(sim.planeName), ['Mk\u00a01A', 'Mk\u00a01B', 'Mk\u00a01C']);
  sim.sell(game, game.planes[0]);
  sim.buy(game, design(), 1, 1);
  assert.deepEqual(game.planes.map(sim.planeName), ['Mk\u00a01B', 'Mk\u00a01C', 'Mk\u00a01D']);
  assert.equal(sim.planeName({ mk: 1, tail: 27 }), 'Mk\u00a01AB');
  assert.equal(sim.mkNames(game.planes), 'Mk\u00a01B, 1C and 1D');
  assert.equal(sim.mkNames(game.planes, 2), '3 planes');
});

test('planes from an older save get letters, and no past years', () => {
  const game = airline(2);
  for (const p of game.planes) delete p.tail;
  delete game.flew;
  const loaded = sim.completeGame(structuredClone(game));
  assert.deepEqual(loaded.planes.map(sim.planeName), ['Mk\u00a01A', 'Mk\u00a01B']);
  assert.deepEqual(loaded.flew, []);
  assert.deepEqual(sim.completeGame({ ...game, flew: [{ year: 1980, lines: {}, places: { gravel: { made: '<b>' } } }] }).flew, []);
});

test('two planes alike on one route earn the same', () => {
  const game = airline(3),
    [a, b, c] = sim.planeBooks(game).map((x) => x.profit);
  assert.ok(Math.abs(a - b) < 1e-9 && Math.abs(b - c) < 1e-9);
  const t = row(game);
  assert.ok(Math.abs(t.carried - Math.min(t.want, t.room)) < 1e-6);
});

test('a flown year is kept, and adds up to the report', () => {
  const game = airline(1);
  sim.fly(game);
  const old = { ...sim.completeGame(structuredClone(game)) };
  assert.ok(old.spring.places.gravel, 'a save halfway through keeps its spring');
  const report = sim.fly(game);
  assert.equal(game.flew.length, 1);
  assert.ok(Math.abs(game.flew[0].places.gravel.made - report.routes.find((t) => t.r.id === 'gravel').profit) < 1e-9);
  sim.flyYear(game);
  sim.flyYear(game);
  assert.deepEqual(game.flew.map((y) => y.year), [1981, 1982]);
  assert.ok(sim.goodFlew(JSON.parse(JSON.stringify(game.flew))));
});

test('it finds what really changed', () => {
  const game = airline(1),
    was = sim.facts(game, sim.forecast(game), 1).gravel;
  const after = (change) => {
    const next = structuredClone(game);
    change(next);
    return sim.compare(was, sim.facts(next, sim.forecast(next), 1).gravel);
  };
  const id = (c) => c.reasons[0]?.id;
  const away = after((g) => (g.planes[0].out = 0.4));
  assert.equal(id(away), 'away');
  assert.ok(Math.abs(away.reasons[0].amount - away.change) < Math.abs(away.change) * 0.1);
  assert.equal(id(after((g) => (g.lock = { price: 3, until: 1990 }))), 'fuel');
  assert.equal(id(after((g) => (g.name = 0.5))), 'trust');
  const joined = after((g) => sim.buy(g, design(), 1, 1) ?? Object.assign(g.planes[1], { route: 'gravel', out: 0 }));
  assert.deepEqual(joined.reasons[0].names, ['Mk\u00a01B']);
});

// One place's year, with these planes: { name: [made, here, away, built] }
const year = (planes, more = {}) => {
  const list = Object.entries(planes).map(([name, [made, here = 1, away = 0, built = 0]], i) => [name, { name, made, here, away, built }]);
  const made = list.reduce((a, [, p]) => a + p.made, 0);
  return { part: 1, made, income: made + 10, fuel: 5, burn: 5, fees: 1, care: 4, carried: 100, lost: 0, rival: 0, trust: 1, fare: 1, style: 1, pace: 1, planes: Object.fromEntries(list), ...more };
};

test('planes that came get the credit, not one that happened to leave', () => {
  const c = sim.compare(year({ A: [1], B: [2, 0.5, 0.3, 0.3], C: [2, 0.5, 0.3, 0.3] }), year({ B: [9], C: [8] }));
  assert.deepEqual([c.reasons.length, c.reasons[0].id, c.reasons[0].names], [1, 'more', ['B', 'C']]);
  const lost = sim.compare(year({ A: [5], B: [2] }), year({ B: [2.5] }));
  assert.deepEqual([lost.reasons[0].id, lost.reasons[0].names, lost.reasons[0].gone], ['less', ['A'], true]);
});

test('being built is not time in the hangar', () => {
  const game = airline(1);
  sim.flyYear(game);
  sim.buy(game, design(), 1, 1);
  const p = game.planes[1];
  p.route = 'gravel';
  assert.ok(sim.beingBuilt(p));
  const now = sim.facts(game, sim.forecast(game), 1).gravel.planes[p.id];
  assert.equal(now.away, now.built);
  sim.flyYear(game);
  assert.ok(!sim.beingBuilt(p) && !p.making);
  const c = sim.compare(year({ A: [3], B: [1, 1, 0.3, 0.3] }, { lost: 20 }), year({ A: [3], B: [3] }));
  assert.deepEqual([c.reasons[0].id, c.reasons[0].names], ['more', ['B']]);
});

test('the biggest money changes are always listed', () => {
  const game = airline(1);
  game.flew = [
    { year: 1980, lines: {}, places: { gravel: year({ A: [50] }), river: year({ B: [2] }) } },
    { year: 1981, lines: {}, places: { gravel: year({ A: [43] }), river: year({ B: [0.3] }) } },
  ];
  assert.deepEqual(sim.changes(game).map((c) => c.id), ['gravel', 'river']);
});

test('the reason is still there in fall', () => {
  const game = airline(1);
  sim.flyYear(game);
  game.name = 0.5;
  assert.ok(sim.ahead(game, sim.forecast(game)).gravel.change < 0);
  sim.fly(game);
  assert.ok(sim.isFall(game));
  const c = sim.ahead(game, sim.forecast(game)).gravel;
  assert.ok(c.change < 0 && c.reasons.length);
});

test('years kept by an older version still load', () => {
  const game = airline(1);
  sim.flyYear(game);
  const old = structuredClone(game);
  for (const x of Object.values(old.flew[0].places.gravel.planes)) delete x.here, delete x.built;
  assert.equal(sim.completeGame(old).flew[0].places.gravel.planes[1].here, 1);
});

test('an engine going out of date never cuts the fares all at once', () => {
  const d = design(),
    until = sim.engineOf(d).until;
  for (let y = until - 1; y < until + 20; y++) assert.ok(sim.fashion(d, y) - sim.fashion(d, y + 1) < 0.041);
});
