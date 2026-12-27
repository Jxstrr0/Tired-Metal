// The factory: the other side of the business. Here you design, test, buy new parts and sell designs. The airline side has your
// planes, routes and money. A switch at the top of both goes from one to the other, and you see a hangar here and the map there.
import * as sim from '../sim/index.js';
import { goToHangar } from '../play/hangar.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign, showBench } from './bench.js';
import { names, showBuild } from './build.js';
import { showEnd } from './end.js';
import { showFleet } from './fleet.js';
import { showOrder } from './order.js';
import { showPlane } from './plane.js';
import { showShop } from './tech.js';
import { app, lens } from '../state.js';
import { icon } from '../ui/icons.js';
import { priceTag, side } from '../ui/stripes.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural, whole } from '../util.js';

// ---- the switch ----
// `on` is the side you're on, 'air' or 'factory'. The small words say what's waiting over there.
export function sides(on) {
  const { game } = app,
    asking = game.orders.length,
    news = asking ? (asking > 1 ? `${asking} airlines are asking` : 'An airline is asking') : sim.newInShop(game).length ? 'New in the shop' : plural(sim.shelf(game).length, 'design');
  const tab = (id, name, words) => `<button data-side="${id}" class="${id === on ? 'on' : ''}" aria-pressed="${id === on}">${name}<i>${words}</i></button>`;
  return `<div class="tabs two">${tab('air', 'Airline', plural(game.planes.length, 'plane'))}${tab('factory', 'Factory', news)}</div>`;
}
export const bindSides = () => onTap('[data-side]:not(.on)', (b) => (b.dataset.side === 'air' ? showAirline() : showFactory()));

// ---- the factory ----
export function showFactory() {
  if (sim.noWayBack(app.game, app.design)) return showEnd(true);
  const { game } = app,
    orders = sim.orderLines(game),
    shelf = sim.shelf(game),
    drawing = game.mk > 0 && sim.engineering(game, app.design) > 0; // something on the drawing board that isn't built yet
  if (shelf[0]) standInHangar(shelf[0]);
  show(
    'factory',
    `${sides('factory')}
    ${orders.length ? `<div class="needs">${orders.map((n, i) => `<button class="need offer" data-order="${i}">${n.title}<small>${n.words}</small></button>`).join('')}</div>` : ''}
    <h2 class="sub">Your designs</h2>
    ${shelf.map(row).join('')}
    <div class="bar short"><button class="${sim.newInShop(game).length ? 'new' : ''}" id="tech">${icon('bag')}Shop</button><button class="go" id="des">${drawing ? `Carry on designing<small>${app.design.seats} seats, not built yet</small>` : `Design a plane<small>${shelf[0] ? `Starts from ${sim.planeName(shelf[0])}` : ''}</small>`}</button></div>`,
  );
  bindSides();
  onTap('[data-order]', (b) => showOrder(orders[+b.dataset.order].go[1]));
  onTap('[data-mk]', (b) => showModel(+b.dataset.mk));
  onTap('#tech', () => showShop());
  onTap('#des', () => {
    if (!drawing) return redesign();
    app.mode = '';
    showBench();
  });
  save();
}

const owned = (s) => (s.planes.length ? `You own ${s.planes.length}` : 'None left');
const row = (s) =>
  `<button class="place one" data-mk="${s.mk}">${side(s)}<b>${sim.planeName(s)}, ${s.d.seats} seats</b><b>${money(sim.drawnPrice(s.d))}</b><small>${owned(s)}</small><small>each</small></button>`;

// A brand new one, with the lamps on. `s` is a design from the shelf.
let shown = '';
function standInHangar({ d, mk }) {
  const now = JSON.stringify([d, mk]);
  if (app.mode === 'hangar' && shown === now) return; // it's there already
  shown = now;
  Object.assign(lens, { orbit: 0.75, tilt: 0.1 });
  goToHangar({ d, mk, tired: 0 }, 'R', 1);
}

// One design: order more of it, or draw a new version. Neither touches the planes you have.
export function showModel(mk) {
  const { game } = app,
    s = sim.shelf(game).find((s) => s.mk === mk);
  if (!s) return showFactory();
  const { sure } = sim.reach(game, s.d, sim.openPlaces(game)),
    n = s.planes.length;
  standInHangar(s);
  show(
    'model',
    `<h1>${sim.planeName(s)}, ${s.d.seats} seats</h1>
    <p>${sim.engineOf(s.d).name}. You first built it in ${s.from}${s.people ? `, and it has carried ${whole(Math.round(s.people / 1000) * 1000)} people` : ''}. ${sure.length ? `It can fly to ${names(sure)}.` : 'It suits none of your routes now.'}</p>
    <button class="opt" id="again">${priceTag(sim.drawnPrice(s.d))}Order more<small>The drawings are paid for, so you only pay for the planes.</small></button>
    <button class="opt" id="next">Draw a new version<small>Starts from this one. ${n ? 'The planes you have stay as they are.' : ''}</small></button>
    ${n ? `<button class="opt" id="mine">${n > 1 ? `See the ${n} you own` : 'See the one you own'}<small>Overhaul, move or sell ${n > 1 ? 'them' : 'it'} on the airline side.</small></button>` : ''}
    <div class="row"><button id="back">Factory</button></div>`,
  );
  onTap('#again', () => showBuild({ again: s }));
  onTap('#next', () => redesign('', null, undefined, s.d));
  onTap('#mine', () => (n > 1 ? showFleet() : showPlane(s.planes[0].id)));
  onTap('#back', showFactory);
}
