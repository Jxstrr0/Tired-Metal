// Money: the loan, and where last year's went.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap } from '../play/fleet.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { breaksWords } from './plane.js';
import { app } from '../state.js';
import { $, onTap, paintHud, show } from '../ui/sheet.js';
import { follow, slider as makeSlider } from '../ui/stripes.js';
import { money, tiny } from '../util.js';

export function showBank() {
  const game = app.game,
    need = sim.short(game),
    // the least useful plane goes first when you have to sell
    sell = need && [...game.planes].sort((a, b) => usefulness(b) - usefulness(a))[0],
    most = Math.max(game.loan, sim.loanLimit(game)),
    least = Math.max(0, game.loan - Math.max(0, game.cash)),
    hint = sim.outlook(game),
    last = app.report?.lines?.filter((l) => !tiny(l.amount));
  show(
    'bank',
    `<h1>${need ? `You're ${tiny(need) ? 'just a little' : money(need)} short` : 'Money'}</h1>
    ${sell ? `<button class="opt go" id="sell">Sell ${sim.planeName(sell)}${sell.route ? ` at ${sim.routeOf(sell).name}` : ''}<small>${money(sim.saleValue(game, sell))}.${breaksWords(sim.breaks(game, sell, null))} Your planes can't take off until the bills are paid.</small></button>` : ''}
    ${hint ? `<p><b>${hint}</b></p>` : ''}
    <p>The bank lends against your planes, and worn metal counts for less. It charges ${Math.round(sim.rate(game) * 100)}% a year${trend(game)}.</p>
    ${most > 0.1 ? `<div class="dial"><b class="num" id="val"></b><span id="cost"></span></div>${makeSlider('loan', 'Loan', [0, most.toFixed(2), 0.1], game.loan, game.planes.at(-1) ?? { d: app.design, mk: 1 })}<p id="lean"></p>` : ''}
    ${need ? '' : fuelDeal(game)}
    ${last ? `<h2 class="sub">${app.report.year}${app.report.year === game.year ? ' so far' : ''}</h2><ul class="lines">${last.map((l) => `<li><span>${l.what}</span><b class="${l.amount < 0 ? 'neg' : ''}">${money(l.amount)}</b></li>`).join('')}</ul>` : ''}
    <div class="row"><button class="go" id="back">${need ? 'Back' : 'Done'}</button></div>`,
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
  onTap('#back', showAirline);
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
