// Playing offline, and "New version ready".
//
// sw.js keeps a copy of every file for when there's no signal. With a signal the page always gets the newest files, so a
// first visit never sees this bar. A copy left open for days does: when you come back to it, it checks version.js.
import { save } from '../save.js';
import { app } from '../state.js';
import { offer } from '../ui/notice.js';
import { VERSION } from '../version.js';

const EVERY = 4 * 3600 * 1000;
const CALM = ['start', 'intro', 'air', 'factory', 'bench', 'fleet', 'bank', 'tech', 'settings', 'help'];
let told = false;

async function check() {
  if (told || document.hidden) return;
  try {
    const text = await (await fetch('src/version.js', { cache: 'no-store' })).text(),
      newest = text.match(/VERSION = '([\d.]+)'/)?.[1];
    if (!newest || newest === VERSION || told || !CALM.includes(app.view)) return;
    told = true;
    const notice = offer('A new version is ready.', 'Get it', () => {
      save();
      location.reload();
    });
    notice.dataset.calm = CALM.join(' '); // and it hides on every other screen (ui/sheet.js)
  } catch {} // no signal
}

export function keepFresh() {
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  navigator.serviceWorker?.ready.then((sw) => {
    // the files this visit loaded before the worker was running
    const files = performance.getEntriesByType('resource').map((r) => r.name);
    sw.active?.postMessage({ keep: [location.href.split(/[?#]/)[0], ...files] });
  });
  document.addEventListener('visibilitychange', check);
  setInterval(check, EVERY);
}
