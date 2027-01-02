// How smoothly it ran, for the play counts: one word, judged against the pace the game asked for.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counted, howItRan, rested, setTier, word } from '../src/play/smooth.js';
import { clean } from '../src/site/analytics.js';

// Plays `seconds` of frames `gap` ms apart, while the game asks for `rate` a second. Returns when it stopped.
function play(from, seconds, gap, rate, inPlay = true) {
  let now = from;
  for (; now <= from + seconds * 1000 + 1; now += gap) counted(now, rate, inPlay);
  return now;
}
const fresh = () => howItRan(true); // empties the count since last time

test('the word is the middle one of the seconds counted', () => {
  assert.equal(word([0, 0, 5]), 'smooth');
  assert.equal(word([3, 0, 2]), 'slow');
  assert.equal(word([2, 3, 2]), 'okay');
  assert.equal(word([1, 1, 3]), 'smooth');
  assert.equal(word([2, 1, 2]), 'okay');
});

test('fewer than five seconds say nothing', () => {
  assert.equal(word([0, 0, 4]), undefined);
  assert.equal(word([0, 0, 0]), undefined);
});

test('85% of the pace asked for is smooth, 55% is okay, under that is slow', () => {
  fresh();
  let t = play(1e6, 8, 1000 / 60, 60);
  assert.equal(fresh().fps, 'smooth');
  t = play(t + 5000, 8, 1000 / 52, 60); // 87%
  assert.equal(fresh().fps, 'smooth');
  t = play(t + 5000, 8, 1000 / 48, 60); // 80%
  assert.equal(fresh().fps, 'okay');
  t = play(t + 5000, 8, 1000 / 35, 60); // 58%
  assert.equal(fresh().fps, 'okay');
  play(t + 5000, 8, 1000 / 30, 60); // half
  assert.equal(fresh().fps, 'slow');
});

test('a pace the game chose itself is not slow: 30 a second on Battery saver is smooth', () => {
  fresh();
  setTier('saver');
  play(2e6, 8, 1000 / 30, 30);
  assert.deepEqual(fresh(), { fps: 'smooth', tier: 'saver' });
  setTier('auto');
});

test('the start page, a rest and time in another app are not counted', () => {
  fresh();
  let t = play(3e6, 20, 100, 60, false); // the start page, at 10 a second
  assert.deepEqual(fresh(), { tier: 'auto' });
  t = play(t, 3, 1000 / 60, 60);
  rested(); // the view slept for a moment
  t = play(t + 400, 3, 1000 / 60, 60);
  t = play(t + 60000, 3, 1000 / 60, 60); // a minute in another app
  assert.equal(fresh().fps, 'smooth', 'the gaps would have made slow seconds');
});

test('since last time starts again, and the whole visit keeps counting', () => {
  fresh();
  play(4e6, 8, 1000 / 60, 60);
  assert.equal(fresh().fps, 'smooth');
  assert.equal(fresh().fps, undefined);
  assert.ok(howItRan().fps, 'the visit still has its seconds');
});

test('what is sent passes the filter: two plain words, no numbers', () => {
  for (const fps of ['smooth', 'okay', 'slow'])
    for (const tier of ['auto', 'sharp', 'saver']) assert.deepEqual(clean({ fps, tier }), { fps, tier });
  fresh();
  play(5e6, 8, 1000 / 60, 60);
  const facts = howItRan();
  assert.deepEqual(Object.keys(facts).sort(), ['fps', 'tier']);
  assert.ok(Object.values(facts).every((v) => typeof v === 'string'));
});
