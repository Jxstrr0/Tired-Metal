// Money: the loan, and where last year's went.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap } from '../play/fleet.js';
import { save } from '../save.js';
import { showAirline } from './airline.js';
import { app } from '../state.js';
import { $, onTap, paintHud, show } from '../ui/sheet.js';
import { money } from '../util.js';

export function showBank() {
  const game = app.game,
    need = sim.short(game),
    // the least useful plane goes first when you have to sell
    sell = need && [...game.planes].sort((a, b) => usefulness(a) - usefulness(b))[0],
    most = Math.max(game.loan, sim.loanLimit(game)),
    least = Math.max(0, game.loan - Math.max(0, game.cash)),
    last = app.report?.lines?.filter((l) => Math.abs(l.amount) > 0.005);
  show(
    'bank',
    `<h1>${need ? `You're ${money(need)} short` : 'Money'}</h1>
    ${sell ? `<button class="opt go" id="sell">Sell ${sim.planeName(sell)}${sell.route ? ` at ${sim.routeOf(sell).name}` : ''}<small>${money(sim.saleValue(game, sell))}. Your planes can't take off until the bills are paid.</small></button>` : ''}
    <p style="margin-top:8px">The bank lends against your planes, and worn metal counts for less. It charges ${Math.round(sim.rate(game) * 100)}% a year.</p>
    ${most > 0.1 ? `<div class="dial"><b class="num" id="val"></b><span id="cost"></span></div><input type="range" id="loan" aria-label="Loan" min="0" max="${most.toFixed(2)}" step="0.1" value="${game.loan}">` : ''}
    ${last ? `<h2 class="sub">${app.report.year}</h2><ul class="lines">${last.map((l) => `<li><span>${l.what}</span><b class="${l.amount < 0 ? 'neg' : ''}">${money(l.amount)}</b></li>`).join('')}</ul>` : ''}
    <div class="row"><button class="go" id="back">${need ? 'Back' : 'Done'}</button></div>`,
  );
  const words = () => {
    $('#val').textContent = game.loan > 0.01 ? `Owe ${money(game.loan)}` : 'No loan';
    $('#cost').textContent =
      game.loan > 0.01 ? `${money(sim.interest(game))} a year in interest` : `you can borrow ${money(most)}`;
  };
  const slider = $('#loan');
  if (slider) {
    words();
    slider.oninput = () => {
      const want = Math.max(least, Math.min(most, +slider.value));
      if (want > game.loan) sim.borrow(game, want - game.loan);
      else sim.repay(game, game.loan - want);
      words();
      paintHud();
    };
    slider.onchange = () => {
      sound.tick();
      slider.value = game.loan; // you can't pay back more than you have
      save();
      if (need) showBank();
    };
  }
  onTap('#sell', () => {
    sim.sell(game, sell);
    sound.coin();
    goToMap();
    sim.short(game) && game.planes.length ? showBank() : showAirline();
  });
  onTap('#back', showAirline);
}

const usefulness = (p) => (p.route ? (sim.placeValue(app.game, p, p.route)?.adds ?? 0) : -1);
