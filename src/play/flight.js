// The flight you watch: the take-off, the climb, pulling until it breaks, and an engine that quits. The rules (sim/) decide
// how each part turns out. The physics (physics/) decides how it looks on the way there.
// Storms are in storm.js, landings in landing.js, and everything that breaks in wreck.js. Owned by the plane engineering work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { cut } from './cut.js';
import { chute, chutes, clearBits, puff, worldPos } from './effects.js';
import { ENDINGS, iceBreaks, meetsRidge, reachesTheEnd } from './endings.js';
import { coming, rollOut } from './landing.js';
import { airborne, bendWings, fly, hold, pose } from './physics/air.js';
import { Legs } from './physics/legs.js';
import { ground, setPlane, strip } from './stage.js';
import { storm } from './storm.js';
import { bellyDown, shatter, skid, startFall, tumble } from './wreck.js';
import { gauge, showPull } from '../screens/test-flight.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { paintHud, say, sheet } from '../ui/sheet.js';
import { calm, clamp, lerp, whole } from '../util.js';

// Fly design `d` off the runway at `r`.
export function takeoff(d, r) {
  sound.wake();
  clearBits();
  setPlane(d);
  strip.weather(false);
  const s = sim.stats(d);
  const f = (app.flight = airborne({ d, r, s, need: s.need(r), fit: sim.fit(d, r, s), x: 0, v: 0, y: 0, max: 1, far: 0, head: 0, bank: 0, pitch: 0, pos: new THREE.Vector3() }));
  f.legs = new Legs(app.plane, d, f.h.big);
  app.mode = 'roll';
  app.clock = 0;
  lens.snap = true;
  cut();
  sheet.innerHTML = '';
  say(`${whole(r.strip)} m`, 'of runway left');
  paintHud();
}

export function endFlight(result) {
  app.mode = 'over';
  app.flight.result = result;
  app.clock = 0;
}

// One step for each thing a flight can be doing. To add one, write a function and give it a mode here, and give the camera a
// place to stand in SHOTS (chase.js).
const STEPS = { roll, climb, pull, storm, out: oneOut, fall, slide, land: coming };
const stepFor = (mode) => STEPS[mode] || ENDINGS[mode];
export const isFlying = (mode) => !!stepFor(mode);

export function flightTick(dt) {
  app.clock += dt;
  stepFor(app.mode)(dt, app.flight);
}

// Slow motion, for the moment something breaks. slowly(0.25, 0.8): a quarter of the speed for 0.8 seconds, then back to normal.
let slow = { k: 1, left: 0 };
export function slowly(k, seconds) {
  slow = { k, left: seconds };
}
// How much time passes in the flight while dt seconds pass for you
export function inFlight(dt) {
  if (slow.left > 0) slow.left -= dt;
  else slow.k = Math.min(app.mode === 'fall' ? 1.45 : 1, slow.k + dt * 1.6); // nobody needs to watch all of a long fall
  return dt * slow.k;
}

// Down the runway: it lifts off, digs in, or runs out of strip.
const LIFT_NOSE = 0.88; // of lift-off speed
function roll(dt, f) {
  const { r, h } = f,
    { root } = app.plane;
  // It stands on its brakes while the engines wind up, then time runs faster until it lifts off (see craft.js)
  const go = clamp(app.clock / 0.5, 0, 1),
    push = h.gain(f.v) * go ** 2,
    was = f.v,
    fast = dt * h.rush(f.v);
  f.v += push * fast;
  f.x += ((was + f.v) / 2) * fast;
  f.far = f.x / f.need;
  f.rush = h.rush(f.v);
  const fraction = f.v / h.vl,
    lift = Math.min(1, fraction ** 2),
    up = fraction > LIFT_NOSE;
  f.legs.move(dt, {
    lift: lift * (up ? 1 : 0.82),
    nose: up ? 0.13 : 0,
    hold: up ? clamp((fraction - LIFT_NOSE) * 14, 0.25, 1) : 0.25 * fraction, // the pilot keeps it down until then
    ahead: push * 1.4,
    rough: (r.soft ? 0.075 : r.surface === 'ice' ? 0.02 : 0.012) * Math.min(1, f.v / 9),
  });
  app.plane.spin(8 + 12 * go, dt);
  app.plane.roll(f.v, dt);
  hold(f, dt, { pitch: up ? 0.8 : 0, roll: -f.legs.bank * 12, yaw: Math.sin(f.x * 0.045) * 0.22 * fraction });
  app.plane.steer(f.stick);
  sound.engine(lerp(0.45, 1, go), (f.x / r.strip) * 0.5);
  bendWings(app.plane, f, dt, lift, f.legs.wheels.slice(0, 2).map((w) => (r.soft ? w.bump * 2.5 : 0)));
  f.pos.set(f.x, 0, 0);
  root.position.copy(f.pos);
  f.vel.set(Math.min(f.v * f.rush, 200), 0, 0);
  f.pitch = f.legs.pitch;
  if (r.soft && Math.random() < dt * 40 && !calm)
    puff(f.x - app.plane.L * 0.3, 0.4, (Math.random() < 0.5 ? 1 : -1) * 2, 0.7 + f.v * 0.02, '#d3bd99');
  say(`${whole(Math.max(0, r.strip - f.x))} m`, 'of runway left');
  if (r.soft && !f.d.fat && f.x > Math.min(260, f.need * 0.4)) {
    sound.pop();
    f.why = 'tires';
    collapse();
  } else if (iceBreaks(f)) return;
  else if (f.v >= h.vl && f.x <= r.strip + 8) {
    f.x0 = f.x;
    f.vfly = f.v;
    f.q0 = new THREE.Quaternion().copy(app.plane.plane.quaternion);
    app.mode = meetsRidge(f) ? 'ridge' : 'climb';
    app.clock = 0;
  } else if (f.x > r.strip + 12) {
    f.why = 'runway';
    collapse();
  }
}

// Off the ground, wheels up. A strong light plane goes up like a lift, and a weak heavy one barely gets over the trees.
const TREES = 24; // metres: how high to be by the time you're over them
export function climbOut(dt, f, { steep = f.h.climb, clear = TREES, rush = 0 } = {}) {
  const { h, r } = f,
    t = app.clock;
  const over = Math.atan2(clear - f.pos.y, Math.max(60, r.strip + 60 - f.pos.x)), // enough to clear what's past the end
    want = Math.max((clamp(steep, 1, 12.5) * Math.PI) / 180, f.pos.y < clear ? Math.min(over, 0.22) : 0) * clamp(t / 0.5, 0.35, 1);
  f.rush = Math.max(1, rush, f.rush * Math.exp(-dt * 1.5));
  fly(f, dt, { g: 1 + clamp((want - f.path) * 6, -0.3, 0.45), rush: f.rush });
  f.x = f.pos.x;
  // the legs hang down as the weight comes off them, then fold away
  f.legs.move(dt, { lift: 1.6 });
  app.plane.gearUp(clamp((2.1 - t) / 1.3, 0, 1));
  app.plane.spin(20, dt);
  bendWings(app.plane, f, dt, f.g);
  pose(app.plane, f);
  // ease from the way it stood on its wheels
  if (t < 0.5) app.plane.root.quaternion.slerp(f.q0, 1 - t / 0.5);
  sound.engine(0.9, 0.5);
}

function climb(dt, f) {
  climbOut(dt, f);
  say(app.clock < 1.8 ? 'She flies' : '', app.clock < 1.8 ? `Off the ground in ${whole(f.need)} m` : '');
  if (app.clock < 3.9) return;
  // up to a safe height to try the wings, with a cut like in a film
  cut();
  f.pos.y = Math.max(HIGH, f.pos.y);
  f.vfly = f.h.speed;
  f.path = 0;
  lens.snap = true;
  app.mode = 'pull';
  app.clock = 0;
  showPull();
}
const HIGH = 135;

// Hold to pull harder: a tighter and tighter turn, until you let go or a wing does.
function pull(dt, f) {
  const { h } = f,
    quick = clamp(1.05 / h.big ** 0.35, 0.72, 1.12); // a big plane answers slowly
  f.ask = f.hold ? (f.ask || 1) + dt * quick * (0.75 - 0.1 * Math.min(3, f.g - 1)) : lerp(f.ask || 1, 1, 1 - Math.exp(-dt * 3));
  // a level turn takes exactly this much bank. Let the nose drop if it's running out of speed, and don't get too low.
  const sinking = clamp((h.speed * 0.86 - f.vfly) * 0.02, 0, 0.22),
    path = clamp((HIGH - f.pos.y) * 0.004, -0.1, 0.12) - (f.pos.y > 110 ? sinking : 0),
    level = Math.acos(clamp((1 + (path - f.path) * 2.5) / Math.max(1, f.g), 0.12, 1)),
    turning = clamp((f.ask - 1) / 0.5, 0, 1); // wings level when you aren't pulling
  fly(f, dt, { g: f.ask + (1 - turning) * clamp((path - f.path) * 3, -0.35, 0.15), bank: level * turning });
  if (f.hold) f.max = Math.max(f.max, f.g);
  const stress = bendWings(app.plane, f, dt, f.g);
  pose(app.plane, f);
  strain(dt, f, stress);
  gauge();
  if (f.g >= f.limit) {
    f.why = 'wings';
    snapWing();
  }
}

// Metal under load: it groans, the skin buckles, and rivets let go just before the wing does.
export function strain(dt, f, stress) {
  app.plane.spin(20, dt);
  app.plane.stress(clamp(stress, 0, 1));
  lens.shake = Math.max(lens.shake, clamp(stress - 0.72, 0, 0.35) * 1.3);
  sound.engine(0.8, 0.3 + stress * 0.6);
  f.creak = (f.creak || 0) - dt;
  if (stress <= 0.55 || f.creak > 0) return;
  sound.creak(clamp(stress, 0, 1));
  f.creak = 0.5 - stress * 0.38;
}

// One engine stopped. The good one swings the nose toward the dead one until the pilot catches it with the rudder. Then it
// either climbs away or sinks, and that part is up to the design.
const OUT = 5; // seconds
function oneOut(dt, f) {
  const { h } = f,
    m = app.plane.size,
    up = f.s.climb1,
    arm = m.mount === 'wing' ? m.es[0] * 2.4 : 0.35, // engines far out swing it harder
    caught = clamp((app.clock - 0.55) / 0.9, 0, 1),
    path = clamp((up * 5) / f.vfly, -0.2, 0.17) * clamp(app.clock / 1.4, 0, 1);
  app.plane.spin(20, dt, [0]); // the first one winds down
  fly(f, dt, {
    g: 1 + clamp((path - f.path) * 4, -0.5, 0.5),
    yaw: arm * lerp(0.42, 0.1, caught),
    bank: arm * lerp(0.62, -0.07, caught), // it drops that wing, then the pilot leans on the good engine
    power: 0.6,
  });
  f.vfly = Math.max(f.vfly, h.vl * 1.15);
  const floor = ground(f.pos.x, f.pos.z) + 4;
  if (f.pos.y < floor) f.pos.y = floor;
  bendWings(app.plane, f, dt, f.g);
  pose(app.plane, f);
  sound.engine(0.5, 0.75);
  if (!calm && Math.random() < dt * 12) puff(...worldPos(app.plane.wings[0].e).toArray(), 0.5, '#5d636b');
  if (app.clock > 1.3) say(up >= 0 ? 'Still climbing' : 'Sinking', "on the engine that's left");
  else say('Engine out', '');
  if (app.clock < OUT) return;
  if (f.service) return endFlight('quit');
  f.cut = true;
  f.ask = 1;
  showPull();
}

// Called from the test flight's button, or when an engine quits in service.
export function cutEngine() {
  sound.pop();
  lens.shake = 0.5;
  app.mode = app.view = 'out';
  app.clock = 0;
  sheet.innerHTML = '';
}

function snapWing() {
  const f = app.flight;
  sound.snap();
  lens.shake = 2;
  app.mode = 'fall';
  app.clock = 0;
  slowly(0.22, 0.85);
  startFall(f.bank > 0 ? 1 : 0); // the wing that's up, where you can see it go
  say('SNAP', `at ${f.s.limit.toFixed(1)} g`);
  sheet.innerHTML = '';
  try {
    navigator.vibrate?.(80);
  } catch {}
}

// One wing gone. The other one still flies, so it rolls over and goes round and round. The pilots get out.
function fall(dt, f) {
  const down = tumble(dt, f);
  app.plane.spin(12, dt);
  const v = f.vel.length();
  if (!calm && Math.random() < dt * 45) {
    const at = worldPos(app.plane.wings[0].stub ? app.plane.wings[0].w : app.plane.wings[1].w);
    puff(at.x, at.y, at.z, 0.8, '#5d636b');
  }
  sound.engine(0.5, clamp(v / 70, 0.5, 1));
  if (app.clock > 0.75 && !chutes.length) for (let i = 0; i < 2; i++) chute(i);
  if (!down && app.clock < 14) return;
  shatter(f);
  slowly(0.35, 0.25);
  endFlight('broke');
  say('Snapped', `at ${f.s.limit.toFixed(1)} g`);
}

// Off the end, or down on its belly.
function slide(dt, f) {
  skid(dt, f, f.r.soft ? '#cbb48f' : '#a9a18d');
  app.plane.spin(f.scraped ? 0 : 8, dt);
  sound.engine((f.v / f.v0) * 0.5, clamp(f.v / f.v0, 0, 1));
  reachesTheEnd(f);
  if (f.v < 0.5 || app.clock > 7) endFlight('crash');
}

function collapse() {
  const f = app.flight,
    tires = f.why === 'tires';
  app.mode = 'slide';
  app.clock = 0;
  sound.crash();
  lens.shake = 1;
  slowly(0.5, 0.35);
  // On soft gravel one side digs in first, and that swings it round
  bellyDown(f, tires ? 75 : 105, new THREE.Vector3(tires ? 0.7 : 0.1, tires ? -0.55 : 0.05, tires ? -0.25 : -0.12));
  puff(f.x, 0.5, 0, 3, '#cbb48f', 8);
  say(tires ? 'Tires gone' : 'Out of runway', '');
}

// The flight is over, and the screen that says what happened is up or on its way. Whatever still moves keeps moving.
export function drift(dt) {
  const f = app.flight;
  sound.engine(['storm', 'landed', 'quit'].includes(f.result) ? 0.35 : 0);
  if (f.result === 'landed') return rollOut(dt, f);
  if (f.result !== 'storm' && f.result !== 'quit') return f.body?.move(dt, ground);
  fly(f, dt, { g: 1 + clamp((f.result === 'quit' ? -0.05 : 0) - f.path, -0.3, 0.3), power: 0.8 });
  if (f.result === 'quit') f.pos.y = Math.max(f.pos.y, ground(f.pos.x, f.pos.z) + 25);
  app.plane.spin(20, dt, f.result === 'quit' ? [0] : []);
  bendWings(app.plane, f, dt, f.g);
  pose(app.plane, f);
}
