// How it all turned out: who ended up the biggest, everyone's size over the years, and the planes you designed.
import * as sim from '../sim/index.js';
import { goToStrip } from '../play/stage.js';
import { bestWorth, save, startOver } from '../save.js';
import { track } from '../site/analytics.js';
import { showAirline } from './airline.js';
import { showBench } from './bench.js';
import { bindEndRow, endRow } from './menu.js';
import { placeWords, sizeBars, sizeGraph } from './ranks.js';
import { app } from '../state.js';
import { $, onTap, sheet, show } from '../ui/sheet.js';
import { side } from '../ui/stripes.js';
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
    story = sim.lookBack(game, app.design),
    best = bestWorth(story.worth);
  const stuck = broke && !game.planes.length && !sim.short(game),
    cheapest = stuck && sim.cheapestPlane(game, app.design);
  if (stuck) save(); // it's over for good, so opening the game again comes back here
  const rank = sim.yourRank(game),
    past = game.on && sim.finalRank(game), // it finished once already, and this is what came after
    more = !broke && !game.on && !sim.broke({ ...game, on: true }, app.design);
  const title = stuck
      ? 'No planes, and no money for one'
      : broke
        ? 'The bank took the keys'
        : `${game.year - 1}: ${rank.place === 1 ? "you're the biggest airline of all" : `you finished ${placeWords(rank)}`}`,
    verdict = stuck
      ? `It's ${game.year}, and you have ${exact(Math.floor(game.cash * 100) / 100)}. The cheapest plane you could still build costs ${exact(Math.ceil(cheapest * 100) / 100)} in all.`
      : broke
        ? `You ran out of money in ${game.year}.`
        : sim.rankOf(rank.me.size).name,
    was = past ? ` In ${sim.END_YEAR} you finished ${placeWords(past)}.` : '',
    carried = story.people ? ` You carried ${crowd(story.people)} people in all.` : '',
    reached = ` You reached ${Object.keys(game.goals).length} of ${sim.GOALS.length} goals.`,
    value = broke ? '' : ` Your airline is worth ${money(story.worth)}${best > story.worth ? `, and your best was ${money(best)}` : ''}.`;
  show(
    'end',
    `<h1>${title}</h1><p>${verdict}${was}${value}${carried}${reached}</p>
    <h2 class="sub">The biggest airlines</h2><div class="sinks">${sizeBars(rank.list)}</div>
    ${sizeGraph(game)}
    ${story.designs.length ? `<h2>Your best planes</h2>${bestPlanes(story)}<p id="about"></p>` : ''}
    <p><b>Next time:</b> ${story.advice}</p>
    <div class="row">${more ? `<button class="go" id="on">Keep playing<small>Until ${sim.LAST_YEAR}</small></button><button id="again">Start again</button>` : '<button class="go wide" id="again">Play again</button>'}</div>${endRow()}`,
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
  onTap('#on', () => {
    game.on = true;
    showAirline();
  });
  onTap('#again', () => {
    startOver();
    showBench('A fresh $10M. This is the plane that hit the trees.');
  });
  bindEndRow();
  track('airline_ended', { broke: !!broke, year: game.year, worth: Math.round(story.worth), size: rank.me.size, place: rank.place, designs: story.designs.length });
}

// Bring one of your designs back out, looking its age, at the last place it flew.
function parade(h, story) {
  const years = h.to - h.from + 1;
  app.route = sim.place(h.route) ? h.route : sim.ROUTES[0].id;
  goToStrip(h.d, h.mk, clamp(years / 25, 0, 1));
  sheet.querySelectorAll('[data-mk]').forEach((b) => {
    b.classList.toggle('on', +b.dataset.mk === h.mk);
    if (+b.dataset.mk === h.mk && b.closest('.hall')) b.scrollIntoView({ block: 'nearest', inline: 'center' });
  });
  const flew = years > 1 ? `Flew from ${h.from} to ${h.to}` : `Flew in ${h.from}`,
    people = h.people ? ` and carried ${crowd(h.people)} people` : '',
    star = h === story.star && story.designs.length > 1 ? ', more than any other' : '';
  $('#about').textContent = `${h.d.seats} seats, ${sim.engineOf(h.d).name}. ${flew}${people}${star}.`;
}

// The three that carried the most people, and the rest behind them in a row you can slide
function bestPlanes({ designs }) {
  const best = [...designs].sort((a, b) => b.people - a.people),
    age = (h) => clamp((h.to - h.from + 1) / 25, 0, 1);
  const row = (h) =>
    `<button class="place one pick" data-mk="${h.mk}">${side({ d: h.d, mk: h.mk, tired: age(h) })}<b>Mk ${h.mk}</b><b>${h.people ? crowd(h.people) : ''}</b><small>${h.d.seats} seats, ${h.from} to ${h.to}</small><small>${h.people ? 'people' : ''}</small></button>`;
  const rest = best.slice(3).sort((a, b) => a.mk - b.mk);
  return `${best.slice(0, 3).map(row).join('')}${rest.length ? `<div class="hall">${rest.map((h) => `<button data-mk="${h.mk}">Mk ${h.mk}<small>${h.from}</small></button>`).join('')}</div>` : ''}`;
}

// To the cent when it matters, rounded so that it never looks like enough
const exact = (v) => `$${v.toFixed(2)}M`;

// People, in numbers you can say out loud
const crowd = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : whole(Math.round(n / 1000) * 1000));
