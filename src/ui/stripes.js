// The bars and stripes that show how much, how far and how tired. The colours and shapes are in css/style.css.
// Everything on a bar is given from 0 (its start) to 1 (its end).
import * as sim from '../sim/index.js';
import { pictureOf } from '../play/portrait.js';
import { liveryOf } from '../view/plane.js';
import { clamp, money } from '../util.js';
import { icon } from './icons.js';

const pc = (v) => (clamp(v, 0, 1) * 100).toFixed(1) + '%';
const mark = (at, look = 'limit') => `<i class="${look}" style="--l:${pc(at)}"></i>`;

// A check on the design screen. The solid part is the least the plane might do and the pale part the most. The dark mark is
// the limit, and the white one is your last version.
export const checkBar = ({ from, to, limit, was }) =>
  `<span class="gauge" style="--v:${pc(from)};--w:${pc(to)}">${was == null ? '' : mark(was, 'was')}${mark(limit)}</span>`;

// How far along something is, on its own. The pale part is what's under way, as far as `soon`.
export const shareBar = (v, soon = v) => `<span class="gauge" style="--v:${pc(v)};--w:${pc(soon)}"></span>`;

// One of a list of bars from the edge of the screen, `v` as long as the longest, with its name and what it comes to. It's
// number `i` of `of`: the stripes' own colours run down the list, amber to maroon. Or give it a `color` of its own.
const PAINT = ['#f6a01a', '#ef7f1a', '#dd5215', '#d93a16', '#bf2f1d', '#a92629', '#8b1c31', '#6d1539'];
const pale = (hex) => parseInt(hex.slice(1, 3), 16) + 2 * parseInt(hex.slice(3, 5), 16) > 420; // too light for white words
export function stripe({ name, v, i, of, words, more = '', color }) {
  const [on, after] = v > 0.6 ? [name, ''] : ['', `<span>${name}</span>`], // a short bar has its name beside it
    paint = Math.round((i * (PAINT.length - 1)) / Math.max(PAINT.length - 1, of - 1));
  return `<u style="--v:${v.toFixed(3)};background:${color || PAINT[paint]};color:${(color ? pale(color) : paint < 2) ? 'var(--ink)' : '#fff'}">${on}</u>${after}<b>${words}</b>${more}`;
}

// The price on something you can buy but don't need. Repairs and bills never wear one
export const priceTag = (v) => `<b class="price">${money(v)}</b>`;

// ---- planes ----
// A side-on picture of a plane. It's blank until there's time to take it.
export const side = (p) => `<span class="side" ${pictureOf(p)}></span>`;

// Its own three colours, top to bottom, and how far along it is
const paint = (p, v) => {
  const [main, second, dark] = liveryOf(p.mk);
  return `--v:${v};--a:${second};--b:${main};--c:${dark}`;
};
// A plane trailing its stripes, `v` of the way along a dotted line. A known crack breaks the stripes.
export const trail = (v, planes) =>
  `<span class="trail" style="${paint(planes[0], clamp(v, 0, 1).toFixed(3))}"><i></i>${planes.some(sim.hasKnownCrack) ? icon('crack', 22) : ''}${side(planes[0])}</span>`;

const worst = (planes) => Math.max(...planes.map((p) => p.tired || 0));

// How worn the most tired of these planes is, in words
export function wearWords(planes) {
  const w = worst(planes),
    cracked = planes.filter(sim.hasKnownCrack).length;
  if (cracked) return `<span class="bad">${planes.length > 1 ? `${cracked} cracked` : 'Cracked'}, still flying</span>`;
  return w < 0.05 ? 'Fresh metal' : `${Math.round(Math.min(1, w) * 100)}% worn`;
}

// A bar for it. The mark is where metal is about to crack.
function wearGauge(planes, words = '') {
  const w = planes.some(sim.hasKnownCrack) ? 1 : worst(planes),
    look = w > 0.75 ? 'bad' : w > 0.5 ? 'maybe' : '';
  return `<span class="wear ${look}"><span class="gauge" style="--v:${pc(w)};--w:0%">${mark(0.75)}</span>${words}</span>`;
}
export const wearBar = (planes) => wearGauge(planes, `<span>${wearWords(planes)}</span>`); // with the words after it
export const wearSpot = (p) => wearGauge([p]); // on its own, under a plane's picture, where the words are beside it

// ---- the slider: the plane is the handle ----
export const slider = (id, name, [min, max, step], value, p) =>
  `<div class="trail slide" style="${paint(p, share(value, min, max))}"><i></i>${side(p)}<input type="range" id="${id}" aria-label="${name}" min="${min}" max="${max}" step="${step}" value="${value}"></div>`;
const share = (v, min, max) => (max > min ? clamp((v - min) / (max - min), 0, 1) : 0).toFixed(4);
// Move the plane to where the thumb is. Call it whenever the slider moves.
export const follow = (input) => input.parentElement.style.setProperty('--v', share(+input.value, +input.min, +input.max));

// ---- in the air ----
// How hard the wings are being pulled, from 0 to `top` g. `red` is where they might let go, and `storm` is how hard the
// weather hits. Move it with readPull().
export const pullBar = ({ top, red, storm }, under = '') =>
  `<div class="pull" id="gauge"><b>1.0 g</b><span class="gauge" style="--v:${pc(1 / top)}">${red ? `<i class="red" style="--l:${pc(red / top)}"></i>` : ''}${storm ? mark(storm / top) : ''}</span>${under}</div>`;

export function readPull(box, g, top) {
  if (!box) return;
  box.querySelector('b').textContent = `${g.toFixed(1)} g`;
  box.querySelector('.gauge').style.setProperty('--v', pc(g / top));
}
