// The shop: everything you can buy but never have to. The tech tree, hangars, and new parts for old planes. Owned by the tech tree and eras work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap } from '../play/fleet.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { mkNames } from './fleet.js';
import { app } from '../state.js';
import { $, onTap, show } from '../ui/sheet.js';
import { priceTag } from '../ui/stripes.js';
import { money, plural } from '../util.js';

let branch = 'engines';

let fresh = []; // the ids that came in since the last visit

// Walk into the shop: it opens at the newest thing, and that's the last you hear of it on the airline screen.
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
      )}${branch === 'hangar' ? hangarForSale(game) : ''}${game.planes.some((p) => sim.refits(game, p.d).length) ? '<h2 class="sub">For planes you own</h2><button class="opt" id="old">Put new parts on old planes<small>Cheaper than a new plane, if the frame has room.</small></button>' : ''}<div class="row"><button class="go" id="a">Back to the airline</button></div>`,
  );
  $('.tabs .on').scrollIntoView({ block: 'nearest', inline: 'center' });
  onTap('[data-b]', (b) => {
    branch = b.dataset.b;
    showTech();
  });
  onTap('[data-t]', (b) => showItem(sim.tech(b.dataset.t)));
  onTap('#hangar', () => {
    sim.buyHangar(game);
    sound.good();
    save();
    showTech('Your new hangar is ready.');
  });
  onTap('#old', () => showRefits());
  onTap('#a', showAirline);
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
  onTap('#buy', () => {
    if (!sim.buyTech(game, t.id)) return;
    branch = t.branch;
    sound.good();
    save();
    bought(t);
  });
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
// Planes of one design are refitted together.
function fleetGroups() {
  const { game } = app;
  return [...new Set(game.planes.map((p) => p.mk))].map((mk) => {
    const planes = game.planes.filter((p) => p.mk === mk),
      { d } = planes[0];
    return { mk, planes, d, refits: sim.refits(game, d) };
  });
}
const ROOM = [
  'This frame is full, so new parts cost more to fit',
  'A little room left in this frame',
  'Plenty of room left in this frame',
];
const HOW = ['A tight squeeze', 'Fits with some bracing', 'Bolts right on'];
// Which planes these are, and where they fly
function title(g) {
  const at = [...new Set(g.planes.map((p) => (p.route ? sim.routeOf(p).name : p.standby ? 'standby' : 'parked')))];
  return `${mkNames(g.planes)}, ${at.length > 2 ? `${at.length} places` : at.join(' and ')}`;
}

export function showRefits(mk) {
  const groups = fleetGroups(),
    group = groups.length === 1 ? groups[0] : groups.find((g) => g.mk === mk);
  if (!group) {
    show(
      'refits',
      `<h1>Which plane?</h1>${groups.map((g) => `<button class="opt" data-g="${g.mk}" ${g.refits.length ? '' : 'disabled'}>${title(g)}<small>${g.d.seats} seats, built ${g.planes[0].built}. ${sim.engineOf(g.d).name}. ${g.refits.length ? ROOM[sim.roomLevel(g.d)] : 'Nothing new fits it'}.</small></button>`).join('')}<div class="row"><button id="a">Back to the shop</button></div>`,
    );
    onTap('[data-g]', (b) => showRefits(+b.dataset.g));
    onTap('#a', () => showTech());
    return;
  }
  // planned work past what your hangar has room for goes to another company, which charges more
  const { free } = sim.shop(app.game),
    n = group.planes.length,
    bill = (f) => f.cost * (Math.min(n, free) + 1.5 * Math.max(0, n - free));
  show(
    'refits',
    `<h1>${title(group)}</h1><p>${ROOM[sim.roomLevel(group.d)]}.${sim.roomLevel(group.d) ? ' Every new part uses some up.' : ''}${n > free ? ' Your hangar is full this year, so another company does some of it for half as much again.' : ''}</p>${group.refits
      .map((f, i) => {
        const cost = bill(f),
          lost = [...new Set(group.planes.filter((p) => p.route && !sim.fit(f.d, sim.routeOf(p)).ok).map((p) => sim.routeOf(p).name))],
          grounded = lost.length ? ` It couldn't fly to ${lost.join(' or ')} any more.` : '',
          power = f.d.hp < group.d.hp ? ` Turned down to ${Math.round((f.d.hp / group.d.hp) * 100)}% power.` : '';
        return `<button class="opt" data-f="${i}" ${cost > app.game.cash ? 'disabled' : ''}>${priceTag(cost)}${f.name}<small>${HOW[f.level]}, about ${plural(Math.max(1, Math.round(f.out * 52)), 'week')} in the hangar.${power}${grounded}</small></button>`;
      })
      .join('')}<div class="row"><button id="a">Back to the shop</button></div>`,
  );
  onTap('[data-f]', (b) => {
    const f = group.refits[+b.dataset.f];
    sim.doRefit(app.game, group.planes, f.slot, f.to);
    sound.good();
    save();
    goToMap();
    showRefits(group.mk);
  });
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
