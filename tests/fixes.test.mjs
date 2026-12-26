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

test('a refit that grounds a plane leaves it parked, not stuck on a route', () => {
  const game = airline([plane('gravel')], { year: 2022, cash: 100, tech: sim.TECH.map((t) => t.id) }),
    p = game.planes[0];
  p.d = { ...p.d, engine: 'q90' };
  const short = sim.refits(game, p.d).find((f) => !sim.fit(f.d, sim.place('gravel')).ok);
  assert.ok(short, 'some refit should be too much for the gravel strip');
  sim.doRefit(game, [p], short.slot, short.to);
  assert.equal(p.route, null);
});

test('planes sold to a rival start with new metal, not their paint wear', () => {
  const game = airline([], { sold: [{ id: 1, who: Object.keys(sim.RIVALS)[0], place: 'gravel', n: 2, mk: 1, d: { ...GOOD, frame: 1.4 }, sold: 1988, until: 2003, fee: 1 }] });
  sim.salesYear(game);
  assert.ok(game.sold[0].metal.wing.worn < 0.5, `wing worn ${game.sold[0].metal.wing.worn}`);
});

test('the showroom judges the plane they will build, without your repair braces', () => {
  const game = airline([]),
    who = Object.keys(sim.RIVALS)[0],
    o = { who, place: 'gravel', n: 2, asks: [{ key: 'lasts', min: Math.ceil(sim.lasts(GOOD, sim.place('gravel'))) + 1 }] },
    braced = { ...GOOD, brace: 1 };
  assert.deepEqual(sim.theirYears(game, o, braced), sim.theirYears(game, o, GOOD));
  assert.deepEqual(sim.answers(o, braced), sim.answers(o, GOOD));
});

test('the plane you just built is in its own family, even after a long way from the first test', () => {
  const game = airline([], { mk: 0 }),
    first = sim.joinFamily(game, { ...GOOD }),
    f = sim.familyOf(game, first);
  sim.learnWeight(game, first);
  const built = sim.joinFamily(game, { ...first, span: first.span * 1.3 });
  assert.equal(built.fam, f.id);
  sim.built(game, built);
  assert.equal(sim.joinFamily(game, built, f).fam, f.id);
});
