// The page around the 3D view: the sheet at the bottom, the big words on top, the pills and the map tags.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { app } from '../state.js';
import { beside, calm, money } from '../util.js';
import { icon } from './icons.js';

export const $ = (s) => document.querySelector(s);

export const panel = $('#panel');

export const sheet = $('#sheet'); // the part of the panel that scrolls. The stripes along the top aren't in it

export const big = $('#big');

export const hud = $('#hud');

export const tags = $('#tags');

// Big words over the 3D view.
export const say = (b, s = '') => {
  big.innerHTML = (b && `<b>${b}</b>`) + (s && `<span>${s}</span>`);
};

// Put a screen on the sheet. `v` is its name; `m` changes what the 3D view does.
export function show(v, html, m) {
  const moved = v !== app.view,
    was = panel.offsetHeight;
  app.view = v;
  if (m) app.mode = m;
  panel.dataset.view = sheet.dataset.view = v;
  panel.dataset.edge = PAGES.includes(v) ? 'none' : app.mode === 'map' ? 'left' : 'right';
  sheet.innerHTML = html;
  sheet.scrollTop = 0;
  if (moved && !calm) arrive(was);
  paintHud();
  const notice = $('#notice[data-calm]');
  if (notice) notice.hidden = !notice.dataset.calm.split(' ').includes(v); // never over a flight or a report
}
const PAGES = ['start', 'report']; // these fill the screen, so there's no edge for the stripes to run along

// How much of the bottom of the 3D view the panel and its stripes cover
const STRIPES = 28;
export const covers = () => (sheet.offsetHeight ? sheet.offsetHeight + (panel.dataset.edge === 'none' ? 0 : STRIPES) : 0);

// How much of its left side, when the panel stands beside it. The 27 is the stripes, which css/style.css draws.
export const coversSide = () => (beside() && covers() ? panel.offsetWidth + 27 : 0);

// How high up the screen they come at `x`, where they climb to the left over the map
export const climbs = (x) => (panel.dataset.edge === 'left' ? $('#swoop').clientHeight * Math.max(0, 1 - x / (innerWidth * 0.6)) ** 1.4 : 0);

// A new screen: a taller panel slides up from where the last one ended, and what's on it fades in. It's quick, and
// buttons work from the start.
function arrive(was) {
  const up = beside() ? 0 : Math.max(0, panel.offsetHeight - was),
    timing = { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
  if (up) panel.animate({ transform: [`translateY(${up}px)`, 'none'] }, timing);
  for (const part of sheet.children) part.animate({ opacity: [0.2, 1] }, timing);
}

// What happens when something on the sheet is tapped.
export const onTap = (sel, fn) =>
  sheet.querySelectorAll(sel).forEach(
    (b) =>
      (b.onclick = (e) => {
        sound.wake();
        sound.tick();
        fn(b, e);
      }),
  );

// Which side of the business each screen is on. These are the ones you can stop at, so they get the switch at the top. A flight,
// a report or a card that wants an answer isn't here: those have one way on.
const AIR = ['air', 'map', 'place', 'plane', 'fleet', 'bank', 'upkeep', 'rival', 'deal', 'goals', 'ranks', 'haul', 'crack', 'versions', 'mended'],
  FACTORY = ['factory', 'model', 'bench', 'pick', 'build', 'trade', 'tech', 'item', 'bought', 'refits', 'order', 'promise', 'sold'];
export const SIDE = Object.fromEntries([...AIR.map((v) => [v, 'air']), ...FACTORY.map((v) => [v, 'factory'])]);

// Where the switch goes: the main screen of each side. main.js fills this in, so this file doesn't need to know the screens.
export const home = { air() {}, factory() {} };

// The switch between the two sides. It's in the same place on every screen, so home is always one tap away. The side you're on
// is lit, and tapping it goes to that side's main screen. A small tag says when something is waiting in the factory.
function sides() {
  const on = SIDE[app.view],
    { game } = app;
  if (!on || app.asking || isBusy() || !(game.mk || game.planes.length)) return ''; // before the first plane there's only one place to be
  const news = game.orders.length ? 'Order' : sim.newInShop(game).length ? 'New' : '';
  const tab = (id, name, tag = '') => `<button data-side="${id}" ${id === on ? 'aria-current="true"' : ''}>${name}${tag && `<i>${tag}</i>`}</button>`;
  return `<nav class="sides">${tab('air', 'Airline')}${tab('factory', 'Factory', news)}</nav>`;
}

// The same for the Map button, which also gets the name of the screen to come back to.
export const map = { show() {} };

// The same for the menu, which gets the name of the screen to come back to.
export const menu = { show() {} };

const isBusy = () =>
  ['roll', 'climb', 'pull', 'fall', 'slide', 'storm', 'out', 'sink', 'ridge', 'overrun', 'splash'].includes(app.mode);

// A number that rolls. digits() makes it, and turnTo() rolls only the digits that changed.
const kind = (c) => (c >= '0' && c <= '9' ? 'n' : '');
const digits = (id, words) =>
  `<span class="digits" id="${id}" role="img" aria-label="${words}">${[...words].map((c) => `<i class="${kind(c)}"><span>${c}</span></i>`).join('')}</span>`;

export function turnTo(id, words) {
  const box = $('#' + id);
  if (!box || box.ariaLabel === words) return;
  if (box.children.length !== words.length) return (box.outerHTML = digits(id, words));
  box.ariaLabel = words;
  [...words].forEach((c, i) => {
    const digit = box.children[i].firstChild;
    if (digit.textContent === c) return;
    digit.textContent = c;
    box.children[i].className = kind(c);
    if (!calm) digit.animate({ transform: ['translateY(70%)', 'none'] }, 110);
  });
}

// Make the years go by faster, or not
export function hurry(on) {
  app.fast = on;
  $('#hurry')?.setAttribute('aria-pressed', on);
}

export function paintHud() {
  if (app.mode === 'start') return (hud.innerHTML = ''); // the start page has its own title, and sound is in Settings
  const still = ['air', 'factory', 'bench'].includes(app.view), // where you can stop and open the menu
    when = `${Math.min(app.game.year, sim.lastYear(app.game))}`;
  hud.innerHTML =
    `<div class="plate">${app.view === 'intro' ? 'Tired Metal' : digits('when', when) + digits('cash', money(app.game.cash))}${app.view === 'year' ? `<span id="season">${app.flight.seasons?.[0] ?? ''}</span>` : ''}</div>` +
    sides() +
    (['air', 'bench'].includes(app.view) && !isBusy() ? `<button id="map" aria-label="Map">${icon('place', 19)}<span>Map</span></button>` : '') +
    (app.view === 'year' ? `<button id="hurry" aria-label="Faster" aria-pressed="${app.fast}">${icon('fast')}</button>` : '') +
    (still
      ? `<button id="menu" aria-label="Menu">${icon('menu')}</button>`
      : `<button id="mute" aria-label="Sound" aria-pressed="${sound.on}">${icon(sound.on ? 'sound' : 'quiet')}</button>`);
  const press = (id, fn) => $(id) && ($(id).onclick = fn);
  press('#mute', () => {
    sound.wake();
    sound.setOn(!sound.on);
    paintHud();
  });
  press('#hurry', () => hurry(!app.fast));
  for (const b of hud.querySelectorAll('[data-side]'))
    b.onclick = () => {
      sound.wake();
      sound.tick();
      home[b.dataset.side]();
    };
  press('#map', () => map.show(app.view));
  press('#menu', () => menu.show(app.view));
}
