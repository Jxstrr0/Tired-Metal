// Whether the 3D view needs drawing. When nothing moves it sleeps, which keeps the phone cool.
import { app } from '../state.js';
import { bits, chutes, scrapsRest } from './effects.js';

let awakeUntil = 0;
let touchedAt = 0;
let most = 60; // pictures a second, 30 with Battery saver on
export const setMostFrames = (n) => (most = n);

// Draw for a few more seconds. Any touch does this already. Call it if the view changes by itself,
// such as a picture that finishes loading.
export function wakeView(seconds = 3) {
  awakeUntil = Math.max(awakeUntil, performance.now() + seconds * 1000);
}

// The camera says whether it's still on its way somewhere. It says so every frame, so it holds however slow the frames are.
let onItsWay = false;
export const cameraMoves = (yes) => (onItsWay = yes);

// Milliseconds since the last touch
export const sinceTouch = () => performance.now() - touchedAt;

function touched() {
  touchedAt = performance.now();
  wakeView();
}
for (const touch of ['pointerdown', 'pointermove', 'pointerup', 'click', 'input', 'keydown', 'wheel'])
  addEventListener(touch, touched, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => wakeView());

// The design screen, the map and the hangar stand still. So does the end of a
// flight, once the plane has stopped and the pieces and the pilots are down.
function standingStill() {
  if (['bench', 'map', 'hangar'].includes(app.mode)) return true;
  const over = app.mode === 'over' && app.view === 'result' && (app.flight.result !== 'landed' || app.flight.parked);
  return over && (app.flight.body?.still ?? true) && scrapsRest() && bits.every((b) => b.still) && chutes.every((c) => c.down);
}

// How often to draw: 60 times a second in the air, 30 when only the scenery drifts, 0 to sleep.
export function drawRate(now = performance.now()) {
  const awake = now < awakeUntil;
  if (app.mode === 'start') return awake || now < touchedAt + 20000 ? 30 : 0; // the start page turns slowly for a while
  if (standingStill()) return awake || onItsWay ? most : 0;
  return app.mode === 'over' && !awake ? 30 : most;
}

// True when nothing moves and nobody has touched anything lately, so a short freeze wouldn't show.
export const isQuiet = () => !document.hidden && drawRate() === 0;
