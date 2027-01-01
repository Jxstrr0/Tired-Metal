// The shop: everything you can have but never need. Inventions to work on, hangars, and new parts for old planes. Owned by the tech tree and eras work.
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
import { priceTag, shareBar } from '../ui/stripes.js';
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
  game.seen.shop = sim.when(game);
  save();
  showTech();
}

// A bigger hangar. The fleet screen sells it too, because that's where you see it's full.
export const hangarForSale = (game) =>
  `<button class="opt" id="hangar" ${game.cash < sim.hangarCost(game) ? 'disabled' : ''}>${priceTag(sim.hangarCost(game))}Another hangar<small>Room for ${sim.PER_HANGAR} more planes, even your biggest, and your own crew can work on ${sim.BAYS} more a year.</small></button>`;

// What an item says under its name, for each state it can be in
const LINES = {
  owned: (t) => `✓ Yours. ${t.what}${tiny(sim.licenceFor(t, app.game.year)) ? '' : ` Others pay you ${money(sim.licenceFor(t, app.game.year))} a year to use it.`}`,
  ready: (t) => `${sim.outIn(app.game, t) > app.game.year ? `<b>Comes out in ${t.year}.</b> Start early and be one of the first. ` : ''}${t.what}`,
  working: (t) => `${workWords(t)}${workBar(sim.workOn(app.game, t.id))}`,
  needs: (t) =>
    `Needs ${t.needs.filter((id) => !sim.has(app.game, id)).map((id) => sim.tech(id).name)} first. ${t.what}`,
  later: (t) => `Comes out in ${t.year}. You can start on it in ${sim.season(sim.startsAt(t))}. ${t.what}`,
};

// ---- what you're working on ----
// Solid for the flights that are done, and pale for the one that's paid for
const workBar = (w) => shareBar(w.done / w.of, w.paid / w.of);
// How it's going: when it's ready, or why it isn't moving
function workWords(t) {
  const { game } = app,
    w = sim.workOn(game, t.id),
    left = plural(w.of - w.done, 'flight');
  if (w.held) return `On hold, with ${left} to go.`;
  return w.paid > w.done ? `Ready in ${sim.season(sim.readyAt(game, t))}.` : `Waiting for ${money(sim.shareOf(w))}, with ${left} to go.`;
}
// One line on the airline screen for what's on its way. It opens the one that's next to be ready, or the one that's waiting
export function workLine() {
  const { game } = app,
    list = sim.active(game).map((w) => ({ w, t: sim.tech(w.id) })).sort((a, b) => a.w.of - a.w.done - b.w.of + b.w.done);
  return list
    .map(({ t, w }) => `<button class="goal" data-work="${t.id}"><span><small>In the works</small><b>${t.name}</b></span><small>${w.paid > w.done ? `Ready in ${sim.season(sim.readyAt(game, t))}` : `Waiting for ${money(sim.shareOf(w))}`}</small>${workBar(w)}</button>`)
    .join('');
}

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
    items = sim.tree(branch).filter((t) => t.year <= game.year + 12).sort((a, b) => !!sim.workOn(game, b.id) - !!sim.workOn(game, a.id)), // what's in the works comes first
    [newest] = sim.shelf(game),
    share = sim.smallShare(game),
    deal = share < 1 ? ` ${sim.isSmall(game) ? `With ${sim.PER_HANGAR} planes or fewer you pay about half` : 'You pay less while your airline is small'}, for drawings too.` : '';
  stopAt('tech', () => showTech());
  if (newest) standInHangar(newest);
  show(
    'tech',
    `<h1>Shop</h1><p>${msg || `It's all your choice. Work on an invention takes a year or two, and you pay in parts. Waiting makes it cheaper.${deal}`}</p><div class="tabs">${sim.BRANCHES.map((b) => `<button data-b="${b.id}" class="${b.id === branch ? 'on' : ''}">${b.name}${fresh.some((id) => sim.tech(id).branch === b.id) ? '<i>New</i>' : ''}</button>`).join('')}</div>${items
      .map((t) => {
        const state = sim.techState(game, t);
        return `<button class="opt tech ${state}" data-t="${t.id}" ${state === 'ready' || state === 'working' ? '' : 'disabled'}>${state === 'ready' ? priceTag(sim.techCost(t, game.year, game)) : ''}${t.name}${fresh.includes(t.id) && state === 'ready' ? '<i class="fresh">New</i>' : ''}<small>${LINES[state](t)}${standing(t)}</small></button>`;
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

// One item: what it gives, what the work costs, and whether waiting would be cheaper. `at` is how far down the shop you were.
function showItem(t, at) {
  const { game } = app,
    w = sim.workOn(game, t.id);
  show(
    'item',
    `<h1>${t.name}</h1><p>${t.what}</p><p><b>The catch:</b> ${t.catch}</p>${feeWords(t)}${w ? underwayWords(t, w) : startWords(t)}<button class="wide" id="a">${w ? 'Back' : notNow(t)}</button>`,
  );
  const go = (id, does, sounds = sound.good) =>
    onTap(id, () => {
      if (!does(game, t.id)) return;
      sounds();
      save();
      showItem(t, at);
    });
  go('#buy', sim.startWork);
  go('#on', sim.carryOn);
  go('#hold', sim.putAside, () => {});
  onTap('#a', () => {
    showTech();
    sheet.scrollTop = at;
  });
}
function notNow(t) {
  const { game } = app,
    later = sim.techCost(t, game.year + 5, game);
  return `Not now${later < sim.techCost(t, game.year, game) ? `. About ${money(later)} in five years` : ''}`;
}

// Why you can't start, or go on with it, just now
const WHY_NOT = {
  full: () => `Your people can work on ${sim.AT_ONCE === 2 ? 'two' : sim.AT_ONCE} at a time. Finish one, or put one on hold.`,
  grounded: () => 'Get a plane flying first.',
  poor: (part) => `You need ${money(part)} for the first part.`,
};
// For one you haven't started: how long it takes, what each part costs, and when you'd have it
function startWords(t) {
  const { game } = app,
    cost = sim.techCost(t, game.year, game),
    n = sim.flightsFor(t),
    why = sim.cantWork(game, t);
  return `<p><b>The work:</b> ${n} flights, and ${money(cost / n)} before each one. That's ${money(cost)} in all${why ? '' : `, and it's ready in ${sim.season(sim.readyAt(game, t))}`}. If money runs short it waits, and you lose nothing.</p>${why ? `<p>${WHY_NOT[why](cost / n)}</p>` : `<p>${useWords(t, cost)}</p>`}<button class="go wide" id="buy" ${why ? 'disabled' : ''}>Start work, ${money(cost / n)} now</button>`;
}
// For one you're working on: how far along, what's left to pay, and putting it aside or picking it up again
function underwayWords(t, w) {
  const why = sim.cantWork(app.game, t),
    part = sim.shareOf(w),
    left = sim.leftToPay(w),
    moving = !w.held && w.paid > w.done;
  return `<p><b>The work:</b> ${workWords(t)} ${left > 0.005 ? `${money(part)} before each flight, ${money(left)} still to pay.` : "It's all paid for."}</p>${workBar(w)}${
    moving
      ? left > 0.005 ? '<button class="opt" id="hold">Put it on hold<small>You stop paying, and keep what you have so far.</small></button>' : ''
      : `${why ? `<p>${why === 'poor' ? `It goes on by itself once you have ${money(part)} to spare.` : WHY_NOT[why](part)}</p>` : ''}<button class="go wide" id="on" ${why ? 'disabled' : ''}>Carry on${w.paid > w.done ? '' : `, ${money(part)} now`}</button>`
  }`;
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
    left = game.cash < cost ? '' : `With all of it paid, <b>${money(game.cash - cost)}</b> of what you have now is left.`;
  if (gain > 0.005) return `<b>For you:</b> it saves ${gain < 0.05 ? 'almost nothing' : `about ${money(gain)} a year`} with the ${plural(game.planes.length, 'plane')} you have. ${left}`;
  if (!best) return t.gives && game.planes.length ? `<b>For you:</b> it's for new planes. ${sim.fitsNone(game, t) ? "None of yours can take it. " : "It wouldn't earn more on the ones you have. "}${left}` : left;
  const soon = best.saves > 0.05 ? `${best.gain > 0.05 ? ', and' : ' It'} saves you from losing ${money(best.saves)} more a year by ${game.year + 5}` : '',
    now = best.gain > 0.05 ? ` It adds about ${money(best.gain)} a year` : '',
    pay = sim.payForParts({ ...game, cash: game.cash - cost }, best.cost);
  return `<b>For you:</b> fitting it to ${sim.planeName(best.p)} costs ${money(best.cost)} more.${now}${soon}. ${left} ${!left ? '' : pay.ok ? (pay.lend ? 'The bank would lend you the rest to fit it.' : "That's enough to fit it.") : "<b>That isn't enough to fit it yet.</b>"}`;
}

// An invention is finished: fit it to an old plane, draw a new one around it, or leave it for later. It comes up by itself once
// everyone's home. game.made has the ones you haven't seen yet.
export function showMade(game) {
  const t = sim.tech(game.made[0]),
    groups = fleetGroups().filter((g) => g.refits.some((f) => t.gives?.includes(`${f.slot}:${f.to}`))),
    what = t.seats ? `You can now draw planes with up to ${t.seats} seats.` : t.gives ? 'New planes can have it from now on.' : "It's at work already.",
    fee = sim.licenceFor(t, game.year),
    next = sim.active(game).length ? '' : ' Your people are free to start on something else.';
  show(
    'made',
    `<h1>${t.name}: ready</h1><p>${t.what} ${what}${tiny(fee) ? '' : ` Others pay you ${money(fee)} a year to use it.`}</p>${groups.length ? '<button class="opt" id="fit">Fit it to a plane you own<small>See what it costs, and how long it takes.</small></button>' : ''}${t.gives || t.seats ? '<button class="opt" id="draw">Design a new plane with it</button>' : ''}<button class="opt" id="more">See what else there is to work on<small>It's in the Shop, and it can wait.${next}</small></button><button class="go wide" id="a">Back to the airline</button>`,
  );
  sound.good();
  const leave = (sel, to) =>
    onTap(sel, () => {
      game.made = game.made.filter((id) => id !== t.id);
      save();
      to();
    });
  leave('#fit', () => {
    branch = t.branch;
    showTech();
    showRefits(groups.length === 1 ? groups[0].mk : undefined);
  });
  leave('#draw', () => redesign());
  leave('#more', () => showShop());
  leave('#a', showAirline);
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
    `<h1>${game.year}: ${title}</h1>${news.map((n, i) => `<p>${i ? `<b>${n.title}.</b> ` : ''}${n.text}</p>`).join('')}${hint ? `<p>${hint}${canLock ? ' The Money screen can fix your fuel price for a while, if you like.' : ''}</p>` : ''}${current.length ? `<h2 class="sub">Now current</h2>${current.map(currentWords).join('')}` : ''}${engines.length ? `<h2 class="sub">Now available</h2>${engines.map(availableWords).join('')}` : ''}${inShop.length ? `<p class="aside">${engines.length ? 'Also new' : 'New'} to work on in the Shop, whenever you like: ${inShop.join(', ')}.</p>` : ''}<div class="row">${current.length || engines.length ? '<button id="look">Engines</button>' : ''}<button class="go" id="a">On with ${game.year}</button></div>`,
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
  return `<p><b>${t.name}.</b> ${t.what} ${sim.has(game, t.id) ? "It's yours already." : sim.workOn(game, t.id) ? "You're working on it." : `In the Shop, the work comes to ${money(sim.techCost(t, game.year, game))} in all${needs.length ? `, once you own ${and(needs)}` : ''}, and less if you wait.`}${since ? ` Other airlines should fly it from about ${since}.` : ''}</p>`;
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

// What you can start on since the last flight, as one quiet line on the airline screen until you've been in the shop
export function freshLine() {
  const { game } = app,
    items = sim.newInShop(game).filter((t) => sim.startsAt(t) > sim.when(game) - 1);
  return items.length ? `<button class="goal" id="fresh"><span><small>New to work on</small><b>${and(items.map((t) => t.name))}</b></span><small>In the Shop, if you like</small></button>` : '';
}
