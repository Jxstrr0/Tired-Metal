// What a moving plane does to the air and the ground: dust and flat grass behind the propellers, smoke off the tires,
// vapour off hard-working wings, and its lights. It only reads the flight (app.mode, app.flight, app.plane), never changes it.
import * as T from 'three';
import { smoke } from './smoke.js';
import { camera, renderer, strip } from './stage.js';
import { app } from '../state.js';
import { calm } from '../util.js';
import { makeGlints } from '../view/glints.js';
import { makeTrail } from '../view/trail.js';

// What each kind of strip throws up. many: puffs a second   thick: how much you see
const DUST = {
  gravel: { colour: '#d6bf9a', many: 60, thick: 0.42 },
  ice: { colour: '#ffffff', many: 70, thick: 0.6 },
  paved: { colour: '#cfc9bd', many: 9, thick: 0.13 },
};
const SPINNING = ['roll', 'climb', 'pull', 'storm', 'out', 'land'];

let trails, glints;
const last = new T.Vector3(), // where the plane was
  vel = new T.Vector3(), // metres a second, worked out from how it really moved
  at = new T.Vector3(),
  v = new T.Vector3();
let plane = null,
  touched = 0;

const between = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const some = (wide) => (Math.random() - 0.5) * wide;
// How many of something to make this frame, when you want `many` a second
const now = (many, dt) => Math.floor(many * dt + Math.random());

function setUp() {
  trails = [makeTrail(), makeTrail()];
  glints = makeGlints();
  strip.scene.add(...trails.map((t) => t.mesh), glints.lights);
}

export function washTick(dt) {
  if (dt <= 0) return;
  if (!trails) setUp();
  const { mode, flight: f } = app,
    after = mode === 'over' && ['storm', 'landed', 'quit'].includes(f?.result),
    flying = SPINNING.includes(mode) || after;
  follow(dt);
  const low = flying && app.plane.root.position.y < 6 + app.plane.H,
    fast = vel.length();
  strip.wash(low && !calm ? app.plane.root.position : null, app.plane.span / 2);
  if (!calm && flying) {
    if (low) dust(dt, fast);
    exhaust(dt, mode);
    if (f?.touch > touched) tires(fast);
    wings(dt, f, after ? 1 : f?.g || 1);
  } else trails.forEach((t) => t.tick(dt, null, 0));
  touched = f?.touch || 0;
  lamps(flying);
}

// How it's really moving. A jump, or a new plane, starts again.
function follow(dt) {
  const { root } = app.plane;
  v.copy(root.position).sub(last).divideScalar(dt);
  if (plane !== app.plane || v.length() > 400) {
    vel.set(0, 0, 0);
    trails.forEach((t) => t.clear());
  } else vel.lerp(v, Math.min(1, dt * 12));
  plane = app.plane;
  last.copy(root.position);
}

// Behind each engine, and behind the wheels once they're rolling
function dust(dt, fast) {
  const { colour, many, thick } = DUST[strip.surface],
    high = app.plane.root.position.y,
    // full power on the way out, and only idling once it has landed
    k = (1 - Math.min(1, high / 6)) * (app.mode === 'roll' || app.mode === 'climb' ? 1 : Math.min(0.5, fast / 80));
  for (const e of app.plane.engines) {
    e.getWorldPosition(at);
    const floor = strip.heightAt(at.x, at.z),
      x = at.x,
      z = at.z;
    for (let i = now((many * k) / app.plane.engines.length, dt); i--; ) {
      at.set(x - 2 - Math.random() * 5, floor + 0.2, z + some(3));
      v.set(-9 - Math.random() * 9 + vel.x * 0.25, 0.8 + Math.random() * 2, some(9));
      smoke({ at, v, size: 1 + Math.random(), grow: 3 + Math.random() * 2, life: 1.3 + Math.random() * 1.2, colour, thick: thick * k });
    }
  }
  if (high > 0.3 || fast < 6) return;
  for (const wheel of app.plane.wheels) {
    if (!wheel.parent) continue;
    wheel.getWorldPosition(at);
    const { x, z } = at;
    for (let i = now(many * 0.35, dt); i--; ) {
      at.set(x - Math.random(), 0.15, z + some(0.5));
      v.set(vel.x * 0.35, 1 + Math.random() * 2, some(3));
      smoke({ at, v, size: 0.5, grow: 2.4, life: 1 + Math.random(), colour, thick: thick * 1.2 });
    }
  }
}

// A thin brown haze behind working engines
function exhaust(dt, mode) {
  if (!['roll', 'climb'].includes(mode)) return;
  for (const e of app.plane.engines) {
    e.getWorldPosition(at);
    const { x, y, z } = at;
    for (let i = now(16, dt); i--; ) {
      at.set(x - app.plane.size.el * 0.9 - 1, y + some(0.3), z + some(0.3));
      v.copy(vel).multiplyScalar(0.55);
      smoke({ at, v, size: 0.35, grow: 2, life: 0.9, colour: '#55504a', thick: 0.13, drag: 2.5 });
    }
  }
}

// The wheels touch: they go from still to flying speed at once, and the rubber smokes
function tires(fast) {
  const { colour } = DUST[strip.surface],
    hard = strip.surface === 'paved';
  for (const wheel of app.plane.wheels) {
    if (!wheel.parent) continue;
    wheel.getWorldPosition(at);
    const { x, z } = at;
    for (let i = 7; i--; ) {
      at.set(x + some(1), 0.25, z + some(0.8));
      v.set(fast * (0.15 + Math.random() * 0.35), 1 + Math.random() * 2, some(4));
      smoke({ at, v, size: 0.7, grow: 2.6, life: 1.2 + Math.random(), colour: hard ? '#dfe1e3' : colour, thick: 0.6 });
    }
  }
}

// Air gets thin and cold over a wing that's pulling hard, so the damp in it shows: a sheet of white over the top, and a line
// from each tip.
function wings(dt, f, g) {
  const damp = app.mode === 'storm' ? 1.25 : 1,
    // the closer to breaking, the more of it
    sheet = Math.min(between(0.5, 0.95, g / (f?.limit || 4)), between(1.4, 2.1, g)) * damp,
    line = Math.max(between(1.25, 2.3, g * damp), app.mode === 'climb' ? 0.3 : 0),
    m = app.plane.size;
  app.plane.wings.forEach((w, i) => {
    const whole = !w.snapped && w.tk.parent === w.w && w.w.parent;
    trails[i].tick(dt, whole ? w.tk.getWorldPosition(at) : null, line);
    if (!whole) return;
    for (let n = now(200 * sheet, dt); n--; ) {
      const s = 0.12 + Math.random() * 0.8,
        c = m.chord(s);
      at.set(m.lead(s) - c * (0.2 + Math.random() * 0.4), m.rise(s) + m.lift(w.bend, s) + c * 0.08, w.side * s * m.b);
      w.w.localToWorld(at);
      v.copy(vel).multiplyScalar(0.8);
      smoke({ at, v, size: c * (0.5 + Math.random() * 0.5), grow: c * 2, life: 0.16 + Math.random() * 0.16, colour: '#ffffff', thick: 0.55 * Math.min(1, sheet), drag: 0 });
    }
    if (!strip.raining()) return;
    for (let n = now(45, dt); n--; ) {
      const s = 0.1 + Math.random() * 0.88; // rain torn off the back edge
      at.set(m.lead(s) - m.chord(s), m.rise(s) + m.lift(w.bend, s), w.side * s * m.b);
      w.w.localToWorld(at);
      v.copy(vel).multiplyScalar(0.72);
      smoke({ at, v, size: 0.35, grow: 3.4, life: 0.3 + Math.random() * 0.2, colour: '#e8eef3', thick: 0.26, drag: 0 });
    }
  });
}

// Red on the left, green on the right, a white flash on both tips, and a red beacon on top.
function lamps(flying) {
  glints.start();
  if (flying) {
    const dark = app.mode === 'storm' || app.flight?.result === 'storm',
      day = dark ? 1 : 0.55,
      beat = (app.clock % 1.2) / 1.2,
      flash = beat < 0.05 || (beat > 0.12 && beat < 0.17) ? 1 : 0,
      m = app.plane.size;
    for (const w of app.plane.wings) {
      if (w.snapped || w.tk.parent !== w.w || !w.w.parent) continue;
      w.tk.getWorldPosition(at);
      glints.add(at, w.side > 0 ? '#1fff7a' : '#ff2a1c', 0.8 * day, dark ? 2.2 : 1.1);
      glints.add(at, '#ffffff', flash * day, dark ? 3.4 : 2.4);
    }
    if (app.plane.body.parent) {
      app.plane.body.localToWorld(at.set(0, m.r * 1.12, 0));
      glints.add(at, '#ff2a1c', (beat > 0.5 && beat < 0.62 ? 1 : 0) * day, dark ? 3 : 1.8);
    }
  }
  glints.show(renderer.domElement.height);
}
