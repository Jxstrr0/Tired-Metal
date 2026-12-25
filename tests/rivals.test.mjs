// Other airlines, and selling them your designs.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const GOOD = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 0.85 }); // flies to gravel and river
const plane = (id, route, d = {}) => ({ id, d: { ...GOOD, ...d }, mk: 1, built: 1988, route, tired: 0, out: 0 });
const airline = (planes, more = {}) => ({ ...sim.newGame(), year: 1990, mk: 1, planes, ...more });
const line = (game, id) => sim.forecast(game, game.year, [sim.place(id)])[0];
const against = (planes, kmh = 450) => {
  const game = airline(planes);
  sim.arrive(game, 'sundog', 'river', 1990, { kmh });
  return game;
};
const share = (game) => sim.contest(game, line(game, 'river')).share;

test('a rival takes part of the crowd, never all of it, and only once it has arrived', () => {
  const game = against([plane(1, 'river')]),
    free = line(airline([plane(1, 'river')]), 'river').want;
  assert.ok(Math.abs(line(game, 'river').want - free * (1 - share(game))) < 1e-6);
  assert.ok(share(game) > 0.05 && share(game) < 0.45);
  game.rivals[0].from = 1991;
  assert.equal(line(game, 'river').want, free);
});
test('faster planes, more flights and a good name all win people back', () => {
  const base = share(against([plane(1, 'river')]));
  assert.ok(share(against([plane(1, 'river', { hp: 1700 })])) < base, 'faster');
  assert.ok(share(against([plane(1, 'river'), plane(2, 'river')])) < base, 'more often');
  assert.ok(share(against([plane(1, 'river')], 700)) > base, 'a faster rival');
  const hated = against([plane(1, 'river')]);
  hated.name = 0.6;
  assert.ok(share(hated) > base, 'a bad name');
});
test('a rival that keeps losing leaves, and stays away for a while', () => {
  const game = against(
    [1, 2, 3, 4].map((id) => plane(id, 'river')),
    250,
  );
  const news = [];
  for (let i = 0; i < 5; i++, game.year++) news.push(...sim.rivalsYear(game, sim.forecast(game)));
  assert.ok(news.some((n) => n.type === 'left'));
  assert.equal(sim.rivalAt(game, 'river'), null);
  assert.ok(game.quiet.river > game.year);
});
test('rivals leave a small airline alone, and give a year of warning', () => {
  const small = airline([plane(1, 'river'), plane(2, 'gravel')]);
  for (let i = 0; i < 20; i++) sim.rivalsYear(small, sim.forecast(small));
  assert.equal(small.rivals.length, 0);
  const big = airline(['river', 'gravel', 'point', 'ice', 'ridge'].map((r, i) => plane(i, r)));
  let came;
  for (let i = 0; i < 30 && !came; i++) came = sim.rivalsYear(big, sim.forecast(big)).find((n) => n.type === 'coming');
  assert.equal(came.s.from, big.year + 2, 'the year being flown, then one to get ready');
});

const order = (more = {}) => ({
  ...{ id: 'o', who: 'tamarack', place: 'river', n: 3, asks: [{ key: 'seats', min: 20 }], made: 1990, until: 1992 },
  ...more,
});
test('an order is only happy with a plane that can do the job', () => {
  assert.ok(sim.answers(order(), GOOD).ok);
  assert.equal(sim.answers(order({ asks: [{ key: 'seats', min: 40 }] }), GOOD).why, 'too few seats');
  assert.equal(sim.answers(order({ asks: [{ key: 'price', max: 1 }] }), GOOD).why, 'too dear');
  assert.ok(!sim.answers(order({ place: 'shore' }), GOOD).ok);
});
test('a longer promise pays more, and the plane turns up there flying your design', () => {
  const game = airline([plane(1, 'river')]),
    o = order(),
    fees = sim.PROMISES.map((x) => sim.promiseFee(o, GOOD, x));
  assert.ok(fees[0] < fees[1] && fees[1] < fees[2]);
  game.orders = [o];
  sim.sellTo(game, o, game.planes[0], sim.PROMISES[1]);
  assert.ok(Math.abs(game.cash - 10 - fees[1]) < 1e-9);
  assert.equal(game.orders.length, 0);
  const s = sim.rivalAt(game, 'river');
  assert.equal(s.kmh, Math.round(sim.stats(GOOD).kmh));
  assert.equal(game.sold.find((x) => x.id === s.sold).mk, 1);
});
const sold = (d, years) => {
  const game = airline([plane(1, 'river', d)]),
    o = order();
  sim.sellTo(game, o, game.planes[0], { years, fee: 0.1 });
  const news = [];
  for (let i = 0; i < years && !news.length; i++, game.year++) news.push(...sim.salesYear(game));
  return { game, news, x: game.sold[0] };
};
test('metal that gives out early comes back to you, and tells your mechanics where to look', () => {
  const { game, news, x } = sold({ frame: 0.6, span: 27 }, 15);
  assert.equal(news[0].type, 'cracked');
  assert.equal(sim.troubled(game), x);
  assert.ok(game.weak[1][x.trouble]);
});
test('metal that lasts gets you a better name', () => {
  const { game, news } = sold({ frame: 1.8, span: 20, hp: 900 }, 5);
  assert.equal(news[0].type, 'kept');
  assert.equal(sim.troubled(game), null);
});
test('pay, share it, or walk away: each costs something different', () => {
  const after = (how) => {
    const { game, x } = sold({ frame: 0.6, span: 27 }, 15),
      had = game.cash;
    sim.answerFor(game, x, how);
    assert.equal(sim.troubled(game), null);
    return { paid: had - game.cash, name: game.name, cross: game.cross.tamarack || 0 };
  };
  const all = after('all'),
    half = after('half'),
    none = after('none');
  assert.ok(all.paid > half.paid && half.paid > 0 && none.paid === 0);
  assert.ok(all.name > half.name && half.name > none.name);
  assert.ok(!all.cross && half.cross < none.cross);
});
test('the longest promise never pays enough to sell bad metal', () => {
  const { game, x } = sold({ frame: 0.6, span: 27 }, 15);
  assert.ok(sim.troubleBill(x) > sim.promiseFee(order(), game.planes[0].d, sim.PROMISES.at(-1)));
});
test('orders can be met, and are open to everyone who might build for them', () => {
  let made = 0;
  for (let seed = 1; seed < 40; seed++) {
    const game = airline([plane(1, 'river')], { seed, year: 1996 }),
      o = sim.makeOrder(game);
    if (!o) continue;
    made++;
    assert.ok(o.n >= 2 && o.asks.length === 2 && sim.askWords(o));
    const checks = sim.askChecks(sim.orderBrief(o))(GOOD, sim.stats(GOOD));
    assert.deepEqual(
      checks.map((c) => c.id),
      ['ask', 'ask1'],
    );
  }
  assert.ok(made > 10, `only ${made} orders`);
});
test('an old save gets quiet skies to start with', () => {
  const { rivals, orders, sold: s, quiet, cross, ...old } = airline([plane(1, 'river')]);
  const game = sim.completeGame(old);
  assert.deepEqual([game.rivals, game.orders, game.sold], [[], [], []]);
  assert.ok(sim.flyYear(game).rivals);
});
