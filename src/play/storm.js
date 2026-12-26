// Thrown about by a storm. The rules say how hard the worst gust hits (f.peak). This makes the ride around it.
import * as sound from '../sound.js';
import { endFlight, slowly, strain } from './flight.js';
import { bendWings, fly, pose } from './physics/air.js';
import { camera, strip } from './stage.js';
import { tearTip } from './wreck.js';
import { app } from '../state.js';
import { readPull } from '../ui/stripes.js';
import { $ } from '../ui/sheet.js';
import { calm, clamp } from '../util.js';

const LONG = 5.2, // seconds
  WORST = [2.05, 3.15]; // when the big one comes and goes

// Rough air is many small waves at once, and none of them line up. About -1 to 1.
const wave = (t, a) => 0.5 * Math.sin(t * 5.1 + a) + 0.3 * Math.sin(t * 8.7 + a * 2.3) + 0.2 * Math.sin(t * 13.9 + a * 4.1);

export function storm(dt, f) {
  const t = app.clock,
    env = Math.sin(clamp(t / LONG, 0, 1) * Math.PI) ** 0.6,
    big = clamp((t - WORST[0]) / (WORST[1] - WORST[0]), 0, 1),
    bump = (1 - Math.cos(big * 2 * Math.PI)) / 2, // how a real gust builds and lets go
    hard = f.peak - 1;
  // the gust meets the plane from below, and one wing meets it first
  const chop = env * hard * 0.34 * wave(t, 1) * (1 - bump),
    before = env * -0.3 * Math.min(1, hard) * Math.max(0, Math.sin(clamp((t - WORST[0] + 0.7) / 0.7, 0, 1) * Math.PI)), // the drop just before
    gust = chop + before + hard * bump,
    tilt = env * wave(t * 0.8, 4);
  const home = (f.home ??= f.pos.y);
  fly(f, dt, {
    g: 1 + clamp((home - f.pos.y) * 0.012 - f.path * 2.2, -0.3, 0.3) * (1 - bump),
    gust,
    bank: tilt * 0.22,
    shove: tilt * 2.4 * f.h.roll,
    yaw: env * wave(t * 0.7, 2.5) * 0.07,
  });
  f.vfly = Math.max(f.vfly, f.h.speed * 0.8);
  f.g = Math.min(f.g, f.peak); // the rules say how hard it hits, and never more
  const one = env * wave(t * 1.3, 7) * 0.3 * hard;
  const stress = bendWings(app.plane, f, dt, f.g, [one, -one]);
  pose(app.plane, f);
  strain(dt, f, Math.max(0, stress));
  if (Math.random() < dt * 0.7) {
    sound.thunder();
    if (!calm) strip.strike(camera);
  }
  readPull($('#gauge'), Math.max(1, f.g), f.top);
  if (f.fail && (f.g >= Math.min(f.limit, f.peak * 0.97) || big > 0.5)) {
    f.fail = false;
    f.torn = true;
    slowly(0.35, 0.5);
    tearTip(f);
    f.roll += 0.9; // that side stops lifting, so it drops until the pilots catch it
    f.swing.v += 0.5;
  }
  if (t > LONG + 0.2) endFlight('storm');
}
