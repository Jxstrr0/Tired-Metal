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

test('what a plane adds is measured without it, not with it as a free standby', () => {
  const game = airline([plane('river', { out: 0.6 }), plane('river')]),
    p = game.planes[1],
    profit = () => sim.forecast(game, game.year, [sim.place('river')])[0].profit,
    withIt = profit();
  game.planes = [game.planes[0]];
  const without = profit();
  game.planes.push(p);
  assert.ok(Math.abs(sim.placeValue(game, p, 'river').adds - (withIt - without)) < 1e-9);
});

test('a move or a sale is counted with its contracts', () => {
  const big = { ...GOOD, seats: 30 },
    o = { id: 'x', kind: 'team', place: 'river', key: 'seats', need: 30, pay: 3, fine: 3.6, from: 1988, until: 1992, strikes: 0 },
    game = airline([plane('river', { d: big }), plane('river')], { deals: [o] }),
    [holder, other] = game.planes;
  assert.ok(sim.changeBy(game, holder, null) < sim.changeBy(game, other, null) - 5);
  assert.deepEqual(sim.breaks(game, holder, null), [o]);
  assert.deepEqual(sim.breaks(game, holder, { route: 'gravel' }), [o]);
  assert.deepEqual(sim.breaks(game, other, null), []);
  assert.ok(Math.abs(sim.changeBy(game, holder, { route: 'river' })) < 1e-9);
});

test('a repair to one plane is not copied to the next one built', () => {
  const game = airline([], { cash: 100 }),
    worn = { ...GOOD, brace: 1, grown: 2.8 };
  sim.buy(game, worn, 1, 1);
  assert.equal(game.planes[0].d.brace, 0);
  assert.equal(game.planes[0].d.grown, 0);
  assert.equal(sim.newest(game, worn).grown, 0);
  assert.equal(sim.newest(game, worn).brace, 0);
});

test('reading about another part keeps what the tests taught', () => {
  const game = airline([], { mk: 0 }),
    d = sim.joinFamily(game, { ...GOOD });
  sim.learnWeight(game, d);
  sim.learnStrength(game, d, 9, true);
  const skin = sim.joinFamily(game, { ...d, skin: 'bonded' });
  assert.notEqual(skin.fam, d.fam);
  const back = sim.joinFamily(game, { ...skin, skin: d.skin });
  assert.equal(back.fam, d.fam);
  assert.deepEqual(sim.known(game, back).strong, sim.known(game, d).strong);
});

test('a change that starts a clean sheet says what that costs, without starting one', () => {
  const game = airline([], { mk: 0 }),
    d = sim.joinFamily(game, { ...GOOD });
  sim.built(game, d);
  const was = JSON.stringify(game);
  assert.equal(sim.newSheetCost(game, d, { ...d, seats: d.seats + 1 }), 0);
  assert.ok(sim.newSheetCost(game, d, { ...d, skin: 'bonded' }) > 0);
  assert.equal(JSON.stringify(game), was);
});

test('a drilled crack that a storm could still finish stays on the list', () => {
  const game = airline([plane('gravel', { d: { ...GOOD, frame: 1.4 } })]),
    p = game.planes[0],
    g = sim.metal(p).wing;
  Object.assign(g, { crack: 160, found: true, drilled: true, hold: 2 });
  assert.ok(sim.yearsFor(game, p, 'wing')[0] < 1);
  assert.ok(sim.worry(game, p).level > 0);
  Object.assign(g, { crack: 4 });
  assert.equal(sim.worry(game, p).level, 0);
});

test('a year is two flights: what you expect counts each one', () => {
  const o = { id: 'x', kind: 'clinic', place: 'river', key: 'limit', need: 1, pay: 2, fine: 2.4, from: 1988, until: 1992, strikes: 0 },
    game = airline([plane('river', { d: { ...GOOD, frame: 1.4 }, out: 0.25 })], { deals: [o] });
  const flights = sim.expected(game, sim.FLIGHT) + sim.expected({ ...game, spring: {}, planes: [{ ...game.planes[0], out: 0 }] }, sim.FLIGHT);
  assert.ok(Math.abs(sim.expected(game) - flights) < 1e-9);
});

test('the last year offers no job that would start after it, and no fuel past it', () => {
  const game = airline([plane('river')], { year: sim.END_YEAR, offers: [{ kind: 'team', made: sim.END_YEAR }] });
  sim.newOffers(game);
  assert.deepEqual(game.offers, []);
  assert.equal(sim.lockOffer(game).until, sim.END_YEAR + 1);
});

test('a jet with fat tires is told the engines are the trouble', () => {
  const c = sim.checks({ ...GOOD, engine: 'jet1', fat: true }, sim.place('gravel')).find((c) => c.id === 'tires');
  assert.equal(c.ok, false);
  assert.match(c.short, /swallow gravel/);
});
