// Cards that come up when a new year starts, before you see the airline.
// Each one gets the airline and returns true if it put a card on the screen. They're asked in order,
// and asked again after each card is answered, so a card must know when it's done (see game.seen).
import * as sim from '../sim/index.js';
import { app } from '../state.js';
import { showCracks } from './cracks.js';
import { showComplaint } from './inspect.js';
import { showLonger } from './ranks.js';
import { showTrouble } from './order.js';
import { showMade, showNews } from './tech.js';

export const CARDS = [
  function longer(game) {
    const old = game.seen.longer === false; // an airline from when the game ended in 2025
    if (old) showLonger();
    return old;
  },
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
  function made(game) {
    const some = game.made.length > 0;
    if (some) showMade(game);
    return some;
  },
  function news(game) {
    return showNews(game);
  },
];

export const showNextCard = () => CARDS.some((card) => card(app.game));
