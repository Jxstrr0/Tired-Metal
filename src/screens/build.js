// How many to build, and trading in the old ones.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { showBench } from './bench.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural } from '../util.js';

export function showBuild() {
  const s = sim.stats(app.design),
    each = (n) => sim.unitPrice(app.game, app.design, n),
    can = sim.openPlaces(app.game).filter((r) => sim.fit(app.design, r).ok),
    old = app.game.planes,
    gain = app.trade ? old.reduce((a, p) => a + sim.saleValue(app.game, p), 0) : 0,
    max = Math.min(
      app.trade ? sim.fleetRoom(app.game) : sim.roomLeft(app.game),
      Math.floor((app.game.cash + gain) / s.price + 1e-6),
    );
  const why = !can.length
    ? "It can't fly any of your routes yet. Check the red numbers."
    : !app.trade && sim.roomLeft(app.game) < 1
      ? 'Your hangar is full. Sell a plane, trade in the old ones, or build another hangar.'
      : max < 1
        ? `One costs ${money(s.price)} and you have ${money(app.game.cash + gain)}. Make it cheaper, or fly another year first.`
        : '';
  show(
    'build',
    `<h1>${why ? 'Not yet' : 'How many?'}</h1><p>${
      why ||
      `Each one costs ${money(s.price)}. It can fly to ${can
        .map((r) => r.name)
        .join(', ')
        .replace(/, ([^,]*)$/, ' and $1')}.${app.tested ? '' : ' You never tested the wings.'}`
    }</p>${old.length ? `<button class="opt" id="tr">${app.trade ? '✓ Trading in' : 'Trade in'} the old ${old.length === 1 ? 'plane' : 'planes'}<small>Worth ${money(old.reduce((a, p) => a + sim.saleValue(app.game, p), 0))} toward the new ones.</small></button>` : ''}${why ? '' : Array.from({ length: Math.min(max, 4) }, (_, i) => `<button class="opt" data-n="${i + 1}">${plural(i + 1, 'plane')}<small>${money(each(i + 1) * (i + 1))}, leaves ${money(app.game.cash + gain - each(i + 1) * (i + 1))}</small></button>`).join('')}<div class="row"><button class="alt" id="no">Back to the plane</button></div>`,
  );
  onTap('#tr', () => {
    app.trade = !app.trade;
    showBuild();
  });
  onTap('#no', () => showBench());
  onTap('[data-n]', (b) => {
    if (app.trade) {
      app.game.cash += gain;
      app.game.planes = [];
    }
    app.game.mk++;
    sim.buy(app.game, app.design, +b.dataset.n, app.game.mk);
    app.trade = false;
    sim.assign(app.game);
    sound.good();
    save();
    showAirline();
  });
}
