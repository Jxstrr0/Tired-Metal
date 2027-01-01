// The airline before each flight, twice a year: what needs you, your routes, and Fly.
// Nothing here has to be touched. The airline carries on as you left it, so a quiet half year is one tap.
import * as sim from '../sim/index.js';
import { goToMap, showPlaces } from '../play/fleet.js';
import { save } from '../save.js';
import { showBank } from './bank.js';
import { redesign } from './bench.js';
import { showNextCard } from './cards.js';
import { showDeal } from './deal.js';
import { showEnd } from './end.js';
import { showModel } from './factory.js';
import { showFleet } from './fleet.js';
import { goalLine, showGoals, stepLine } from './goals.js';
import { showOverhaul } from './overhaul.js';
import { showPlace } from './place.js';
import { showPlane } from './plane.js';
import { rankLine, showRanks } from './ranks.js';
import { showRival } from './rival.js';
import { nextThere } from './season.js';
import { freshLine, showInvention, showShop, workLine } from './tech.js';
import { stopAt } from './trail.js';
import { showUpkeep } from './upkeep.js';
import { warning } from './why.js';
import { halfway, startFlight } from './year.js';
import { app } from '../state.js';
import { trail, wearWords } from '../ui/stripes.js';
import { icon } from '../ui/icons.js';
import { onTap, show } from '../ui/sheet.js';
import { money, whole } from '../util.js';

// Where each line of the "needs you" list, and the next step, goes when it's tapped
const GO = {
  bank: showBank,
  deal: showDeal,
  // a sketch to take an old plane's place, straight onto the drawing board
  draw: ({ r, d, old }) => redesign(`A rough sketch to take over from ${nameOf(old)}. Change anything you like. When you build it, trade the old one in.`, null, r, d),
  engine: ({ id, to }) => showOverhaul(planeById(id), showAirline, { parts: [{ slot: 'engine', to }] }),
  fleet: showFleet,
  item: showInvention,
  model: showModel,
  place: showPlace,
  plane: showPlane,
  rival: showRival,
  upkeep: showUpkeep,
};

const planeById = (id) => app.game.planes.find((p) => p.id === id);
const nameOf = (id) => sim.planeName(planeById(id));

export function showAirline() {
  const game = app.game;
  if (sim.broke(game, app.design)) return showEnd(true);
  if (game.year > sim.lastYear(game)) return showEnd();
  if (app.mode !== 'map') goToMap(); // out of the factory, if that's where you were
  else showPlaces();
  save(); // before any card: the flight that landed is kept, even if the game is closed on the card
  app.asking = true;
  if (showNextCard()) return;
  stopAt('air', showAirline);

  const needs = sim.desk(game);
  const lines = sim.forecast(game);
  const flown = lines
    .filter((t) => t.planes.length)
    .map((t) => ({ ...t, jobs: sim.jobsAt(game, t.r.id, lines) }))
    .sort((a, b) => b.profit + b.jobs - a.profit - a.jobs); // the best earner first, like the report
  const grounded = sim.planeBooks(game, lines).filter((b) => !b.r);
  const others = sim.prospects(game, lines);
  const next = sim.expected(game);
  const step = sim.nextStep(game);
  sim.keepAim(game, step);
  const changed = sim.ahead(game, lines); // beside last year
  const first = game.mk && !game.log.length && !sim.isFall(game);
  const skips = game.log.length && !sim.short(game); // after the first year, once you've seen how one goes
  show(
    'air',
    `${first ? `<p class="lead">Your planes are on the routes that suit them. Tap a route to change it, or Factory at the top to design your next plane. You have until ${sim.lastYear(game)} to build the biggest airline of all.</p>` : halfway()}
    ${needs.length ? `<div class="needs">${needs.map((n, i) => `<button class="need ${n.offer ? 'offer' : n.rank >= 60 ? 'now' : ''}" data-need="${i}">${n.title}${i ? '' : `<small>${n.words}</small>`}</button>`).join('')}</div>` : ''}
    ${step ? stepLine(step) : ''}
    ${workLine()}
    ${flown.map((t) => flownRow(t, changed[t.r.id])).join('')}
    ${grounded.length ? groundRow(grounded) : ''}
    ${step ? '' : goalLine()}
    ${first ? '' : rankLine()}
    ${freshLine()}
    ${others.map(emptyRow).join('')}
    <div class="bar${skips ? ' four' : ''}"><button id="fleet">${icon('plane')}Planes</button><button id="bank">${icon('money')}Money</button>${skips ? `<button id="skip">${icon('fast')}Skip ahead</button>` : ''}<button class="go" id="yr">${sim.short(game) ? 'Pay the bills' : `Fly ${sim.flightName(game)}<small>${signed(next)} a year</small>`}</button></div>`,
  );
  onTap('[data-need]', (b) => {
    const [screen, what] = needs[+b.dataset.need].go;
    GO[screen](what);
  });
  onTap('#goal', showGoals);
  onTap('#fresh', () => showShop());
  onTap('[data-work]', (b) => showInvention(b.dataset.work));
  onTap('#rank', () => showRanks());
  onTap('#step', () => GO[step.go[0]](step.go[1]));
  onTap('[data-place]', (b) => showPlace(b.dataset.place));
  onTap('#fleet, #ground', () => showFleet());
  onTap('#bank', () => showBank());
  onTap('#skip', () => startFlight(sim.startRun(game)));
  onTap('#yr', () => (sim.short(game) ? showBank() : startFlight()));
  save();
}

export const signed = (v) => (v < 0 ? '' : '+') + money(v);

// A route you fly: which planes, what it makes with its contracts, how many of the people who want to go you carry, and why it makes less than last year
function flownRow(t, change) {
  const pace = sim.paceAt(app.game, t.r.id, sim.isFall(app.game)),
    deal = (app.game.deals || []).find((o) => o.place === t.r.id),
    left = t.want - t.carried,
    planes = t.planes.map(([p]) => p),
    made = t.profit + t.jobs,
    worn = wearWords(planes);
  const facts = [
    left > 12 ? `${whole(t.carried)} of ${whole(t.want)} people a day` : `All ${whole(t.want)} people a day`,
    worn === 'Fresh metal' ? '' : worn[0] === '<' ? worn.toLowerCase() : worn,
    nextThere(t.r),
    pace === sim.PACES.steady ? '' : pace.name.toLowerCase(),
    t.jobs > 0 ? `with ${money(t.jobs)} from a contract` : t.jobs < 0 ? `less ${money(-t.jobs)} for a missed contract` : deal ? `contract from ${deal.from}` : '',
    t.rival ? `against ${sim.rivalOf(sim.rivalAt(app.game, t.r.id)).name}` : '',
  ];
  return `<button class="place" data-place="${t.r.id}"><b>${t.r.name}</b><b class="${made < 0 ? 'bad' : ''}">${signed(made)}</b><small><i>${sim.mkNames(planes)}</i></small><small>${facts.filter(Boolean).join(', ')}</small>${warning(change)}${trail(t.carried / t.want, planes)}</button>`;
}

// Planes that aren't on a route, so none of them is ever out of sight
function groundRow(books) {
  const standby = books.filter((b) => b.p.standby).length,
    title = standby === books.length ? 'On standby' : standby ? 'Standby and parked' : 'Parked';
  const covering = books.some((b) => b.income);
  return `<button class="place ground" id="ground"><b>${title} <i>${sim.mkNames(books.map((b) => b.p))}</i></b><b>${signed(books.reduce((a, b) => a + b.profit, 0))}</b><small>${covering ? 'Stepping in while others are in the hangar' : 'At home, not flying'}</small></button>`;
}

// Somewhere you could fly
function emptyRow(t) {
  const open = sim.isOpen(app.game, t.r),
    people = `${whole(t.want)} people a day`,
    { p, cost, gain } = sim.startAt(app.game, t.r),
    how = p ? `${sim.planeName(p)} can fly there` : `needs a new plane${cost ? `, near ${money(cost)} in all, ${gain > 0.05 ? `for about ${money(gain)} a year` : "and wouldn't pay yet"}` : ''}`,
    rival = t.rival && sim.rivalOf(sim.rivalAt(app.game, t.r.id)).name;
  return `<button class="place empty" data-place="${t.r.id}"><b>${t.r.name}</b><b>${open ? '' : `${money(t.r.setup)} to open`}</b><small>${people}${rival ? `, after ${rival}` : ''}</small><small></small><small>${how[0].toUpperCase() + how.slice(1)}</small></button>`;
}
