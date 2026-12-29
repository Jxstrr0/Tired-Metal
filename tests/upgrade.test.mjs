// The R&D trap: every dollar into inventions, none left to fit them, and one old plane that earns less every year.
// Kelbo, 28 Dec 2026: "I keep getting sucked into this hole with planes depreciating and falling into making no money over time".
import assert from 'node:assert/strict';
import test from 'node:test';
import * as sim from '../src/sim/index.js';

// 2027: one jet from 2000 with an engine that's out of date, a newer engine bought and never fitted, and not much cash
const TECH = ['radar', 'mid', 'big', 'bonded', 'swept', 'jet1', 'fan2', 'fan3', 'gear4', 'glass', 'winglet', 'q90'];
function trapped(cash = 5, tech = TECH) {
  const g = { ...sim.newGame(), year: 2027, cash, tech: [...tech], open: ['capital'] },
    d = sim.joinFamily(g, sim.completeDesign({ seats: 110, span: 30, hp: 6500, fuel: 3300, frame: 1.7, engine: 'fan3', wing: 'swept', tip: 'winglet', skin: 'bonded', deck: 'glass' }));
  g.planes.push({ id: g.nextId++, d, mk: (g.mk = 1), built: 2000, route: 'capital', tired: 0.4, out: 0 });
  sim.built(g, d);
  sim.shelve(g, d, 1);
  g.log.push({ year: 2026, net: 0 });
  return g;
}

test('an airline stuck with one old plane is told a way out it can pay for', () => {
  const g = trapped(),
    step = sim.nextStep(g);
  assert.match(step.title, /^Replace /);
  assert.match(step.words, /You have the money|the bank would lend the rest/);
  assert.ok(sim.fit(step.go[1].d, sim.place(step.go[1].r)).ok);
});

test('what it is told to buy always leaves something to fly on', () => {
  for (const cash of [3, 5, 8, 14]) {
    const g = trapped(cash),
      { d, r, old } = sim.nextStep(g).go[1];
    if (!d) continue;
    const rest = sim.without(g, [g.planes.find((p) => p.id === old)]),
      cost = sim.newSheet(sim.drawnPrice(d), g) + (sim.isOpen(g, sim.place(r)) ? 0 : sim.place(r).setup);
    if (/Save/.test(sim.nextStep(g).words)) continue;
    assert.ok(rest.cash + sim.creditFor(rest, d) >= cost * 1.1, `with $${cash}M`);
  }
});

test('the shop knows what an engine would do for a plane you own, and what fitting it costs', () => {
  const g = trapped(20, TECH.filter((t) => t !== 'gear4')),
    before = JSON.stringify(g),
    { best } = sim.useOf(g, sim.tech('gear4'));
  assert.equal(best.p.id, g.planes[0].id);
  assert.ok(best.cost > 5 && best.gain > 0.5, `${best.cost} for ${best.gain}`);
  assert.ok(sim.useOf(g, sim.tech('roster')).gain < 0.3, 'one plane needs no self-running office');
  assert.equal(JSON.stringify(g), before, 'looking changed the airline');
});

test('the bank lends toward a new engine, and does not ask for it back right away', () => {
  const g = trapped(5.5),
    [p] = g.planes,
    what = { parts: [{ slot: 'engine', to: 'gear4' }] },
    { cost } = sim.overhaulBill(g, [p], what),
    { ok, lend } = sim.payForParts(g, cost);
  assert.ok(cost > g.cash && ok);
  sim.borrow(g, lend + 1e-6, Infinity);
  assert.ok(sim.overhaul(g, [p], what));
  assert.ok(g.cash > 0);
  assert.ok(sim.strain(g) < 1, 'the bank would call the loan at once');
  assert.ok(sim.resale(p, g.year) - sim.resale({ ...p, fitted: null }, g.year) < cost * 0.7, 'fitting and selling must lose money');
});
