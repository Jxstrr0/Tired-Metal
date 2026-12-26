// Each airfield's baked pictures have to match the airfield.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url),
  three = new URL('vendor/three.module.min.js', root).href;
registerHooks({ resolve: (name, from, next) => (name === 'three' ? { url: three, shortCircuit: true } : next(name, from)) });
const { PLACES } = await import('../src/sim/places.js');
const { LOOKS } = await import('../src/view/world/places.js');
const { layOut, mark } = await import('../src/view/world/plan.js');
const { asPlan } = await import('../src/view/world/country.js');
const { chart } = await import('../src/view/world/land.js');

const baked = JSON.parse(fs.readFileSync(new URL('tools/world/baked.json', root)));
const HOW = (id) => `node tools/world/plan.mjs /tmp/plan ${id} && python tools/world/ground.py /tmp/plan ${id}`;

test('every place has a look', () => {
  for (const p of PLACES) assert.ok(LOOKS[p.id], `${p.id} has no look`);
});

test("a place's shadows were baked for the place as it is now", () => {
  for (const p of PLACES) {
    if (!LOOKS[p.id].pictures) continue;
    for (const k of ['colour', 'light']) assert.ok(fs.existsSync(new URL(`textures/world/${p.id}-${k}.webp`, root)), `no ${k} for ${p.id}`);
    assert.equal(mark(layOut(p)), baked[p.id], `${p.id} has changed, so bake it again: ${HOW(p.id)}`);
  }
});

test("the map's picture was painted for the country as it is now", () => {
  assert.equal(mark(asPlan()), baked.map, 'bake it again: node tools/world/map.mjs /tmp/plan && python tools/world/map.py /tmp/plan map');
});

test('the ground is dead flat where planes roll and crash', () => {
  for (const p of PLACES) {
    const { height, len, look } = layOut(p),
      last = len + (look.end === 'sea' ? look.edge : 150); // past the edge is the bank, and play/endings.js knows about that
    for (let x = -150; x <= last; x += 25) for (const z of [-60, -20, 0, 20, 60]) assert.equal(height(x, z) + 0, 0, `${p.id} at ${x}, ${z}`);
  }
});

test('a spot on the ground finds its place in the picture, and back', () => {
  const map = chart(1200);
  for (const [x, z] of [[0, 0], [600, 14], [-900, -300], [4100, 2000], [1210, -44]]) {
    const [u, v] = map.at(x, z);
    assert.ok(Math.abs(map.toX(u) - x) < 1e-6 && Math.abs(map.toZ(v) - z) < 1e-6);
  }
});
