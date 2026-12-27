// Two tabs share one save.  node --test tests/*.test.mjs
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
