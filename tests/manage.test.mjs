// The rules for running the airline.  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const GOOD = sim.completeDesign({ seats: 24, span: 25.5, hp: 1050, fuel: 1300, frame: 0.85 }); // flies to gravel and river
let id = 1;
const plane = (route, more = {}) => ({
  id: id++,
  d: { ...GOOD },
  mk: 1,
  built: 1988,
  route,
  tired: 0,
  out: 0,
  ...more,
});
const airline = (planes, more = {}) => ({ ...sim.newGame(), year: 1988, planes, ...more });
const at = (game, r) => sim.forecast(game).find((t) => t.r.id === r);

test('flat out carries more and wears faster, easy does the reverse', () => {
  const game = airline([plane('river')]),
    p = game.planes[0],
    steady = at(game, 'river').carried,
    years = sim.yearsLeft(game, p);
  sim.setPace(game, 'river', 'flat');
  assert.ok(at(game, 'river').carried > steady && sim.yearsLeft(game, p) < years);
  sim.setPace(game, 'river', 'easy');
  assert.ok(at(game, 'river').carried < steady && sim.yearsLeft(game, p) > years);
  sim.setPace(game, 'river', 'steady');
  assert.deepEqual(game.pace, {});
});
test('a standby covers for a plane in the shop, and only where it can fly', () => {
  const game = airline([plane('gravel', { out: 0.5 })]),
    alone = at(game, 'gravel');
  game.planes.push(plane(null));
  const covered = at(game, 'gravel');
  assert.ok(covered.profit > alone.profit && covered.missed < alone.missed && covered.cover.length === 1);
  game.planes[1].d.fat = false;
  assert.equal(at(game, 'gravel').cover.length, 0);
});
test('a standby only has one year to give', () => {
  const game = airline([plane('river', { out: 0.8 }), plane('gravel', { out: 0.8 }), plane(null)]);
  const used = sim
    .forecast(game)
    .flatMap((t) => t.cover)
    .reduce((a, c) => a + c.share, 0);
  assert.ok(used <= 1 + 1e-9 && used > 0.9);
});
test('a second design costs money, a second version of the same one does not', () => {
  const game = airline([plane('river'), plane('river', { mk: 2 })]);
  assert.equal(sim.typeCosts(game).length, 1);
  game.planes.forEach((p) => {
    p.d.fam = 4;
  });
  assert.equal(sim.typeCosts(game).length, 0);
});
test('a full hangar sends work to a dearer shop, never refuses it', () => {
  const game = airline([plane('river'), plane('river'), plane('river')]);
  const costs = game.planes.map((p) => sim.sendToShop(game, p, 1, 0.25));
  assert.deepEqual(costs, [1, 1, 1.5]);
  assert.equal(game.cash, 6.5);
  game.year++;
  assert.equal(sim.shop(game).free, sim.BAYS);
});
test('dispatch finds work, and nothing a player does to try out a place sticks', () => {
  const game = airline([plane(null), plane(null)]);
  sim.placeValue(game, game.planes[0], 'river');
  assert.equal(game.planes[0].route, null);
  assert.equal(sim.dispatch(game, game.planes).length, 2);
  assert.ok(sim.routeProfit(game) > 0);
});
test('selling pays out and takes the plane away', () => {
  const game = airline([plane('river'), plane('river', { tired: 1 })]),
    [a, b] = game.planes;
  assert.ok(sim.saleValue(game, b) < sim.saleValue(game, a));
  const v = sim.saleValue(game, b);
  sim.sell(game, b);
  assert.equal(game.planes.length, 1);
  assert.ok(Math.abs(game.cash - 10 - v) < 1e-9);
});
test('the bank lends against the metal, and calls the loan when it wears out', () => {
  const game = airline([plane('river'), plane('river')]),
    n = sim.borrow(game, 99);
  assert.ok(n > 0 && sim.credit(game) < 1e-9 && Math.abs(game.cash - 10 - n) < 1e-9);
  assert.equal(sim.settle(game), 0, 'not called straight away');
  game.planes.forEach((p) => {
    p.tired = 1;
    p.built = 1980;
  });
  assert.ok(sim.settle(game) > 0 && game.loan < n);
  sim.repay(game, 99);
  assert.equal(game.loan, 0);
});
test('an overdraft borrows first, then you are short, then broke', () => {
  const game = airline([plane('river')], { cash: -0.5 });
  sim.settle(game);
  assert.equal(sim.short(game), 0);
  game.cash = -3;
  game.loan = sim.loanLimit(game);
  assert.ok(sim.short(game) > 0);
  assert.equal(sim.broke({ ...game, cash: -30 }), true);
});
test('every offer can be met by a plane you could build and pay for', () => {
  let made = 0;
  for (let seed = 1; seed < 60; seed++) {
    const game = airline([plane('river')], { seed: seed * 991 }),
      o = sim.makeOffer(game);
    if (!o) continue;
    made++;
    assert.ok(o.need > 0 && o.pay > 0 && sim.place(o.place), JSON.stringify(o));
    if (['daily', 'trips'].includes(o.key)) continue;
    let found = false;
    for (let seats = 10; seats <= 50 && !found; seats += 4)
      for (let span = 14; span <= 34 && !found; span += 2)
        for (let hp = 600; hp <= 2600 && !found; hp += 200)
          for (const fuel of [600, 1100, 1700, 2500])
            for (const frame of [0.8, 1.1, 1.4, 1.8]) {
              const d = sim.completeDesign({ seats, span, hp, fuel, frame, fat: !!sim.place(o.place).soft }),
                s = sim.stats(d);
              if (s.price < 14 && sim.suits(o, d, s).ok && sim.storm(s, sim.place(o.place)) < s.limit) {
                found = true;
                break;
              }
            }
    assert.ok(found, 'nothing can do ' + JSON.stringify(o));
  }
  assert.ok(made > 40);
});
test('the same save gets the same offers', () => {
  const a = airline([plane('river')]),
    b = airline([plane('river')]);
  assert.deepEqual(sim.newOffers(a), sim.newOffers(b));
});
test('a contract pays, forgives one miss for a fine, then ends', () => {
  const game = airline([plane('river')], { deals: [], offers: [] }),
    o = { id: 'x', kind: 'team', place: 'river', key: 'seats', need: 20, pay: 1, fine: 1.2, years: 5, made: 1988 };
  sim.sign(game, o);
  assert.equal(sim.settleDeals(game, sim.forecast(game)).length, 0, 'starts next year');
  game.year++;
  assert.equal(sim.settleDeals(game, sim.forecast(game))[0].money, 1);
  game.planes[0].route = null;
  game.year++;
  let r = sim.settleDeals(game, sim.forecast(game))[0];
  assert.equal(r.money, -1.2);
  assert.equal(r.lost, false);
  game.year++;
  r = sim.settleDeals(game, sim.forecast(game))[0];
  assert.equal(r.lost, true);
  assert.equal(game.deals.length, 0);
  assert.ok(game.name < 1);
});
test('the clinic wants cover when the plane is in the shop', () => {
  const game = airline([plane('river', { out: 0.3 })]),
    o = { id: 'c', kind: 'clinic', place: 'river', key: 'limit', need: 1, pay: 1, fine: 1, years: 5 };
  assert.equal(sim.standing(game, o).ok, false);
  game.planes.push(plane(null));
  assert.equal(sim.standing(game, o).ok, true);
});
test('the desk is quiet when all is well, and never longer than three', () => {
  const game = airline([plane('river'), plane('river')]);
  assert.ok(sim.desk(game).length <= 1, JSON.stringify(sim.desk(game)));
  game.cash = -5;
  game.planes.push(plane(null), plane('gravel', { tired: 0.99 }), plane('gravel'), plane('gravel'), plane('gravel'));
  const d = sim.desk(game);
  assert.equal(d.length, 3);
  assert.equal(d[0].key, 'short');
});
test('planes that need work share one line, so there is room for other news', () => {
  const worn = (route) => {
      const p = plane(route);
      sim.metal(p).wing.worn = 0.98;
      return p;
    },
    game = airline([worn('river'), worn('gravel'), worn('river')], { cash: 50 }),
    upkeep = (game) => sim.desk(game, { max: 99 }).filter((n) => /^(metal|worn)/.test(n.key));
  assert.equal(sim.wearingOut(game).length, 3);
  assert.deepEqual(upkeep(game).map((n) => n.go[0]), ['upkeep']);
  // your own hangar has room for two, and the third costs half as much again
  const planes = sim.wearingOut(game).map((x) => x.p),
    bill = sim.newMetalBill(game, planes);
  assert.equal(bill.away, 1);
  sim.newMetalForAll(game, planes);
  assert.ok(Math.abs(50 - game.cash - bill.cost) < 1e-9, 'it costs what the button said');
  assert.equal(upkeep(game).length, 0, 'and then the line goes away');
  // one on its own still goes straight to the plane
  assert.equal(upkeep(airline([worn('river'), plane('river')]))[0].go[0], 'plane');
});

// An airline doing well late in the game, with only small planes
const rich = (more = {}) =>
  airline([plane('river'), plane('gravel')], {
    ...{ year: 2006, cash: 80, tech: ['jet1', 'mid'], log: [2003, 2004, 2005].map((year) => ({ year, net: 30, people: 1e6 })) },
    ...more,
  });
test('a big job asks for two things at once, more than you have and never more than you could build', () => {
  let made = 0;
  for (let seed = 1; seed < 40; seed++) {
    const game = rich({ seed: seed * 991 }),
      o = sim.makeBigOffer(game);
    if (!o) continue;
    made++;
    assert.ok(o.need > 0 && o.also.need > 0, JSON.stringify(o));
    assert.ok(o.pay >= 30 * 0.1 && o.pay <= 30 * 0.2, 'a good share of a year');
    assert.ok(!game.planes.some((p) => sim.suits(o, p.d).ok), 'not one you have');
    assert.ok(sim.possible(game, sim.place(o.place), 6000).some((x) => sim.suits(o, x.d, x.s).ok), 'nothing can do ' + JSON.stringify(o));
    assert.equal(sim.brief(o).asks.length, 2);
    assert.doesNotMatch(sim.jobWords(o), /undefined|NaN/);
  }
  assert.ok(made > 25, `only ${made}`);
});
test('big jobs leave alone a small airline, the early years and the last ones', () => {
  const poor = [2003, 2004, 2005].map((year) => ({ year, net: 3, people: 1e5 }));
  for (let seed = 1; seed < 20; seed++)
    for (const more of [{ log: poor }, { year: 1995 }, { year: sim.END_YEAR - 4 }]) assert.equal(sim.makeBigOffer(rich({ seed: seed * 991, ...more })), null);
});
test('a big job stays open for two years, and one is plenty', () => {
  const game = rich();
  for (let i = 0; i < 12 && !game.offers.some((o) => sim.KINDS[o.kind].big); i++) sim.newOffers(Object.assign(game, { offersFor: 0 }));
  const big = () => game.offers.filter((o) => sim.KINDS[o.kind].big);
  assert.equal(big().length, 1);
  const [o] = big();
  game.year++;
  sim.newOffers(game);
  assert.deepEqual(big(), [o]);
  game.year++;
  sim.newOffers(game);
  assert.ok(!big().includes(o));
});

test('old saves without any of the new fields still work', () => {
  const game = { year: 1990, cash: 3, planes: [plane('river')], name: 1, seed: 3 };
  sim.settle(game);
  sim.newOffers(game);
  sim.settleDeals(game, sim.forecast(game));
  sim.desk(game);
  assert.equal(sim.hangars(game), 1);
  assert.equal(sim.interest(game), 0);
});

test('what you expect is what you get in a calm year', () => {
  const game = airline([plane('river')], { loan: 1 }),
    next = sim.expected(game),
    r = sim.flyYear(game);
  assert.equal(r.ev.length, 0);
  assert.ok(Math.abs(r.net - next) < 1e-9);
});
test('a slump makes planes worth less, so a big loan gets called and a small one does not', () => {
  const calm = airline([plane('river'), plane('river')], { year: 1990 });
  const bad = { ...calm, year: 2020 };
  assert.ok(sim.market(calm).slump === 1 && sim.market(bad).slump < 0.6);
  const old = calm.planes.map((p) => ({ ...p, built: 2018 }));
  const owe = (share, year) => {
    const game = airline(old, { year, cash: 1 });
    game.loan = share * sim.fleetValue({ ...game, year: 2019 });
    return sim.settle(game);
  };
  assert.ok(owe(0.58, 2020) > 0);
  assert.equal(owe(0.25, 2020), 0);
  assert.equal(owe(0.58, 2019), 0);
});
test('the desk warns before the bank calls the loan', () => {
  const game = airline([plane('river'), plane('river')]);
  game.loan = sim.fleetValue(game) * 0.7;
  assert.ok(sim.desk(game).some((n) => n.key === 'loan'));
  game.loan = sim.fleetValue(game) * 0.4;
  assert.ok(!sim.desk(game).some((n) => n.key === 'loan'));
});
test('fuel bought ahead costs more today and holds when prices jump', () => {
  const game = airline([plane('river')], { year: 2007 }),
    lock = sim.lockOffer(game),
    bill = (year, more) => sim.fuelBill({ ...game, year, ...more });
  assert.ok(bill(2007, { lock }) > bill(2007) && bill(2008, { lock }) < bill(2008));
});
test('a lean year shows up as less money once the planes are not all full', () => {
  const game = airline(
    Array.from({ length: 6 }, () => plane('river')),
    { year: 1980 },
  );
  assert.ok(sim.leanYear(game) < sim.expected(game));
});
test('the office takes more with every plane that flies', () => {
  const routes = (n) => [{ income: 100, planes: Array(n).fill([]) }];
  assert.ok(sim.officeShare(routes(20)) > 2 * sim.officeShare(routes(4)));
  assert.ok(Math.abs(sim.office(routes(5)) - sim.office(routes(4)) - sim.bother(routes(4))) < 1e-9);
});
test('a hangar costs more when you own more of them, or fly bigger planes', () => {
  const small = airline([plane('river')]),
    big = airline([plane('river', { d: { ...GOOD, seats: 200 } })]);
  assert.ok(sim.hangarCost(big) > sim.hangarCost(small));
  assert.ok(sim.hangarCost({ ...small, hangars: 3 }) > sim.hangarCost(small));
});

// ---- findings from a playtest, 29 Dec 2026 ----
test('a job for more trips than one plane can fly says how many planes it takes', () => {
  const game = airline([plane('gravel'), plane('gravel'), plane('gravel')]),
    one = sim.forecast(airline([plane('river')])).find((t) => t.r.id === 'river'),
    trips = one.planes[0][1].room / GOOD.seats,
    job = (need) => ({ id: 'm', kind: 'mail', place: 'river', key: 'trips', need, pay: 1, fine: 1.2, years: 5 });
  const before = JSON.stringify(game),
    easy = sim.crewFor(game, job(Math.floor(trips))),
    hard = sim.crewFor(game, job(Math.floor(trips) + 1)),
    never = sim.crewFor(game, job(99));
  assert.deepEqual([easy.ok, easy.send.length], [true, 1]);
  assert.deepEqual([hard.ok, hard.send.length], [true, 2]);
  assert.ok(hard.first < Math.floor(trips) + 1 && hard.got >= Math.floor(trips) + 1);
  assert.deepEqual([never.ok, never.send.length], [false, 3]);
  assert.equal(JSON.stringify(game), before, 'looking changed the airline');
  // and it's the truth: send that many, and the job is done
  for (const p of hard.send) p.route = 'river';
  assert.ok(sim.standing(game, job(Math.floor(trips) + 1)).ok);
  assert.equal(sim.crewFor(game, { ...job(1), kind: 'team', key: 'seats' }), null, 'one plane does that or it does not');
});
test("a route that pays through its contract isn't called a loser", () => {
  const game = airline([plane('river')], { name: 0.15 }),
    loses = () => sim.desk(game, { max: 9 }).some((x) => x.key === 'lossriver');
  assert.ok(at(game, 'river').profit < -0.05 && loses());
  game.deals = [{ id: 'x', kind: 'team', place: 'river', key: 'seats', need: 20, pay: 5, fine: 6, years: 5, from: 1988, until: 1992, strikes: 0 }];
  assert.equal(sim.jobsAt(game, 'river', sim.forecast(game)), 5);
  assert.ok(!loses());
  game.deals[0].need = 40;
  assert.equal(sim.jobsAt(game, 'river', sim.forecast(game)), -6);
  game.deals[0].from = 1989;
  assert.equal(sim.jobsAt(game, 'river', sim.forecast(game)), 0, 'not before it starts');
});
