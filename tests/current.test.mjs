// Which engines are current, and what the player is told about it.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const design = (engine) => sim.completeDesign({ seats: 26, span: 25.5, hp: 1200, fuel: 1300, frame: 1.2, engine });
const airline = (year, engines, more = {}) => ({
  ...sim.newGame(),
  ...{ year, mk: 1, cash: 50 },
  planes: engines.map((e, i) => ({ id: i + 1, mk: 1, tail: i, d: design(e), built: year - 3, route: 'river', tired: 0.1 })),
  ...more,
});

test('an engine goes old only after what replaces it is out', () => {
  for (const [id, e] of Object.entries(sim.ENGINES)) {
    if (e.until > sim.LAST_YEAR) continue;
    assert.ok(e.next?.length, `${id} goes old, so something has to take over`);
    for (const n of e.next) {
      const t = sim.TECH.find((t) => sim.engineFrom(t) === n);
      assert.ok(!t || t.year <= e.until, `${n} should be out before ${id} is old`);
      assert.equal(sim.ENGINES[n].kind, e.kind);
      assert.ok(sim.ENGINES[n].until > e.until);
    }
  }
});

test('the warning comes a year before the first cheaper seat, and says the right year', () => {
  for (const [old, e] of Object.entries(sim.ENGINES)) {
    if (!e.next) continue;
    const game = airline(e.until, [old]),
      [x] = sim.nowCurrent(game);
    assert.equal(x.old, old);
    assert.equal(sim.fashion(design(old), e.until), 1, `${old} still sells at full price the year of the warning`);
    const { from } = sim.goesOld(old, e.until);
    assert.ok(sim.fashion(design(old), from) < 1 && sim.fashion(design(old), from - 1) === 1);
    assert.equal(sim.nowCurrent({ ...game, year: e.until + 1 }).filter((x) => x.old === old).length, 0, 'said once');
  }
});

test('what it says it costs is what it takes off the tickets', () => {
  const game = airline(1992, ['t80', 't80', 'q90']),
    [x] = sim.nowCurrent(game),
    income = sim.planeBooks(game).filter((b) => b.p.d.engine === 't80').reduce((a, b) => a + b.income, 0);
  assert.equal(x.behind.length, 2);
  assert.equal(x.fits, 2);
  assert.ok(income > 0 && Math.abs(x.loses - income * 0.04) < 1e-9);
});

test('nobody hears about engines they never had anything to do with', () => {
  assert.deepEqual(sim.nowCurrent(airline(1996, ['q90'])), []);
  assert.equal(sim.nowCurrent(airline(1996, ['fan2']))[0].behind.length, 0, 'but you do hear that you are up to date');
  assert.deepEqual(sim.nowCurrent(airline(1984, ['t80'])), []);
});

test('the other airlines really fly what is current', () => {
  const flies = (who, kmh, year, place = 'river') => sim.rivalEngine({ who, kmh, place }, year);
  assert.equal(flies('tamarack', 600, 1991), 't80');
  assert.equal(flies('tamarack', 600, 1992), 'q90');
  assert.equal(flies('nickel', 700, 2005), 'fan2');
  assert.equal(flies('sundog', 800, 2002), 'fan3', 'Hotfoot is always first');
  assert.equal(flies('sundog', 800, 2002, 'gravel'), null);
  for (const [old, { until, next }] of Object.entries(sim.ENGINES))
    if (next) for (const who in sim.RIVALS) for (const kmh of [500, 700, 912]) assert.notEqual(flies(who, kmh, until), old, `${who} still flies ${old} in ${until}`);
  const game = airline(1992, ['t80'], { rivals: [{ who: 'tamarack', place: 'river', from: 1990, kmh: 600, n: 1, bought: 1990, hold: 3 }] });
  assert.equal(sim.nowCurrent(game)[0].rivals.length, 1);
});
