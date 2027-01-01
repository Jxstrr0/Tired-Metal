// The tech tree, refits and the years.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const rich = (year, tech = []) => ({ ...sim.newGame(), year, cash: 500, tech });
// the same with one plane on a route
const flying = (year, tech) => {
  const game = rich(year, tech);
  sim.buy(game, sim.completeDesign({}), 1, 1);
  Object.assign(game.planes[0], { route: 'river', out: 0 });
  return game;
};

test('every tech item leads somewhere real', () => {
  const ids = sim.TECH.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of sim.TECH) {
    assert.ok(
      sim.BRANCHES.some((b) => b.id === t.branch),
      t.id,
    );
    for (const n of t.needs || []) assert.ok(sim.tech(n).year <= t.year, `${t.id} needs ${n}, which comes later`);
    for (const g of t.gives || []) {
      const [slot, part] = g.split(':');
      assert.ok(sim.SLOTS[slot][part], `${t.id} gives ${g}, which doesn't exist`);
    }
    assert.ok(t.what && t.catch, `${t.id} needs both sides of the trade`);
  }
});

test('you can only start what somebody could build by then, once, with the money', () => {
  const game = flying(1990);
  game.year = 1989;
  assert.equal(sim.startWork(game, 'q90'), false, 'too soon');
  game.year = 1990;
  assert.equal(sim.startWork({ ...game, cash: 0.1 }, 'q90'), false, 'too poor');
  assert.equal(sim.startWork({ ...game, planes: [] }, 'q90'), false, 'nothing flying to pay for it');
  assert.equal(sim.startWork(game, 'q90'), true);
  assert.equal(sim.startWork(game, 'q90'), false, 'already at it');
  assert.ok(!sim.choices(game, 'engine').includes('q90'), 'not yet');
  sim.flyYear(game);
  assert.ok(sim.choices(game, 'engine').includes('q90'), 'ready the year it comes out');
  assert.equal(sim.startWork(game, 'q90'), false, 'already owned');
  assert.ok(sim.techCost(sim.tech('q90'), 2000) < sim.techCost(sim.tech('q90'), 1991), 'waiting is cheaper');
});

test('a design is blocked until you own its parts', () => {
  const d = sim.completeDesign({ engine: 'q90' });
  assert.match(sim.blocked(rich(1995), d), /Q-90/);
  assert.equal(sim.blocked(rich(1995, ['q90']), d), '');
  assert.match(sim.blocked(rich(2015, ['carbon', 'slim']), sim.completeDesign({ wing: 'slim' })), /carbon/);
});

test('a strong frame takes several refits, and a light one struggles with its first', () => {
  const game = rich(1995, ['q90', 'glass']),
    fit = (frame, more) => sim.refit(game, sim.completeDesign({ frame, ...more }), 'engine', 'q90');
  assert.equal(fit(1.5).d.hp, 1050);
  assert.ok(fit(0.7).d.hp < 1050 && fit(0.7).out > fit(1.5).out);
  assert.equal(fit(1.25).level, 2);
  assert.equal(fit(1.25, { grown: 2 }).level, 1, 'earlier refits used up the room');
  assert.ok(!sim.refit(game, sim.completeDesign({}), 'skin', 'carbon').ok, 'new metal means a new plane');
  assert.ok(!sim.refit(game, sim.completeDesign({ engine: 'q90' }), 'engine', 't80').ok, 'no going backwards');
});

test('a refit costs money and makes the plane younger', () => {
  const game = rich(1991, ['q90']);
  game.planes = [{ id: 1, mk: 1, built: 1981, route: null, d: sim.completeDesign({ frame: 1.4 }) }];
  sim.doRefit(game, game.planes, 'engine', 'q90');
  const [p] = game.planes;
  assert.equal(p.d.engine, 'q90');
  assert.ok(game.cash < 500 && p.out > 0);
  assert.equal(sim.age(p, 1991), 5);
});

test('inventions cost a small airline less than half, and the price climbs with the fleet', () => {
  const t = sim.tech('fan2'),
    price = (n) => sim.techCost(t, t.year, { planes: Array.from({ length: n }, () => ({})) });
  assert.equal(price(1), price(6));
  assert.ok(price(1) > t.cost * 0.4 && price(1) < t.cost / 2);
  assert.ok(price(9) > price(6) && price(9) < price(12));
  assert.equal(price(12), t.cost);
});

test('work is paid for in parts, waits when money is short, and never borrows', () => {
  const game = flying(1992, ['jet1']),
    price = sim.techCost(sim.tech('fan2'), 1992, game),
    { cash } = game;
  assert.ok(sim.startWork(game, 'fan2'));
  const [w] = game.works,
    part = price / w.of;
  assert.ok(Math.abs(cash - game.cash - part) < 1e-9, 'only the first part');
  sim.doWorks(game); // one flight
  game.cash = part; // enough for it, and nothing left to fly on
  sim.payWorks(game);
  assert.ok(sim.stalled(game) && game.cash === part);
  sim.doWorks(game);
  assert.equal(w.done, 1, 'nothing happens while it waits, and nothing is lost');
  sim.putAside(game, 'fan2');
  assert.ok(!sim.stalled(game));
  game.cash = 50;
  sim.payWorks(game);
  assert.equal(w.paid, 1, 'on hold costs nothing');
  assert.ok(sim.carryOn(game, 'fan2') && w.paid === 2);
  const report = sim.fly(game);
  sim.fly(game);
  assert.deepEqual([report.made, game.tech, game.works, game.made], [[], ['jet1', 'fan2'], [], ['fan2']]);
  const spent = Object.values(game.spent).reduce((a, y) => a + (y['New tech'] || 0), 0);
  assert.ok(Math.abs(spent - price) < 1e-9, 'you pay what the shop says');
});

test('only so many at once, and one on hold makes room', () => {
  const game = flying(1990);
  const ids = ['glass', 'flaps', 'probe'];
  assert.deepEqual(ids.map((id) => sim.startWork(game, id)), [true, true, false]);
  assert.equal(sim.cantWork(game, sim.tech('probe')), 'full');
  sim.putAside(game, 'flaps');
  assert.ok(sim.startWork(game, 'probe'));
  assert.equal(sim.carryOn(game, 'flaps'), false);
});

test('a save keeps its work, and a broken or strange one is left out', () => {
  const game = flying(1990);
  sim.startWork(game, 'glass');
  const back = sim.completeGame(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(back.works, game.works);
  const bad = (works) => sim.completeGame({ ...JSON.parse(JSON.stringify(game)), works }).works;
  assert.deepEqual(bad('<b>'), []);
  assert.deepEqual(bad([null, { id: 'nope', price: 1, of: 2, paid: 1, done: 0 }, { id: 'glass', price: 'x', of: 2, paid: 1, done: 0 }, { id: 'glass', price: 1, of: 2, paid: 2, done: 2 }]), []);
  const old = JSON.parse(JSON.stringify(rich(2005, ['glass', 'jet1'])));
  delete old.works;
  delete old.made;
  const ours = sim.completeGame(old);
  assert.deepEqual([ours.works, ours.made, ours.tech], [[], [], ['glass', 'jet1']], 'an older airline keeps what it owns');
});

test('new metal brings the yearly upkeep down', () => {
  const game = rich(2000),
    p = { id: 1, mk: 1, built: 1980, route: null, d: sim.completeDesign({}) };
  game.planes = [p];
  sim.newMetal(game, p);
  assert.equal(sim.age(p, 2000), 12);
});

test('the years work for any span, and asking twice gives the same answer', () => {
  for (const era of [0, 11, 98765])
    for (let year = 1970; year < 2080; year++) {
      const m = sim.market({ era }, year);
      for (const k of ['fuel', 'people', 'fare', 'loan']) assert.ok(m[k] > 0 && m[k] < 60, `${k} in ${year}`);
      assert.deepEqual(m, sim.market({ era }, year));
    }
});

test('fuel bought ahead holds its price until it runs out', () => {
  const game = rich(2006);
  game.lock = sim.lockOffer(game);
  assert.equal(sim.market(game, 2008).fuel, game.lock.price);
  assert.equal(sim.market(game, 2009).fuel, sim.fuelPrice(2009, game));
});

test('airports charge heavy planes more, and a jet burns extra on short hops', () => {
  const r = sim.place('river'),
    year = (d) => sim.planeYear({ d: sim.completeDesign(d), built: 2000 }, r, 2000, 100);
  assert.ok(year({ frame: 1.6 }).fees > year({ frame: 0.8 }).fees);
  const short = { ...r, dist: 200 },
    long = { ...r, dist: 1200 },
    share = (place) => {
      const fuel = (engine) =>
        sim.planeYear({ d: sim.completeDesign({ engine }), built: 2000 }, place, 2000, 1e4, 4).fuel;
      return fuel('fan2') / fuel('q90');
    };
  assert.ok(share(short) > share(long) * 1.2);
});

test('what counts as fast goes up over the years', () => {
  const pay = (year) => sim.speedPay(sim.place('money'), 600, sim.market(null, year).usual);
  assert.ok(pay(1993) > pay(2010));
});

test('something new in the shop is only new until you have been in', () => {
  const game = rich(1984),
    ids = () => sim.newInShop(game).map((t) => t.id);
  assert.ok(ids().includes('jet1'));
  game.seen.shop = 1984;
  assert.deepEqual(ids(), []);
  game.year = 1987;
  assert.ok(ids().includes('probe') && !ids().includes('jet1'));
  game.tech.push('probe');
  assert.ok(!ids().includes('probe'), 'nothing you own is new');
});

test('prices and crowds stay sensible long after the last year that counts', () => {
  const end = sim.market(null, sim.END_YEAR);
  for (let year = sim.END_YEAR; year <= 2100; year++) {
    const m = sim.market({ era: 5 }, year);
    assert.ok(m.fare > end.fare * 0.9 && m.fare <= end.fare, `fares in ${year}`);
    assert.ok(m.people / m.slump < end.people * 1.4, `people in ${year}`);
    assert.ok(m.fuel > 0.3 && m.fuel < 6, `fuel in ${year}`);
    assert.ok(m.landing < end.landing * 1.3, `airport fees in ${year}`);
  }
});
