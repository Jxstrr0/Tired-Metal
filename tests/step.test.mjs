// A tiny airline: what it's told to do next, what the bank will do for it, and what it takes to start at a new place.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as sim from '../src/sim/index.js';

// One plane since 1980 and it's 1990: the airline Kelbo got stuck with
const stuck = (cash) => {
  const g = { ...sim.newGame(), year: 1990, cash },
    d = sim.joinFamily(g, sim.completeDesign({ span: 24, hp: 1200, fuel: 1700, frame: 1.2 }));
  g.planes.push({ id: g.nextId++, d, mk: (g.mk = 1), built: 1980, route: 'point', tired: 0, out: 0 });
  sim.built(g, d);
  sim.shelve(g, d, 1);
  g.log.push({ year: 1989, net: 0.9 });
  return g;
};
const copies = (p, n) => Array.from({ length: n }, (_, i) => ({ ...p, id: i + 1 }));

test('an airline stuck on one plane always has a next step it can take within two years', () => {
  for (const cash of [0.5, 4, 12]) {
    const g = stuck(cash);
    sim.metal(g.planes[0]); // reading a plane's metal the first time fills it in
    const before = JSON.stringify(g),
      step = sim.nextStep(g);
    assert.ok(step, `nothing to do with $${cash}M`);
    assert.doesNotMatch(step.words, /Save .*([3-9]|\d\d) years/);
    assert.equal(JSON.stringify(g), before, 'looking for it changed the airline');
  }
});

test('with money put by it says to use it, and with six young planes the goals take over', () => {
  const g = stuck(12);
  g.open.push('isle');
  g.planes[0].route = 'isle';
  assert.match(sim.nextStep(g).words, /You have the money/);
  g.planes = copies({ ...g.planes[0], built: 1988 }, 6).map((p, i) => ({ ...p, route: i % 2 ? 'isle' : 'point' }));
  assert.equal(sim.nextStep(g), null);
});

test('the bank counts the new plane too, for a small airline that owes nothing', () => {
  const g = stuck(2),
    p = g.planes[0];
  assert.ok(sim.creditFor(g, p.d) > sim.credit(g) + 1);
  g.loan = 0.5;
  assert.equal(sim.creditFor(g, p.d), sim.credit(g));
  g.loan = 0;
  g.planes = copies(p, 6);
  assert.ok(sim.creditFor(g, p.d) > sim.credit(g) + 1);
  g.planes = copies(p, 7);
  assert.equal(sim.creditFor(g, p.d), sim.credit(g));
  g.planes = [];
  assert.equal(sim.creditFor(g, p.d), 0);
});

test('every place that opens in the eighties can be started with a plane you own or a small new one', () => {
  const g = stuck(5);
  for (const r of sim.PLACES.filter((r) => r.setup && r.opens < 1990)) {
    const { p, cost } = sim.startAt(g, r);
    assert.ok(p || cost < 16, r.name);
  }
});

test('High Notch opens later now, but an airline that had already paid keeps it', () => {
  const g = { ...sim.newGame(), year: 1984 },
    r = sim.place('ridge');
  assert.equal(sim.canOpen(g, r), false);
  g.open.push('ridge');
  assert.equal(sim.isOpen(g, r), true);
});

// Kelbo's airline of 2000: one strong old plane, overhauled, that only suits Rivertown, some inventions and $15.9M put by
const one = () => {
  const g = { ...sim.newGame(), year: 2000, cash: 15.9, tech: ['radar', 'bonded', 'swept', 'jet1', 'q90', 'mid', 'shop', 'probe'], open: ['capital'] },
    d = sim.joinFamily(g, sim.completeDesign({ seats: 40, span: 29, hp: 2000, fuel: 600, frame: 1.75, fat: false, tip: 'tank', build: 'spare', engine: 'q90', radar: 1 }));
  g.planes.push({ id: g.nextId++, d, mk: (g.mk = 1), built: 1980, route: 'river', tired: 0.2, out: 0 });
  sim.built(g, d);
  sim.shelve(g, d, 1);
  g.log.push({ year: 1999, net: 1.4 });
  return g;
};

test('with one plane in 2000 and money put by, a second one is worth buying and the game says so', () => {
  const g = one();
  g.planes[0].route = 'commons'; // moving it is the first step, and then this is
  g.open.push('commons');
  const step = sim.nextStep(g);
  assert.match(step.words, /You have the money|the bank would lend the rest/);
  const { cost, gain } = sim.startAt(g, sim.place('isle'));
  assert.ok(gain > 2.5 && cost / gain < 5, `${cost} for ${gain} a year`);
});

test('a sketch can be built as it stands, whatever you own, and drawing one changes nothing', () => {
  for (const [year, tech] of [[1980, []], [2000, one().tech], [2030, sim.TECH.filter((t) => t.year <= 2030).map((t) => t.id)]]) {
    const g = { ...one(), year, tech };
    sim.metal(g.planes[0]);
    const before = JSON.stringify(g);
    let n = 0;
    for (const r of sim.PLACES.filter((r) => sim.canOpen(g, r))) {
      const s = sim.sketch(g, r);
      if (!s) continue;
      n++;
      assert.equal(sim.blocked(g, s.d), '', r.name);
      for (const [k, [lo, hi]] of Object.entries(sim.limits(g, s.d))) assert.ok(s.d[k] >= lo && s.d[k] <= hi, `${k} at ${r.name}`);
      assert.ok(sim.fit(s.d, r).ok, r.name);
      const copy = structuredClone(g);
      assert.equal(sim.reach(copy, sim.joinFamily(copy, s.d), [r]).sure.length, 1, `not sure to get to ${r.name}`);
    }
    assert.ok(n > 2, `only ${n} in ${year}`);
    assert.equal(JSON.stringify(g), before);
  }
});

test('when an engine you could buy opens up a better plane, the next step says so, with the engine in the price', () => {
  const g = { ...one(), year: 1998, cash: 8 };
  g.planes[0].route = 'commons';
  g.open.push('commons');
  const step = sim.nextStep(g);
  assert.deepEqual(step.go, ['item', 'fan2']);
  assert.match(step.words, /^Then design a jet with about \d+ seats for /);
  assert.doesNotMatch(step.words, /Save .*([3-9]|\d\d) years/);
});

test('a jet with 80 seats or more is within reach of a one-plane airline around 2000', () => {
  const g = { ...one(), tech: [...one().tech, 'fan2'] },
    { d, cost, gain } = sim.sketch(g, sim.place('capital'));
  assert.ok(d.seats >= 80 && d.engine === 'fan2' && d.wing === 'swept', JSON.stringify(d));
  assert.ok(cost < 24 && gain > 4, `${cost} for ${gain} a year`);
});
