// What's going on right now. Every screen reads and changes these three objects.
import { FIRST_DESIGN, newGame, ROUTES } from './sim/index.js';

export const app = {
  // saved in this browser (see save.js)
  game: newGame(), // the airline, described in sim/airline.js
  design: { ...FIRST_DESIGN }, // the plane on the design screen
  tries: 0, // test flights so far
  stormSeen: false, // the first storm is always shown

  // where you are
  mode: 'bench', // what the 3D view is doing: bench, roll, climb, pull, fall, slide, over, map, year, storm
  view: '', // which screen the sheet shows
  asking: false, // a card wants an answer before you go anywhere else
  clock: 0, // seconds since the mode started

  // the design screen
  route: ROUTES[0].id, // the place you're designing for
  part: 'span', // the part being changed
  asked: null, // the check you tapped to hear more about
  brief: null, // what a customer wants: { place, asks }, see brief() in sim/contracts.js

  plane: null, // the 3D plane on the strip
  flight: {}, // the flight being shown
  report: null, // the year just flown
  fast: false, // years go by quicker
  run: null, // the quiet seasons going by on their own (sim/matters.js)
};

// The camera around the plane, how close a pinch has brought it (1 is normal), and how much it shakes.
// `to` is a view it's gliding to by itself (showPart in play/camera.js).
export const lens = { orbit: 0.62, tilt: 0.12, zoom: 1, to: null, spinIdle: 0, shake: 0, snap: true };

// 3D places that are only built once they're needed.
export const stage = { map: null };
