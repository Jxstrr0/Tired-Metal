// How many to build, and trading in the old ones. Then the real plane turns up.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { showBench } from './bench.js';
import { bindFixes, findFixes, fixButtons } from './lesson.js';
import { track } from '../site/analytics.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money, plural, whole } from '../util.js';

const names = (rs) =>
  rs
    .map((r) => r.name)
    .join(', ')
    .replace(/, ([^,]*)$/, ' and $1');

export function showBuild() {
  const { game, design } = app,
    price = sim.drawnPrice(design),
    all = (n) => sim.unitPrice(game, design, n) * n,
    work = sim.engineering(game, design),
    { sure, maybe } = sim.reach(game, design, sim.openPlaces(game)),
    old = game.planes,
    gain = app.trade ? old.reduce((a, p) => a + sim.saleValue(game, p), 0) : 0,
    purse = game.cash + gain - work,
    max = Math.min(app.trade ? sim.fleetRoom(game) : sim.roomLeft(game), Math.floor(purse / price + 1e-6));
  const why =
    !sure.length && !maybe.length
      ? "It can't fly any of your routes yet. Check the red numbers."
      : !app.trade && sim.roomLeft(game) < 1
        ? 'Your hangar is full. Sell a plane, trade in the old ones, or build another hangar.'
        : max < 1
          ? `One costs ${money(price + work)}${work ? ' with the engineering' : ''} and you have ${money(game.cash + gain)}. Make it cheaper${old.length ? ', or fly another year first' : ''}.`
          : '';
  const where = [
    sure.length && `It can fly to ${names(sure)}.`,
    maybe.length && `<b>It might not make it to ${names(maybe)}.</b> You'd find out when it's built.`,
  ];
  const loose = sim.known(game, design).strong;
  const about = [
    `Each one costs ${money(price)}${work ? `, plus ${money(work)} once to engineer it` : ''}.`,
    ...where,
    loose[1] - loose[0] > 0.2 && 'You never tested the wings.',
  ].filter(Boolean);
  show(
    'build',
    `<h1>${why ? 'Not yet' : 'How many?'}</h1><p>${why || about.join(' ')}</p>${old.length ? `<button class="opt" id="tr">${app.trade ? '✓ Trading in' : 'Trade in'} the old ${old.length === 1 ? 'plane' : 'planes'}<small>Worth ${money(old.reduce((a, p) => a + sim.saleValue(game, p), 0))} toward the new ones.</small></button>` : ''}${why ? '' : Array.from({ length: Math.min(max, 4) }, (_, i) => `<button class="opt" data-n="${i + 1}">${plural(i + 1, 'plane')}<small>${money(all(i + 1) + work)}, leaves ${money(purse - all(i + 1))}</small></button>`).join('')}<div class="row"><button id="no">Back to the plane</button></div>`,
  );
  onTap('#tr', () => {
    app.trade = !app.trade;
    showBuild();
  });
  onTap('#no', () => showBench());
  onTap('[data-n]', (b) => {
    if (app.trade) {
      game.cash += gain;
      game.planes = [];
    }
    sim.spend(game, sim.DRAWING, work);
    game.mk++;
    sim.buy(game, design, +b.dataset.n, game.mk);
    sim.built(game, design);
    track('planes_built', { count: +b.dataset.n, design: game.mk, year: game.year, seats: design.seats });
    game.home = design.fam;
    app.trade = false;
    app.brief = null;
    deliver(maybe);
  });
}

// The first one flies home, so you find out what it really weighs and drinks.
function deliver(maybe) {
  const { game, design } = app,
    news = [sim.learnWeight(game, design), sim.learnThirst(game, design)].filter(Boolean);
  sim.assign(game);
  sound.good();
  save();
  const lost = maybe.find((r) => !sim.fit(design, r).ok);
  if (!lost) return showAirline();
  const c = sim.fit(design, lost).why,
    list = findFixes(design, lost, c.id);
  const gap = {
    runway: `It needs ${whole(c.value)} m at ${lost.name}, and there are only ${whole(c.limit)}.`,
    range: `It can fly ${whole(c.value)} km. ${lost.name} needs ${whole(c.limit)}.`,
  };
  show(
    'surprise',
    `<h1>It can't fly to ${lost.name} after all</h1><p>${[...news, gap[c.id] || sim.why(design, c.id, lost), 'A test flight would have shown it. The next version could fix it.'].join(' ')}</p><button class="opt go" id="a">Fly it somewhere else<small>${sim.reach(game, design, sim.openPlaces(game)).sure.length ? 'It still suits other routes.' : 'It has nowhere to go yet.'}</small></button>${fixButtons(list)}`,
  );
  onTap('#a', showAirline);
  bindFixes(list);
}
