// What the player picked in Settings, kept in this browser. Each choice is handed to the part of the game it changes.
// Sound off has its own key (audio.js), and so do play counts (site/analytics.js).
import { setVolume } from './audio.js';
import { setMusic } from './music.js';
import { setQuality } from './play/pace.js';
import { setCalm } from './util.js';

const KEY = 'tired-metal-prefs';
const APPLY = {
  volume: (v) => setVolume(v === 'low' ? 0.4 : 1), // 'low' or 'full'
  music: (v) => setMusic(v === 'on'), // 'on' or 'off'
  graphics: setQuality, // 'auto', 'sharp' or 'saver'
  text: (v) => document.documentElement.classList.toggle('large', v === 'large'), // 'normal' or 'large': --big in css/style.css
  motion: (v) => setCalm(v === 'phone' ? null : v === 'less'), // 'phone' does what the phone's Reduce Motion says
};

export const prefs = { volume: 'full', music: 'on', graphics: 'auto', text: 'normal', motion: 'phone' };
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem(KEY)));
} catch {}
for (const name in APPLY) APPLY[name](prefs[name]);

export function setPref(name, value) {
  prefs[name] = value;
  APPLY[name](value);
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {}
}
