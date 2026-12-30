// The money has to forgive ordinary mistakes (Kelbo, 30 December 2026). These airlines never look at the next step on the airline screen: they
// pick places on a whim, draw rough planes, mend things late, and change their plans every few years.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newcomer } from '../tools/newcomer.mjs';

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const mean = (net, from, to) => {
  const list = Object.entries(net).filter(([y]) => y >= from && y < to).map(([, v]) => v);
  return list.length ? list.reduce((a, v) => a + v, 0) / list.length : 0;
};
const runs = (lab) => Array.from({ length: 16 }, (_, i) => newcomer(i * 3 + 1, false, 2020, lab));

test('putting most of it into inventions, with a few planes, does well after 2000', () => {
  const all = runs(true),
    made = (from, to) => middle(all.map((r) => mean(r.net, from, to)));
  assert.ok(all.filter((r) => r.bust).length <= 2, `${all.filter((r) => r.bust).length} of 16 went broke`);
  assert.ok(made(2000, 2010) > made(1990, 2000), `${made(2000, 2010)} a year in the 2000s, ${made(1990, 2000)} in the 1990s`);
  assert.ok(made(2010, 2020) > 5);
});
test('careless airlines that just buy planes mostly come through the 2000s, but mistakes still cost them', () => {
  const all = runs(false);
  assert.ok(all.filter((r) => r.bust).length <= 4, `${all.filter((r) => r.bust).length} of 16 went broke`);
  assert.ok(middle(all.map((r) => mean(r.net, 2000, 2010))) > 3);
  assert.ok(middle(all.map((r) => r.worth[2019] || 0)) < 120, 'a good airline is worth five times that by then');
});
