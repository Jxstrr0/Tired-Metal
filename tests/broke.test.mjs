// When an airline with no planes is over, and when it isn't.  node --test tests/broke.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const GOOD = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 0.85 });
const LEAST = sim.completeDesign({ seats: 10, span: 14, hp: 600, fuel: 300, frame: 0.6, fat: false, engine: 'piston' }); // every slider down
// An airline that built `d` once, with none of them left
function grounded(d, more = {}) {
  const game = { ...sim.newGame(), year: 1984, mk: 1, ...more },
    first = sim.joinFamily(game, d);
  sim.built(game, first);
  game.home = first.fam;
  return game;
}
// What the Build screen would charge, or Infinity if it wouldn't build it
function build(game, d) {
  const g = structuredClone(game),
    x = sim.joinFamily(g, d, g.projects.find((f) => f.id === g.home)),
    { sure, maybe } = sim.reach(g, x, sim.openPlaces(g));
  return sure.length + maybe.length ? sim.drawnPrice(x) + sim.engineering(g, x) : Infinity;
}
const at = (game, cash) => ({ ...game, cash });

test('no planes and too little for the cheapest one is the end, and a little more is not', () => {
  const game = grounded(GOOD),
    least = build(game, LEAST);
  assert.ok(Math.abs(sim.cheapestPlane(game) - least) < 1e-9, 'the cheapest is what the Build screen charges for it');
  assert.equal(sim.broke(at(game, least - 0.01)), true);
  assert.equal(sim.broke(at(game, least + 0.01)), false);
});

test('before the first plane, wrecked test planes never end it, and the same price decides', () => {
  const game = sim.newGame(),
    least = build(game, LEAST);
  for (let i = 0; i < 100; i++) sim.spend(game, sim.DRAWING, sim.testCost(game, GOOD));
  assert.equal(sim.broke(game), false);
  assert.equal(sim.broke(at(game, least + 0.01)), false);
  assert.equal(sim.broke(at(game, least - 0.01)), true);
});

test('a place an airline paid for before its year moved still counts as somewhere to fly', () => {
  const r = sim.place('ridge'), // High Notch: 1987 now, 1983 when this airline paid
    climber = sim.completeDesign({ seats: 24, span: 20, hp: 2300, fuel: 900, frame: 0.9, fat: false }),
    game = grounded(climber, { open: [r.id] }),
    LOTS = 99, // anything under this will do, so it only looks at the plane it knows
    cost = (g) => sim.cheapestPlane(g, climber, LOTS, LOTS);
  assert.equal(sim.isOpen(game, r) && !sim.canOpen(game, r), true);
  // the one place left on the map: an airline that hadn't paid would have nowhere to go
  const all = sim.PLACES.splice(0);
  try {
    sim.PLACES.push(r);
    assert.equal(cost(game), sim.drawnPrice(climber));
    assert.equal(cost({ ...game, open: [] }), LOTS);
  } finally {
    sim.PLACES.splice(0, 1, ...all);
  }
});

test('any plane at all keeps it going: being built, in the shop, parked or cracked', () => {
  for (const more of [{ out: 0.3 }, { out: 0.9, route: 'river' }, { standby: true }, { tired: 1 }]) {
    const game = grounded(GOOD, { cash: 0, planes: [{ id: 1, d: GOOD, mk: 1, built: 1984, route: null, tired: 0, out: 0, ...more }] });
    assert.equal(sim.broke(game), false, JSON.stringify(more));
  }
});

test('a plane you already know can be cheaper than a new one, and that counts', () => {
  const small = { ...LEAST, seats: 11 },
    game = grounded(small),
    again = sim.drawnPrice(small);
  assert.ok(again + 0.01 < sim.newSheet(sim.drawnPrice(LEAST)));
  assert.equal(sim.broke(at(game, again + 0.01), small), false);
  assert.equal(sim.broke(at(game, 1.5), small), true);
});

test('an older design on the factory shelf can be ordered again, or a version drawn from it', () => {
  const small = { ...LEAST, seats: 11 },
    game = grounded(small);
  sim.shelve(game, small, 1);
  const again = sim.drawnPrice(small),
    big = sim.joinFamily(game, { ...GOOD, seats: 40 }, null);
  game.mk = 2;
  sim.built(game, big);
  sim.shelve(game, big, 2);
  game.home = big.fam;
  assert.notEqual(big.fam, 1);
  assert.equal(sim.broke(at(game, again + 0.01), big), false);
  const smaller = { ...game, hall: game.hall.slice(1) }; // even if only its family is left
  assert.equal(sim.broke(at(smaller, again + 0.01), big), false);
  assert.equal(sim.broke(at(game, 1.5), big), true);
});

test('selling your last plane says so when it would end the airline', () => {
  const planes = [{ id: 1, d: GOOD, mk: 1, built: 1970, route: 'river', tired: 0.8, out: 0 }],
    game = grounded(GOOD, { cash: 0.5, planes });
  assert.equal(sim.broke(game), false);
  assert.equal(sim.lastHope(game, planes[0]), true);
  assert.equal(sim.lastHope(at(game, 5), planes[0]), false);
  assert.equal(sim.lastHope({ ...game, planes: [...planes, { ...planes[0], id: 2 }] }, planes[0]), false);
});

test('with no planes nothing brings money in, so waiting never helps', () => {
  const job = { id: 'x', kind: 'mine', place: 'river', key: 'daily', need: 5, pay: 3, fine: 3.6, from: 1984, until: 1990, strikes: 0 },
    order = { id: 'o', who: Object.keys(sim.RIVALS)[0], place: 'river', n: 3, asks: [{ key: 'seats', min: 8 }], made: 1984, until: 1986 },
    game = grounded(GOOD, { cash: 1, deals: [job], orders: [order], sold: [{ id: 1, who: order.who, place: 'gravel', n: 2, mk: 1, d: GOOD, sold: 1980, until: 1985, fee: 1 }] });
  assert.deepEqual(sim.showroom(game), []);
  assert.equal(sim.credit(game), 0);
  for (let i = 0; i < 6; i++) {
    const { cash } = game;
    sim.fly(game);
    assert.ok(game.cash < cash);
  }
});

test('with no planes, work on an invention neither starts nor takes money', () => {
  const game = grounded(GOOD, { year: 1990, cash: 3, works: [{ id: 'glass', price: 1, of: 2, paid: 1, done: 1 }] });
  assert.equal(sim.startWork(game, 'probe'), false);
  sim.payWorks(game);
  assert.equal(game.cash, 3);
});

test('having an invention never makes a plane cheaper by more than it costs', () => {
  const small = sim.completeDesign({ seats: 11, span: 18.5, hp: 800, fuel: 500, frame: 0.9, engine: 'hybrid', tip: 'tank' });
  const airlines = [1980, 1984, 1985, 1990, 1996, 2005, 2015, 2025].map((year) => [grounded(GOOD, { year })]);
  airlines.push([grounded(small, { year: 2023, tech: ['hybrid'] }), small]); // owns the newest engine and not the cheap jet
  for (const [game, d] of airlines) {
    const now = sim.cheapestPlane(game, d);
    for (const t of sim.tree().filter((t) => sim.techState(game, t) === 'ready')) {
      const first = sim.cheapestPlane({ ...game, tech: [...game.tech, t.id] }, d) + sim.techCost(t, game.year, game);
      assert.ok(first >= now - 1e-9, `${t.id} in ${game.year}`);
    }
  }
});

test('tapping another engine, or drawing a new version, never puts the cheapest plane out of reach', () => {
  const small = grounded(LEAST, { year: 1986 });
  assert.equal(sim.broke(at(small, 2.6), LEAST), false);
  assert.equal(sim.broke(at(small, 2.6), { ...LEAST, engine: 't80' }), false);

  const engines = sim.TECH.filter((t) => t.gives?.some((g) => g.startsWith('engine:')));
  for (const year of [1986, 1993, 2007, 2025]) {
    const tech = engines.filter((t) => t.year <= year).map((t) => t.id);
    for (const own of [[], tech.slice(0, 1), tech]) {
      const game = { ...sim.newGame(), year, tech: own },
        all = sim.choices(game, 'engine');
      for (const on of all) {
        const d = { ...LEAST, engine: on },
          least = sim.cheapestPlane(game, d);
        for (const to of all) {
          assert.equal(sim.outgrown(game, to, on), false, `${to} is offered with ${on} on in ${year}`);
          assert.ok(sim.cheapestPlane(game, { ...d, engine: to }) <= least + 1e-9, `${on} to ${to} in ${year}`);
        }
        assert.ok(sim.cheapestPlane(game, sim.newest(game, d)) <= least + 1e-9, `a new version of ${on} in ${year}`);
      }
    }
  }
  // An airline with planes still isn't offered engines everyone has moved on from
  const flying = { ...small, planes: [{ id: 1, d: LEAST }] };
  assert.equal(sim.outgrown(flying, 'piston', 't80'), true);
  assert.equal(sim.outgrown(flying, 'piston', 'piston'), false);
});

test('nothing you can draw is cheaper, and asking changes nothing', () => {
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [year, first] of [[1982, GOOD], [1988, { ...LEAST, seats: 13, engine: 't80', build: 'spare' }], [2010, { ...GOOD, seats: 14, tip: 'tank' }]]) {
    const game = grounded(first, { year, tech: sim.TECH.filter((t) => t.year < year - 5).map((t) => t.id) }),
      was = JSON.stringify(game),
      least = sim.cheapestPlane(game, first);
    assert.equal(JSON.stringify(game), was);
    let d = { ...first },
      cost = build(game, d);
    for (let i = 0; i < 1500; i++) {
      const x = { ...d },
        lim = sim.limits(game, d),
        key = Object.keys(lim)[Math.floor(rand() * 5)],
        [lo, hi, step] = lim[key];
      x[key] = +Math.max(lo, Math.min(hi, x[key] + step * Math.round(rand() * 12 - 9))).toFixed(4);
      if (rand() < 0.1) x.build = 'simple';
      if (rand() < 0.1) x.fat = !x.fat;
      if (rand() < 0.1) x.tip = 'plain';
      const now = build(game, x);
      if (now <= cost) [d, cost] = [x, now];
    }
    assert.ok(cost >= least - 1e-9, `${year}: drew one for ${cost}, below ${least}`);
  }
});

test('an old save already past saving is over when it opens, with everything still in it', () => {
  const log = [{ year: 1980, net: 1 }, { year: 1981, net: -3 }],
    old = JSON.parse(JSON.stringify({ year: 1982, cash: 0.39, planes: [], mk: 2, name: 1, seed: 3, log })),
    game = sim.completeGame(old);
  assert.equal(sim.broke(game), true);
  assert.deepEqual(game.log, log);
  assert.equal(sim.lookBack(game).years.length, 2);
});

test('an airline that got past the last year has the real ending, even with no planes', () => {
  assert.equal(sim.broke(grounded(GOOD, { cash: 0.5, year: sim.END_YEAR + 1 })), false);
});

test('a payment that would end an airline with no planes is seen coming, and nothing is paid to find out', () => {
  const least = sim.cheapestPlane(grounded(GOOD)),
    cost = sim.hangarCost(grounded(GOOD)),
    game = at(grounded(GOOD), least + cost - 0.01),
    before = structuredClone(game);
  assert.equal(sim.lastStraw(game, sim.buyHangar), true);
  assert.deepEqual(game, before);
  assert.equal(sim.lastStraw(at(game, least + cost + 0.01), sim.buyHangar), false);
  // what it says is what then happens
  sim.buyHangar(game);
  assert.equal(sim.broke(game), true);
  // paying back a loan counts, and with a plane left nothing does
  const owes = at(grounded(GOOD, { loan: 1 }), least + 0.5);
  assert.equal(sim.lastStraw(owes, (g) => sim.repay(g, 1)), true);
  assert.equal(sim.lastStraw(owes, (g) => sim.repay(g, 0.4)), false);
  const flying = at(grounded(GOOD), 100);
  sim.buy(flying, GOOD, 1, 1);
  assert.equal(sim.lastStraw(at(flying, cost), sim.buyHangar), false);
});
