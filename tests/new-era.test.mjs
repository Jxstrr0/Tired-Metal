// The years after oil: batteries, hydrogen, skins that heal, tips that fold.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import * as F from '../src/sim/fatigue.js';
import { ENGINES, storeOf, swapFuel } from '../src/sim/parts.js';
import { perPlane } from '../src/sim/manage.js';

const NEW = ['cell', 'solid', 'hydro', 'open', 'hydrojet', 'cold'],
  R = sim.place('gravel'),
  design = (o) => sim.completeDesign({ seats: 40, span: 26, hp: 1800, fuel: 1200, frame: 1.1, ...o });

test('every new engine flies, and pays for the right kind of fuel', () => {
  for (const engine of NEW) {
    const s = sim.stats(design({ engine }));
    for (const k of ['mass', 'price', 'limit', 'range']) assert.ok(s[k] > 0 && Number.isFinite(s[k]), `${engine} ${k}`);
  }
  assert.equal(storeOf(design({ engine: 'solid' })).pay, 'power');
  assert.equal(storeOf(design({ engine: 'hydrojet' })).pay, 'hydrogen');
  assert.equal(storeOf(design({ engine: 'open' })), null, 'an open fan still burns kerosene');
  const m = sim.market(sim.newGame(), 2045);
  assert.ok(m.power > 0 && m.hydrogen > 0);
});

test('changing what a drawing carries changes how much, and changing back undoes it', () => {
  const d = design({ engine: 't80' }),
    cells = swapFuel(d, 'cell');
  assert.ok(cells > d.fuel, 'batteries are heavy');
  assert.ok(swapFuel(d, 'hydro') < d.fuel, 'hydrogen is light');
  assert.equal(Math.round(swapFuel({ ...d, engine: 'cell', fuel: cells }, 't80')), d.fuel);
  assert.equal(swapFuel(d, 'q90'), d.fuel);
});

test('batteries crack the bay and hydrogen cracks the cold tank, and each says so in its own words', () => {
  const metal = (engine) => F.metal({ id: 3, mk: 2, d: design({ engine }) }).tank.spot;
  assert.equal(metal('cell'), 'belly');
  assert.equal(metal('hydro'), 'cold');
  const said = ['t80', 'cell', 'hydro'].map((engine) => F.complaintOf(design({ engine }), 'tank'));
  assert.equal(new Set(said).size, 3);
  assert.equal(F.placeName('cold'), 'cold tank');
});

test('a plane you own never changes what it carries', () => {
  const game = { ...sim.newGame(), year: 2049, cash: 900, tech: sim.TECH.map((t) => t.id) };
  for (const engine of ['q90', 'cell', 'hydro'])
    for (const to of Object.keys(ENGINES)) {
      const d = design({ engine, frame: 1.6 });
      if (ENGINES[engine].store !== ENGINES[to].store) assert.ok(!sim.refit(game, d, 'engine', to).ok, `${engine} to ${to}`);
    }
});

test('skin that heals closes a small crack twice, never one that is too long, and then it is like any other', () => {
  const p = { id: 1, mk: 1, d: design({ skin: 'heal' }) },
    t = F.ageing({ tech: [] }, p.d),
    { body } = F.metal(p),
    crack = (mm) => (Object.assign(body, { crack: mm, found: false }), F.wearYear(p, R, 0.5, t), body.crack);
  assert.ok(t.heal > 0);
  assert.ok(crack(t.heal + 5) > 0, 'too long to close');
  assert.equal(crack(1), 0);
  assert.equal(crack(1), 0);
  assert.ok(crack(1) > 0, 'none left');
});

test('folding tips get a wide plane through a narrow gate', () => {
  const r = { ...R, gate: 30 },
    wide = (tip) => sim.fit(design({ span: 35, tip }), r).checks.some((c) => c.id === 'gate' && !c.ok);
  assert.ok(wide('raked'));
  assert.ok(!wide('fold'));
});

test('a big airline hears its three most urgent complaints before a flight, not all of them', () => {
  const game = { ...sim.newGame(), year: 2040 };
  game.planes = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, mk: 1, built: 2020, route: 'gravel', d: design({}) }));
  game.planes.forEach((p, i) => Object.assign(F.metal(p).wing, { crack: 30 + i * 5, found: false }));
  const heard = [];
  for (let p; (p = sim.nextComplaint(game)); ) heard.push(p.id);
  assert.deepEqual(heard, [10, 9, 8]);
});

test('the self-running office halves what each plane costs it', () => {
  assert.equal(perPlane({ tech: ['roster'] }), perPlane({ tech: [] }) / 2);
});

test('an airline that finished in 2025 carries on into the new era', () => {
  const game = sim.completeGame({ ...sim.newGame(), year: 2026, cash: 80, mk: 1, planes: [{ mk: 1, built: 2012, route: 'gravel', d: design({ engine: 'q90' }) }] });
  while (game.year <= sim.END_YEAR) assert.ok(Number.isFinite(sim.flyYear(game).net), `${game.year}`);
  assert.ok(Number.isFinite(game.cash));
});
