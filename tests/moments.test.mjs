// The big moments are spread over the years, and moving one takes nothing away from an airline that started under the old dates.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';

test('hardly a year goes by with nothing new, and never two in a row', () => {
  const quiet = [];
  for (let y = 1981; y <= 2046; y++) if (!sim.moments(y).length) quiet.push(y);
  assert.ok(quiet.length <= 8, `nothing happens in ${quiet.join(', ')}`);
  for (const y of quiet) assert.ok(!quiet.includes(y + 1), `nothing happens in ${y} and ${y + 1}`);
  for (let y = 1981; y <= 2050; y++) assert.ok(sim.moments(y).length <= 3, `${y}: ${sim.moments(y).join(', ')}`);
});

test('the years still have something new in them to begin with', () => {
  for (let y = 1981; y <= 1995; y++) assert.ok(sim.moments(y).length, `nothing happens in ${y}`);
});

const old = (year) => {
  const game = { ...sim.newGame(), year, log: [{ year: year - 1, net: 1, people: 1000 }] };
  delete game.early; // as it was saved before the years moved
  return sim.completeGame(game);
};

test('an old airline keeps the places and inventions that were already out', () => {
  const game = old(2003);
  assert.ok(sim.canOpen(game, sim.place('shore')));
  assert.ok(sim.canOpen(game, sim.place('mesa')));
  game.tech.push('probe');
  assert.equal(sim.techState(game, sim.tech('scan')), 'ready');
  assert.equal(sim.techState(game, sim.tech('sensors')), 'later'); // this one wasn't out yet, so it comes at its new time
  assert.ok(sim.licenceFor(sim.tech('scan'), 2003) > 0, 'it still earns from one it owns');
  assert.equal(sim.completeGame(structuredClone(game)).early, 2003, 'and it only counts once');
});

test('a new airline waits for the new dates', () => {
  const game = { ...sim.newGame(), year: 2003 };
  assert.equal(sim.completeGame(structuredClone(game)).early, 0);
  assert.ok(!sim.canOpen(game, sim.place('shore')));
  assert.equal(sim.techState(game, sim.tech('scan')), 'later');
});
