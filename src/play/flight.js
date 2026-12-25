// The flight you watch: the take-off, the climb, pulling until it breaks, storms and crashes.
// Owned by the plane engineering work.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { bits, chips, chute, chutes, clearBits, puff, throwPart, worldPos } from './effects.js';
import { renderer, setPlane, strip } from './stage.js';
import { gauge, showPull } from '../screens/test-flight.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { paintHud, say, sheet } from '../ui/sheet.js';
import { calm, clamp, lerp, whole } from '../util.js';

const ROLL = 5.6; // seconds on the runway, however long it is

// Fly design `d` off the runway at `r`.
export function takeoff(d, r) {
  sound.wake();
  clearBits();
  setPlane(d);
  strip.weather(false);
  const s = sim.stats(d);
  app.flight = {
    d,
    r,
    s,
    fit: sim.fit(d, r, s),
    need: s.need(r),
    x: 0,
    v: 0,
    y: 0,
    g: 1,
    max: 1,
    head: 0,
    bank: 0,
    pitch: 0,
    pos: new THREE.Vector3(),
  };
  const f = app.flight;
  f.acc = s.vl ** 2 / 2 / f.need;
  f.rate = Math.sqrt((2 * f.need) / f.acc) / ROLL;
  app.mode = 'roll';
  app.clock = 0;
  sheet.innerHTML = '';
  say(`${whole(r.strip)} m`, 'of runway left');
  paintHud();
}

function endFlight(result) {
  app.mode = 'over';
  app.flight.result = result;
  app.clock = 0;
}

// One step for each thing a flight can be doing. To add one, write a function and give it a mode here.
const STEPS = { roll, climb, pull: gees, storm: gees, out: oneOut, fall, slide };
export const isFlying = (mode) => mode in STEPS;

export function flightTick(dt) {
  app.clock += dt;
  STEPS[app.mode](dt, app.flight);
}

// Down the runway: it lifts off, digs in, or runs out of strip.
function roll(dt, f) {
  const { d, r, s } = f,
    pl = app.plane.root;
  const h = dt * f.rate;
  f.v += f.acc * h;
  f.x += f.v * h;
  app.plane.spin(20, dt);
  sound.engine(1, (f.x / r.strip) * 0.5);
  app.plane.plane.position.y =
    app.plane.H + Math.sin(app.clock * 31) * (r.soft ? 0.035 : 0.008) * Math.min(1, f.x / 80);
  app.plane.bend(lerp((-0.012 * d.span) / 2, d.span * 0.012, (f.v / s.vl) ** 2));
  if (r.soft && Math.random() < dt * 40 && !calm)
    puff(f.x - app.plane.L * 0.3, 0.4, (Math.random() < 0.5 ? 1 : -1) * 2, 0.7 + f.v * 0.02, '#d3bd99');
  say(`${whole(Math.max(0, r.strip - f.x))} m`, 'of runway left');
  if (r.soft && !d.fat && f.x > Math.min(260, f.need * 0.4)) {
    sound.pop();
    f.why = 'tires';
    collapse();
    return;
  }
  if (f.v >= s.vl && f.x <= r.strip + 8) {
    app.mode = 'climb';
    app.clock = 0;
    f.x0 = f.x;
  } else if (f.x > r.strip + 12) {
    f.why = 'runway';
    collapse();
    return;
  }
  pl.position.set(f.x, 0, 0);
}

// Off the ground, wheels up.
function climb(dt, f) {
  const { d, r, s } = f,
    pl = app.plane.root;
  const v = Math.min(80, s.vl * 1.15) * 1.6;
  f.x += v * dt;
  f.y += Math.min(46, 13 + app.clock * 15) * dt * (app.clock < 1 ? app.clock : 1);
  f.pitch = lerp(f.pitch, app.clock < 3.1 ? 0.24 : 0.02, dt * 2.2);
  app.plane.gearUp(clamp(1.7 - app.clock, 0, 1));
  app.plane.spin(20, dt);
  app.plane.bend(d.span * 0.016);
  sound.engine(0.85, 0.5);
  pl.position.set(f.x, f.y, 0);
  pl.rotation.set(0, 0, f.pitch);
  say(app.clock < 1.8 ? 'She flies' : '', app.clock < 1.8 ? `Off the ground in ${whole(f.need)} m` : '');
  if (app.clock > 3.9) {
    app.mode = 'pull';
    app.clock = 0;
    f.pos.copy(pl.position);
    f.vfly = v;
    showPull();
  }
}

// Pulling hard, or thrown about by a storm. Past the limit, a wing goes.
function gees(dt, f) {
  const { d, r, s } = f,
    pl = app.plane.root;
  if (app.mode === 'pull') {
    f.g = f.hold ? f.g + dt * (0.75 - 0.1 * Math.min(3, f.g - 1)) : lerp(f.g, 1, dt * 2.5);
    if (f.hold) f.max = Math.max(f.max, f.g);
  } else {
    const k = app.clock / 5.2,
      env = Math.sin(clamp(k, 0, 1) * Math.PI) ** 0.7;
    f.g = 1 + (f.peak - 1) * Math.max(0, env) * (0.72 + 0.28 * Math.sin(app.clock * 7));
    if (k > 0.42 && k < 0.6) f.g = lerp(f.g, f.peak, 0.8);
    if (Math.random() < dt * 0.7) {
      sound.thunder();
      renderer.domElement.style.filter = 'brightness(1.7)';
      setTimeout(() => (renderer.domElement.style.filter = ''), 70);
    }
  }
  const g = Math.max(1, f.g),
    stress = g / f.limit,
    wob = app.mode === 'storm' ? Math.sin(app.clock * 5.3) * 0.3 : 0;
  f.bank = lerp(f.bank, app.mode === 'storm' ? wob : Math.acos(clamp(1 / g, 0.2, 1)), dt * 5);
  f.head += (app.mode === 'storm' ? wob * 0.2 : ((9.8 * Math.sqrt(g * g - 1)) / f.vfly) * 1.4) * dt;
  f.pos.x += Math.cos(f.head) * f.vfly * dt;
  f.pos.z += Math.sin(f.head) * f.vfly * dt;
  if (f.pos.y < 150) f.pos.y += 12 * dt;
  if (f.pos.length() > 1900) f.pos.multiplyScalar(0.0 + 1 - dt * 0.02);
  pl.position.copy(f.pos);
  if (app.mode === 'storm') pl.position.y += Math.sin(app.clock * 4.1) * 3;
  pl.rotation.order = 'YZX';
  pl.rotation.set(f.bank, -f.head, 0.05);
  app.plane.spin(20, dt);
  app.plane.bend(
    d.span *
      (0.015 +
        (0.16 * Math.max(0, g - 1)) / Math.max(2, f.limit) +
        (stress > 0.85 ? Math.sin(app.clock * 60) * 0.004 : 0)),
  );
  lens.shake = Math.max(lens.shake, clamp(stress - 0.7, 0, 0.4) * 1.6);
  sound.engine(0.8, 0.3 + stress * 0.6);
  f.creak = (f.creak || 0) - dt;
  if (stress > 0.55 && f.creak < 0) {
    sound.creak(clamp(stress, 0, 1));
    f.creak = 0.5 - stress * 0.38;
  }
  if (app.mode === 'pull') {
    gauge();
    if (f.g >= f.limit) {
      f.why = 'wings';
      snapWing();
    }
  } else {
    say(g.toFixed(1) + ' g', f.limit < f.peak ? '' : `Wings good for ${f.limit.toFixed(1)} g`);
    if (f.fail && g >= Math.min(f.limit, f.peak * 0.97)) {
      tearTip();
      f.fail = false;
      f.torn = true;
    }
    if (app.clock > 5.4) endFlight('storm');
  }
}

// One engine stopped. It swings toward the dead side, then either climbs away or sinks.
const OUT = 5; // seconds
function oneOut(dt, f) {
  const pl = app.plane.root,
    { pr, disc } = app.plane.props[0] || {},
    was = pr?.rotation.x;
  app.plane.spin(20, dt);
  if (pr) {
    const wind = Math.max(0, 1 - app.clock); // the dead propeller winds down
    pr.rotation.x = was + dt * 40 * wind;
    if (disc) disc.visible = wind > 0.7;
  }
  const up = f.s.climb1,
    settle = clamp(app.clock / 1.2, 0, 1),
    swing = Math.sin((clamp(app.clock, 0, 1.6) * Math.PI) / 1.6) * 0.3;
  f.head += (swing * 0.5 + 0.02) * dt;
  f.bank = lerp(f.bank, swing + 0.06, dt * 4);
  f.pos.x += Math.cos(f.head) * f.vfly * 0.8 * dt;
  f.pos.z += Math.sin(f.head) * f.vfly * 0.8 * dt;
  f.pos.y = Math.max(app.plane.H, f.pos.y + clamp(up * 5, -16, 14) * settle * dt);
  pl.position.copy(f.pos);
  pl.rotation.order = 'YZX';
  pl.rotation.set(f.bank, -f.head, lerp(0.05, clamp(up * 0.05, -0.2, 0.2), settle));
  app.plane.bend(f.d.span * 0.015);
  sound.engine(0.5, 0.75);
  if (!calm && Math.random() < dt * 12) puff(...worldPos(app.plane.wings[0].e).toArray(), 0.5, '#5d636b');
  if (app.clock > 1.3) say(up >= 0 ? 'Still climbing' : 'Sinking', "on the engine that's left");
  else say('Engine out', '');
  if (app.clock < OUT) return;
  if (f.service) return endFlight('quit');
  f.cut = true;
  f.g = 1;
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

// One wing gone. The pilots get out.
function fall(dt, f) {
  const { d, r, s } = f,
    pl = app.plane.root;
  f.vy -= 9.8 * dt * 1.6;
  f.pos.x += Math.cos(f.head) * f.vfly * 0.7 * dt;
  f.pos.z += Math.sin(f.head) * f.vfly * 0.7 * dt;
  f.pos.y += f.vy * dt;
  pl.position.copy(f.pos);
  pl.rotation.x += f.side * 5.2 * dt;
  pl.rotation.z -= 0.32 * dt;
  app.plane.spin(9, dt);
  if (!calm) puff(f.pos.x, f.pos.y, f.pos.z, 1.1, '#5d636b');
  sound.engine(0.5, 1);
  if (app.clock > 0.7 && !chutes.length) for (let i = 0; i < 2; i++) chute(i);
  if (f.pos.y < 2) {
    f.pos.y = 0;
    sound.crash();
    lens.shake = 1.4;
    puff(f.pos.x, 1, f.pos.z, 7, '#8d7f69', 14);
    puff(f.pos.x, 3, f.pos.z, 5, '#4b4f55', 9);
    const v = new THREE.Vector3(Math.cos(f.head) * 24, 12, Math.sin(f.head) * 24);
    chips(pl.position.clone().setY(2), v, 26);
    [...app.plane.wings.map((w) => w.w), app.plane.tail, app.plane.body].forEach((o) => {
      if (o.parent && !bits.some((b) => b.o === o))
        throwPart(
          o,
          v
            .clone()
            .multiplyScalar(0.4 + Math.random() * 0.7)
            .add(new THREE.Vector3((Math.random() - 0.5) * 14, Math.random() * 8, (Math.random() - 0.5) * 14)),
          new THREE.Vector3(Math.random() * 5 - 2, Math.random() * 4 - 2, Math.random() * 5 - 2),
          1,
        );
    });
    endFlight('broke');
    say('Snapped', `at ${s.limit.toFixed(1)} g`);
  }
}

// Off the end, or down on its belly.
function slide(dt, f) {
  const { d, r, s } = f,
    pl = app.plane.root;
  f.v = Math.max(0, f.v - f.stop * dt);
  f.x += f.v * dt;
  f.slew += f.slewV * dt * (f.v / f.v0);
  pl.position.set(f.x, 0, f.why === 'tires' ? Math.sin(f.slew) * 7 : 0);
  pl.rotation.set(f.lean, f.slew, -0.05);
  app.plane.plane.position.y = lerp(app.plane.plane.position.y, app.plane.r * 0.95, dt * 7);
  app.plane.spin(f.v > 12 ? 5 : 0, dt);
  sound.engine((f.v / f.v0) * 0.5, f.v / f.v0);
  if (f.v > 6 && !calm && Math.random() < dt * 60) puff(f.x, 0.3, pl.position.z, 2.2, r.soft ? '#cbb48f' : '#a9a18d');
  if (f.why === 'runway' && f.x > r.strip + 78 - app.plane.L / 2 && !f.hit) {
    f.hit = true;
    f.v *= 0.55;
    sound.crash();
    sound.snap();
    lens.shake = 1.6;
    for (const w of app.plane.wings) {
      throwPart(
        w.w,
        new THREE.Vector3(8, 7 + Math.random() * 5, w.side * 5),
        new THREE.Vector3(1 + Math.random(), w.side * -4, 2),
        0.5,
      );
    }
    const q = new THREE.Vector3(f.x + app.plane.L / 2, 3, 0);
    chips(q, new THREE.Vector3(18, 5, 0), 20);
    chips(q, new THREE.Vector3(14, 8, 0), 26, ['#2f5a3c', '#3d6b45', '#6a4a30']);
    puff(q.x, 2, 0, 5, '#9aa583', 10);
  }
  if (f.v <= 0.01) endFlight('crash');
}

function collapse() {
  const f = app.flight;
  app.mode = 'slide';
  app.clock = 0;
  f.v0 = f.v = f.v * 0.95;
  const run = f.why === 'runway' ? 105 : 75;
  f.stop = f.v0 ** 2 / 2 / run;
  f.slew = 0;
  f.slewV = f.why === 'tires' ? 0.5 : 0.06;
  f.lean = f.why === 'tires' ? 0.1 : 0;
  sound.crash();
  lens.shake = 1;
  app.plane.wheels.forEach((w, i) =>
    throwPart(w, new THREE.Vector3(f.v0 * 0.8, 6 + i * 2, (i - 1) * 6), new THREE.Vector3(2, 1, -9), 0.4),
  );
  chips(new THREE.Vector3(f.x + 3, 1.5, 0), new THREE.Vector3(f.v0 * 0.6, 3, 0), 10, ['#23272e', '#aeb6bf']);
  puff(f.x, 0.5, 0, 3, '#cbb48f', 8);
  say(f.why === 'tires' ? 'Tires gone' : 'Out of runway', '');
}

function snapWing() {
  const f = app.flight;
  sound.snap();
  lens.shake = 2;
  app.mode = 'fall';
  app.clock = 0;
  f.vy = 5;
  const w = app.plane.wings[f.head % 2 > 1 ? 0 : 1];
  f.side = -w.side;
  const dir = new THREE.Vector3(Math.cos(f.head), 0, Math.sin(f.head)).multiplyScalar(f.vfly * 0.55);
  chips(worldPos(w.e), dir, 22);
  throwPart(w.w, dir.clone().add(new THREE.Vector3(0, 16, 0)), new THREE.Vector3(3, 2, 4), 0.6);
  say('SNAP', `at ${f.s.limit.toFixed(1)} g`);
  sheet.innerHTML = '';
  try {
    navigator.vibrate?.(80);
  } catch {}
}

function tearTip() {
  const f = app.flight;
  sound.snap();
  lens.shake = 1.6;
  const w = app.plane.wings[0],
    dir = new THREE.Vector3(Math.cos(f.head), 0, Math.sin(f.head)).multiplyScalar(f.vfly * 0.5);
  chips(worldPos(w.tk), dir, 18);
  throwPart(w.tk, dir.clone(), new THREE.Vector3(5, 3, 2), 0.4);
  throwPart(w.e, dir.clone().multiplyScalar(0.9), new THREE.Vector3(3, 2, 6), 0.5);
  f.smoke = 1;
}
