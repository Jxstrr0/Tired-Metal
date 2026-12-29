// Trimming a big plane down to what it needs.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as sim from '../src/sim/index.js';

// Kelbo's jet of 2017: 200 seats in carbon for Capital City, with engines so strong that it can't get there
const g = { ...sim.newGame(), year: 2017, tech: sim.TECH.filter((t) => t.year <= 2012 && t.id !== 'wide').map((t) => t.id) },
  first = sim.joinFamily(g, sim.completeDesign({ seats: 50, span: 27, hp: 2400, fuel: 1700, frame: 1.3, engine: 'q90' }));
sim.built(g, first);
const r = sim.place('capital'),
  judge = (x) => sim.likely(g, x, r),
  jet = (o) =>
    sim.joinFamily(g, sim.completeDesign({ seats: 200, span: 30, engine: 'fan3', wing: 'swept', tip: 'winglet', skin: 'carbon', deck: 'glass', frame: 1.8, fuel: 4200, fat: false, hp: 16000, count: 3, ...o })),
  trim = (d) => sim.trim(d, r, judge, sim.limits(g, d));

test('a big jet with far too much engine gets a cheaper one that makes it there', () => {
  const d = jet(),
    before = JSON.stringify(d),
    t = trim(d);
  assert.ok(judge(d).some((c) => c.id === 'range' && !c.ok), 'it was too far for the first one');
  assert.ok(judge(t.d).every((c) => c.ok));
  assert.equal(t.d.count, 2);
  assert.ok(t.saves > 20 && Math.abs(sim.drawnPrice(d) - sim.drawnPrice(t.d) - t.saves) < 1e-9);
  for (const k of ['seats', 'span', 'engine', 'wing', 'tip', 'skin', 'deck']) assert.equal(t.d[k], d[k], k);
  assert.ok(sim.stats(t.d).kmh >= 0.97 * sim.stats(d).kmh);
  assert.equal(JSON.stringify(d), before, 'looking changed the drawing');
});

test('there is nothing to trim on what it gives you, or on a small plane', () => {
  assert.equal(trim(trim(jet()).d), null);
  assert.equal(sim.trim(first, sim.place('point'), (x) => sim.likely(g, x, sim.place('point')), sim.limits(g, first)), null);
});

test('a 200-seat carbon jet for Capital City is within reach in 2017 with $29M and a small fleet', () => {
  const { d } = trim(jet()),
    small = { ...g, cash: 29, planes: Array.from({ length: 5 }, (_, i) => ({ id: i + 1, mk: 1, d: first, built: 2000, route: null, out: 0 })) },
    all = sim.drawnPrice(d) + sim.engineering(small, d);
  assert.ok(all < small.cash + sim.creditFor(small, d), `${all} against ${small.cash + sim.creditFor(small, d)}`);
});
