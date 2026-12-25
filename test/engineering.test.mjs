// The drawing board's rules: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { stats, checks, canFly, BUILDS } from '../src/sim/design.js';
import { settle, built, engineering, whyNew, familyOf, guess, outlook, learnWeight, learnThirst, learnStrength } from '../src/sim/project.js';
import { fixes, why } from '../src/sim/lessons.js';
import { place } from '../src/sim/places.js';

const LIMITS = { seats: [10, 50, 1], span: [14, 34, .5], hp: [600, 2600, 50], fuel: [300, 3200, 50], frame: [.6, 1.8, .05] };
const OPENER = { seats: 24, span: 18.5, hp: 1050, fuel: 1300, frame: .85, fat: true };
const dice = (seed = 7) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const random = roll => { const d = { fat: roll() < .5 }; for (const k in LIMITS) { const [a, b, s] = LIMITS[k]; d[k] = a + Math.round(roll() * (b - a) / s) * s; } return d; };

test('the opening plane still hits the trees, however it turns out', () => {
  const S = {}, d = settle(S, OPENER, null, dice());
  assert.equal(outlook(S, d, place('gravel')).find(c => c.id === 'runway').state, 'no');
  assert.equal(canFly(d, place('gravel')), false);
});

test('what the board says is always honest: the real plane is inside the range it shows', () => {
  const roll = dice(3);
  for (let i = 0; i < 300; i++) {
    const S = { projects: [] }; settle(S, OPENER, null, roll);
    const d = settle({ projects: S.projects }, random(roll), null, roll), T = { projects: S.projects };
    for (const of of [s => s.limit, s => s.range, s => s.need({}), s => s.mass, s => s.climb1]) {
      const [lo, hi] = guess(T, d, of), real = of(stats(d));
      assert.ok(real >= lo - 1e-6 && real <= hi + 1e-6, `${lo} ${real} ${hi}`);
    }
    for (const c of outlook(T, d, place('gravel'))) { const real = checks(d, place('gravel')).find(x => x.id === c.id).ok; if (c.state !== 'maybe') assert.equal(real, c.state === 'yes', c.id); }
  }
});

test('a test flight narrows the guess, and pulling harder narrows it more', () => {
  const width = g => { const S = {}, d = settle(S, OPENER, null, dice()), L = stats(d).limit; learnStrength(S, d, L * g, false); const [lo, hi] = guess(S, { ...d }, s => s.limit); assert.ok(lo <= L + 1e-9 && hi >= L - 1e-9); return hi - lo; };
  assert.ok(width(.95) < width(.8) && width(.8) < width(.3));
  const S = {}, d = settle(S, OPENER, null, dice());
  assert.match(learnWeight(S, d), /heavier/); assert.equal(learnWeight(S, d), '');
  assert.match(learnThirst(S, d), /more fuel/);
  learnStrength(S, d, 9, true);
  const [lo, hi] = guess(S, d, s => s.limit); assert.ok(hi - lo < 1e-6);
});

test('a new version keeps what you learned and costs less than a clean sheet', () => {
  const S = {}, roll = dice(), d = settle(S, OPENER, null, roll);
  assert.equal(engineering(S, d), 0, 'the first plane is already paid for');
  learnWeight(S, d); built(S, d);
  const home = familyOf(S, d), mk2 = settle(S, { ...d, span: 21, frame: 1 }, home, roll), fresh = settle(S, { ...d, seats: 45, span: 27 }, home, roll);
  assert.equal(mk2.fam, d.fam); assert.notEqual(fresh.fam, d.fam); assert.ok(whyNew(home, fresh));
  assert.equal(mk2.off.heavy, d.off.heavy);
  assert.ok(engineering(S, mk2) > 0 && engineering(S, mk2) < engineering(S, fresh) / 2);
  assert.equal(engineering(S, settle(S, d, home, roll)), 0, 'building the same plane again is free');
});

test('dragging a slider back and forth cannot fish for a luckier plane', () => {
  const S = {}, roll = dice(), d = settle(S, OPENER, null, roll); built(S, d);
  const home = familyOf(S, d), a = settle(S, { ...d, seats: 45 }, home, roll); settle(S, d, home, roll);
  assert.deepEqual(settle(S, { ...d, seats: 45 }, home, roll).off, a.off);
});

test('stretching a plane weakens its wings', () => {
  const S = {}, roll = dice(), d = settle(S, { ...OPENER, seats: 100, span: 30, hp: 7000, fuel: 8000 }, null, roll); built(S, d);
  const long = settle(S, { ...d, seats: 140 }, familyOf(S, d), roll);
  assert.ok(stats(long).limit < stats(d).limit);
});

test('the fix finder really fixes it', () => {
  const S = {}, roll = dice(), d = settle(S, OPENER, null, roll); let n = 0;
  for (const id of ['gravel', 'river', 'point', 'ice', 'isle']) {
    const r = place(id), judge = x => outlook(S, x, r);
    for (const c of judge(d)) if (!c.ok) {
      const solved = x => judge(x).find(k => k.id === c.id)?.ok, list = fixes(d, r, solved, { limits: LIMITS, judge });
      assert.ok(list.length, `${id}: nothing found for ${c.id}`); assert.ok(why(d, c.id, r) || c.id === 'stop');
      for (const f of list) { assert.ok(solved(f.d)); assert.ok(f.title); n++; }
    }
  }
  assert.ok(n > 8);
});

test('every way to build a frame costs something', () => {
  const plain = stats(OPENER);
  for (const id of ['spare', 'open']) { const s = stats({ ...OPENER, build: id }); assert.ok(s.mass > plain.mass && s.price > plain.price && s.need({}) > plain.need({})); assert.ok(BUILDS[id].grow < 1 || BUILDS[id].fix < 1); }
});
