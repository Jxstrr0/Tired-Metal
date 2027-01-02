// The saved game: two tabs share one, and a bent one is turned away.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map(),
  said = [];
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
const el = () => ({ append() {}, remove() {}, setAttribute() {}, set textContent(t) { said.push(t); } });
globalThis.document = { addEventListener() {}, querySelector: () => null, createElement: el, body: { append() {} } };

test('an older tab does not save over a newer one', async () => {
  const { save } = await import('../src/save.js'),
    { app } = await import('../src/state.js');
  save();
  const newer = JSON.stringify({ game: { year: 1993 } });
  kept.set('tired-metal-1', newer); // the other tab plays on
  app.game.cash += 1;
  save();
  assert.equal(kept.get('tired-metal-1'), newer);
  assert.match(said.join(' '), /another tab/);
});

test('a save from a year the game never gets to is turned away at once, however far off it is', async () => {
  const { unpack } = await import('../src/save.js');
  assert.ok(unpack(JSON.stringify({ game: { year: 2100 } })));
  for (const year of [3000, 1e6, 1e300]) assert.equal(unpack(JSON.stringify({ game: { year } })), null);
});
