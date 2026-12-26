// All your planes, one row each, grouped by design.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { showPlane } from './plane.js';
import { app } from '../state.js';
import { side, wearBar } from '../ui/stripes.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural } from '../util.js';

export function showFleet() {
  const game = app.game,
    extra = sim.typeCosts(game),
    cost = sim.hangarCost(game),
    lines = sim.forecast(game),
    more = sim.bother(lines);
  const planes = [...game.planes].sort((a, b) => a.mk - b.mk || a.built - b.built);
  show(
    'fleet',
    `<h1>${plural(planes.length, 'plane')}, room for ${sim.fleetRoom(game)}</h1>
    ${extra.length ? `<p>You keep parts and training for ${extra.length + 1} different designs. The extra ${extra.length === 1 ? 'one costs' : 'ones cost'} ${money(extra.reduce((a, t) => a + t.cost, 0))} a year.</p>` : ''}
    ${more > 0.05 ? `<p>The office takes ${(sim.officeShare(lines) * 100).toFixed(0)}% of ticket sales. One more plane in the air would cost it ${money(more)} a year.</p>` : ''}
    ${planes.map((p) => `<button class="place one" data-plane="${p.id}">${side(p)}<b>${sim.planeName(p)}, ${p.route ? sim.routeOf(p).name : p.standby ? 'standby' : 'parked'}</b><small>${wearBar([p])}</small></button>`).join('')}
    <button class="opt" id="hangar" ${game.cash < cost ? 'disabled' : ''}>Build another hangar<small>${money(cost)}. Room for ${sim.PER_HANGAR} more planes, even your biggest, and your own crew can work on ${sim.BAYS} more a year.</small></button>
    <div class="row"><button id="back">Back</button><button id="des">Design a plane</button></div>`,
  );
  onTap('[data-plane]', (b) => showPlane(+b.dataset.plane));
  onTap('#hangar', () => {
    sim.buyHangar(game);
    sound.good();
    showFleet();
  });
  onTap('#back', showAirline);
  onTap('#des', () => redesign());
}
