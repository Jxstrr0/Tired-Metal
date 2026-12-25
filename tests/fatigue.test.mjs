// The crack rules, checked without a browser.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { completeDesign, fit, limits, place, stats, storm } from '../src/sim/index.js';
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
test('sea air wears the cabin and the wheels, and says so', () => {
  const sea = { ...R, salt: 0.09 };
  assert.ok(F.jointLasts(D, sea, 'body') < life(D, 'body'));
  assert.equal(F.jointLasts(D, sea, 'wing'), life(D, 'wing'));
  assert.match(F.because(D, sea, 'body'), /Sea air/);
  assert.equal(F.because(D, R, 'body'), F.JOINTS.body.why);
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
    sim.markFound(S, S.planes[0], 'wing').map((p) => p.id),
    [2],
  );
  assert.equal(F.metal(S.planes[2]).wing.found, false);
});
test('repairs do what they say, and cost more the more they fix', () => {
  const S = { year: 1995, planes: [plane()], cash: 5 },
    p = S.planes[0],
    g = F.metal(p).wing;
  g.crack = 20;
  const jobs = sim.repairs(S, [p], 'wing');
  assert.deepEqual(
    jobs.map((j) => j.how),
    ['drill', 'patch', 'rebuild'],
  );
  assert.ok(jobs[0].cost < jobs[1].cost && jobs[1].cost < jobs[2].cost);
  const before = F.crackYears(p, R, 'wing')[0];
  sim.mend(S, [p], 'wing', 'drill');
  assert.equal(F.crackYears(p, R, 'wing')[0], before + sim.HOLD_YEARS);
  assert.equal(
    sim.repairs(S, [p], 'wing').some((j) => j.how === 'drill'),
    false,
  );
  sim.mend(S, [p], 'wing', 'patch');
  assert.equal(g.crack, 0);
  g.crack = 9;
  assert.deepEqual(
    sim.repairs(S, [p], 'wing').map((j) => j.how),
    ['drill', 'rebuild'],
  );
  const limit = stats(p.d).limit;
  sim.mend(S, [p], 'wing', 'rebuild');
  assert.ok(stats(p.d).limit > limit);
  assert.ok(S.cash < 5);
});
test('carbon hides its cracks until you knock or scan, and only takes a bonded patch', () => {
  const carbon = { tire: 0.3, grow: 1, hide: 0.9, spread: 1, fix: 2, patch: false },
    g = { crack: 15 };
  assert.equal(F.crackShows(g, F.mixAgeing(carbon)), 'hear');
  assert.equal(F.crackShows(g, F.mixAgeing(carbon, {}, ['probe'])), 'hear');
  assert.equal(F.crackShows(g, F.mixAgeing(carbon, {}, ['scan'])), 'see');
  assert.equal(sim.canFix(g, 'patch', F.mixAgeing(carbon)), false);
  assert.equal(sim.canFix(g, 'patch', F.mixAgeing(carbon, {}, ['patch'])), true);
  assert.equal(sim.canFix(g, 'drill', F.mixAgeing(carbon, {}, ['patch'])), false);
});
test('a spare spar keeps a cracked wing on for longer', () => {
  const p = plane();
  F.metal(p).wing.crack = 20;
  assert.ok(F.crackYears(p, R, 'wing', F.mixAgeing({}, { tear: 0.5 }))[0] > F.crackYears(p, R, 'wing')[0]);
});
test('worry only uses what the player knows', () => {
  const p = plane(),
    S = { year: 1990, planes: [p] };
  F.metal(p).wing.crack = 15;
  assert.equal(sim.worry(S, p).level, 0);
  sim.markFound(S, p, 'wing');
  assert.ok(sim.worry(S, p).level > 0);
});
test('a full hangar makes the last repairs dearer, and the price shown is the price paid', () => {
  const game = { ...sim.newGame(), cash: 50, planes: [1, 2, 3].map((id) => plane({ id, route: 'gravel' })) };
  game.planes.forEach((p) => Object.assign(F.metal(p).gear, { crack: 20, found: true }));
  const [drill, patch] = sim.repairs(game, game.planes, 'gear');
  assert.deepEqual([drill.away, patch.away], [0, 1]);
  sim.mend(game, game.planes, 'gear', 'patch');
  assert.ok(Math.abs(50 - game.cash - patch.cost) < 1e-9);
  assert.equal(sim.shop(game).free, 0);
});
test('flying flat out wears every joint sooner, and new metal goes where it is needed most', () => {
  const p = plane();
  assert.ok(F.yearsToCrack(p, R, F.PLAIN, 1.8) < F.yearsToCrack(p, R));
  F.metal(p).tail.worn = 0.9;
  sim.newMetal({ ...sim.newGame(), planes: [p] }, p);
  assert.equal(F.metal(p).tail.worn, 0);
  assert.ok(F.metal(p).tail.strong);
});
test('the versions offered after a crack really last, and still fly the route', () => {
  let n = 0;
  for (let i = 0; i < 60; i++) {
    const d = completeDesign({});
    for (const k in limits()) {
      const [a, b, st] = limits()[k];
      d[k] = +(a + (((i * 7919 + k.length * 31) % 97) / 97) * (b - a)).toFixed(2);
      d[k] = Math.round(d[k] / st) * st;
    }
    if (!fit(d, R).ok) continue;
    for (const id in F.JOINTS) {
      if (life(d, id) > 20) continue;
      for (const f of sim.fixes(d, R, F.cured(d, R, id), { limits: limits() })) {
        assert.ok(life(f.d, id) >= Math.max(12, life(d, id) * 2), `${id}: ${f.title}`);
        if (!f.warn) assert.ok(fit(f.d, R).ok);
        n++;
      }
    }
  }
  assert.ok(n > 5, `only ${n} versions`);
});
test('an old saved plane still loads', () => {
  const g = F.metal({ id: 4, mk: 1, d: D, tired: 1, cracked: true }).wing;
  assert.ok(g.crack > 0 && g.found);
});
test('a cracked joint is asked about when it is found, again when it is urgent, and never twice for the same thing', () => {
  const p = plane({ route: 'gravel' }),
    game = { ...sim.newGame(), planes: [p] },
    g = F.metal(p).gear;
  assert.equal(sim.nextCrack(game), null);
  g.crack = 16;
  sim.markFound(game, p, 'gear');
  assert.equal(sim.nextCrack(game).id, 'gear');
  assert.equal(sim.nextCrack(game), null);
  g.crack = 400;
  assert.equal(sim.nextCrack(game).id, 'gear');
  assert.equal(sim.nextCrack(game), null);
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
          for (let p; (p = sim.nextComplaint(game));)
            sim.mechanicsSee(game, p).forEach((id) => sim.markFound(game, p, id));
          for (let c; (c = sim.nextCrack(game));) sim.mend(game, c.planes, c.id, 'rebuild');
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
test('the crew always says something before a joint gives out', () => {
  let broke = 0;
  for (let seed = 1; seed < 60; seed++) {
    const game = { ...sim.newGame(), seed: seed * 977, cash: 1000 };
    sim.buy(game, completeDesign({ ...D, frame: 0.8 + (seed % 5) * 0.1 }), 2, seed);
    game.planes.forEach((p) => (p.route = 'gravel'));
    for (let y = 0; y < 25; y++) {
      const felt = new Map(game.planes.map((p) => [p, sim.complaints(game, p)]));
      for (const e of sim.flyYear(game).ev)
        if (e.type === 'failed') {
          broke++;
          assert.ok(felt.get(e.p).includes(e.joint), `${e.joint} broke without a word`);
        }
    }
  }
  assert.ok(broke > 20, `only ${broke} broke`);
});
test('each plane is brought up once a year, and carbon can hide from the mechanics', () => {
  const p = plane({ route: 'gravel' }),
    game = { ...sim.newGame(), planes: [p] };
  F.metal(p).body.crack = 60;
  assert.equal(sim.nextComplaint(game), p);
  assert.equal(sim.nextComplaint(game), null);
  assert.deepEqual(sim.mechanicsSee(game, p), ['body']);
  game.year++;
  assert.equal(sim.nextComplaint(game), p);
});
test('looking yourself beats paying the mechanics: it is free, and a knock finds what they miss', () => {
  const game = sim.newGame(),
    p = plane();
  assert.ok(sim.lookCost(p) > sim.repairs(game, [p], 'wing').find((j) => j.how === 'patch').cost * 0.7);
  p.d = { ...p.d, skin: 'carbon' };
  Object.assign(F.metal(p).wing, { crack: 30 });
  assert.equal(F.crackShows(F.metal(p).wing, sim.ageing(game, p.d)), 'hear');
  assert.deepEqual(sim.mechanicsSee(game, p), []);
});
