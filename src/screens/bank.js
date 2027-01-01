// Money: where a year's goes, the biggest first, what else you spent, and the bank.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap } from '../play/fleet.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { breaksWords, lastWords } from './plane.js';
import { payFor } from './end.js';
import { showFleet } from './fleet.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { $, onTap, paintHud, show } from '../ui/sheet.js';
import { icon } from '../ui/icons.js';
import { follow, slider as makeSlider, stripe } from '../ui/stripes.js';
import { money, tiny } from '../util.js';

export function showBank() {
  const game = app.game,
    need = sim.short(game),
    // the least useful plane goes first when you have to sell
    sell = need && [...game.planes].sort((a, b) => usefulness(b) - usefulness(a))[0],
    most = Math.max(game.loan, sim.loanLimit(game)),
    least = Math.max(0, game.loan - Math.max(0, game.cash)),
    hint = sim.outlook(game),
    plan = sim.yearAhead(game);
  stopAt('bank', showBank);
  show(
    'bank',
    `<h1>${need ? `You're ${tiny(need) ? 'just a little' : money(need)} short` : 'Money'}</h1>
    ${sell ? `<button class="opt go" id="sell">Sell ${sim.planeName(sell)}${sell.route ? ` at ${sim.routeOf(sell).name}` : ''}<small>${money(sim.saleValue(game, sell))}.${breaksWords(sim.breaks(game, sell, null))}${lastWords(sell)} Your planes can't take off until the bills are paid.</small></button>` : ''}
    ${need ? '' : whereItGoes(plan) + extras(game) + '<h2 class="sub">The bank</h2>'}
    ${hint ? `<p><b>${hint}</b></p>` : ''}
    <p>The bank lends against your planes, and worn metal counts for less. It charges ${Math.round(sim.rate(game) * 100)}% a year${trend(game)}.</p>
    ${most > 0.1 ? `<div class="dial"><b class="num" id="val"></b><span id="cost"></span></div>${makeSlider('loan', 'Loan', [0, most.toFixed(2), 0.1], game.loan, game.planes.at(-1) ?? { d: app.design, mk: 1 })}<p id="lean"></p>` : ''}
    ${need ? '' : fuelDeal(game)}
    ${need ? whereItGoes(plan) + extras(game) : ''}
    <div class="row way"><button id="back">Back</button></div>`,
  );
  const words = () => {
    $('#val').textContent = tiny(game.loan) ? 'No loan' : `Owe ${money(game.loan)}`;
    const cost = sim.interest(game);
    $('#cost').textContent = tiny(game.loan)
      ? `you can borrow ${money(most)}`
      : `${tiny(cost) ? 'almost nothing' : money(cost)} a year in interest`;
    // the question a loan really asks: could you still pay it if the crowds stayed home?
    const lean = sim.leanYear(game);
    $('#lean').innerHTML =
      `If a fifth of your passengers stayed home, you'd ${tiny(lean) ? 'about break even' : lean < 0 ? `<b class="bad">lose ${money(-lean)}</b>` : `still make ${money(lean)}`} this year.`;
  };
  const slider = $('#loan');
  if (slider) {
    let owed = game.loan; // before this drag
    words();
    slider.oninput = () => {
      const want = Math.max(least, Math.min(most, +slider.value));
      if (want > game.loan) sim.borrow(game, want - game.loan);
      else sim.repay(game, game.loan - want);
      words();
      follow(slider);
      paintHud();
    };
    slider.onchange = () => {
      sound.tick();
      const paid = owed - game.loan;
      if (paid > 0) {
        sim.borrow(game, paid, Infinity); // hand it back for a moment, in case paying it is the end
        payFor((g) => sim.repay(g, paid), settled, showBank);
      } else settled();
    };
    const settled = () => {
      if (app.view === 'ask') return showAirline();
      owed = game.loan;
      slider.value = game.loan; // you can't pay back more than you have
      follow(slider);
      save();
      if (need) showBank();
    };
  }
  onTap('#lock', () => {
    game.lock = sim.lockOffer(game);
    sound.good();
    save();
    showBank();
  });
  onTap('#sell', () => {
    sim.sell(game, sell);
    sound.coin();
    goToMap();
    sim.short(game) && game.planes.length ? showBank() : showAirline();
  });
  onTap('[data-cost]', (b) => showFleet({ cost: b.dataset.cost }));
  onTap('#back', goBack);
}

// A year as things stand: what comes in, and a stripe for each thing it goes on. The ones that come from planes open the list of them.
function whereItGoes({ tickets, jobs, fees, help, costs, left }) {
  const list = costs.filter((c) => !tiny(c.amount)),
    total = list.reduce((a, c) => a + c.amount, 0),
    top = list[0]?.amount;
  if (!top) return '';
  const row = ({ id, name, amount }, i) => {
    const planes = sim.RUNNING.some((k) => k.id === id),
      tag = planes ? 'button' : 'div',
      note = NOTES[id]?.(app.game);
    return `<${tag} class="sink" ${planes ? `data-cost="${id}"` : ''}>${stripe({ name, v: amount / top, i, of: list.length, words: money(amount), more: planes ? icon('go', 16) : '' })}${note ? `<small>${note}</small>` : ''}</${tag}>`;
  };
  return `<p>As things stand, a year brings ${money(tickets)} in tickets${tiny(jobs) ? '' : ` and ${money(jobs)} from contracts`}${tiny(fees) ? '' : `, ${money(fees)} in licences`}${tiny(help) ? '' : `, plus a grant of ${money(help)}`}, and costs ${money(total)}. That ${left < 0 ? `loses <b class="bad">${money(-left)}</b>` : `leaves <b>${money(left)}</b>`}.</p>
    ${tiny(help) ? '' : '<p>The grant helps small airlines keep flying to far places. It shrinks as you sell more tickets, and big airlines get none.</p>'}
    ${tiny(fees) ? '' : `<p>Licences are what other airlines pay to use your inventions. Each one pays for ${sim.NEW_FOR} years from when it came out, a bit less every year.</p>`}
    ${works()}
    <h2 class="sub">Where it goes</h2><div class="sinks">${list.map(row).join('')}</div>`;
}
// Inventions are on top of that year, like new planes
function works() {
  const going = sim.active(app.game).filter((w) => w.paid < w.of),
    part = going.reduce((a, w) => a + sim.shareOf(w), 0);
  return going.length ? `<p>On top of that, ${going.length > 1 ? 'the inventions' : 'the invention'} you're working on ${going.length > 1 ? 'take' : 'takes'} ${money(part)} before each flight.</p>` : '';
}
// Why the ones that don't come from a plane are as big as they are
const NOTES = {
  office: (game) => {
    const lines = sim.forecast(game),
      more = sim.bother(lines, sim.perPlane(game));
    return `${(sim.officeShare(lines, sim.perPlane(game)) * 100).toFixed(0)}% of ticket sales.${tiny(more) ? '' : ` One more plane in the air would add ${money(more)}.`}`;
  },
  types: (game) => `Parts and training for ${sim.typeCosts(game).length + 1} different designs. Versions of one design share them.`,
};

// What you spent on top of that, last year and this one
function extras(game) {
  const year = (y) => {
    const list = sim.spentIn(game, y).filter((l) => !tiny(l.amount));
    return list.length
      ? `<h2 class="sub">What else you spent, ${y}${y === game.year ? ' so far' : ''}</h2><ul class="lines">${list.map((l) => `<li><span>${l.what}</span><b class="neg">${money(-l.amount)}</b></li>`).join('')}</ul>`
      : '';
  };
  return year(game.year) + year(game.year - 1);
}

// Fuel at a fixed price for three years: safe if it jumps, dear if it drops.
function fuelDeal(game) {
  const free = sim.fuelBill({ ...game, lock: null });
  if (free < 0.05) return '';
  if (game.lock?.until > game.year) {
    const saved = free - sim.fuelBill(game);
    return `<p>Your fuel price is fixed until ${game.lock.until}. ${Math.abs(saved) < 0.05 ? "It's about what others pay" : saved > 0 ? `It saves you ${money(saved)} this year` : `Without it you'd pay ${money(-saved)} less this year`}.</p>`;
  }
  const lock = sim.lockOffer(game);
  const years = lock.until - game.year;
  return `<button class="opt" id="lock">${years === 1 ? "Fix this year's fuel price" : `Buy ${years === 2 ? 'two' : 'three'} years of fuel ahead`}<small>${money(sim.fuelBill({ ...game, lock }))} this year, not ${money(free)}. The price stays put until ${lock.until}, whatever happens.</small></button>`;
}
const trend = (game) => {
  const ahead = sim.loanRate(game.year) - sim.loanRate(game.year - 2);
  return Math.abs(ahead) < 0.012 ? '' : ahead > 0 ? ', and rates are climbing' : ', and rates are coming down';
};
// What the year gains by selling it (usually a loss). A contract that hasn't started isn't in the year yet, so count it here.
const usefulness = (p) =>
  sim.changeBy(app.game, p, null) -
  sim
    .breaks(app.game, p, null)
    .filter((o) => o.from > app.game.year)
    .reduce((a, o) => a + o.pay + o.fine, 0);
