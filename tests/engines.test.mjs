// Engines on the 3D plane: two, three or four of them have to fit on it, whatever the design.
import './three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { ENGINE_LOOK, measure } = await import('../src/view/plane/shape.js'),
  sim = await import('../src/sim/index.js');

const designs = [];
for (const engine of Object.keys(ENGINE_LOOK))
  for (const count of [2, 3, 4])
    for (const seats of [30, 110, 200, 320])
      for (const span of [18, 30, 48, 65])
        for (const hp of [600, 5000, 16000, 38000]) {
          const wing = ENGINE_LOOK[engine].kind === 'jet' ? 'swept' : 'straight';
          designs.push(sim.completeDesign({ engine, count, seats, span, hp, wing }));
        }
const name = (d) => `${d.count} ${d.engine} of ${d.hp} hp, ${d.seats} seats, ${d.span} m wide`;
// how far an engine reaches to each side of its middle
const reach = (m) => (!m.jet ? m.pr : m.look.open ? m.er : m.er * 1.225);

test('wing engines never touch the body, each other or the tip', () => {
  for (const d of designs) {
    const m = measure(d),
      half = reach(m),
      at = m.es.map((s) => s * m.b);
    assert.ok(at[0] - half > m.r, `${name(d)}: the first engine is in the body`);
    if (at[1]) assert.ok(at[1] - at[0] > half * 2, `${name(d)}: two engines overlap`);
    assert.ok(m.es.at(-1) < 0.9, `${name(d)}: an engine hangs off the tip`);
  }
});

test('more engines are drawn smaller, and more power is always drawn bigger', () => {
  for (const d of designs) {
    const size = (count, hp = d.hp) => reach(measure({ ...d, count, hp }));
    assert.ok(size(4) <= size(3) && size(3) <= size(2), name(d));
    assert.ok(size(d.count, d.hp * 1.2) >= size(d.count), name(d));
  }
  const seen = [4000, 8000, 12000, 16000, 19000].map((hp) => measure(sim.completeDesign({ engine: 'gear4', count: 4, seats: 180, span: 30, wing: 'swept', hp })).er);
  seen.slice(1).forEach((er, i) => assert.ok(er > seen[i] * 1.005, 'the power slider should show on four engines'));
});

test('the fin never cuts through the mouth of the third engine', () => {
  for (const d of designs.filter((d) => d.count === 3 && ENGINE_LOOK[d.engine].kind === 'jet' && !ENGINE_LOOK[d.engine].open)) {
    const m = measure(d),
      { front, back, y } = m.third,
      [cy, high] = m.section(front);
    assert.ok(m.finX < front - m.er * 0.9 && m.finX - m.finRoot > back, `${name(d)}: the fin shows through the engine`);
    assert.ok(m.finY < y + m.er * 1.1, `${name(d)}: the fin floats above the engine`);
    assert.ok(y - m.er * 1.17 >= cy + high, `${name(d)}: the engine is in the roof`);
  }
});
