// The Longlight Passport (https://longlight.games/passport) collects a small stamp from every Longlight game.
// This makes Tired Metal's: headline numbers only, never the save. It's kept in this browser, where the Passport reads
// it through passport-stamp.html. passport-kit.js is the studio's own file, copied in unchanged.
import './passport-kit.js';
import { bestWorth } from '../save.js';
import * as sim from '../sim/index.js';
import { app } from '../state.js';
import { VERSION } from '../version.js';

const KEY = 'tired-metal-passport';
const kit = globalThis.LonglightPassport;

// What goes on the stamp, or null before the first year is flown. `had` is the stamp from before.
export function stampFields(game, best, had) {
  if (!game.log.length) return null;
  const people = game.log.reduce((a, y) => a + (y.people || 0), 0),
    finished = game.year > sim.END_YEAR && !sim.broke(game),
    everFinished = finished || had?.flags?.includes('career_complete');
  const stats = [
    { id: 'best_worth', label: 'Best airline', value: Math.round(Math.max(best, sim.worth(game))), unit: '$M' },
    { id: 'years_flown', label: 'Years flown', value: game.log.length },
    { id: 'people', label: 'People carried', value: Math.round(people) },
    { id: 'designs', label: 'Planes designed', value: game.mk },
    { id: 'fleet', label: 'Planes flying', value: game.planes.length },
  ];
  return {
    game: 'tiredmetal',
    ver: VERSION,
    headline: finished ? `Flew all the way to ${sim.END_YEAR}` : `Running an airline in ${Math.min(game.year, sim.END_YEAR)}`,
    stats: stats.filter((s) => s.value > 0),
    flags: everFinished ? ['career_complete'] : [],
  };
}

function makeStamp() {
  let had = null;
  try {
    had = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  const fields = stampFields(app.game, bestWorth(0), had);
  return fields && kit.make(fields);
}

export const keepStamp = () => kit.save(KEY, makeStamp());
export const canStamp = () => kit.supported() && app.game.log.length > 0;

// Straight from a tap, or the browser won't open the new tab.
export function openPassport() {
  const stamp = makeStamp();
  if (!stamp) return;
  kit.save(KEY, stamp);
  kit.open(stamp).catch(() => {});
}
