// The airline before each flight, twice a year: what needs you, your routes, and Fly.
// Nothing here has to be touched. The airline carries on as you left it, so a quiet half year is one tap.
import * as sim from '../sim/index.js';
import { goToMap, showPlaces } from '../play/fleet.js';
import { save } from '../save.js';
import { redesign } from './bench.js';
import { showBank } from './bank.js';
import { showNextCard } from './cards.js';
import { showDeal } from './deal.js';
import { showEnd } from './end.js';
import { showShop } from './tech.js';
import { showFleet } from './fleet.js';
import { goalLine, showGoals } from './goals.js';
import { showPlace } from './place.js';
import { showOrder } from './order.js';
import { showPlane } from './plane.js';
import { showRival } from './rival.js';
import { showUpkeep } from './upkeep.js';
import { halfway, startFlight } from './year.js';
import { app } from '../state.js';
import { trail, wearWords } from '../ui/stripes.js';
import { icon } from '../ui/icons.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural, whole } from '../util.js';

// Where each line of the "needs you" list goes when it's tapped
const GO = {
  bank: showBank,
  deal: showDeal,
  fleet: showFleet,
  order: showOrder,
  place: showPlace,
  plane: showPlane,
  rival: showRival,
  upkeep: showUpkeep,
};

export function showAirline() {
  const game = app.game;
  if (sim.broke(game)) return showEnd(true);
  if (game.year > sim.END_YEAR) return showEnd();
  if (app.mode !== 'map') goToMap();
  else showPlaces();
  save(); // before any card: the flight that landed is kept, even if the game is closed on the card
  if (showNextCard()) return;

  const needs = sim.desk(game);
  const lines = sim.forecast(game);
  const flown = lines.filter((t) => t.planes.length);
  const others = sim.prospects(game, lines);
  const next = sim.expected(game);
  const first = game.mk && !game.log.length && !sim.isFall(game);
  show(
    'air',
    `${first ? `<p class="lead">Your planes are on the routes that suit them. Tap a route to change it. You have until ${sim.END_YEAR} to build the best airline you can.</p>` : halfway()}
    ${needs.length ? `<div class="needs">${needs.map((n, i) => `<button class="need ${n.offer ? 'offer' : n.rank >= 60 ? 'now' : ''}" data-need="${i}">${n.title}${i ? '' : `<small>${n.words}</small>`}</button>`).join('')}</div>` : ''}
    ${goalLine()}
    ${flown.map(flownRow).join('')}
    ${others.map(emptyRow).join('')}
    <div class="bar"><button id="fleet">${icon('plane')}Planes</button><button id="bank">${icon('money')}Money</button><button id="des">${icon('design')}Design</button><button class="${sim.newInShop(game).length ? 'new' : ''}" id="tech">${icon('bag')}Shop</button><button class="go" id="yr">${sim.short(game) ? 'Pay the bills' : `Fly ${sim.flightName(game)}<small>${signed(next)} a year</small>`}</button></div>`,
  );
  onTap('[data-need]', (b) => {
    const [screen, what] = needs[+b.dataset.need].go;
    GO[screen](what);
  });
  onTap('#goal', showGoals);
  onTap('[data-place]', (b) => showPlace(b.dataset.place));
  onTap('#fleet', () => showFleet());
  onTap('#bank', () => showBank());
  onTap('#des', () => redesign());
  onTap('#tech', () => showShop());
  onTap('#yr', () => (sim.short(game) ? showBank() : startFlight()));
  save();
}

export const signed = (v) => (v < 0 ? '' : '+') + money(v);

// A route you fly: what it makes, and how many of the people who want to go you carry
function flownRow(t) {
  const pace = sim.paceAt(app.game, t.r.id),
    deal = (app.game.deals || []).find((o) => o.place === t.r.id),
    left = t.want - t.carried,
    planes = t.planes.map(([p]) => p),
    worn = wearWords(planes);
  const facts = [
    left > 12 ? `${whole(t.carried)} of ${whole(t.want)} people a day` : `All ${whole(t.want)} people a day`,
    planes.length > 1 ? plural(planes.length, 'plane') : '',
    worn === 'Fresh metal' ? '' : worn[0] === '<' ? worn.toLowerCase() : worn,
    pace === sim.PACES.steady ? '' : pace.name.toLowerCase(),
    deal ? 'contract' : '',
    t.rival ? `against ${sim.rivalOf(sim.rivalAt(app.game, t.r.id)).name}` : '',
  ];
  return `<button class="place" data-place="${t.r.id}"><b>${t.r.name}</b><b class="${t.profit < 0 ? 'bad' : ''}">${signed(t.profit)}</b><small>${facts.filter(Boolean).join(', ')}</small>${trail(t.carried / t.want, planes)}</button>`;
}

// Somewhere you could fly
function emptyRow(t) {
  const open = sim.isOpen(app.game, t.r),
    people = `${whole(t.want)} people a day`,
    rival = t.rival && sim.rivalOf(sim.rivalAt(app.game, t.r.id)).name;
  return `<button class="place empty" data-place="${t.r.id}"><b>${t.r.name}</b><b>${open ? '' : `${money(t.r.setup)} to open`}</b><small>${people} ${rival ? `want to go, after ${rival}` : open ? 'have no flight' : 'want to go'}</small></button>`;
}
