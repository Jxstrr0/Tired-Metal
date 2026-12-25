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
  big.innerHTML = (b && `<b>${b}</b>`) + (s && `<span>${s}</span>`);
};

// Put a screen on the sheet. `v` is its name; `m` changes what the 3D view does.
export function show(v, html, m) {
  const moved = v !== app.view,
    was = sheet.offsetHeight;
  app.view = sheet.dataset.view = v;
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

// The paint wears off the panels as the airline gets older. css/style.css has the three stages.
const AGES = [1988, 1998, 2010];

// A number on drums. drums() makes them, and turnTo() rolls only the ones that changed.
const drums = (id, words) =>
  `<span class="drums" id="${id}" role="img" aria-label="${words}">${[...words].map((c) => `<i class="${c === '.' ? 'dot' : ''}"><span>${c}</span></i>`).join('')}</span>`;

export function turnTo(id, words) {
  const box = $('#' + id);
  if (!box || box.ariaLabel === words) return;
  if (box.children.length !== words.length) return (box.outerHTML = drums(id, words));
  box.ariaLabel = words;
  [...words].forEach((c, i) => {
    const drum = box.children[i].firstChild;
    if (drum.textContent === c) return;
    drum.textContent = c;
    box.children[i].className = c === '.' ? 'dot' : '';
    if (!calm) drum.animate({ transform: ['translateY(70%)', 'none'] }, 110);
  });
}

export function paintHud() {
  document.documentElement.dataset.age = AGES.filter((y) => app.game.year >= y).length;
  if (app.mode === 'start') return (hud.innerHTML = ''); // the start page has its own title, and sound is in Settings
  const air = app.view !== 'intro' && !isBusy();
  hud.innerHTML =
    (app.view === 'intro'
      ? '<div class="plate">Tired Metal</div>'
      : `<div class="plate">${drums('when', `${Math.min(app.game.year, sim.END_YEAR)}`)}${drums('cash', money(app.game.cash))}</div>`) +
    (app.view === 'year' ? '<div class="plate" id="season">Winter</div>' : '') +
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
