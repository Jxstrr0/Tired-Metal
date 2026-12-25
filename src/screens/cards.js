// Cards that come up when a new year starts, before you see the airline.
// Each one gets the airline and returns true if it put a card on the screen. They're asked in order,
// and asked again after each card is answered, so a card must know when it's done (see game.seen).
import * as sim from '../sim/index.js';
import { app } from '../state.js';
import { showCracks } from './cracks.js';
import { showComplaint } from './inspect.js';
import { showNewEngine } from './new-engine.js';

export const CARDS = [
  function cracks(game) {
    const crack = sim.nextCrack(game);
    if (crack) showCracks(crack.id, crack.planes);
    return !!crack;
  },
  function complaint(game) {
    const p = sim.nextComplaint(game);
    if (p) showComplaint(p);
    return !!p;
  },
  function newEngine(game) {
    const id = sim.newestEngine(game.year);
    if (sim.ENGINES[id].from !== game.year || game.seen[id]) return false;
    game.seen[id] = game.year;
    showNewEngine(id);
    return true;
  },
];

export const showNextCard = () => CARDS.some((card) => card(app.game));
