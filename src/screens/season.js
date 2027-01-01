// The two halves of the year in words: when a place is busy, and when a plane is best in the hangar.
import * as sim from '../sim/index.js';
import { app } from '../state.js';

const HALF = { true: 'summer and fall', false: 'winter and spring' };
const upFirst = (s) => s[0].toUpperCase() + s.slice(1);
const percent = (n) => `${Math.round(n * 100)}%`;
export const busyHalf = (r) => HALF[r.swing > 0];
export const quietHalf = (r) => HALF[r.swing < 0];

// On a place's own screen
export function yearThere(r) {
  if (r.season) return `The strip melts in July. Until the new year, planes from here stand by for your others, and you can work on them without missing a flight.`;
  if (!r.swing) return '';
  const more = Math.abs(r.swing);
  return `${upFirst(busyHalf(r))} are busy: ${percent(more)} more people, who pay ${percent(sim.fareIn(r, r.swing > 0) - 1)} more. In ${quietHalf(r)}, ${percent(more)} fewer want to go.`;
}

// In a list, about the next flight
export function nextThere(r) {
  const fall = sim.isFall(app.game);
  if (!sim.flyingIn(r, fall)) return 'strip melted until the new year';
  return sim.busyIn(r, fall) > 0 ? 'busy this flight' : ''; // a quiet one goes without saying: half of them are
}

// Is now a good time to have a plane from there in the hangar?
export function hangarTime(r) {
  const fall = sim.isFall(app.game);
  if (r?.season) return fall ? `The strip at ${r.name} has melted, so it misses nothing.` : `The strip at ${r.name} melts after this flight, and then it would miss nothing.`;
  if (!r?.swing) return '';
  return sim.busyIn(r, fall) < 0 ? `${r.name} is quiet this flight, so it's a good time.` : `This is the busy flight at ${r.name}. The one after is quieter.`;
}
