// One contract: what they want, what it pays, and whether you have a plane for it.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { showPlace } from './place.js';
import { app } from '../state.js';
import { onTap, show } from '../ui/sheet.js';
import { money } from '../util.js';

export function showDeal(id) {
  const game = app.game,
    signed = game.deals.find((o) => o.id === id),
    o = signed || game.offers.find((o) => o.id === id);
  if (!o) return showAirline();
  const kind = sim.KINDS[o.kind],
    r = sim.place(o.place),
    state = sim.standing(game, o),
    full = game.deals.length >= sim.MAX_DEALS,
    last = signed ? o.until : game.year + o.years;
  show(
    'deal',
    `<h1>${kind.who} at ${r.name}</h1><p>${kind.why}${kind.sure ? ' They need you to show up, even with a plane in the shop.' : ''}</p>
    <p class="ask">${kind.say(o.need)}</p>
    <ul class="lines"><li><span>Pays, on top of tickets</span><b>${money(o.pay)} a year</b></li><li><span>Runs</span><b>${signed ? o.from : game.year + 1} to ${last}</b></li><li><span>A year you miss it</span><b class="neg">${money(-o.fine)}</b></li></ul>
    <p class="lead">${verdict(o, state, signed)}</p>
    ${signed ? '' : full ? `<p>You already have ${sim.MAX_DEALS} contracts. That's all the office can handle.</p>` : `<button class="opt go" id="sign">Sign it<small>It starts next year. Miss two years and they walk away.</small></button>`}
    <button class="opt" id="des">Design a plane for it<small>Opens the bench at ${r.name}.</small></button>
    <div class="row"><button class="alt" id="back">${signed ? 'Back' : 'Decide later'}</button>${signed ? `<button class="alt" id="go">See ${r.name}</button>` : '<button class="alt" id="no">Turn it down</button>'}</div>`,
  );
  onTap('#sign', () => {
    sim.sign(game, o);
    sound.good();
    showAirline();
  });
  onTap('#des', () => {
    app.route = o.place;
    app.brief = sim.brief(o); // for the bench: { place, asks }
    redesign(`${kind.who} wants: ${kind.say(o.need)}.`);
  });
  onTap('#no', () => {
    game.offers = game.offers.filter((x) => x !== o);
    showAirline();
  });
  onTap('#go', () => showPlace(o.place));
  onTap('#back', showAirline);
  save();
}

function verdict(o, state, signed) {
  if (state.ok) return signed ? "You're doing it now." : 'You already do this. Sign and keep going.';
  const p = state.have[0];
  if (!state.able && p && p.route !== o.place)
    return `${state.why}. Your ${sim.planeName(p)}${p.route ? ` at ${sim.routeOf(p).name}` : ''} could.`;
  return `${state.why}.${p ? '' : " None of your planes can do it, so you'd need a new design by next year."}`;
}
