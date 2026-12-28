// Every plane that needs work, in one place, so looking after ten planes takes no longer than looking after one.
// Cracks still get looked at one by one. New metal for worn planes is one tap for the lot, but never the red button: a simulated
// airline that always does it ends up worth about half as much as one that patches cracks as they come.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { showFleet } from './fleet.js';
import { showPlane } from './plane.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { side } from '../ui/stripes.js';
import { onTap, show } from '../ui/sheet.js';
import { money, yearsText } from '../util.js';

export function showUpkeep() {
  const { game } = app,
    { cracked, worn } = sim.needWork(game);
  if (!cracked.length && !worn.length) return showAirline();
  const planes = worn.map((x) => x.p),
    all = sim.newMetalBill(game, planes),
    fits = planes.length - all.away;
  stopAt('upkeep', showUpkeep);
  show(
    'upkeep',
    `<h1>${sim.workTitle(cracked, worn)}</h1>
    ${cracked.length && worn.length ? '<h2 class="sub">Look at these first</h2>' : ''}${cracked.map(({ p, words }) => row(p, words)).join('')}
    ${cracked.length && worn.length ? '<h2 class="sub">Wearing out</h2>' : ''}${worn.map(({ p, years }) => row(p, `Cracks in ${yearsText(years)}`)).join('')}
    ${worn.length ? `<p>You can leave these and patch each crack when it comes, which costs less. New metal now means there's no crack to miss, and they're away for 3 months.</p>${bringIn('all', planes, all)}` : ''}
    ${all.away && fits ? bringIn('fits', planes.slice(0, fits), sim.newMetalBill(game, planes.slice(0, fits))) : ''}
    <div class="row way"><button id="back">Back</button><button id="fleet">All planes</button></div>`,
  );
  onTap('[data-plane]', (b) => showPlane(+b.dataset.plane));
  for (const [id, list] of [['all', planes], ['fits', planes.slice(0, fits)]])
    onTap(`#${id}`, () => {
      sim.newMetalForAll(game, list);
      sound.good();
      showUpkeep();
    });
  onTap('#back', goBack);
  onTap('#fleet', () => showFleet());
  save();
}

const row = (p, words) =>
  `<button class="place one" data-plane="${p.id}">${side(p)}<b>${sim.planeName(p)}, ${p.route ? sim.routeOf(p).name : 'parked'}</b><small>${words}</small></button>`;

// A button that brings these planes in, with what it costs
function bringIn(id, planes, { cost, away }) {
  const n = planes.length,
    what = id === 'fits' ? `Only the ${n === 1 ? 'most worn one' : `${n} most worn`}` : n === 1 ? 'New metal for it' : `New metal for all ${n}`;
  const where = id === 'fits' ? 'Your own hangar has room for that.' : away ? `Your hangar has no room for ${away} of them, so another company does ${away === 1 ? 'it' : 'those'} for half as much again.` : '';
  return `<button class="opt" id="${id}" ${app.game.cash < cost ? 'disabled' : ''}>${what}<small>${money(cost)}. ${where}</small></button>`;
}
