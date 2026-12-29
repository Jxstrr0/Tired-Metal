// One plane: look after it, overhaul it, move it, rest it, buy another, or let it go.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap, nameToo } from '../play/fleet.js';
import { save } from '../save.js';
import { showAirline, signed } from './airline.js';
import { showBuild } from './build.js';
import { showKnownCrack } from './cracks.js';
import { showFleet } from './fleet.js';
import { showInspect } from './inspect.js';
import { overhaulWords, showOverhaul } from './overhaul.js';
import { sendTo } from './place.js';
import { cameFrom, goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { priceTag, wearBar } from '../ui/stripes.js';
import { onTap, show } from '../ui/sheet.js';
import { money, tiny, yearsText } from '../util.js';

export function showPlane(id) {
  const game = app.game,
    p = game.planes.find((p) => p.id === id);
  if (!p) return goBack();
  stopAt('plane', () => showPlane(id));
  const r = sim.routeOf(p),
    book = sim.planeBooks(game).find((b) => b.p === p),
    design = sim.shelf(game).find((s) => s.mk === p.mk),
    urgent = sim.worry(game, p).id, // the one the words are about
    cracks = sim.IDS.filter((id) => sim.metal(p)[id].crack && sim.metal(p)[id].found).sort((a, b) => (b === urgent) - (a === urgent)),
    crack = cracks[0],
    value = sim.saleValue(game, p),
    moves = couldGo(p),
    jobs = r ? sim.jobsAt(game, r.id, sim.forecast(game)) : 0;

  const doing = r && !sim.fit(p.d, r).ok
    ? `It can't fly to ${r.name} any more. Send it somewhere else, or rest it.`
    : r
    ? `It ${book.profit < 0 ? 'loses' : 'makes'} about ${money(Math.abs(book.profit))} a year at ${r.name}${crack ? '' : `, and the metal should crack in ${yearsText(sim.yearsLeft(game, p))} there`}.${jobs > 0 ? ` The contract there pays ${money(jobs)} a year on top.` : ''}`
    : p.standby
      ? 'On standby. It steps in when another plane is in the hangar.'
      : 'Parked, with nothing to do.';
  const old = sim.goesOld(p.d.engine ?? sim.BASIC.engine, game.year),
    engines = old ? ` Its engines ${old.now ? `have been out of date since ${old.from}, so its seats sell for ${Math.round((1 - sim.fashion(p.d, game.year)) * 100)}% less` : `go out of date in ${old.from}`}.` : '';
  // What the metal needs comes first. What's only for sale has a heading of its own at the end, so the two never mix.
  const care = [
    ...cracks.map(
      (id, i) =>
        `<button class="opt" ${i ? '' : 'id="crack"'} data-crack="${id}">Look at the ${i ? 'other crack' : 'crack'}<small>${i ? `At the ${sim.jointOf(p.d, id).name}.` : sim.worry(game, p).words}</small></button>`,
    ),
    p.looked !== sim.when(game) && `<button class="opt" id="look">Look it over yourself<small>${lookWords(p)}</small></button>`,
    `<button class="opt" id="haul">Overhaul it<small>${overhaulWords(p)}</small></button>`,
  ]
    .filter(Boolean)
    .join('');
  nameToo(...moves.map((m) => m.r.id));
  show(
    'plane',
    `<h1>${sim.planeName(p)}, ${p.d.seats} seats</h1><p>Built in ${p.built}. ${doing}${engines}${sim.beingBuilt(p) ? ` The factory finishes it in ${months(p.out)}.` : p.out ? ` It's in the hangar for ${months(p.out)}.` : ''}</p>${wearBar([p])}
    ${book.income ? yearOf(book) : ''}
    <h2 class="sub">Look after it</h2>${care}
    <h2 class="sub">Move it or let it go</h2>
    ${moves.map((m) => `<button class="opt" data-to="${m.r.id}">Send it to ${m.r.name}<small>${signed(m.gain)} a year in all.${crack ? '' : ` Cracks in ${yearsText(m.years)} there.`}${breaksWords(m.lost)}</small></button>`).join('')}
    ${p.standby ? '' : `<button class="opt" id="rest">Keep it on standby<small>${p.route ? `${signed(sim.moveGain(game, p, null))} a year in all. ` : ''}It covers for planes being fixed, and its metal rests.</small></button>`}
    <button class="opt" id="sell">Sell it<small>${money(value)}${game.planes.length > 1 ? `, and ${signed(sim.sellGain(game, p))} a year in all` : ''}.${breaksWords(sim.breaks(game, p, null))}${lastWords(p) || (game.loan > sim.loanLimit({ ...game, planes: game.planes.filter((q) => q !== p) }) ? ' The bank may want some of its loan back.' : ' New planes always cost more.')}</small></button>
    <h2 class="sub">From the factory, if you like</h2>
    <button class="opt" id="more">${priceTag(sim.drawnPrice(design.d))}Order another like it<small>It shares parts and training with this one.</small></button>
    <div class="row way"><button id="back">Back</button>${cameFrom('fleet') ? '' : '<button id="all">All planes</button>'}</div>`,
  );
  onTap('[data-to]', (b) => {
    sendTo(p, b.dataset.to);
    showPlane(id);
  });
  onTap('#rest', () => {
    p.route = null;
    p.standby = true;
    goToMap();
    showPlane(id);
  });
  onTap('#look', () => showInspect(p, () => showPlane(id)));
  onTap('[data-crack]', (b) => showKnownCrack(p, b.dataset.crack, () => showPlane(id)));
  onTap('#haul', () => showOverhaul(p, () => goBack()));
  onTap('#more', () => showBuild({ again: design }));
  onTap('#sell', () => {
    sim.sell(game, p);
    sound.coin();
    goToMap();
    game.planes.length ? goBack() : showAirline();
  });
  onTap('#back', goBack);
  onTap('#all', () => showFleet());
  save();
}

// Why you might want to look, from what you know about the plane
function lookWords(p) {
  const { level, id, words } = sim.worry(app.game, p);
  return level && !id ? words : p.looked ? `Last done in ${Math.floor(p.looked)}.` : 'Nobody has gone over it yet.';
}

// What it takes in tickets in a year, and what flying it costs
const yearOf = (b) =>
  `<ul class="costs year"><li><span>Tickets</span><b>${money(b.income)}</b></li>${sim.RUNNING.filter(({ id }) => !tiny(b[id]))
    .map(({ id, name }) => `<li><span>${name}</span><b class="neg">${money(-b[id])}</b></li>`)
    .join('')}</ul>`;

export const months = (share) => {
  const n = Math.max(1, Math.round(share * 12));
  return n === 1 ? 'a month' : `${n} months`;
};

// A warning for a button that would cost you a contract
export const breaksWords = (deals) =>
  deals.length ? ` It breaks your contract with ${deals.map((o) => sim.KINDS[o.kind].who.toLowerCase()).join(' and ')}.` : '';

// A warning for selling the last one, when that wouldn't buy another
export const lastWords = (p) =>
  sim.lastHope(app.game, p, app.design) ? " It's your last plane and this won't pay for a new one, so your airline ends here." : '';

// The two best other places for this plane, by what the whole airline would gain
function couldGo(p) {
  const { game } = app;
  return sim
    .openPlaces(game)
    .filter((r) => r.id !== p.route && sim.fit(p.d, r).ok)
    .map((r) => ({ r, years: sim.yearsLeft(game, p, r), gain: sim.moveGain(game, p, r.id), lost: sim.breaks(game, p, { route: r.id }) }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 2);
}
