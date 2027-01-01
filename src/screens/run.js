// A run of quiet seasons: "Skip ahead" on the airline screen. The flying is in year.js and the reasons to stop are in sim/matters.js.
// This is what you see of it: a strip at the bottom while it goes, and one screen when it stops.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { save } from '../save.js';
import { track } from '../site/analytics.js';
import { showAirline } from './airline.js';
import { upFirst } from './why.js';
import { showReport } from './year.js';
import { app } from '../state.js';
import { $, onTap, sheet, show } from '../ui/sheet.js';
import { stripe } from '../ui/stripes.js';
import { icon } from '../ui/icons.js';
import { money, plural } from '../util.js';

const MOST = 3; // of each kind of news on the screen
const made = (run) => run.years.reduce((a, y) => a + y.net, 0);
const season = (when) => `${when % 1 ? 'fall' : 'spring'} ${Math.floor(when)}`;

// While it goes
export function runStrip(run) {
  sheet.innerHTML = `<div class="running"><p>${run.flights ? `${plural(run.flights, 'season')} so far` : 'Until something matters'}<small>${run.flights ? `You ${made(run) < 0 ? 'lost' : 'made'} ${money(Math.abs(made(run)))}` : 'It stops by itself'}</small></p><button id="halt"></button></div>`;
  const button = $('#halt'),
    label = () => {
      button.textContent = run.halt ? 'Landing' : 'Stop';
      button.disabled = !!run.halt;
    };
  label();
  onTap('#halt', () => {
    run.halt = true;
    label();
  });
}

// When it stops: what it brought, why it stopped, and what else happened
export function showRun(run) {
  const { game } = app,
    net = made(run),
    over = game.year > sim.lastYear(game),
    from = season(run.from),
    to = season(run.to);
  const row = ({ title, words }) => `<li><b>${title}</b><small>${words}</small></li>`,
    more = run.why.length - MOST;
  show(
    'run',
    `<p class="made">${from === to ? upFirst(from) : `${upFirst(from)} to ${to}`}, you ${net < 0 ? 'lost' : 'made'}</p><h1 class="sum${net < 0 ? ' bad' : ''}">${money(Math.abs(net))}</h1>
    ${run.why.length ? `<h2 class="sub">Why it stopped</h2><ul class="changed">${run.why.slice(0, MOST).map(row).join('')}</ul>${more > 0 ? `<p>And ${plural(more, 'more thing')} waiting for you.</p>` : ''}` : ''}
    ${run.won.slice(-MOST).map((words) => `<p class="won">${icon('flag')}${words}</p>`).join('')}
    ${run.years.length > 1 ? years(run.years) : ''}
    ${run.along.length ? `<h2 class="sub">On the way</h2><p>${run.along.slice(-MOST).join(' ')}</p>` : ''}
    <div class="row way"><button class="go" id="nx">${over ? 'See how you did' : `On to ${sim.flightName(game)}`}</button>${run.to % 1 ? `<button id="full">Report for ${Math.floor(run.to)}</button>` : ''}</div>`,
  );
  if (run.won.length) sound.fanfare();
  else sound.tally(net >= 0);
  track('skipped_ahead', { seasons: run.flights, year: game.year, planes: game.planes.length, stopped_by_hand: !run.why.length });
  onTap('#nx', showAirline);
  onTap('#full', () => showReport());
  save();
}

// What each year brought, as bars from the edge of the screen. A run can start or end halfway through one.
function years(list) {
  const top = Math.max(0.1, ...list.map((y) => y.net));
  const bar = ({ year, net }, i) => `<li>${stripe({ name: year, v: Math.max(0, net) / top, i, of: list.length, words: `<span class="${net < 0 ? 'bad' : ''}">${money(net)}</span>` })}</li>`;
  return `<ul class="earned">${list.map(bar).join('')}</ul>`;
}
