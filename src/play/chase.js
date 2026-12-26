// The camera while a plane is flying, landing or coming apart. It hangs on behind like somebody in another plane: it swings
// round late, so a turn has weight, and it never gets pulled along by a bump. camera.js calls it, and does every other view.
import { camera, strip } from './stage.js';
import { cameraMoves } from './wake.js';
import { app } from '../state.js';
import * as THREE from 'three';
import { clamp, lerp } from '../util.js';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const FOLLOW = {}; // what the camera is trailing behind: heading, height, and where it stood

// The modes this file looks after
export const isChased = (mode) => mode in SHOTS || (mode === 'over' && app.view !== 'intro');

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

// Each says where to stand and where to look, both measured from the plane along the way it's heading: x ahead, y up, z to
// its right. `quick` is how fast the camera gets there. size: 1 for the first plane, more for bigger ones.
const SHOTS = {
  // Down the strip: it starts low in front, lets the plane come past, and ends up behind it as it lifts off
  roll(f, size) {
    const k = smooth(0.08, 1, f.far ?? app.clock / 6);
    return {
      eye: vec(lerp(25, -31, k) * size, lerp(1.7, 5.5, k) * lerp(1, size, 0.6), lerp(20, 25, Math.sin(k * 3.1)) * size),
      at: vec(lerp(-1, 5, k) * size, lerp(1.8, 3, k) * size, 0),
      quick: 5,
      low: true,
    };
  },
  climb: (f, size) => ({
    eye: vec(lerp(-31, -42, smooth(0, 3, app.clock)) * size, lerp(4, -1, smooth(0, 2, app.clock)) * size, lerp(25, 22, smooth(0, 3, app.clock)) * size),
    at: vec(3 * size, 1.5 * size, 0),
    quick: 2.6,
  }),
  ridge: (f, size) => ({ eye: vec(-36 * size, 5 * size, 24 * size), at: vec(6, 2, 0), quick: 3 }),
  // Pulling: from behind and a little outside, coming closer as the wings load up
  pull(f, size) {
    const near = clamp((f.g || 1) / (f.limit || 9), 0.3, 1),
      d = Math.max(24, app.plane.span) * lerp(1.95, 1.5, near);
    return { eye: vec(-0.93 * d, 0.26 * d, 0.3 * d), at: vec(0, 0, 0), quick: 4, turn: 3.2 };
  },
  out: (f) => {
    const d = Math.max(24, app.plane.span) * 1.9;
    return { eye: vec(-0.95 * d, 0.2 * d, -0.25 * d), at: vec(0, 0, 0), quick: 3, turn: 1.6 };
  },
  // A storm from in front, where the wings show most
  storm: () => {
    const d = Math.max(25, app.plane.span) * 1.75;
    return { eye: vec(0.86 * d, 0.12 * d, -0.48 * d), at: vec(0, 0, 0), quick: 4, turn: 2, float: 1.3 };
  },
  fall(f, size) {
    const back = lerp(1.35, 1.9, smooth(0.2, 2.2, app.clock)) * Math.max(26, app.plane.span);
    return { eye: vec(-back, 0.32 * back, 0.42 * back), at: vec(0, 0, 0), quick: 2.4, turn: 0.4 };
  },
  slide: (f, size) => ({ eye: vec(-22 * size, 7 * size, 31 * size), at: vec(3 * size, 1, 0), quick: 2.6, turn: 0 }),
  splash: (f, size) => ({ eye: vec(-26 * size, 10 * size, 27 * size), at: vec(6, 1, 0), quick: 3, turn: 0 }),
  sink: (f, size) => ({ eye: vec(-24 * size, 8 * size, 25 * size), at: vec(5, 1, 0), quick: 3, turn: 0 }),
  overrun: (f, size) => ({ eye: vec(-27 * size, 6 * size, 24 * size), at: vec(6, 2, 0), quick: 4, turn: 0 }),
  // Coming in: beside the strip, looking up at it, then along with it as it slows
  land(f, size) {
    const k = smooth(0, 1, f.rolled ?? 0);
    return { eye: vec(lerp(25, -24, k) * size, lerp(1.9, 4.5, k) * size, lerp(27, 32, k) * size), at: vec(lerp(1, 4, k) * size, lerp(1.2, 2, k) * size, 0), quick: 2.8, turn: 0, low: true };
  },
};

// Once it's over, planes that are still flying or rolling keep the view they had
const ONWARD = { storm: 'storm', landed: 'land', quit: 'out' };

let eyeAt = vec(-20, 8, 20),
  lookAt = vec(0, 0, 0);

// Moves `eye` and `look`, which belong to camera.js. snap: go straight there. free: how much of the screen no panel covers.
export function chase(dt, eye, look, snap, free) {
  const f = app.flight,
    { plane, mode } = app,
    size = Math.max(1, Math.max(plane.span, plane.L) / 26),
    shot = SHOTS[mode === 'over' ? ONWARD[f.result] : mode]?.(f, size),
    p = f.rest ? f.rest.pos : vec(0, plane.H * 0.6, 0).add(f.pos || plane.root.position),
    c = FOLLOW;
  if (snap || c.f !== f) Object.assign(c, { f, head: f.head || 0, y: p.y });
  if (!shot) return after(dt, p, size, eye, look, snap, free);
  const ease = (speed) => (snap ? 1 : 1 - Math.exp(-dt * speed));
  c.head += (f.head - c.head) * ease(shot.turn ?? 4);
  // the plane bobs in the picture, not the whole world
  c.y = shot.float ? lerp(c.y, p.y, ease(shot.float)) : p.y;
  const turned = (v) => v.applyAxisAngle(UP, -c.head),
    from = vec(p.x, c.y, p.z);
  eyeAt = snap ? turned(shot.eye) : eyeAt.lerp(turned(shot.eye), ease(shot.quick));
  lookAt = snap ? turned(shot.at) : lookAt.lerp(turned(shot.at), ease(shot.quick));
  eye.copy(from).add(eyeAt);
  look.copy(from).lerp(p, 0.35).add(lookAt);
  const ground = strip.heightAt(eye.x, eye.z);
  eye.y = Math.max(ground + (shot.low ? 1.5 : 3), eye.y);
}
const UP = vec(0, 1, 0);

// It's over. Stay on the side you are and keep an eye on it, far enough back that the whole wreck fits over the panel.
function after(dt, p, size, eye, look, snap, free) {
  const k = snap ? 1 : 1 - Math.exp(-dt * 2.2),
    half = Math.max(app.plane.span, app.plane.L) * 0.56, // of the wreck, with some room around it
    metre = 2 * Math.tan((camera.fov / 2) * (Math.PI / 180)) / innerHeight, // how much each point shows, a metre away
    fits = Math.max(half / (free.wide / 2), (half * 0.6) / (free.tall / 2)) / metre,
    away = vec(eye.x - p.x, 0, eye.z - p.z),
    far = away.length() || 1,
    want = Math.max(clamp(far, 32 * size, 48 * size), fits);
  away.multiplyScalar(want / far).add(p);
  away.y = Math.max(p.y + want * 0.36, strip.heightAt(away.x, away.z) + 5);
  if (eye.distanceTo(away) > 0.2) cameraMoves(true); // the wreck may lie still, but we're not there yet
  eye.lerp(away, k);
  look.lerp(vec(p.x, p.y + 0.5, p.z), k);
  eye.y = Math.max(strip.heightAt(eye.x, eye.z) + 1.6, eye.y);
  eyeAt.copy(eye).sub(p);
  lookAt.copy(look).sub(p);
}
