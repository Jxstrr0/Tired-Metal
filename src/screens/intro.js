// The first screen: a plane that can't clear the trees.
import * as sim from '../sim/index.js';
import { takeoff } from '../play/flight.js';
import { goToStrip } from '../play/stage.js';
import { tune } from './bench.js';
import { app, lens } from '../state.js';
import { track } from '../site/analytics.js';
import { onTap, show } from '../ui/sheet.js';

export function showIntro() {
  tune();
  app.mode = 'bench';
  lens.orbit = 0.72; // from the front, at its best. The take-off swings round behind it
  lens.tilt = 0.09;
  goToStrip();
  show(
    'intro',
    `<h1>This plane has 800\u00a0m of gravel to get off the ground</h1><p>Past that, it's trees. Think it'll make it?</p><button class="go wide" id="go">Take off</button>`,
  );
  onTap('#go', () => {
    track('game_started', { how: 'new' });
    takeoff(app.design, sim.place(app.route));
  });
}
