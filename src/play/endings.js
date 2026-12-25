// How a flight ends when the place gets the better of the plane: ice that gives way, a ridge that's too tall,
// a frozen runway too slippery to stop on, and whatever is waiting past the end of the strip.
// Nobody gets hurt in any of them. Owned by the routes and airfields work.
import * as sound from '../sound.js';
import { bits, chips, chute, chutes, puff, throwPart } from './effects.js';
import { breakUp, endFlight } from './flight.js';
import { strip } from './stage.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { say, sheet } from '../ui/sheet.js';
import { calm, clamp, lerp, whole } from '../util.js';

const ICE = ['#dff0f7', '#a9d3e4', '#f7fcfe'],
  ROCK = ['#8b9599', '#6d7a82', '#a3abaf'],
  LEAVES = ['#2f5a3c', '#3d6b45', '#6a4a30'];

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const failed = (f, id) => f.fit.checks.find((c) => c.id === id && !c.ok);

function begin(mode, why) {
  app.mode = mode;
  app.clock = 0;
  app.flight.why = why;
}

// ---- the ice gives way ----
// Called all the way down the runway. True once the plane has gone through.
export function iceBreaks(f) {
  if (!failed(f, 'ice') || f.x < Math.min(170, f.need * 0.3)) return false;
  begin('sink', 'ice');
  f.v0 = Math.min(f.v, 34);
  f.hole = new THREE.Mesh(
    new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: '#1d5674',
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -30,
    }),
  );
  strip.scene.add(f.hole);
  bits.push({ o: f.hole, still: true }); // so it's cleared away with everything else
  sound.snap();
  sound.crash();
  lens.shake = 1.4;
  chips(vec(f.x, 0.5, 0), vec(f.v0 * 0.4, 5, 0), 30, ICE);
  say('Too heavy', 'the ice gave way');
  return true;
}

// It settles until the wings are resting on the ice.
function sink(dt, f) {
  const P = app.plane,
    k = clamp(app.clock / 2.4, 0, 1),
    speed = f.v0 * (1 - k) ** 2;
  f.x += speed * dt;
  P.root.position.set(f.x, -(P.H + P.r * 0.72) * k * k * (3 - 2 * k), 0);
  P.root.rotation.set(0.05 * k, 0, -0.09 * Math.sin(k * Math.PI) - 0.03 * k);
  f.hole.position.set(f.x - 2, 0.03, 0);
  f.hole.scale.set(P.L * (0.35 + 0.4 * k), 1, P.r * (1.5 + 3.5 * k));
  P.spin(k < 0.4 ? 9 : 0, dt);
  sound.engine((1 - k) * 0.6, 1 - k);
  if (!calm && k < 0.9 && Math.random() < dt * 34)
    puff(f.x + (Math.random() - 0.3) * P.L * 0.7, 0.3, 0, 1.6, '#e8f5fa');
  if (app.clock > 3) endFlight('crash');
}

// ---- the ridge is too tall ----
export const meetsRidge = (f) => !!failed(f, 'climb');
const RIDGE = { x: 598, y: 41, time: 4.6 }; // where the gap in the ridge stands, past the end of the strip

function ridge(dt, f) {
  const P = app.plane,
    k = Math.min(1, app.clock / RIDGE.time);
  f.pos.set(lerp(f.x0, f.r.strip + RIDGE.x, k), RIDGE.y * k ** 1.25, 0);
  P.root.position.copy(f.pos);
  f.pitch = lerp(f.pitch, 0.2 + 0.12 * k, dt * 2);
  P.root.rotation.set(0, 0, f.pitch);
  P.gearUp(clamp(1.7 - app.clock, 0, 1));
  P.spin(20, dt);
  P.bend(f.d.span * 0.016);
  sound.engine(0.95, 0.5 + 0.5 * k);
  const c = failed(f, 'climb');
  if (k < 0.4) say('She flies', `Off the ground in ${whole(f.need)} m`);
  else say('Too shallow', `Climbing ${whole(c.value)}°. The gap needs ${whole(c.limit)}°.`);
  if (k > 0.84 && !chutes.length) for (let i = 0; i < 2; i++) chute(i);
  if (k < 1) return;
  f.why = 'climb';
  chips(f.pos.clone(), vec(-6, 8, 0), 24, ROCK);
  breakUp(f, vec(-7, 9, 0), RIDGE.y - 7);
  endFlight('broke');
}

// ---- it can't stop on the ice ----
// Called when a test plane comes in to land. True if it's going to slide off the far end.
export function overshoots(f) {
  const c = f.fit && failed(f, 'stop');
  if (!c) return false;
  begin('overrun', 'stop');
  f.run = Math.min(c.value, f.r.strip + 260);
  f.x = 0;
  f.hit = false;
  f.last = null;
  lens.snap = true;
  app.plane.gearUp(1);
  sheet.innerHTML = '';
  return true;
}

function overrun(dt, f) {
  const P = app.plane,
    k = Math.min(1, app.clock / 6.5),
    was = f.x;
  if (!f.hit) f.x = f.run * (2 * k - k * k);
  P.root.position.set(f.x, 0, Math.sin(k * 5) * 3 * k);
  P.root.rotation.set(0, Math.sin(k * 7) * 0.22 * k, 0);
  P.plane.position.y = P.H;
  P.bend(0);
  P.spin(f.hit ? 0 : 6, dt);
  sound.engine(0.25 * (1 - k), 0.3);
  const speed = (f.x - was) / Math.max(dt, 0.001);
  if (!calm && speed > 10 && Math.random() < dt * 40) puff(f.x - P.L * 0.2, 0.2, 0, 1.2, '#ffffff');
  const left = f.r.strip - f.x;
  say(left > 0 ? `${whole(left)} m` : 'Off the end', left > 0 ? 'of ice left' : '');
  if (!f.hit && f.x > f.r.strip + 72 - P.L / 2) {
    f.hit = app.clock;
    crunch(vec(f.x + P.L / 2, 1.5, 0), vec(12, 6, 0), ICE, '#eef8fb');
    P.wheels.forEach((w, i) => throwPart(w, vec(14, 5 + i, (i - 1) * 5), vec(2, 1, -7), 0.4));
  }
  if (f.hit) P.plane.position.y = lerp(P.H, P.r * 0.95, clamp((app.clock - f.hit) * 4, 0, 1));
  if (k >= 1 || (f.hit && app.clock - f.hit > 1.2)) endFlight('crash');
}

// ---- past the end of the strip ----
// Called while it slides. What it does depends on what the airfield has there (`end` in view/strip.js).
export function reachesTheEnd(f) {
  if (f.why !== 'runway' || f.hit) return;
  const past = f.x - f.r.strip,
    nose = vec(f.x + app.plane.L / 2, 3, 0);
  if (strip.end === 'sea') {
    if (past < strip.edge) return;
    f.hit = true;
    f.vy = 0;
    f.v = Math.max(f.v, 24);
    app.mode = 'splash';
    app.clock = 0;
    return;
  }
  if (strip.end === 'open' || past < 78 - app.plane.L / 2) return;
  f.hit = true;
  f.v *= 0.55;
  if (strip.end === 'ice') return crunch(nose, vec(14, 8, 0), ICE, '#eef8fb');
  for (const w of app.plane.wings) {
    throwPart(w.w, vec(8, 7 + Math.random() * 5, w.side * 5), vec(1 + Math.random(), w.side * -4, 2), 0.5);
  }
  chips(nose, vec(18, 5, 0), 20);
  crunch(nose, vec(14, 8, 0), strip.end === 'rock' ? ROCK : LEAVES, '#9aa583');
}

function crunch(at, v, colours, dust) {
  sound.crash();
  sound.snap();
  lens.shake = 1.6;
  chips(at, v, 26, colours);
  puff(at.x, 2, 0, 5, dust, 10);
}

const BANK = 48; // metres of sloping shore before the water
// Off the edge and into the water. It floats, and the crew climbs out onto the wing.
function splash(dt, f) {
  const root = app.plane.root,
    water = -strip.sea + 0.4,
    down = clamp((f.x - f.r.strip - strip.edge) / BANK, 0, 1); // how far down the bank it has come
  app.plane.spin(0, dt);
  sound.engine(0, 0);
  if (!f.wet) {
    f.vy -= 17 * dt;
    f.x += f.v * dt;
    root.position.set(f.x, Math.max(water * down, root.position.y + f.vy * dt), root.position.z);
    root.rotation.z = Math.max(-0.32, root.rotation.z - 0.42 * dt);
    if (down < 1 || root.position.y > water) return;
    f.wet = app.clock;
    sound.crash();
    lens.shake = 1.3;
    puff(f.x + 4, water, root.position.z, 6, '#eaf7fb', 22);
    chips(vec(f.x + 4, water + 1, root.position.z), vec(9, 12, 0), 18, ['#ffffff', '#bfe4ee', '#8cc9db']);
    say('Splash', '');
  }
  const since = app.clock - f.wet;
  root.position.y = water + Math.sin(since * 2.6) * 0.35 * Math.exp(-since * 0.5);
  root.rotation.z = lerp(root.rotation.z, 0.03, dt * 2.5);
  root.rotation.x = Math.sin(since * 1.9) * 0.05;
  if (since > 1.6) endFlight('crash');
}

export const ENDINGS = { sink, ridge, overrun, splash };
