// All your planes on one list: which, where each one flies, what it earns, what it costs and how worn it is.
// Four ways to line them up. The Money screen opens it too, at one kind of cost, to show which planes are behind it.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { showAirline, signed } from './airline.js';
import { showBank } from './bank.js';
import { payFor } from './end.js';
import { showFactory } from './factory.js';
import { months, showPlane } from './plane.js';
import { hangarForSale } from './tech.js';
import { app } from '../state.js';
import { side, wearSpot, wearWords } from '../ui/stripes.js';
import { onTap, sheet, show } from '../ui/sheet.js';
import { money, plural } from '../util.js';

const where = (b) => b.r?.name ?? (b.p.standby ? 'standby' : 'parked');

// The planes at one place, by name: "Mk 4 and 6", "2 of Mk 1", or how many when there are too many to say
export function mkNames(planes) {
  const kinds = [...new Set(planes.map((p) => p.mk || 1))].sort((a, b) => a - b);
  if (kinds.length === 1) return planes.length > 1 ? `${planes.length} of ${sim.planeName(planes[0])}` : sim.planeName(planes[0]);
  if (kinds.length > 3 || kinds.length < planes.length) return plural(planes.length, 'plane');
  return `Mk\u00a0${kinds.join(', ').replace(/, (\d+)$/, ' and $1')}`;
}

// One plane as a row you can tap: its picture and how worn it is, its name, and what it makes in a year. `b` is from planeBooks().
export function planeRow(b, { name = sim.planeName(b.p), words, big = b.profit, small = `costs ${money(b.cost)}` } = {}) {
  return `<button class="place one" data-plane="${b.p.id}"><span class="look">${side(b.p)}${wearSpot(b.p)}</span><b>${name}</b><b class="${big < 0 ? 'bad' : ''}">${signed(big)}</b><small>${words}</small><small>${small}</small></button>`;
}

// The ways to line them up
const MAKES = 'What each one makes in a year, after its own costs.';
const crackFirst = (p) => (sim.hasKnownCrack(p) ? 2 : p.tired || 0);
const LINE_UP = {
  route: { name: 'Route', about: MAKES },
  earns: { name: 'Earns', about: MAKES, sort: (a, b) => b.profit - a.profit },
  costs: { name: 'Costs', about: 'What each one costs to fly for a year.', sort: (a, b) => b.cost - a.cost },
  wear: { name: 'Wear', about: 'The most worn first. Past the mark, metal is about to crack.', sort: (a, b) => crackFirst(b.p) - crackFirst(a.p) },
};
let by = 'route';

// Planes at the same place stay together, in the order of the airline screen, with the ones on the ground last
function byRoute(books, lines) {
  const made = (b) => (b.r ? lines.find((t) => t.r === b.r).profit : -Infinity);
  return books.sort((a, b) => made(b) - made(a) || where(a).localeCompare(where(b)) || a.p.mk - b.p.mk || a.p.id - b.p.id);
}

// `cost` is one kind of running cost (an id from sim.RUNNING), when you want to know which planes it comes from.
// `at` is how far down to start, when you come back from a plane.
export function showFleet({ cost, at = 0 } = {}) {
  const game = app.game,
    lines = sim.forecast(game),
    books = sim.planeBooks(game, lines),
    kind = sim.RUNNING.find((k) => k.id === cost);
  if (kind) books.sort((a, b) => b[cost] - a[cost]);
  else if (LINE_UP[by].sort) books.sort(LINE_UP[by].sort);
  else byRoute(books, lines);
  const row = (b) => {
    const away = b.p.out && `<span class="bad">In the hangar, ${months(b.p.out)}</span>`,
      about = { name: `${sim.planeName(b.p)}, ${where(b)}`, words: away || `${b.p.d.seats} seats, ${lower(wearWords([b.p]))}` };
    if (kind) Object.assign(about, { big: -b[cost], small: `of ${money(b.cost)}` });
    else if (by === 'costs') Object.assign(about, { big: -b.cost, small: b.income ? `earns ${money(b.profit)}` : '' });
    return planeRow(b, about);
  };
  show(
    'fleet',
    `<h1>${kind ? `${kind.name}, plane by plane` : plural(books.length, 'plane')}${kind ? '' : `<small>room for ${sim.fleetRoom(game)}</small>`}</h1>
    <div class="tabs four">${Object.entries(LINE_UP).map(([id, l]) => `<button data-by="${id}" class="${!kind && id === by ? 'on' : ''}" aria-pressed="${!kind && id === by}">${l.name}</button>`).join('')}</div>
    <p class="aside">${kind ? 'A year of it, and what each one costs in all.' : LINE_UP[by].about}</p>
    ${books.map(row).join('')}
    ${kind ? '' : `<h2 class="sub">In the shop, if you like</h2>${hangarForSale(game)}`}
    <div class="row"><button id="back">${kind ? 'Money' : 'Airline'}</button>${kind ? '' : '<button id="des">Factory</button>'}</div>`,
  );
  sheet.scrollTop = at;
  onTap('[data-by]', (b) => {
    by = b.dataset.by;
    showFleet();
  });
  onTap('[data-plane]', (b) => {
    const at = sheet.scrollTop;
    showPlane(+b.dataset.plane, () => showFleet({ cost, at }));
  });
  onTap('#hangar', () =>
    payFor(
      sim.buyHangar,
      () => {
        sound.good();
        showFleet();
      },
      showFleet,
    ),
  );
  onTap('#back', kind ? () => showBank() : showAirline);
  onTap('#des', showFactory);
}
const lower = (s) => (s[0] === '<' ? s.replace('>C', '>c') : s[0].toLowerCase() + s.slice(1));
