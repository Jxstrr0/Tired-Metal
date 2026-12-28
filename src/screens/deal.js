// One contract: what they want, what it pays, and whether you have a plane for it.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { nameToo } from '../play/fleet.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { redesign } from './bench.js';
import { showPlace } from './place.js';
import { goBack, stopAt } from './trail.js';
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
    // a signed one is judged on the next flight, an offer on a year
    state = sim.standing(game, o, signed ? sim.forecast(game, game.year, undefined, sim.FLIGHT) : undefined),
    full = game.deals.length >= sim.MAX_DEALS,
    last = signed ? o.until : game.year + o.years,
    newPlane = !signed && kind.big && !state.have.length; // a big job starts on the design screen, before you promise anything
  const design = `<button class="opt ${newPlane ? 'go' : ''}" id="des">Design a plane for it<small>Opens the bench at ${r.name}.${newPlane ? ` The job stays open until the end of ${o.made + 1}.` : ''}</small></button>`,
    sign = signed
      ? ''
      : full
        ? `<p>You already have ${sim.MAX_DEALS} contracts. That's all the office can handle.</p>`
        : `<button class="opt ${newPlane ? '' : 'go'}" id="sign">Sign it<small>It starts next year. Miss two years and they walk away.</small></button>`;
  stopAt('deal', () => showDeal(id));
  nameToo(o.place);
  show(
    'deal',
    `<h1>${kind.who} at ${r.name}</h1><p>${kind.why}${kind.sure ? ' They need you to show up, even with a plane in the hangar.' : ''}</p>
    <p class="ask">${sim.jobWords(o)}</p>
    <ul class="lines"><li><span>Pays, on top of tickets</span><b>${money(o.pay)} a year</b></li><li><span>Runs</span><b>${signed ? o.from : game.year + 1} to ${last}</b></li><li><span>A year you miss it</span><b class="neg">${money(-o.fine)}</b></li></ul>
    <p class="lead">${verdict(o, state, signed)}</p>
    ${newPlane ? design + sign : sign + design}
    <div class="row way"><button id="back">${signed ? 'Back' : 'Decide later'}</button>${signed ? `<button id="go">See ${r.name}</button>` : '<button id="no">Turn it down</button>'}</div>`,
  );
  onTap('#sign', () => {
    sim.sign(game, o);
    sound.good();
    showAirline();
  });
  onTap('#des', () => {
    redesign(`${kind.who} wants: ${sim.jobWords(o)}.`, sim.brief(o));
  });
  onTap('#no', () => {
    game.offers = game.offers.filter((x) => x !== o);
    showAirline();
  });
  onTap('#go', () => showPlace(o.place));
  onTap('#back', goBack);
  save();
}

function verdict(o, state, signed) {
  if (state.ok) return signed ? "You're doing it now." : 'You already do this. Sign and keep going.';
  const p = state.have[0];
  if (!state.able && p && p.route !== o.place)
    return `${state.why}. Your ${sim.planeName(p)}${p.route ? ` at ${sim.routeOf(p).name}` : ''} could.`;
  return `${state.why}.${p ? '' : " None of your planes can do it, so you'd need a new design by next year."}`;
}
