// How it all turned out: what the airline is worth, what each year brought, and every plane you designed.
import * as sim from '../sim/index.js';
import { goToStrip } from '../play/stage.js';
import { bestWorth, save, startOver } from '../save.js';
import { track } from '../site/analytics.js';
import { showBench } from './bench.js';
import { bindEndRow, endRow } from './menu.js';
import { app } from '../state.js';
import { $, onTap, sheet, show } from '../ui/sheet.js';
import { clamp, money, whole } from '../util.js';

// Pay for something, but ask first if it would end the airline. `pay` takes the money, from the airline it's given. `then` and
// `back` are the screens to go to.
export function payFor(pay, then, back) {
  const { game } = app,
    go = () => {
      pay(game);
      then();
    };
  if (!sim.lastStraw(game, pay, app.design)) return go();
  show(
    'ask',
    `<h1>This would end your airline</h1><p>You have no planes, and after this you couldn't pay for one.</p><button class="go wide" id="keep">Keep the money</button><button class="wide" id="pay">Pay it anyway</button>`,
  );
  onTap('#keep', () => back());
  onTap('#pay', go);
}

export function showEnd(broke) {
  const { game } = app,
    story = sim.lookBack(game),
    best = bestWorth(story.worth);
  const stuck = broke && !game.planes.length && !sim.short(game),
    cheapest = stuck && sim.cheapestPlane(game, app.design);
  if (stuck) save(); // it's over for good, so opening the game again comes back here
  const title = stuck ? 'No planes, and no money for one' : broke ? 'The bank took the keys' : `${sim.END_YEAR}: your airline is worth ${money(story.worth)}`,
    verdict = stuck
      ? `It's ${game.year}, and you have ${exact(Math.floor(game.cash * 100) / 100)}. The cheapest plane you could still build costs ${exact(Math.ceil(cheapest * 100) / 100)} in all.`
      : broke ? `You ran out of money in ${game.year}.` : sim.rankOf(story.worth).name,
    carried = story.people ? ` You carried ${crowd(story.people)} people.` : '',
    reached = ` You reached ${Object.keys(game.goals).length} of ${sim.GOALS.length} goals.`,
    record = !broke && best > story.worth ? ` Your best is ${money(best)}.` : '';
  show(
    'end',
    `<h1>${title}</h1><p>${verdict}${carried}${reached}${record}</p>
    ${story.years.length > 1 ? yearBars(story) : ''}
    ${story.designs.length ? `<h2>The planes you designed</h2><div class="hall">${story.designs.map((h) => `<button data-mk="${h.mk}">Mk ${h.mk}<small>${h.from}</small></button>`).join('')}</div><p id="about"></p>` : ''}
    <p><b>Next time:</b> ${story.advice}</p>
    <div class="row"><button class="go wide" id="again">Play again</button></div>${endRow()}`,
    'bench', // so you can turn the plane around with a thumb
  );
  if (story.star) parade(story.star, story);
  else goToStrip();
  onTap('[data-mk]', (b) =>
    parade(
      story.designs.find((h) => h.mk === +b.dataset.mk),
      story,
    ),
  );
  onTap('#again', () => {
    startOver();
    showBench('A fresh $10M. This is the plane that hit the trees.');
  });
  bindEndRow();
  track('airline_ended', { broke: !!broke, year: game.year, worth: Math.round(story.worth), designs: story.designs.length });
}

// Bring one of your designs back out, looking its age, at the last place it flew.
function parade(h, story) {
  const years = h.to - h.from + 1;
  app.route = sim.place(h.route) ? h.route : sim.ROUTES[0].id;
  goToStrip(h.d, h.mk, clamp(years / 25, 0, 1));
  sheet.querySelectorAll('[data-mk]').forEach((b) => {
    b.classList.toggle('on', +b.dataset.mk === h.mk);
    if (+b.dataset.mk === h.mk) b.scrollIntoView({ block: 'nearest', inline: 'center' });
  });
  const flew = years > 1 ? `Flew from ${h.from} to ${h.to}` : `Flew in ${h.from}`,
    people = h.people ? ` and carried ${crowd(h.people)} people` : '',
    star = h === story.star && story.designs.length > 1 ? ', more than any other' : '';
  $('#about').textContent = `${h.d.seats} seats, ${sim.engineOf(h.d).name}. ${flew}${people}${star}.`;
}

// A bar for each year: up in blue for money made, down in red for money lost.
function yearBars({ years, best, worst }) {
  const W = 340,
    H = 60,
    top = Math.max(0.1, best.net),
    low = Math.min(0, worst.net),
    k = H / (top - low),
    zero = top * k,
    step = W / years.length;
  const bars = years.map(({ net }, i) => {
    const h = Math.max(1, Math.abs(net) * k);
    return `<rect x="${(i * step).toFixed(1)}" y="${(net < 0 ? zero : zero - h).toFixed(1)}" width="${(step * 0.72).toFixed(1)}" height="${h.toFixed(1)}" class="${net < 0 ? 'lost' : ''}"/>`;
  });
  const words = `Best year ${best.year}, ${money(best.net)}.${worst.net < 0 ? ` Worst ${worst.year}, ${money(worst.net)}.` : ''}`;
  return `<figure class="years"><svg viewBox="0 0 ${W} ${H + 1}" role="img" aria-label="Money made each year. ${words}">${bars.join('')}</svg><figcaption><span>${years[0].year}</span><span>${words}</span><span>${years.at(-1).year}</span></figcaption></figure>`;
}

// To the cent when it matters, rounded so that it never looks like enough
const exact = (v) => `$${v.toFixed(2)}M`;

// People, in numbers you can say out loud
const crowd = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : whole(Math.round(n / 1000) * 1000));
