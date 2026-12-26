// Dragging and pinching the 3D view. A flick keeps gliding for a moment, and a pinch brings the plane closer.
import { app, lens, stage } from '../state.js';
import { $ } from '../ui/sheet.js';
import { calm, clamp } from '../util.js';
import { dragHangar } from './hangar.js';
import { wakeView } from './wake.js';

export const CLOSEST = 0.55,
  FARTHEST = 1.5;
const thumbs = new Map(); // each finger that's down: where it is now
let tapped = null, // where the first one came down, until it's too far away or a second one joins
  gap = 0, // between two fingers, last time we looked
  speed = [0, 0], // pixels a second
  movedAt = 0,
  gliding = false;

// Turn the view by this many pixels of thumb.
function look(dx, dy) {
  if (app.mode === 'map') stage.map.drag(dx, dy, innerHeight);
  lens.to = null;
  lens.orbit += dx * 0.009;
  lens.tilt = clamp(lens.tilt + dy * 0.005, 0.04, 1.2);
}

const apart = () => {
  const [a, b] = [...thumbs.values()];
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
};

// `tap(x, y)` is called for a tap that wasn't a drag.
export function watchThumbs(tap) {
  $('#c').addEventListener('pointerdown', (e) => {
    if (thumbs.size === 2) return;
    thumbs.set(e.pointerId, [e.clientX, e.clientY]);
    lens.spinIdle = 0;
    gliding = false;
    speed = [0, 0];
    movedAt = performance.now();
    tapped = thumbs.size === 1 ? [e.clientX, e.clientY] : null;
    if (thumbs.size === 2) gap = apart();
  });
  addEventListener('pointermove', (e) => {
    const was = thumbs.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was[0],
      dy = e.clientY - was[1];
    thumbs.set(e.pointerId, [e.clientX, e.clientY]);
    if (thumbs.size === 2) return pinch();
    if (app.mode === 'hangar') return dragHangar(e.clientX, e.clientY, dx, dy);
    look(dx, dy);
    const now = performance.now(),
      dt = Math.max(1, now - movedAt) / 1000;
    movedAt = now;
    speed = [lately(speed[0], dx / dt, dt), lately(speed[1], dy / dt, dt)];
  });
  const lift = (e) => {
    if (!thumbs.delete(e.pointerId)) return;
    if (tapped && e.type === 'pointerup' && Math.hypot(e.clientX - tapped[0], e.clientY - tapped[1]) < 10) tap(...tapped);
    else gliding = !thumbs.size && tapped && !calm && performance.now() - movedAt < 60;
    tapped = null;
  };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
}
// A running average over about 50 ms, so one jumpy reading doesn't fling the view.
const lately = (old, now, dt) => old + (now - old) * (1 - Math.exp(-dt * 20));

function pinch() {
  const now = apart();
  if (app.mode === 'bench' && now > 20) (lens.to = null), (lens.zoom = clamp((lens.zoom * gap) / now, CLOSEST, FARTHEST));
  gap = now;
}

export function glide(dt) {
  if (!gliding) return;
  if (app.mode === 'hangar' || Math.hypot(...speed) < 12) return (gliding = false);
  look(speed[0] * dt, speed[1] * dt);
  speed = speed.map((v) => v * Math.exp(-dt * 4.5));
  wakeView(1);
}
