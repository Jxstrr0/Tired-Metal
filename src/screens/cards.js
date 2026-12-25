// Cards that come up when a new year starts, before you see the airline.
// Each one gets the airline and returns true if it put a card on the screen. They're asked in order,
// and asked again after each card is answered, so a card must know when it's done (see game.seen).
import * as sim from '../sim/index.js';
import { app } from '../state.js';
import { showCracks } from './cracks.js';
import { showComplaint } from './inspect.js';
import { showTrouble } from './order.js';
import { showNews } from './tech.js';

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
  function trouble(game) {
    const x = sim.troubled(game);
    if (x) showTrouble(x);
    return !!x;
  },
  function news(game) {
    return showNews(game);
  },
];

export const showNextCard = () => CARDS.some((card) => card(app.game));
