// The test plane comes home: over the end of the strip, wheels down, a squeal of tires, and the brakes.
// What happens if it can't stop is in endings.js.
import * as sound from '../sound.js';
import { cut } from './cut.js';
import { puff } from './effects.js';
import { airborne, bendWings, fly, hold, pose } from './physics/air.js';
import { Legs } from './physics/legs.js';
import { showTestResult } from '../screens/test-flight.js';
import { app, lens } from '../state.js';
import { say, sheet } from '../ui/sheet.js';
import { calm, clamp, lerp } from '../util.js';

const TOUCH = 95, // metres down the strip, about where the wheels meet it
  OUT = 1.7, // seconds before that when we cut to it
  SPEEDY = 1.25; // it covers ground a bit faster than life

export function comeIn(f) {
  cut();
  airborne(f, { v: f.h.vl * 1.08 });
  Object.assign(f, { head: 0, bank: -0.05, path: -0.075, rolled: 0, touch: null, result: null });
  f.pos.set(TOUCH - f.vfly * SPEEDY * OUT, 0.55 + f.vfly * 0.05 * OUT, 0.4);
  app.plane.gearUp(1);
  app.plane.stress(0);
  f.legs = new Legs(app.plane, f.d, f.h.big);
  f.legs.y = 1;
  sheet.innerHTML = '';
  say('');
  app.mode = app.view = 'land';
  app.clock = 0;
  lens.snap = true;
}

export function coming(dt, f) {
  if (f.touch) {
    rollOut(dt, f);
    if (app.clock > f.touch + 1.5) {
      sound.good();
      app.mode = 'over';
      f.result = 'landed';
      showTestResult();
    }
    return;
  }
  // the pilot raises the nose just above the strip, and it sinks onto it
  const high = f.pos.y,
    path = high > 5 ? -0.06 : lerp(-0.026, -0.05, clamp((high - 0.4) / 4.6, 0, 1));
  fly(f, dt, { g: 1 + clamp((path - f.path) * 9, -0.25, 0.5), power: 0.3, rush: SPEEDY, bank: 0.03 * Math.sin(app.clock * 3) });
  f.legs.move(dt, { lift: 1.6 });
  app.plane.spin(f.cut ? 12 : 14, dt, f.cut ? [0] : []);
  bendWings(app.plane, f, dt, f.g);
  pose(app.plane, f);
  sound.engine(0.3, 0.4);
  if (f.pos.y > 0 && app.clock < 4) return;
  // down: from here the legs carry it
  const down = clamp(-f.vel.y / SPEEDY, 0.7, 3.2);
  Object.assign(f.legs, { y: f.legs.sag * 0.98, vy: -down, pitch: f.pitch, vp: 0, bank: f.bank, vb: 0 });
  f.v = f.vfly * SPEEDY;
  f.v0 = f.v;
  f.x = f.pos.x;
  f.touch = app.clock;
  f.touchAt = f.pos.clone();
  lens.shake = 0.25 + down * 0.12;
  sound.touchdown(clamp(down / 3, 0.3, 1));
  const [a, b] = f.legs.wheels;
  if (!calm) for (const w of [a, b]) puff(f.x + w.x, 0.3, w.z, 0.9, f.r.soft ? '#d3bd99' : '#dcdcd8', 5);
}

// On the wheels, slowing down. It goes on behind the screen that says how the flight went.
export function rollOut(dt, f) {
  if (f.parked || !f.legs || f.touch == null) return;
  const since = app.mode === 'land' ? app.clock - f.touch : app.clock + 1.5,
    fast = f.v / f.v0,
    lift = fast ** 2 * clamp(1 - since * 0.9, 0, 1), // the nose comes down, and the wings let go
    brake = clamp((since - 0.5) / 0.7, 0, 1) * (f.v0 / 4.2);
  f.v = Math.max(0, f.v - (brake + 1.5) * dt);
  f.x += f.v * dt;
  f.rolled = 1 - fast;
  f.legs.move(dt, {
    lift,
    nose: 0.05,
    hold: clamp(0.8 - since, 0, 0.8),
    ahead: f.v > 0.2 ? -brake * 0.55 : 0,
    rough: (f.r.soft ? 0.05 : 0.01) * Math.min(1, f.v / 9),
  });
  f.bank = f.legs.bank;
  f.pitch = f.legs.pitch;
  f.pos.set(f.x, 0, lerp(f.pos.z, 0, dt));
  f.vel.set(f.v, 0, 0);
  const { root } = app.plane;
  root.position.copy(f.pos);
  root.quaternion.identity();
  app.plane.spin(lerp(6, 14, fast), dt, f.cut ? [0] : []);
  app.plane.roll(f.v, dt);
  hold(f, dt, { pitch: 0.5 * fast, roll: -f.legs.bank * 12, yaw: Math.sin(f.x * 0.05) * 0.25 * fast });
  app.plane.steer(f.stick);
  bendWings(app.plane, f, dt, lift);
  sound.engine(0.2 + 0.35 * clamp(brake / 12, 0, 1) * fast, fast * 0.4);
  if (f.r.soft && f.v > 8 && !calm && Math.random() < dt * 30) puff(f.x - app.plane.L * 0.2, 0.3, (Math.random() < 0.5 ? 1 : -1) * 2, 1, '#d3bd99');
  if (f.v > 0 || Math.abs(f.legs.vp) + Math.abs(f.legs.vy) > 0.01) return;
  f.parked = true;
}
