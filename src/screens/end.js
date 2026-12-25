// How it all turned out.
import * as sim from '../sim/index.js';
import { goToMap } from '../play/fleet.js';
import { bestWorth, save } from '../save.js';
import { showBench } from './bench.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money } from '../util.js';

export function showEnd(broke) {
  if (app.mode !== 'map') goToMap();
  const w = sim.worth(app.game);
  const best = bestWorth(w);
  show(
    'end',
    `<h1>${broke ? 'The bank took the keys' : `${sim.END_YEAR}: your airline is worth ${money(w)}`}</h1><p>${broke ? 'You ran out of money. The next plane will know better.' : `You started with $10M. ${w > 200 ? "That's a serious airline." : w > 60 ? 'Solid. A better match of plane to route would push it higher.' : 'It survived. The plane was holding it back.'}`}${best > w && !broke ? ` Your best is ${money(best)}.` : ''}</p><p>${app.game.mk > 1 ? `It took you ${app.game.mk} designs.` : 'You did it all with one design.'} Next time, try ${app.game.planes.length > 2 ? 'one plane built to last' : 'three cheap ones'}.</p><button class="go" style="width:100%" id="again">Play again</button>`,
    'map',
  );
  onTap('#again', () => {
    app.game = sim.newGame();
    app.game.seed = app.game.era = 1 + Math.floor(Math.random() * 1e6);
    app.design = { ...sim.FIRST_DESIGN };
    app.route = sim.ROUTES[0].id;
    app.tested = null;
    app.stormSeen = false;
    app.mode = '';
    app.tries = 1;
    app.part = 'span';
    save();
    showBench('A fresh $10M. This is the plane that hit the trees.');
  });
}
