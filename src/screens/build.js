// How many to build, and which old planes to trade in, if any. Then the real plane turns up.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { showEnd } from './end.js';
import { standInHangar } from './factory.js';
import { bindFixes, findFixes, fixButtons } from './lesson.js';
import { goBack, stopAt } from './trail.js';
import { track } from '../site/analytics.js';
import { app } from '../state.js';
import { onTap, sheet, show } from '../ui/sheet.js';
import { side, wearWords } from '../ui/stripes.js';
import { money, plural, whole } from '../util.js';

export const names = (rs) =>
  rs
    .map((r) => r.name)
    .join(', ')
    .replace(/, ([^,]*)$/, ' and $1');

// What the first plane of a design costs, piece by piece: { price (the plane), work (engineering it), opening (the place it's designed for, if that
// isn't open yet), pays (for opening it, when the plane can get there) }. The Build button and the page it opens both add these up.
export function firstBill(design, again) {
  const { game } = app,
    target = sim.place(app.route),
    opening = !again && target && !sim.isOpen(game, target) && sim.canOpen(game, target) ? target : null,
    { sure, maybe } = opening ? sim.reach(game, design, [opening]) : { sure: [], maybe: [] };
  return { price: sim.drawnPrice(design), work: again ? 0 : sim.engineering(game, design), opening, pays: sure.length || maybe.length ? opening.setup : 0 };
}

// `picked` holds the old planes going in as part payment. Nothing is picked until you pick it, and leaving forgets it.
// `again` is a design from the shelf (sim/shelf.js), when you're ordering more of it. Without one it's what's on the drawing board.
export function showBuild({ again, picked = new Set() } = {}) {
  const { game } = app;
  if (sim.broke(game, app.design)) return showEnd(true); // no planes, and not enough for even the smallest
  stopAt('build', () => showBuild({ again, picked }));
  if (again) standInHangar(again);
  const design = again?.d ?? app.design,
    all = (n) => sim.unitPrice(game, design, n) * n,
    // designed for a place you haven't opened yet? Then opening it is part of the bill
    { price, work, opening, pays } = firstBill(design, again),
    { sure, maybe } = sim.reach(game, design, [...sim.openPlaces(game), ...(opening ? [opening] : [])]),
    gain = worth(picked),
    purse = game.cash + gain - work - pays,
    max = Math.min(sim.roomLeft(game) + picked.size, Math.floor(purse / price + 1e-6));
  // Not quite enough? The bank may lend the rest, against the planes you have and the new one.
  const gap = price - purse,
    most = sim.creditFor(picked.size ? sim.without(game, [...picked]) : game, design),
    lend = max < 1 && gap > 0 && sim.roomLeft(game) + picked.size > 0 && gap <= most ? Math.min(most, gap + sim.spare(price)) : 0, // and a little to fly on
    tight = lend && lend - gap < sim.spare(price) / 2;
  const extras = pays ? ` with ${work ? 'the engineering and ' : ''}opening ${opening.name}` : work ? ' with the engineering' : '';
  const fly = game.planes.length > 0, // with none, waiting brings no money in
    wait = again ? (fly ? `Fly another year first${lend ? ', or borrow the rest' : ''}.` : '') : `Make it cheaper${fly ? ', or fly another year first' : ''}${lend ? ', or borrow the rest' : ''}.`;
  const why =
    (again && sim.blocked(game, design)) ||
    (!sure.length && !maybe.length
      ? `It can't fly any of your routes${again ? ', so there would be nothing for it to do' : ' yet. Check the red numbers'}.`
      : sim.roomLeft(game) + picked.size < 1
        ? 'Your hangar is full. Sell a plane, trade one in, or build another hangar.'
        : max < 1
          ? `One costs ${money(price + work + pays)}${extras} and you have ${money(game.cash + gain)}${picked.size ? ' with the trade-in' : ''}. ${wait}`
          : '');
  const where = [
    sure.length && `It can fly to ${names(sure)}.`,
    maybe.length && `<b>It might not make it to ${names(maybe)}.</b> You'd find out when it's built.`,
  ];
  const [low, high] = again ? [0, 0] : sim.known(game, design).strong;
  const about = [
    `Each one costs ${money(price)}${work ? `, plus ${money(work)} once to engineer it` : ''}.`,
    pays && `Opening ${opening.name} adds ${money(pays)}.`,
    ...where,
    high - low > 0.2 && 'You never tested the wings.',
  ].filter(Boolean);
  // one to four, or as many as you're trading in
  const counts = [1, 2, 3, 4, ...(picked.size > 4 ? [picked.size] : [])].filter((n) => n <= max);
  const trade = picked.size
    ? `Trading in ${sim.mkNames([...picked])}<small>${money(gain)} toward the new ones. Tap to change which.</small>`
    : 'Trade in old planes<small>Only the ones you pick. The rest keep flying.</small>';
  show(
    'build',
    `<h1>${why ? 'Not yet' : again ? `How many more ${sim.planeName(again)}?` : 'How many?'}</h1><p>${why ? [why, ...(lend ? where : [])].filter(Boolean).join(' ') : about.join(' ')}</p>
    ${why ? '' : counts.map((n) => `<button class="opt" data-n="${n}">${plural(n, 'plane')}<small>${money(all(n) + work + pays)}, leaves ${money(purse - all(n))}</small></button>`).join('')}
    ${lend && (sure.length || maybe.length) ? `<button class="opt" id="lend">Borrow ${money(lend)} and build one<small>The bank charges ${Math.round(sim.rate(game) * 100)}% a year, about ${money(lend * sim.rate(game))}. ${tight ? '<b class="bad">It leaves almost nothing to fly on, and one crack could end it all.</b>' : `It leaves you ${money(lend - gap)} to fly on.`}</small></button>` : ''}
    ${game.planes.length ? `<h2 class="sub">Part payment, if you like</h2><button class="opt ${picked.size ? 'on' : ''}" id="tr">${trade}</button>` : ''}
    <div class="row way"><button id="back">Back</button></div>`,
  );
  onTap('#tr', () => showTradeIn(picked, again));
  onTap('#back', goBack);
  const order = (n, loan = 0) => {
    for (const p of picked) sim.sell(game, p);
    if (loan) sim.borrow(game, loan, Infinity);
    const mk = again?.mk ?? ++game.mk;
    sim.spend(game, sim.DRAWING, work);
    if (pays) sim.openPlace(game, opening);
    sim.buy(game, design, n, mk);
    if (!again) {
      sim.shelve(game, design, mk);
      sim.built(game, design);
      game.home = design.fam;
      app.brief = null;
    }
    track('planes_built', { count: n, design: mk, year: game.year, seats: design.seats });
    deliver(design, maybe);
  };
  onTap('[data-n]', (b) => order(+b.dataset.n));
  onTap('#lend', () => order(1, lend + 1e-6)); // a hair more, so rounding can't leave it short
}
const worth = (planes) => [...planes].reduce((a, p) => a + sim.saleValue(app.game, p), 0);

// Which old planes go in as part payment, one tap each
function showTradeIn(picked, again) {
  const { game } = app,
    was = app.view === 'trade',
    down = sheet.scrollTop;
  const row = (b) => {
    const { p } = b,
      on = picked.has(p),
      at = b.r?.name ?? (p.standby ? 'standby' : 'parked');
    return `<button class="place one pick ${on ? 'on' : ''}" data-pick="${p.id}" aria-pressed="${on}">${side(p)}<b>${on ? '✓ ' : ''}${sim.planeName(p)}, ${at}</b><b>${money(sim.saleValue(game, p))}</b><small>${wearWords([p])}</small><small>${b.r ? `${b.profit < 0 ? 'loses' : 'makes'} ${money(Math.abs(b.profit))}` : ''}</small></button>`;
  };
  show(
    'trade',
    `<h1>Which ones go?</h1><p>The planes you tap are gone for good once you build. To keep one and fix it up, open it from Planes and overhaul it.</p>
    ${sim.planeBooks(game).map(row).join('')}
    <div class="row pay"><button class="go" id="ok">${picked.size ? `Trade in ${picked.size}<small>${money(worth(picked))} toward the new ones</small>` : 'Keep them all'}</button></div>`,
  );
  if (was) sheet.scrollTop = down;
  onTap('[data-pick]', (b) => {
    const p = game.planes.find((p) => p.id === +b.dataset.pick);
    if (!picked.delete(p)) picked.add(p);
    showTradeIn(picked, again);
  });
  onTap('#ok', () => showBuild({ again, picked }));
}

// The first one flies home, so you find out what it really weighs and drinks.
function deliver(design, maybe) {
  const { game } = app,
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
