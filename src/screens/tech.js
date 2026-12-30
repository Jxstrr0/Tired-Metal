// The shop: everything you can buy but never have to. The tech tree, hangars, and new parts for old planes. Owned by the tech tree and eras work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { payFor } from './end.js';
import { standInHangar } from './factory.js';
import { showOverhaul } from './overhaul.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { $, onTap, sheet, show } from '../ui/sheet.js';
import { priceTag } from '../ui/stripes.js';
import { money, plural, tiny } from '../util.js';

let branch = 'engines';

let fresh = []; // the ids that came in since the last visit

// Walk into the shop: it opens at the newest thing, or at the shelf you ask for, and that's the last you hear of it on the switch
// between the two sides.
export function showShop(at) {
  const { game } = app,
    items = sim.newInShop(game);
  fresh = items.map((t) => t.id);
  branch = at ?? items.at(-1)?.branch ?? branch;
  game.seen.shop = game.year;
  save();
  showTech();
}

// A bigger hangar. The fleet screen sells it too, because that's where you see it's full.
export const hangarForSale = (game) =>
  `<button class="opt" id="hangar" ${game.cash < sim.hangarCost(game) ? 'disabled' : ''}>${priceTag(sim.hangarCost(game))}Another hangar<small>Room for ${sim.PER_HANGAR} more planes, even your biggest, and your own crew can work on ${sim.BAYS} more a year.</small></button>`;

// What an item says under its name, for each state it can be in
const LINES = {
  owned: (t) => `✓ Yours. ${t.what}${tiny(sim.licenceFor(t, app.game.year)) ? '' : ` Others pay you ${money(sim.licenceFor(t, app.game.year))} a year to use it.`}`,
  ready: (t) => t.what,
  needs: (t) =>
    `Needs ${t.needs.filter((id) => !sim.has(app.game, id)).map((id) => sim.tech(id).name)} first. ${t.what}`,
  later: (t) => `Expected about ${t.year}. ${t.what}`,
};

// Where an item stands with the other airlines, after its line. Only engines go out of date; anything else just gets common, and cheap.
function standing(t) {
  const { year } = app.game,
    id = sim.engineFrom(t),
    old = id && sim.goesOld(id, year),
    since = id && sim.currentSince(id);
  if (t.year > year) return '';
  if (old) return old.now ? ` <b>Out of date since ${old.from}.</b>` : ` <b>Out of date from ${old.from}.</b>`;
  if (since) return since > year ? ` Other airlines should fly it from about ${since}.` : ` <b>Current:</b> other airlines have flown it since ${since}.`;
  return !id && sim.techState(app.game, t) === 'ready' && sim.cheapest(t, year) ? " Common by now, so it won't get any cheaper." : '';
}

export function showTech(msg) {
  const { game } = app,
    items = sim.tree(branch).filter((t) => t.year <= game.year + 12),
    [newest] = sim.shelf(game),
    share = sim.smallShare(game),
    deal = share < 1 ? ` ${sim.isSmall(game) ? `With ${sim.PER_HANGAR} planes or fewer you pay half` : 'You pay less while your airline is small'}, for drawings too.` : '';
  stopAt('tech', () => showTech());
  if (newest) standInHangar(newest);
  show(
    'tech',
    `<h1>Shop</h1><p>${msg || `It's all your choice. New inventions get cheaper if you wait.${deal}`}</p><div class="tabs">${sim.BRANCHES.map((b) => `<button data-b="${b.id}" class="${b.id === branch ? 'on' : ''}">${b.name}${fresh.some((id) => sim.tech(id).branch === b.id) ? '<i>New</i>' : ''}</button>`).join('')}</div>${items
      .map((t) => {
        const state = sim.techState(game, t);
        return `<button class="opt tech ${state}" data-t="${t.id}" ${state === 'ready' ? '' : 'disabled'}>${state === 'ready' ? priceTag(sim.techCost(t, game.year, game)) : ''}${t.name}${fresh.includes(t.id) && state === 'ready' ? '<i class="fresh">New</i>' : ''}<small>${LINES[state](t)}${standing(t)}</small></button>`;
      })
      .join(
        '',
      )}${branch === 'hangar' ? hangarForSale(game) : ''}${game.planes.some((p) => sim.refits(game, p.d).length) ? '<h2 class="sub">For planes you own</h2><button class="opt" id="old">Overhaul a plane you own<small>New parts go on it, if the frame has room. Cheaper than a new plane.</small></button>' : ''}<div class="row way"><button id="back">Back</button></div>`,
  );
  $('.tabs .on').scrollIntoView({ block: 'nearest', inline: 'center' });
  onTap('[data-b]', (b) => {
    branch = b.dataset.b;
    showTech();
  });
  onTap('[data-t]', (b) => showItem(sim.tech(b.dataset.t), sheet.scrollTop));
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
  onTap('#back', goBack);
}

// Straight to one item, from the next step on the airline screen. The shop is behind it, and the airline behind that.
export function showInvention(id) {
  const t = sim.tech(id);
  branch = t.branch;
  showTech();
  showItem(t, 0);
}

// One item: what it gives, what it costs you, and whether waiting would be cheaper. `at` is how far down the shop you were.
function showItem(t, at) {
  const { game } = app,
    cost = sim.techCost(t, game.year, game),
    later = sim.techCost(t, game.year + 5, game),
    short = cost > game.cash;
  show(
    'item',
    `<h1>${t.name}</h1><p>${t.what}</p><p><b>The catch:</b> ${t.catch}</p>${feeWords(t)}${short ? '' : `<p>${useWords(t, cost)}</p>`}<button class="go wide" id="buy" ${short ? 'disabled' : ''}>${short ? `It costs ${money(cost)}` : `Buy it, ${money(cost)}`}</button><button class="wide" id="a">Not now${later < cost ? `. About ${money(later)} in five years` : ''}</button>`,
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
      () => showItem(t, at),
    ),
  );
  onTap('#a', () => {
    showTech();
    sheet.scrollTop = at;
  });
}

// What other airlines would pay you to use it, for as long as it's new
function feeWords(t) {
  const fee = sim.licenceFor(t, app.game.year);
  return tiny(fee) ? '' : `<p><b>Licences:</b> other airlines would pay you ${money(fee)} a year to use it, a bit less each year until ${sim.licenceEnds(t)}.</p>`;
}

// What it would do for the planes you have, and what you'd have left. An engine you can't pay to fit earns nothing.
function useWords(t, cost) {
  const { game } = app,
    { best, gain } = sim.useOf(game, t),
    left = `It leaves you <b>${money(game.cash - cost)}</b>.`;
  if (gain > 0.005) return `<b>For you:</b> it saves ${gain < 0.05 ? 'almost nothing' : `about ${money(gain)} a year`} with the ${plural(game.planes.length, 'plane')} you have. ${left}`;
  if (!best) return t.gives && game.planes.length ? `<b>For you:</b> it's for new planes. ${sim.fitsNone(game, t) ? "None of yours can take it. " : "It wouldn't earn more on the ones you have. "}${left}` : left;
  const soon = best.saves > 0.05 ? `${best.gain > 0.05 ? ', and' : ' It'} saves you from losing ${money(best.saves)} more a year by ${game.year + 5}` : '',
    now = best.gain > 0.05 ? ` It adds about ${money(best.gain)} a year` : '',
    pay = sim.payForParts({ ...game, cash: game.cash - cost }, best.cost);
  return `<b>For you:</b> fitting it to ${sim.planeName(best.p)} costs ${money(best.cost)} more.${now}${soon}. ${left} ${pay.ok ? (pay.lend ? 'The bank would lend you the rest to fit it.' : "That's enough to fit it.") : "<b>That isn't enough to fit it yet.</b>"}`;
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
  return `${sim.mkNames(g.planes)}, ${at.length > 2 ? `${at.length} places` : at.join(' and ')}`;
}

// Pick which planes to overhaul. `mk` goes straight to one design.
export function showRefits(mk) {
  const groups = fleetGroups(),
    group = groups.length === 1 ? groups[0] : groups.find((g) => g.mk === mk);
  const done = (msg) => {
    goBack();
    showTech(msg);
  };
  if (group) return showOverhaul(group.p, done, { all: true });
  show(
    'refits',
    `<h1>Which plane?</h1>${groups.map((g) => `<button class="opt" data-g="${g.mk}" ${g.refits.length ? '' : 'disabled'}>${title(g)}<small>${g.p.d.seats} seats, built ${g.p.built}. ${sim.engineOf(g.p.d).name}. ${g.refits.length ? `${plural(g.refits.length, 'newer part')} would fit` : 'Nothing new fits it'}.</small></button>`).join('')}<div class="row way"><button id="back">Back</button></div>`,
  );
  onTap('[data-g]', (b) => showRefits(+b.dataset.g));
  onTap('#back', () => showTech());
}

// ---- the start of a year ----
// One card, however much happened: the news, an engine the other airlines fly now, and an engine that's new. Engines are here because
// old ones cost you money in the end. Anything else that's new only gets a line on the airline screen (freshLine), and the card never
// sells anything. Returns false in a quiet year.
export function showNews(game) {
  const id = 'news' + game.year;
  if (game.seen[id]) return false;
  const { news } = sim.market(game),
    hint = sim.outlook(game),
    current = sim.nowCurrent(game),
    engines = sim.newEngines(game.year);
  if (!news.length && !hint && !current.length && !engines.length) return false;
  const title = news[0]?.title || (current.length ? 'engines move on' : engines.length ? 'a new engine' : 'word going around'),
    inShop = sim.newInShop(game).filter((t) => !engines.includes(t)).map((t) => t.name),
    canLock = hint.startsWith('Oil') && !(game.lock?.until > game.year);
  show(
    'news',
    `<h1>${game.year}: ${title}</h1>${news.map((n, i) => `<p>${i ? `<b>${n.title}.</b> ` : ''}${n.text}</p>`).join('')}${hint ? `<p>${hint}${canLock ? ' The Money screen can fix your fuel price for a while, if you like.' : ''}</p>` : ''}${current.length ? `<h2 class="sub">Now current</h2>${current.map(currentWords).join('')}` : ''}${engines.length ? `<h2 class="sub">Now available</h2>${engines.map(availableWords).join('')}` : ''}${inShop.length ? `<p class="aside">${engines.length ? 'Also new' : 'New'} in the shop, whenever you want it: ${inShop.join(', ')}.</p>` : ''}<div class="row">${current.length || engines.length ? '<button id="look">Engines</button>' : ''}<button class="go" id="a">On with ${game.year}</button></div>`,
  );
  const leave = (to) => () => {
    game.seen[id] = 1;
    to();
  };
  onTap('#a', leave(showAirline));
  onTap('#look', leave(() => showShop('engines')));
  return true;
}

const and = (words) => words.join(', ').replace(/, ([^,]+)$/, ' and $1');

// "Now available": what it is, that it can wait, and when the others will have it
function availableWords(t) {
  const { game } = app,
    since = sim.currentSince(sim.engineFrom(t)),
    needs = (t.needs || []).filter((id) => !sim.has(game, id)).map((id) => `the ${sim.tech(id).name}`);
  return `<p><b>${t.name}.</b> ${t.what} It's in the Shop for ${money(sim.techCost(t, game.year, game))}${needs.length ? `, once you own ${and(needs)}` : ''}, and gets cheaper if you wait.${since ? ` Other airlines should fly it from about ${since}.` : ''}</p>`;
}

// "Now current": who flies it, which of your planes are behind, what that will cost, and whether they can catch up
function currentWords({ old, next, behind, loses, fits, rivals }) {
  const { game } = app,
    many = next.length > 1,
    it = many ? 'them' : 'it',
    one = behind.length === 1,
    who = rivals.map((s) => `${sim.rivalOf(s).name} at ${sim.place(s.place).name}`);
  const intro = `<b>${and(next.map((id) => sim.ENGINES[id].name))}.</b> The other airlines fly ${it} now${who.length ? `, like ${and(who.slice(0, 2))}` : ''}.`;
  if (!behind.length) return `<p>${intro} So do you, so you're up to date.</p>`;
  const cost = `From ${game.year + 1} ${one ? 'its' : 'their'} seats sell for 3% less, then 6%, and in time 15%.${loses >= 0.05 ? ` That's about ${money(loses)} in the first year.` : ''}`;
  const catchUp = !fits
    ? `${one ? "It can't" : "They can't"} take ${many ? 'either' : 'one'}, so catching up means a new plane.`
    : `An overhaul can put the new one in${fits < behind.length ? ` ${fits} of them` : ''}${next.some((id) => sim.choices(game, 'engine').includes(id)) ? '' : ', once you own it'}.`;
  return `<p>${intro}</p><p>Your ${sim.mkNames(behind)} still ${one ? 'has' : 'have'} the ${sim.ENGINES[old].name}. ${cost}</p><p>${catchUp} There's no hurry.</p>`;
}

// What came out this year, as one quiet line on the airline screen until you've been in the shop
export function freshLine() {
  const { game } = app,
    items = sim.newInShop(game).filter((t) => t.year === game.year);
  return items.length ? `<button class="goal" id="fresh"><span><small>Now available</small><b>${and(items.map((t) => t.name))}</b></span><small>In the Shop, if you like</small></button>` : '';
}
