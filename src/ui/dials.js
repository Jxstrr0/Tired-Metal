// Round dials, like the ones in a cockpit. The scale starts at the lower left and runs clockwise to the lower right.
// Everything on a dial is given from 0 (the start of the scale) to 1 (the end). The colours are in css/style.css.
import * as sim from '../sim/index.js';
import { clamp } from '../util.js';
import { PATHS } from './icons.js';

const degrees = (v) => -135 + 270 * clamp(v, 0, 1);

// One dial `size` px across. `parts` are drawn between the face and the hub, by the small functions below.
const face = (size, ...parts) => {
  const c = size / 2;
  return `<svg class="dl" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="rim" cx="${c}" cy="${c}" r="${c}"/><circle class="face" cx="${c}" cy="${c}" r="${c - 2}"/>${parts.join('')}</svg>`;
};

// The point `r` px from the middle, toward `v` on the scale
function point(size, r, v) {
  const a = (degrees(v) * Math.PI) / 180;
  return `${(size / 2 + r * Math.sin(a)).toFixed(1)} ${(size / 2 - r * Math.cos(a)).toFixed(1)}`;
}
// A short line across the scale at v, from r1 to r2 px out
const line = (size, v, r1, r2, wide, look = '') =>
  `<path class="${look}" stroke-width="${wide}" d="M${point(size, r1, v)}L${point(size, r2, v)}"/>`;
// A band along the scale
const band = (size, r, from, to, wide, look) =>
  `<path class="${look}" stroke-width="${wide}" d="M${point(size, r, from)}A${r} ${r} 0 ${(to - from) * 270 > 180 ? 1 : 0} 1 ${point(size, r, to)}"/>`;
const ticks = (size, n, r1, r2, wide) => Array.from({ length: n + 1 }, (_, i) => line(size, i / n, r1, r2, wide)).join('');
const needle = (size, v, long, wide) =>
  `<g class="hand" transform="rotate(${degrees(v).toFixed(1)} ${size / 2} ${size / 2})"><path class="needle" stroke-width="${wide}" d="M${size / 2} ${size / 2 + size * 0.07}V${size / 2 - long}"/></g><circle class="hub" cx="${size / 2}" cy="${size / 2}" r="${size * 0.055}"/>`;

// A check on the design screen. Green is where the place wants the plane and red is where it turns it away, so the line
// between them is the limit. `less` is true when the plane has to stay under it. The pale wedge is everything the plane
// might turn out to do, the needle is the middle of that, and the grey mark is your last version.
export const checkDial = ({ from, to, limit, less, was }) =>
  face(
    66,
    band(66, 26, 0, limit, 5, less ? 'good' : 'red'),
    band(66, 26, limit, 1, 5, less ? 'red' : 'good'),
    ticks(66, 9, 19, 22, 1.2),
    to - from > 0.01 ? `<path class="might" d="M33 33L${point(66, 22, from)}A22 22 0 ${(to - from) * 270 > 180 ? 1 : 0} 1 ${point(66, 22, to)}Z"/>` : '',
    was == null ? '' : line(66, was, 16, 29, 2.4, 'was'),
    line(66, limit, 21, 30, 2.4),
    needle(66, (from + to) / 2, 24, 2.6),
  );

// The same round face with a picture on it, for a check with nothing to measure
export const pictureDial = (name) =>
  face(66, `<path class="red" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(15 15) scale(1.5)" d="${PATHS[name]}"/>`);

// How worn the most tired of these planes is, with the red where it's about to crack. A crack itself is only told in
// words, and only once somebody has found it.
export const wearDial = (planes) =>
  face(44, ticks(44, 5, 15, 18, 1.3), band(44, 14, 0.75, 1, 3.4, 'red'), needle(44, worst(planes), 14, 2.4));

const worst = (planes) => Math.max(...planes.map((p) => p.tired || 0));

// The same in words
export function wearWords(planes) {
  const w = worst(planes);
  if (planes.some(sim.hasKnownCrack)) return '<span class="bad">Cracked, still flying</span>';
  return w < 0.05 ? 'Fresh metal' : `${Math.round(Math.min(1, w) * 100)}% worn`;
}

// The big g-meter, from 0 to `top` g. `red` is [low, high]: where the wings might let go. `storm` is how hard the
// weather hits. Turn its needle with readMeter().
export const gMeter = ({ top, red, storm }) =>
  face(
    152,
    ticks(152, Math.round(top * 2), 63, 70, 1.4),
    red ? band(152, 57, red[0] / top, Math.max(red[1] / top, red[0] / top + 0.02), 9, 'red') : '',
    storm ? line(152, storm / top, 48, 73, 4, 'mark') : '',
    needle(152, 1 / top, 58, 4),
    '<rect x="46" y="100" width="60" height="26" rx="3"/><text x="76" y="119.5">1.0 g</text>',
  );

export function readMeter(box, g, top) {
  box?.querySelector('.hand')?.setAttribute('transform', `rotate(${degrees(g / top).toFixed(1)} 76 76)`);
  const words = box?.querySelector('text');
  if (words) words.textContent = `${g.toFixed(1)} g`;
}
