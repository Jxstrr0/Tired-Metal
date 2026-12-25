// The crack rules, checked without a browser.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { completeDesign, fit, LIMITS, place, stats, storm } from '../src/sim/index.js';
import * as F from '../src/sim/fatigue.js';
const R = place('gravel'),
  D = completeDesign({ seats: 24, span: 22, hp: 1100, fuel: 1000, frame: 1 });
const plane = (o = {}) => ({ id: 1, mk: 1, d: { ...D }, built: 1988, ...o }),
  life = (d, id) => F.jointLasts(d, R, id);

test('each slider wears out its own part', () => {
  for (const [id, more] of [
    ['wing', { span: 26 }],
    ['engine', { hp: 1800 }],
    ['tank', { fuel: 2000 }],
    ['body', { seats: 40 }],
    ['gear', { span: 17 }],
    ['tail', { hp: 2200 }],
  ])
    assert.ok(life({ ...D, ...more }, id) < life(D, id), `${id} should tire sooner with ${JSON.stringify(more)}`);
});
test('a stronger frame helps every part', () => {
  for (const id in F.JOINTS) assert.ok(life({ ...D, frame: 1.3 }, id) > life(D, id), id);
});
test('the wing keeps the old wear formula', () => {
  const s = stats(D);
  assert.ok(Math.abs(1 / life(D, 'wing') - 0.5 * (storm(s, R) / s.limit / 0.9) ** 5) < 1e-9);
});
test('a crack never breaks in the year it starts', () => {
  for (let i = 0; i < 400; i++) {
    const p = plane({ id: i, d: { ...D, frame: 0.7, span: 27 } });
    for (let y = 0; y < 30; y++) {
      const before = Object.fromEntries(Object.entries(F.metal(p)).map(([k, g]) => [k, g.crack]));
      for (const id of F.wearYear(p, R, 1.12)) assert.ok(before[id] > 0);
    }
  }
});
test('sisters crack in the same place, but not all in the same year', () => {
  const ps = Array.from({ length: 12 }, (_, id) => plane({ id })),
    years = ps.map((p) => {
      for (let y = 1; y < 200; y++) {
        F.wearYear(p, R);
        if (F.metal(p).wing.crack) return y;
      }
    });
  assert.equal(new Set(ps.map((p) => F.metal(p).wing.spot.replace(/[LR]$/, ''))).size, 1);
  assert.ok(new Set(years).size > 1);
});
test('finding one tells the mechanics where to look on its sisters', () => {
  const S = { year: 1995, planes: [plane({ id: 1 }), plane({ id: 2 }), plane({ id: 3, mk: 2 })], cash: 5 };
  S.planes.forEach((p) => (F.metal(p).wing.crack = 10));
  assert.deepEqual(
    F.markFound(S, S.planes[0], 'wing').map((p) => p.id),
    [2],
  );
  assert.equal(F.metal(S.planes[2]).wing.found, false);
});
test('repairs do what they say, and cost more the more they fix', () => {
  const S = { year: 1995, planes: [plane()], cash: 5 },
    p = S.planes[0],
    g = F.metal(p).wing;
  g.crack = 20;
  const jobs = F.repairs([p], 'wing');
  assert.deepEqual(
    jobs.map((j) => j.how),
    ['drill', 'patch', 'rebuild'],
  );
  assert.ok(jobs[0].cost < jobs[1].cost && jobs[1].cost < jobs[2].cost);
  const before = F.yearsLeft(p, R, 'wing')[0];
  F.mend(S, [p], 'wing', 'drill');
  assert.equal(F.yearsLeft(p, R, 'wing')[0], before + F.HOLD_YEARS);
  assert.equal(
    F.repairs([p], 'wing').some((j) => j.how === 'drill'),
    false,
  );
  F.mend(S, [p], 'wing', 'patch');
  assert.equal(g.crack, 0);
  g.crack = 9;
  assert.deepEqual(
    F.repairs([p], 'wing').map((j) => j.how),
    ['drill', 'rebuild'],
  );
  const limit = stats(p.d).limit;
  F.mend(S, [p], 'wing', 'rebuild');
  assert.ok(stats(p.d).limit > limit);
  assert.ok(S.cash < 5);
});
test('carbon hides its cracks until you knock or scan, and only takes a bonded patch', () => {
  const carbon = { tire: 0.3, grow: 1, hide: 0.9, spread: 1, fix: 2, patch: false },
    g = { crack: 15 };
  assert.equal(F.crackShows(g, F.mixAgeing(carbon)), 'hear');
  assert.equal(F.crackShows(g, F.mixAgeing(carbon, {}, ['probe'])), 'hear');
  assert.equal(F.crackShows(g, F.mixAgeing(carbon, {}, ['scan'])), 'see');
  assert.equal(F.canFix(g, 'patch', F.mixAgeing(carbon)), false);
  assert.equal(F.canFix(g, 'patch', F.mixAgeing(carbon, {}, ['patch'])), true);
  assert.equal(F.canFix(g, 'drill', F.mixAgeing(carbon, {}, ['patch'])), false);
});
test('a spare spar keeps a cracked wing on for longer', () => {
  const p = plane();
  F.metal(p).wing.crack = 20;
  assert.ok(F.yearsLeft(p, R, 'wing', F.mixAgeing({}, { tear: 0.5 }))[0] > F.yearsLeft(p, R, 'wing')[0]);
});
test('worry only uses what the player knows', () => {
  const p = plane(),
    S = { year: 1990, planes: [p] };
  F.metal(p).wing.crack = 15;
  assert.equal(F.worry(S, p).level, 0);
  F.markFound(S, p, 'wing');
  assert.equal(F.worry(S, p).level, 2);
});
test('the lesson really makes it last longer, and the plane still flies the route', () => {
  let n = 0;
  for (let i = 0; i < 300; i++) {
    const d = completeDesign({});
    for (const k in LIMITS) {
      const [a, b, st] = LIMITS[k];
      d[k] = +(a + (((i * 7919 + k.length * 31) % 97) / 97) * (b - a)).toFixed(2);
      d[k] = Math.round(d[k] / st) * st;
    }
    if (!fit(d, R).ok) continue;
    for (const id in F.JOINTS)
      for (const x of F.lesson(d, R, id).fixes) {
        const e = { ...d, [x.part]: x.to };
        assert.ok(fit(e, R).ok);
        assert.ok(life(e, id) > life(d, id));
        n++;
      }
  }
  assert.ok(n > 5, `only ${n} lessons`);
});
test('an old saved plane still loads', () => {
  const g = F.metal({ id: 4, mk: 1, d: D, tired: 1, cracked: true }).wing;
  assert.ok(g.crack > 0 && g.found);
});
test('a cracked joint is asked about when it is found, again when it is urgent, and never twice for the same thing', () => {
  const p = plane({ route: 'gravel' }),
    game = { ...sim.newGame(), planes: [p] },
    g = F.metal(p).gear;
  assert.equal(F.nextCrack(game), null);
  g.crack = 16;
  F.mechanicsLook(game);
  assert.equal(F.nextCrack(game).id, 'gear');
  assert.equal(F.nextCrack(game), null);
  g.crack = 400;
  assert.equal(F.nextCrack(game).id, 'gear');
  assert.equal(F.nextCrack(game), null);
});
test('a neglected fleet breaks, and a looked-after one does not', () => {
  const run = (care) => {
    let broke = 0;
    for (let seed = 1; seed < 40; seed++) {
      const game = { ...sim.newGame(), seed: seed * 977, cash: 1000 };
      sim.buy(game, completeDesign({ ...D, frame: 1.05 }), 2, seed);
      game.planes.forEach((p) => (p.route = 'gravel'));
      for (let y = 0; y < 20; y++) {
        if (care) {
          F.mechanicsLook(game);
          for (let c; (c = F.nextCrack(game));) F.mend(game, c.planes, c.id, 'rebuild');
        }
        broke += sim.flyYear(game).ev.filter((e) => e.type === 'failed').length;
      }
    }
    return broke;
  };
  const ignored = run(false),
    cared = run(true);
  assert.ok(ignored > 20, `only ${ignored} broke`);
  assert.ok(cared < ignored * 0.15, `${cared} broke even with care, ${ignored} without`);
});
