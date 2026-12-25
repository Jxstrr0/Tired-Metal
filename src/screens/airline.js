// The airline at the start of a year: what needs you, your routes, and Fly.
// Nothing here has to be touched. The airline carries on as you left it, so a quiet year is one tap.
import * as sim from '../sim/index.js';
import { goToMap, showPlaces } from '../play/fleet.js';
import { save } from '../save.js';
import { redesign } from './bench.js';
import { showBank } from './bank.js';
import { showNextCard } from './cards.js';
import { showDeal } from './deal.js';
import { showEnd } from './end.js';
import { canBuyTech, showTech } from './tech.js';
import { showFleet } from './fleet.js';
import { showPlace } from './place.js';
import { showOrder } from './order.js';
import { showPlane } from './plane.js';
import { showRival } from './rival.js';
import { startYear } from './year.js';
import { app } from '../state.js';
import { icon } from '../ui/icons.js';
import { onTap, show } from '../ui/sheet.js';
import { clamp, money, plural, whole } from '../util.js';

// Where each line of the "needs you" list goes when it's tapped
const GO = {
  bank: showBank,
  deal: showDeal,
  fleet: showFleet,
  order: showOrder,
  place: showPlace,
  plane: showPlane,
  rival: showRival,
};

// The drawing beside each of those lines
const ICONS = { bank: 'money', deal: 'paper', order: 'paper', place: 'place', rival: 'place' };
const needIcon = (n) => (n.key.startsWith('metal') ? 'crack' : ICONS[n.go[0]] || 'plane');

export function showAirline() {
  const game = app.game;
  if (sim.broke(game)) return showEnd(true);
  if (game.year > sim.END_YEAR) return showEnd();
  if (app.mode !== 'map') goToMap();
  else showPlaces();
  if (showNextCard()) return;

  const needs = sim.desk(game);
  const lines = sim.forecast(game);
  const flown = lines.filter((t) => t.planes.length);
  const others = sim.prospects(game, lines);
  const next = sim.expected(game);
  const first = game.mk && !game.log.length;
  show(
    'air',
    `${first ? '<p class="lead">Your planes are on the routes that suit them. Tap a route to change it.</p>' : ''}
    ${needs.map((n, i) => `<button class="need ${n.rank >= 60 ? 'now' : ''}" data-need="${i}">${icon(needIcon(n), 26)}<span>${n.title}<small>${n.words}</small></span>${icon('go')}</button>`).join('')}
    ${flown.map(flownRow).join('')}
    ${others.map(emptyRow).join('')}
    <div class="bar"><button id="fleet">${icon('plane')}Planes</button><button id="bank">${icon('money')}Money</button><button id="des">${icon('design')}Design</button><button class="${canBuyTech(game) ? 'new' : ''}" id="tech">${icon('wrench')}Workshop</button><button class="go" id="yr">${sim.short(game) ? 'Pay the bills' : `Fly ${game.year}<small>about ${signed(next)}</small>`}</button></div>`,
  );
  onTap('[data-need]', (b) => {
    const [screen, what] = needs[+b.dataset.need].go;
    GO[screen](what);
  });
  onTap('[data-place]', (b) => showPlace(b.dataset.place));
  onTap('#fleet', () => showFleet());
  onTap('#bank', () => showBank());
  onTap('#des', () => redesign());
  onTap('#tech', () => showTech());
  onTap('#yr', () => (sim.short(game) ? showBank() : startYear()));
  save();
}

export const signed = (v) => (v < 0 ? '' : '+') + money(v);

function flownRow(t) {
  const pace = sim.paceAt(app.game, t.r.id),
    deal = (app.game.deals || []).find((o) => o.place === t.r.id),
    left = t.want - t.carried;
  const facts = [
    plural(t.planes.length, 'plane'),
    left > 12 ? `${whole(t.carried)} of ${whole(t.want)} people a day` : `all ${whole(t.want)} people a day`,
    pace === sim.PACES.steady ? '' : pace.name.toLowerCase(),
    deal ? 'contract' : '',
    t.rival ? `against ${sim.rivalOf(sim.rivalAt(app.game, t.r.id)).name}` : '',
  ];
  return `<button class="place" data-place="${t.r.id}"><b>${t.r.name}</b><b class="${t.profit < 0 ? 'bad' : ''}">${signed(t.profit)}</b><small>${facts.filter(Boolean).join(', ')}</small>${wearBar(t.planes.map(([p]) => p))}${icon('go', 18)}</button>`;
}

const emptyRow = (t) =>
  `<button class="place empty" data-place="${t.r.id}"><b>${t.r.name}</b><span></span><small>${sim.isOpen(app.game, t.r) ? 'Nobody flies there.' : `Costs ${money(t.r.setup)} to open.`} ${whole(t.want)} people a day want to go${t.rival ? `, after ${sim.rivalOf(sim.rivalAt(app.game, t.r.id)).name}` : ''}</small>${icon('go', 18)}</button>`;

// How worn the most tired of these planes is. A crack only shows here once somebody has found it.
export const wearBar = (ps, words) => {
  const w = Math.max(...ps.map((p) => p.tired || 0)),
    state = ps.some(sim.hasKnownCrack)
      ? '<span class="bad">Cracked, still flying</span>'
      : words || (w < 0.05 ? 'Fresh metal' : `Metal ${Math.round(Math.min(1, w) * 100)}% worn`);
  return `<span class="wear"><u><i style="width:${clamp(w * 100, 3, 100)}%"></i></u>${state}</span>`;
};
