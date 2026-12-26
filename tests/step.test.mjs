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
    assert.doesNotMatch(step.words, /([3-9]|\d\d) years/);
    assert.equal(JSON.stringify(g), before, 'looking for it changed the airline');
  }
});

test('with money put by it says to use it, and with three planes the goals take over', () => {
  const g = stuck(12);
  g.open.push('isle');
  g.planes[0].route = 'isle';
  assert.match(sim.nextStep(g).words, /You have the money/);
  g.planes = copies(g.planes[0], 3);
  assert.equal(sim.nextStep(g), null);
});

test('the bank counts the new plane too, for a small airline that owes nothing', () => {
  const g = stuck(2),
    p = g.planes[0];
  assert.ok(sim.creditFor(g, p.d) > sim.credit(g) + 1);
  g.loan = 0.5;
  assert.equal(sim.creditFor(g, p.d), sim.credit(g));
  g.loan = 0;
  g.planes = copies(p, 4);
  assert.equal(sim.creditFor(g, p.d), sim.credit(g));
  g.planes = [];
  assert.equal(sim.creditFor(g, p.d), 0);
});

test('every place that opens in the eighties can be started with a plane you own or a small new one', () => {
  const g = stuck(5);
  for (const r of sim.PLACES.filter((r) => r.setup && r.opens < 1990)) {
    const { p, cost } = sim.startAt(g, r);
    assert.ok(p || cost < 7, r.name);
  }
});

test('High Notch opens later now, but an airline that had already paid keeps it', () => {
  const g = { ...sim.newGame(), year: 1984 },
    r = sim.place('ridge');
  assert.equal(sim.canOpen(g, r), false);
  g.open.push('ridge');
  assert.equal(sim.isOpen(g, r), true);
});
