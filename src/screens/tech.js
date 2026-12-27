// The shop: everything you can buy but never have to. The tech tree, hangars, and new parts for old planes. Owned by the tech tree and eras work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { payFor } from './end.js';
import { showFactory } from './factory.js';
import { mkNames } from './fleet.js';
import { showOverhaul } from './overhaul.js';
import { app } from '../state.js';
import { $, onTap, show } from '../ui/sheet.js';
import { priceTag } from '../ui/stripes.js';
import { money, plural } from '../util.js';

let branch = 'engines';

let fresh = []; // the ids that came in since the last visit

// Walk into the shop: it opens at the newest thing, and that's the last you hear of it on the switch between the two sides.
export function showShop() {
  const { game } = app,
    items = sim.newInShop(game);
  fresh = items.map((t) => t.id);
  branch = items.at(-1)?.branch ?? branch;
  game.seen.shop = game.year;
  save();
  showTech();
}

// A bigger hangar. The fleet screen sells it too, because that's where you see it's full.
export const hangarForSale = (game) =>
  `<button class="opt" id="hangar" ${game.cash < sim.hangarCost(game) ? 'disabled' : ''}>${priceTag(sim.hangarCost(game))}Another hangar<small>Room for ${sim.PER_HANGAR} more planes, even your biggest, and your own crew can work on ${sim.BAYS} more a year.</small></button>`;

// What an item says under its name, for each state it can be in
const LINES = {
  owned: (t) => `✓ Yours. ${t.what}`,
  ready: (t) => t.what,
  needs: (t) =>
    `Needs ${t.needs.filter((id) => !sim.has(app.game, id)).map((id) => sim.tech(id).name)} first. ${t.what}`,
  later: (t) => `Expected about ${t.year}. ${t.what}`,
};

export function showTech(msg) {
  const { game } = app,
    items = sim.tree(branch).filter((t) => t.year <= game.year + 12);
  show(
    'tech',
    `<h1>Shop</h1><p>${msg || "It's all your choice. Nothing here sells out, and new inventions get cheaper if you wait."}</p><div class="tabs">${sim.BRANCHES.map((b) => `<button data-b="${b.id}" class="${b.id === branch ? 'on' : ''}">${b.name}${fresh.some((id) => sim.tech(id).branch === b.id) ? '<i>New</i>' : ''}</button>`).join('')}</div>${items
      .map((t) => {
        const state = sim.techState(game, t);
        return `<button class="opt tech ${state}" data-t="${t.id}" ${state === 'ready' ? '' : 'disabled'}>${state === 'ready' ? priceTag(sim.techCost(t, game.year)) : ''}${t.name}${fresh.includes(t.id) && state === 'ready' ? '<i class="fresh">New</i>' : ''}<small>${LINES[state](t)}</small></button>`;
      })
      .join(
        '',
      )}${branch === 'hangar' ? hangarForSale(game) : ''}${game.planes.some((p) => sim.refits(game, p.d).length) ? '<h2 class="sub">For planes you own</h2><button class="opt" id="old">Overhaul a plane you own<small>New parts go on it, if the frame has room. Cheaper than a new plane.</small></button>' : ''}<div class="row"><button class="go" id="a">Back to the factory</button></div>`,
  );
  $('.tabs .on').scrollIntoView({ block: 'nearest', inline: 'center' });
  onTap('[data-b]', (b) => {
    branch = b.dataset.b;
    showTech();
  });
  onTap('[data-t]', (b) => showItem(sim.tech(b.dataset.t)));
  onTap('#hangar', () =>
    payFor(
      sim.buyHangar,
      () => {
        sound.good();
        save();
        showTech('Your new hangar is ready.');
      },
      showTech,
    ),
  );
  onTap('#old', () => showRefits());
  onTap('#a', showFactory);
}

// One item: what it gives, what it costs you, and whether waiting would be cheaper.
function showItem(t) {
  const { game } = app,
    cost = sim.techCost(t, game.year),
    later = sim.techCost(t, game.year + 5),
    short = cost > game.cash;
  show(
    'item',
    `<h1>${t.name}</h1><p>${t.what}</p><p><b>The catch:</b> ${t.catch}</p><button class="go wide" id="buy" ${short ? 'disabled' : ''}>${short ? `It costs ${money(cost)}` : `Buy it, ${money(cost)}`}</button><button class="wide" id="a">Not now${later < cost ? `. About ${money(later)} in five years` : ''}</button>`,
  );
  onTap('#buy', () =>
    payFor(
      (g) => sim.buyTech(g, t.id),
      () => {
        branch = t.branch;
        sound.good();
        save();
        bought(t);
      },
      () => showItem(t),
    ),
  );
  onTap('#a', () => showTech());
}

// Something new is yours: fit it to an old plane, draw a new one around it, or leave it for later.
function bought(t) {
  const groups = fleetGroups().filter((g) => g.refits.some((f) => t.gives?.includes(`${f.slot}:${f.to}`)));
  if (!t.gives && !t.seats) return showTech(`${t.name}: yours.`);
  show(
    'bought',
    `<h1>${t.name}: yours</h1><p>${t.seats ? `You can now draw planes with up to ${t.seats} seats.` : 'New planes can have it from now on.'}</p>${groups.length ? '<button class="opt" id="fit">Fit it to a plane you own<small>See what it costs, and how long it takes.</small></button>' : ''}<button class="opt" id="draw">Design a new plane with it</button><button class="opt" id="a">Back to the shop</button>`,
  );
  onTap('#fit', () => showRefits(groups.length === 1 ? groups[0].mk : undefined));
  onTap('#draw', () => redesign());
  onTap('#a', () => showTech());
}

// ---- new parts on old planes ----
// Your planes by design. `p` is the one to start with: the first that a newer part would fit, since some may have had theirs.
function fleetGroups() {
  const { game } = app;
  return [...new Set(game.planes.map((p) => p.mk))].map((mk) => {
    const planes = game.planes.filter((p) => p.mk === mk),
      p = planes.find((p) => sim.refits(game, p.d).length) ?? planes[0];
    return { mk, planes, p, refits: sim.refits(game, p.d) };
  });
}
// Which planes these are, and where they fly
function title(g) {
  const at = [...new Set(g.planes.map((p) => (p.route ? sim.routeOf(p).name : p.standby ? 'standby' : 'parked')))];
  return `${mkNames(g.planes)}, ${at.length > 2 ? `${at.length} places` : at.join(' and ')}`;
}

// Pick which planes to overhaul. `mk` goes straight to one design.
export function showRefits(mk) {
  const groups = fleetGroups(),
    group = groups.length === 1 ? groups[0] : groups.find((g) => g.mk === mk);
  if (group) return showOverhaul(group.p, showTech, { all: true });
  show(
    'refits',
    `<h1>Which plane?</h1>${groups.map((g) => `<button class="opt" data-g="${g.mk}" ${g.refits.length ? '' : 'disabled'}>${title(g)}<small>${g.p.d.seats} seats, built ${g.p.built}. ${sim.engineOf(g.p.d).name}. ${g.refits.length ? `${plural(g.refits.length, 'newer part')} would fit` : 'Nothing new fits it'}.</small></button>`).join('')}<div class="row"><button id="a">Back to the shop</button></div>`,
  );
  onTap('[data-g]', (b) => showRefits(+b.dataset.g));
  onTap('#a', () => showTech());
}

// ---- the start of a year ----
// One card when something changed for everybody. It never sells anything: what's new waits in the shop, so a year that only
// brought something new to buy has no card. Returns false in a quiet year.
export function showNews(game) {
  const id = 'news' + game.year;
  if (game.seen[id]) return false;
  const { news } = sim.market(game),
    hint = sim.outlook(game);
  if (!news.length && !hint) return false;
  const inShop = sim.newInShop(game).map((t) => t.name),
    canLock = hint.startsWith('Oil') && !(game.lock?.until > game.year);
  show(
    'news',
    `<h1>${game.year}: ${news[0]?.title || 'word going around'}</h1>${news.map((n, i) => `<p>${i ? `<b>${n.title}.</b> ` : ''}${n.text}</p>`).join('')}${hint ? `<p>${hint}${canLock ? ' The Money screen can fix your fuel price for a while, if you like.' : ''}</p>` : ''}${inShop.length ? `<p class="aside">New in the shop, whenever you want it: ${inShop.join(', ')}.</p>` : ''}<div class="row"><button class="go" id="a">On with ${game.year}</button></div>`,
  );
  onTap('#a', () => {
    game.seen[id] = 1;
    showAirline();
  });
  return true;
}
