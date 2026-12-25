import * as sim from '../sim/index.js';
import { goToMap } from '../play/fleet.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural } from '../util.js';

// A better engine is on sale: overhaul, replace, or leave it.
export function showNewEngine(engine) {
  const ps = app.game.planes.filter((p) => p.d.engine !== engine);
  if (!ps.length) return redesign('The new engine is here. It pulls 20% harder and burns a third less.');
  const os = ps.map((p) => sim.overhaul(p.d, engine)),
    cost = os.reduce((a, o) => a + o.cost, 0),
    rm = os[0].room,
    sell = ps.reduce((a, p) => a + sim.resale(p, app.game.year), 0);
  show(
    'engine',
    `<h1>${app.game.year}: a better engine</h1><p>It pulls 20% harder and burns a third less fuel. Fuel just got expensive, and your rivals are already ordering it.</p><button class="opt" id="a">Overhaul your ${plural(ps.length, 'plane')}<small>${money(cost)}. ${['Your light frame can only take a turned-down version, and the work takes most of the year.', 'It fits with extra bracing, slightly turned down. About five months in the shop.', 'You built in room to grow, so it bolts right on. Ten weeks in the shop.'][rm]}</small></button><button class="opt" id="b">Design a new plane around it<small>Trade in the old ${ps.length === 1 ? 'one' : 'ones'} for ${money(sell)}.</small></button><button class="opt" id="c">Fly them as they are<small>Free now. Fuel and repairs cost more every year, and seats get harder to sell.</small></button>`,
  );
  onTap('#a', () => {
    sim.doOverhaul(app.game, ps, engine);
    goToMap();
    showAirline();
  });
  onTap('#b', () => {
    app.trade = true;
    redesign('The new engine is in. Size the plane around it.');
  });
  onTap('#c', showAirline);
}
