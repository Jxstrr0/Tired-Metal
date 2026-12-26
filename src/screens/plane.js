// One plane: move it, rest it, bring it in for work, buy another, or let it go.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap } from '../play/fleet.js';
import { save } from '../save.js';
import { showAirline, signed } from './airline.js';
import { showCracks } from './cracks.js';
import { showFleet } from './fleet.js';
import { showInspect } from './inspect.js';
import { sendTo } from './place.js';
import { showRefits } from './tech.js';
import { app } from '../state.js';
import { priceTag, wearBar } from '../ui/stripes.js';
import { onTap, show } from '../ui/sheet.js';
import { money, yearsText } from '../util.js';

export function showPlane(id) {
  const game = app.game,
    p = game.planes.find((p) => p.id === id);
  if (!p) return showFleet();
  const r = sim.routeOf(p),
    s = sim.stats(p.d),
    here = r && sim.placeValue(game, p, r.id),
    price = s.price,
    shop = sim.shop(game),
    t = sim.ageing(game, p.d),
    work = sim.newMetalCost(p, t) * shop.k,
    urgent = sim.worry(game, p).id, // the one the words are about
    cracks = sim.IDS.filter((id) => sim.metal(p)[id].crack && sim.metal(p)[id].found).sort((a, b) => (b === urgent) - (a === urgent)),
    crack = cracks[0],
    value = sim.saleValue(game, p),
    moves = couldGo(p);

  const doing = r && !here
    ? `It can't fly to ${r.name} any more. Send it somewhere else, or rest it.`
    : r
    ? `It ${here.adds < 0 ? 'loses' : 'makes'} about ${money(Math.abs(here.adds))} a year at ${r.name}${crack ? '' : `, and the metal should crack in ${yearsText(here.years)} there`}.`
    : p.standby
      ? 'On standby. It steps in when another plane is in the hangar.'
      : 'Parked, with nothing to do.';
  // What the metal needs comes first. What's only for sale has a heading of its own at the end, so the two never mix.
  const care = [
    ...cracks.map(
      (id, i) =>
        `<button class="opt" ${i ? '' : 'id="crack"'} data-crack="${id}">Look at the ${i ? 'other crack' : 'crack'}<small>${i ? `At the ${sim.JOINTS[id].name}.` : sim.worry(game, p).words}</small></button>`,
    ),
    p.looked !== sim.when(game) && `<button class="opt" id="look">Look it over yourself<small>${lookWords(p)}</small></button>`,
    !crack &&
      (p.tired || 0) > 0.2 &&
      p.shop !== game.year &&
      `<button class="opt" id="work" ${game.cash < work ? 'disabled' : ''}>Bring it in for new metal<small>${money(work)}, and it misses 3 months. It goes where the metal is most worn. ${shop.free ? '' : 'Your hangar is full this year, so another company does it for half as much again.'}</small></button>`,
  ]
    .filter(Boolean)
    .join('');
  const extras = [
    sim.roomLeft(game) > 0 &&
      game.cash >= price &&
      `<button class="opt" id="more">${priceTag(price)}Buy another one<small>It shares parts and training with this one.</small></button>`,
    sim.refits(game, p.d).length &&
      '<button class="opt" id="refit">Put new parts on it<small>Every plane of this design gets them.</small></button>',
  ]
    .filter(Boolean)
    .join('');
  show(
    'plane',
    `<h1>${sim.planeName(p)}, built ${p.built}</h1><p>${doing}${p.out ? ` It's in the hangar for ${months(p.out)}.` : ''}</p>${wearBar([p])}
    ${care ? `<h2 class="sub">Look after it</h2>${care}` : ''}
    <h2 class="sub">Move it or let it go</h2>
    ${moves.map((m) => `<button class="opt" data-to="${m.r.id}">Send it to ${m.r.name}<small>${signed(m.gain)} a year in all.${crack ? '' : ` Cracks in ${yearsText(m.years)} there.`}${breaksWords(m.lost)}</small></button>`).join('')}
    ${p.standby ? '' : `<button class="opt" id="rest">Keep it on standby<small>It covers for planes being fixed, and its metal rests. ${money(sim.PARKED)} a year.</small></button>`}
    <button class="opt" id="sell">Sell it<small>${money(value)}.${breaksWords(sim.breaks(game, p, null))} ${game.loan > sim.loanLimit({ ...game, planes: game.planes.filter((q) => q !== p) }) ? 'The bank may want some of its loan back.' : 'New planes always cost more.'}</small></button>
    ${extras ? `<h2 class="sub">In the shop, if you like</h2>${extras}` : ''}
    <div class="row"><button id="back">Back</button><button id="all">All planes</button></div>`,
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
  onTap('#look', () => showInspect(p));
  onTap('[data-crack]', (b) => {
    const crack = b.dataset.crack;
    const known = (q) => q.mk === p.mk && sim.metal(q)[crack].crack && sim.metal(q)[crack].found;
    showCracks(crack, [p, ...game.planes.filter((q) => q !== p && known(q))]);
  });
  onTap('#work', () => {
    sim.newMetal(game, p, t);
    sound.good();
    showPlane(id);
  });
  onTap('#more', () => {
    sim.buy(game, p.d, 1, p.mk);
    const q = game.planes.at(-1);
    sim.dispatch(game, [q]);
    sound.good();
    goToMap();
    showPlane(q.id);
  });
  onTap('#refit', () => showRefits(p.mk));
  onTap('#sell', () => {
    sim.sell(game, p);
    sound.coin();
    goToMap();
    game.planes.length ? showFleet() : showAirline();
  });
  onTap('#back', showAirline);
  onTap('#all', () => showFleet());
  save();
}

// Why you might want to look, from what you know about the plane
function lookWords(p) {
  const { level, id, words } = sim.worry(app.game, p);
  return level && !id ? words : p.looked ? `Last done in ${Math.floor(p.looked)}.` : 'Nobody has gone over it yet.';
}

const months = (share) => {
  const n = Math.max(1, Math.round(share * 12));
  return n === 1 ? 'a month' : `${n} months`;
};

// A warning for a button that would cost you a contract
export const breaksWords = (deals) =>
  deals.length ? ` It breaks your contract with ${deals.map((o) => sim.KINDS[o.kind].who.toLowerCase()).join(' and ')}.` : '';

// The two best other places for this plane, by what the whole airline would gain
function couldGo(p) {
  const game = app.game;
  return sim
    .openPlaces(game)
    .filter((r) => r.id !== p.route && sim.fit(p.d, r).ok)
    .map((r) => {
      const v = sim.placeValue(game, p, r.id);
      return { r, years: v.years, gain: sim.changeBy(game, p, { route: r.id }), lost: sim.breaks(game, p, { route: r.id }) };
    })
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 2);
}
