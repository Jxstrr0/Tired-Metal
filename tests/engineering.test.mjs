// The drawing board's rules, and what test flights teach.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const {
  stats,
  checks,
  BUILDS,
  joinFamily,
  built,
  engineering,
  whyNew,
  familyOf,
  guess,
  likely,
  learnWeight,
  learnThirst,
  learnStrength,
  fixes,
  why,
  place,
} = sim;
const LIMITS = sim.limits();
const OPENER = { seats: 24, span: 18.5, hp: 1050, fuel: 1300, frame: 0.85, fat: true };
const dice =
  (seed = 7) =>
  () =>
    (seed = (seed * 16807) % 2147483647) / 2147483647;
const random = (roll) => {
  const d = { fat: roll() < 0.5 };
  for (const k in LIMITS) {
    const [a, b, s] = LIMITS[k];
    d[k] = a + Math.round((roll() * (b - a)) / s) * s;
  }
  return d;
};

test('the opening plane still hits the trees, however it turns out', () => {
  const S = {},
    d = joinFamily(S, OPENER);
  assert.equal(likely(S, d, place('gravel')).find((c) => c.id === 'runway').state, 'no');
  assert.equal(sim.fit(d, place('gravel')).ok, false);
});

test('what the board says is always honest: the real plane is inside the range it shows', () => {
  const roll = dice(3);
  for (let i = 0; i < 300; i++) {
    const T = { seed: 1 + i * 31 };
    built(T, joinFamily(T, OPENER)); // the opening plane always turns out the same; the next one doesn't
    const d = joinFamily(T, random(roll));
    for (const of of [(s) => s.limit, (s) => s.range, (s) => s.need({}), (s) => s.mass, (s) => s.climb1]) {
      const [lo, hi] = guess(T, d, of),
        real = of(stats(d));
      assert.ok(real >= lo - 1e-6 && real <= hi + 1e-6, `${lo} ${real} ${hi}`);
    }
    for (const c of likely(T, d, place('gravel'))) {
      const real = checks(d, place('gravel')).find((x) => x.id === c.id).ok;
      if (c.state !== 'maybe') assert.equal(real, c.state === 'yes', c.id);
    }
  }
});

test('a test flight narrows the guess, and pulling harder narrows it more', () => {
  const width = (g) => {
    const S = {},
      d = joinFamily(S, OPENER),
      L = stats(d).limit;
    learnStrength(S, d, L * g, false);
    const [lo, hi] = guess(S, { ...d }, (s) => s.limit);
    assert.ok(lo <= L + 1e-9 && hi >= L - 1e-9);
    return hi - lo;
  };
  assert.ok(width(0.95) < width(0.8) && width(0.8) < width(0.3));
  const S = {},
    d = joinFamily(S, OPENER);
  assert.match(learnWeight(S, d), /heavier/);
  assert.equal(learnWeight(S, d), '');
  assert.match(learnThirst(S, d), /more fuel/);
  learnStrength(S, d, 9, true);
  const [lo, hi] = guess(S, d, (s) => s.limit);
  assert.ok(hi - lo < 1e-6);
});

test('a new version keeps what you learned and costs less than a clean sheet', () => {
  const S = {},
    roll = dice(),
    d = joinFamily(S, OPENER);
  assert.equal(engineering(S, d), 0, 'the first plane is already paid for');
  learnWeight(S, d);
  built(S, d);
  const home = familyOf(S, d),
    mk2 = joinFamily(S, { ...d, span: 21, frame: 1 }, home),
    fresh = joinFamily(S, { ...d, seats: 45, span: 27 }, home);
  assert.equal(mk2.fam, d.fam);
  assert.notEqual(fresh.fam, d.fam);
  assert.ok(whyNew(home, fresh));
  assert.equal(mk2.off.heavy, d.off.heavy);
  assert.ok(engineering(S, mk2) > 0 && engineering(S, mk2) < engineering(S, fresh) / 2);
  assert.equal(engineering(S, joinFamily(S, d, home)), 0, 'building the same plane again is free');
});

test('dragging a slider back and forth cannot fish for a luckier plane', () => {
  const S = {},
    roll = dice(),
    d = joinFamily(S, OPENER);
  built(S, d);
  const home = familyOf(S, d),
    a = joinFamily(S, { ...d, seats: 45 }, home);
  joinFamily(S, d, home);
  assert.deepEqual(joinFamily(S, { ...d, seats: 45 }, home).off, a.off);
});

test('stretching a plane weakens its wings', () => {
  const S = {},
    roll = dice(),
    d = joinFamily(S, { ...OPENER, seats: 100, span: 30, hp: 7000, fuel: 8000 });
  built(S, d);
  const long = joinFamily(S, { ...d, seats: 140 }, familyOf(S, d));
  assert.ok(stats(long).limit < stats(d).limit);
});

test('the fix finder really fixes it', () => {
  const S = {},
    roll = dice(),
    d = joinFamily(S, OPENER);
  let n = 0;
  for (const id of ['gravel', 'river', 'point']) {
    const r = place(id),
      judge = (x) => likely(S, x, r);
    for (const c of judge(d))
      if (!c.ok) {
        const solved = (x) => judge(x).find((k) => k.id === c.id)?.ok,
          list = fixes(d, r, solved, { limits: LIMITS, judge });
        assert.ok(list.length, `${id}: nothing found for ${c.id}`);
        assert.ok(why(d, c.id, r) || c.id === 'stop');
        for (const f of list) {
          assert.ok(solved(f.d));
          assert.ok(f.title);
          n++;
        }
      }
  }
  assert.ok(n > 5);
});

test('every way to build a frame costs something', () => {
  const plain = stats(OPENER);
  for (const id of ['spare', 'open']) {
    const s = stats({ ...OPENER, build: id });
    assert.ok(s.mass > plain.mass && s.price > plain.price && s.need({}) > plain.need({}));
    assert.ok(BUILDS[id].grow < 1 || BUILDS[id].fix < 1);
  }
});

test('planes turn out differently, and mostly a bit heavy', () => {
  const heavy = Array.from({ length: 400 }, (_, i) => {
    const S = { seed: 1 + Math.floor(i * 2654.7) };
    built(S, joinFamily(S, OPENER));
    return joinFamily(S, { ...OPENER, seats: 45, span: 27 }).off.heavy;
  });
  const middle = heavy.reduce((a, x) => a + x, 0) / heavy.length;
  assert.ok(middle > 1.015 && middle < 1.035, `${middle}`);
  assert.ok(new Set(heavy.map((x) => x.toFixed(2))).size > 9);
});

test('a new engine on an old plane brings its own thirst', () => {
  const S = { ...sim.newGame(), cash: 100 },
    d = joinFamily(S, sim.FIRST_DESIGN);
  sim.buy(S, d, 1, 1);
  built(S, d);
  S.tech = ['q90'];
  sim.doRefit(S, S.planes, 'engine', 'q90');
  assert.match(learnThirst(S, S.planes[0].d), /fuel|planned/);
});

test('every way a place can turn a plane away has a reason in words', () => {
  for (const { id } of sim.RULES) assert.ok(why(sim.completeDesign(OPENER), id, place('gravel')).length > 10, id);
});

test("a customer's brief is one more thing the fixes can work on", () => {
  const S = {},
    d = joinFamily(S, { ...sim.completeDesign(OPENER), span: 24 }),
    asks = sim.askChecks({
      place: 'gravel',
      asks: [
        { key: 'seats', min: 30 },
        { key: 'daily', min: 90 },
      ],
    }),
    judge = (x) => likely(S, x, place('gravel'), asks);
  assert.deepEqual(
    judge(d)
      .filter((c) => c.id === 'ask')
      .map((c) => c.state),
    ['no'],
    'seats a day depend on the whole fleet, so only the other ask shows',
  );
  const list = fixes(d, place('gravel'), (x) => judge(x).at(-1).ok, { limits: LIMITS, judge });
  assert.ok(list.length);
  for (const f of list) assert.ok(f.d.seats >= 30, f.title);
});

test('how a plane is built changes how it lives', () => {
  const r = place('gravel'),
    plane = (build) => ({ d: { ...sim.completeDesign(OPENER), span: 24, build }, built: 1988 }),
    year = (build) => sim.planeYear(plane(build), r, 1988, 500, sim.trips(r, [stats(plane(build).d)])[0]);
  const metal = (b) => sim.ageing({}, plane(b).d);
  const [simple, spare, open] = ['simple', 'spare', 'open'].map((b) => ({
    s: stats(plane(b).d),
    y: year(b),
    fix: sim.rebuildCost(plane(b), 'wing', metal(b)),
  }));
  const cracked = (b) => ({ ...plane(b), id: 1, mk: 1, metal: { wing: { crack: 4, hold: 0 } } }),
    holds = (b) => sim.crackYears(cracked(b), r, 'wing', metal(b))[0];
  assert.ok(sim.lasts(plane('spare').d, r) > sim.lasts(plane('simple').d, r) * 1.2, 'a second spar cracks later');
  assert.ok(holds('spare') > holds('simple') + 2, 'and holds on for years once it has');
  assert.ok(spare.s.need(r) > simple.s.need(r));
  assert.ok(open.y.room > simple.y.room && open.fix < simple.fix && open.y.care < simple.y.care);
  assert.ok(open.s.kmh < simple.s.kmh);
});
