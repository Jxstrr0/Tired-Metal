// One place: how hard you fly it, and which planes go.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { goToMap, showPlaces } from '../play/fleet.js';
import { save } from '../save.js';
import { signed } from './airline.js';
import { redesign, routeStatus } from './bench.js';
import { payFor } from './end.js';
import { planeRow } from './fleet.js';
import { breaksWords, showPlane } from './plane.js';
import { rivalButton, showRival } from './rival.js';
import { busyHalf, quietHalf, yearThere } from './season.js';
import { story } from './why.js';
import { goBack, stopAt } from './trail.js';
import { app } from '../state.js';
import { wearWords } from '../ui/stripes.js';
import { onTap, show } from '../ui/sheet.js';
import { money, whole, yearsText } from '../util.js';

export function showPlace(id) {
  const game = app.game,
    r = sim.place(id),
    open = sim.isOpen(game, r),
    [t] = sim.forecast(game, game.year, [r]),
    books = sim.planeBooks(game).filter((b) => b.r === r),
    here = books.map((b) => b.p),
    deals = game.deals.filter((o) => o.place === id),
    sends = open ? couldSend(id) : [],
    later = !open && !sim.canOpen(game, r), // its year hasn't come
    start = here.length ? {} : sim.startAt(game, r);

  stopAt('place', () => showPlace(id));
  showPlaces(id);
  const people = here.length
    ? `You carry ${whole(t.carried)} of the ${whole(t.want)} people who want to go each day.`
    : `${whole(t.want)} people a day want to go.`;
  show(
    'place',
    `<h1>${r.name}</h1><p>${r.what}, ${whole(r.dist)} km away. ${people}</p>
    ${yearThere(r) && `<p>${yearThere(r)}</p>`}
    <p class="asks">${sim
      .asks(r)
      .filter((a) => !a.text.endsWith('km away'))
      .slice(0, 3)
      .map((a) => `<span>${a.text}</span>`)
      .join('')}</p>
    ${deals.map((o) => `<p class="ask">${sim.KINDS[o.kind].who} pays ${money(o.pay)} a year until ${o.until} for ${lower(sim.jobWords(o))}</p>`).join('')}
    ${rivalButton(t)}
    ${here.length ? story(sim.ahead(game, [t])[id], game.year - 1) : ''}
    ${here.length ? paces(id, here) : ''}
    ${books.map((b) => planeRow(b, { words: sim.hasKnownCrack(b.p) ? wearWords([b.p]) : `Cracks in ${yearsText(sim.yearsLeft(game, b.p))}` })).join('')}
    ${open ? '' : later ? `<p class="lead">You can't fly here until ${r.opens}.</p>` : `${start.p ? '' : `<p class="lead">${whyNot(r)}</p>${sketchButton(start)}`}<button class="opt ${start.p ? 'go' : ''}" id="open" ${game.cash < r.setup ? 'disabled' : ''}>Open it<small>${money(r.setup)} for a counter, fuel and a crew. It stays open for good.</small></button>`}
    ${sends.length ? `<h2 class="sub">Send a plane</h2>${sends.map((s) => `<button class="opt" data-send="${s.p.id}">${sim.planeName(s.p)}, ${s.p.route ? `from ${sim.routeOf(s.p).name}` : 'parked'}<small>${signed(s.gain)} a year in all. Cracks in ${yearsText(s.years)} there.${breaksWords(s.lost)}</small></button>`).join('')}` : ''}
    ${open && !here.length && !sends.length ? `<p class="lead">${whyNot(r)}</p>${sketchButton(start)}` : ''}
    <div class="row way"><button id="back">Back</button><button class="${here.length || sends.length || start.p || start.d || later ? '' : 'go'}" id="des">Design for here</button></div>`,
  );
  onTap('#rival', () => showRival(id));
  onTap('[data-pace]', (b) => {
    sim.setPace(game, id, b.dataset.pace);
    showPlace(id);
  });
  onTap('[data-plane]', (b) => showPlane(+b.dataset.plane));
  onTap('[data-send]', (b) => {
    sendTo(
      game.planes.find((p) => p.id === +b.dataset.send),
      id,
    );
    showPlace(id);
  });
  onTap('#open', () =>
    payFor(
      (g) => sim.openPlace(g, r),
      () => {
        sound.good();
        showPlace(id);
      },
      () => showPlace(id),
    ),
  );
  onTap('#back', goBack);
  onTap('#des', () => redesign('', null, id));
  onTap('#sketch', () => redesign('A rough sketch from your engineers. Change anything you like.', null, id, start.d));
  save();
}

const lower = (s) => s[0].toLowerCase() + s.slice(1);

export function sendTo(p, id) {
  p.route = id;
  p.standby = false;
  goToMap(); // the little planes move to their new places
}

// The paces, each with what it would earn here and how long the metal would last
function paces(id, here) {
  const game = app.game,
    now = game.pace[id] || 'steady';
  // what flying it like that would earn, and how long the metal would last
  const words = (key) => {
    sim.setPace(game, id, key);
    const lines = sim.forecast(game, game.year, [sim.place(id)]),
      profit = lines[0].profit + sim.jobsAt(game, id, lines), // flying more can be what a contract needs
      years = Math.min(...here.map((p) => sim.yearsLeft(game, p)));
    return [signed(profit), lasts(years)];
  };
  const r = sim.place(id),
    on = (key) => `data-pace="${key}" class="${key === now ? 'on' : ''}" aria-pressed="${key === now}"`,
    buttons = Object.entries(sim.PACES).map(([key, { name }]) => `<button ${on(key)}>${name}<small>${words(key).join('<br>')}</small></button>`);
  if (r.swing) buttons.push(`<button ${on('ease')}>${sim.EASE.name}<small>Steady in ${busyHalf(r)}, easy in ${quietHalf(r)}<br>${words('ease').join(', ')}</small></button>`);
  sim.setPace(game, id, now);
  return `<div class="pace">${buttons.join('')}</div>`;
}
const lasts = (y) =>
  y > 20
    ? 'lasts 20+ years'
    : y < 1
      ? 'cracks soon'
      : `lasts ${Math.round(y)} ${Math.round(y) === 1 ? 'year' : 'years'}`;

// Planes that could come here, best change for the whole airline first
function couldSend(id) {
  const game = app.game;
  return game.planes
    .filter((p) => p.route !== id && sim.fit(p.d, sim.place(id)).ok)
    .map((p) => ({ p, years: sim.yearsLeft(game, p, sim.place(id)), gain: sim.moveGain(game, p, id), lost: sim.breaks(game, p, { route: id }) }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 3);
}

function whyNot(r) {
  const p = app.game.planes.at(-1);
  return p ? `None of your planes can fly here. ${sim.planeName(p)}: ${routeStatus(p.d, r)}.` : 'You have no planes.';
}

// A rough plane for here to start drawing from, and whether it would be worth it
const sketchButton = ({ d, cost, gain }) =>
  d ? `<button class="opt go" id="sketch">Start from a sketch<small>${d.seats} seats, near ${money(cost)} in all. ${sim.worthIt(cost, gain)}</small></button>` : '';
