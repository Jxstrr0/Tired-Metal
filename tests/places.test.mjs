// What each place asks of a plane, and what it does to a year's flying.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

const r = (id) => sim.place(id);
const PLANE = { kmh: 450 };

test('every place is complete, and says what it asks for in a few words', () => {
  for (const p of sim.PLACES) {
    for (const k of ['dist', 'strip', 'want', 'fare', 'gust']) assert.ok(p[k] > 0, `${p.id} has no ${k}`);
    assert.equal(p.map.length, 2);
    assert.ok(p.people.length, `nobody lives at ${p.id}`);
    assert.equal(!!p.soft, p.surface === 'gravel');
    const asks = sim.asks(p);
    assert.ok(asks.length);
    for (const a of asks) assert.ok(a.text.length < 42, `too long for a phone: ${a.text}`);
  }
});

test('places stand far enough apart on the map to tap', () => {
  const spots = [sim.HOME, ...sim.PLACES];
  for (const a of spots)
    for (const b of spots)
      if (a !== b) assert.ok(Math.hypot(a.map[0] - b.map[0], a.map[1] - b.map[1]) > 7, `${a.id} is on top of ${b.id}`);
});

test('a place opens in its year, once the setup is paid', () => {
  const game = { ...sim.newGame(), year: 1980 },
    ids = () => sim.openPlaces(game).map((p) => p.id);
  assert.deepEqual(ids(), ['gravel', 'river', 'point']);
  game.open.push('ice', 'shore');
  assert.deepEqual(ids(), ['gravel', 'river', 'point']);
  game.year = 1981;
  assert.deepEqual(ids(), ['gravel', 'river', 'point', 'ice']);
});

test('an airport with slots never lets in more than its share', () => {
  const many = Array(9).fill(PLANE),
    total = (list) => list.reduce((a, n) => a + n, 0);
  assert.ok(Math.abs(total(sim.trips(r('capital'), many)) - r('capital').slots) < 1e-9);
  assert.equal(total(sim.trips(r('capital'), many, 1.25)), total(sim.trips(r('capital'), many)));
  assert.ok(total(sim.trips(r('river'), many, 1.25)) > total(sim.trips(r('river'), many)));
});

test('commuters want many flights, and bankers want fast ones', () => {
  assert.ok(sim.turnout(r('commons'), 24) > 2 * sim.turnout(r('commons'), 4));
  assert.equal(sim.turnout(r('river'), 1), 1);
  const gain = (p) => sim.speedPay(p, 700) / sim.speedPay(p, 450);
  assert.ok(gain(r('money')) > gain(r('river')) * 1.4);
});

test('sea air wears metal, and a thicker frame lasts longer in it', () => {
  assert.ok(sim.saltYear({ frame: 0.8 }, r('isle')) > sim.saltYear({ frame: 1.4 }, r('isle')));
  assert.equal(sim.saltYear({ frame: 0.8 }, r('river')), 0);
});

test('the ice comes later as the years go by, but never quite stops', () => {
  assert.ok(sim.openShare(r('ice'), 2020) < sim.openShare(r('ice'), 1990));
  assert.ok(sim.openShare(r('ice'), 2100) > 0);
  assert.equal(sim.openShare(r('river'), 2100), 1);
});

test('thin air is thinner higher up', () => {
  assert.equal(sim.airAt(r('river')), 1);
  assert.ok(sim.airAt(r('ridge')) < 0.8);
});
