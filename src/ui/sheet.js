// The page around the 3D view: the sheet at the bottom, the big words on top, the pills and the map tags.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { app } from '../state.js';
import { calm, money } from '../util.js';
import { icon } from './icons.js';

export const $ = (s) => document.querySelector(s);

export const sheet = $('#sheet');

export const big = $('#big');

export const hud = $('#hud');

export const tags = $('#tags');

// Big words over the 3D view.
export const say = (b, s = '') => {
  big.innerHTML = b || s ? `<b>${b}</b><span>${s}</span>` : '';
};

// Put a screen on the sheet. `v` is its name; `m` changes what the 3D view does.
export function show(v, html, m) {
  const moved = v !== app.view,
    was = sheet.offsetHeight;
  app.view = v;
  if (m) app.mode = m;
  sheet.innerHTML = html;
  sheet.scrollTop = 0;
  if (moved && !calm) arrive(was);
  paintHud();
}

// A new screen: a taller panel slides up from where the last one ended, and what's on it fades in. It's quick, and
// buttons work from the start.
function arrive(was) {
  const up = innerWidth < 900 ? Math.max(0, sheet.offsetHeight - was) : 0,
    timing = { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
  if (up) sheet.animate({ transform: [`translateY(${up}px)`, 'none'] }, timing);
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

// The 'Airline' button at the top. main.js fills this in, so this file doesn't need to know the screens.
export const home = { show() {} };

// The same for 'Menu', which is there on the airline's own screen.
export const menu = { show() {} };

const isBusy = () =>
  ['roll', 'climb', 'pull', 'fall', 'slide', 'storm', 'out', 'sink', 'ridge', 'overrun', 'splash'].includes(app.mode);

// The panels get grubbier and the paint chips as the airline gets older. css/style.css has the three stages.
const AGES = [1988, 1998, 2010];

export function paintHud() {
  document.documentElement.dataset.age = AGES.filter((y) => app.game.year >= y).length;
  const air = app.view !== 'intro' && !isBusy();
  hud.innerHTML =
    (app.view === 'intro'
      ? '<div class="plate"><span class="pill">Tired Metal</span></div>'
      : `<div class="plate"><span class="pill">${Math.min(app.game.year, sim.END_YEAR)}</span><span class="pill" id="cash">${money(app.game.cash)}</span></div>`) +
    `<button id="mute" aria-label="Sound" aria-pressed="${sound.on}">${icon(sound.on ? 'sound' : 'quiet')}</button>` +
    (air && app.game.planes.length && app.view === 'bench' ? '<button id="back">Airline</button>' : '') +
    (app.view === 'air' ? `<button id="menu" aria-label="Menu">${icon('menu')}</button>` : '');
  $('#mute').onclick = () => {
    sound.wake();
    sound.setOn(!sound.on);
    paintHud();
  };
  if ($('#back')) $('#back').onclick = home.show;
  if ($('#menu')) $('#menu').onclick = () => menu.show('air');
}
