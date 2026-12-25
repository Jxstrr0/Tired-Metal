// Whether the 3D view needs drawing. When nothing moves it sleeps, which keeps the phone cool.
import { app } from '../state.js';
import { bits, chutes } from './effects.js';

let awakeUntil = 0;

// Draw for a few more seconds. Any touch does this already. Call it if the view changes by itself,
// such as a picture that finishes loading.
export function wakeView(seconds = 3) {
  awakeUntil = Math.max(awakeUntil, performance.now() + seconds * 1000);
}

for (const touch of ['pointerdown', 'pointermove', 'pointerup', 'click', 'input', 'keydown', 'wheel'])
  addEventListener(touch, () => wakeView(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => wakeView());

// The design screen, the map and the hangar stand still. So does a crash, once the pieces and the pilots are down.
function standingStill() {
  if (['bench', 'map', 'hangar'].includes(app.mode)) return true;
  const crashed = app.mode === 'over' && app.view === 'result' && app.flight.result !== 'landed';
  return crashed && bits.every((b) => b.still) && chutes.every((c) => c.o.position.y <= 1);
}

// How often to draw: 60 times a second in the air, 30 when only the scenery drifts, 0 to sleep.
export function drawRate(now = performance.now()) {
  const touched = now < awakeUntil;
  if (standingStill()) return touched ? 60 : 0;
  return app.mode === 'over' && !touched ? 30 : 60;
}
