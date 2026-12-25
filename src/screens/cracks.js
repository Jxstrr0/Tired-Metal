// The metal gave out: fix, keep flying, or scrap. Owned by the metal fatigue work.
import * as sim from '../sim/index.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money } from '../util.js';

export function showCracks(ps) {
  const cost = ps.reduce((a, p) => a + sim.fixCost(p), 0),
    sell = ps.reduce((a, p) => a + sim.resale(p, app.game.year) * 0.7, 0),
    one = ps.length === 1;
  show(
    'crack',
    `<h1>Tired metal</h1><p>${one ? `One of your planes has cracks` : `${ps.length} of your planes have the same cracks`}, right where the wings meet the body. ${ps.some((p) => !p.d.brace) ? 'The design flies too close to its limit.' : 'The braces bought it a few more years, and now those are up.'}</p><button class="opt go" id="a">Ground ${one ? 'it' : 'them'} and fix ${one ? 'it' : 'them'}<small>${money(cost)}. ${one ? 'It misses' : 'They miss'} three months, then ${one ? 'comes' : 'come'} back stronger.</small></button><button class="opt" id="b">Keep flying<small>Free. Each plane has about a 1 in 2 chance of a wing giving out this year.</small></button><button class="opt" id="c">Scrap ${one ? 'it' : 'them'} and design a better one<small>You get ${money(sell)} back.</small></button>`,
  );
  onTap('#a', () => {
    sim.repair(app.game, ps);
    showAirline();
  });
  onTap('#b', showAirline);
  onTap('#c', () => {
    app.game.cash += sell;
    app.game.planes = app.game.planes.filter((p) => !ps.includes(p));
    const d = ps[0].d;
    if (!app.game.planes.length) app.design = { ...d };
    redesign('Those cracks started at the wing root. A stronger frame, or shorter wings.');
  });
}
