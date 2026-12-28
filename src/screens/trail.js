// The way back. Every screen you can stop at says where it is, and Back goes to the one you came from, as far down as you left it.
// The switch at the top of the screen (sides() in ui/sheet.js) skips all of that and goes straight to the airline or the factory.
import { goToMap } from '../play/fleet.js';
import { showAirline } from './airline.js';
import { app } from '../state.js';
import { sheet, SIDE } from '../ui/sheet.js';

const HOMES = ['air', 'factory']; // nothing is behind these
let trail = []; // { view, open, at }, the screen you're on last

// Call it before a screen shows itself. `open` puts the same screen back up. A kind of screen is only on the trail once, where you
// were last, so tapping from place to place never makes the way back longer.
export function stopAt(view, open) {
  const last = trail.at(-1);
  if (last && last.view === app.view && last.view !== view) last.at = sheet.scrollTop;
  trail = HOMES.includes(view) ? [] : trail.filter((s) => s.view !== view);
  trail.push({ view, open, at: 0 });
  app.asking = false;
  if (SIDE[view] === 'air' && app.mode !== 'map') goToMap(); // the airline side always stands over the map
}

export function goBack() {
  trail.pop();
  const s = trail.at(-1);
  if (!s) return showAirline();
  const { at } = s; // opening it starts a new note of how far down you are
  s.open();
  if (app.view === s.view) sheet.scrollTop = at;
}

// Is that the screen Back would go to?
export const cameFrom = (view) => trail.at(-2)?.view === view;
