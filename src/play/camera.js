// Where the camera goes on the design screen. The map aims its own, and chase.js follows a flight.
// It leaves room for the sheet at the bottom of the screen.
import { chase, isChased } from './chase.js';
import { camera, strip } from './stage.js';
import { wakeView } from './wake.js';
import { app, lens, stage } from '../state.js';
import * as THREE from 'three';
import { covers } from '../ui/sheet.js';
import { calm } from '../util.js';

const look = new THREE.Vector3();

const eye = new THREE.Vector3(-20, 8, 20);

// The part of the screen the panel covers. When the panel changes size this follows smoothly, so the view slides instead
// of jumping.
const covered = { left: 0, bottom: 0 };
let placed = false;
export function room(dt) {
  const wide = innerWidth >= 900,
    tall = covers(),
    k = !placed || calm ? 1 : 1 - Math.exp(-dt * 11);
  placed = true;
  const left = (wide && tall ? 467 : 0) - covered.left,
    bottom = (wide ? 0 : tall) - covered.bottom;
  covered.left += left * k;
  covered.bottom += bottom * k;
  if (Math.abs(left) + Math.abs(bottom) > 1) wakeView(0.5); // a panel can come up by itself, so see the slide through
  return covered;
}

// Where the design screen looks from to show the part you're changing: [around, up, zoom]. A thumb takes over from there.
const BEST = {
  seats: [1.05, 0.09, 0.95],
  span: [0.62, 0.12, 0.98],
  hp: [0.5, 0.07, 0.72],
  fuel: [0.95, 0.12, 0.85],
  frame: [2.3, 0.1, 0.9],
  fat: [0.85, 0.045, 0.74],
};
export function showPart(part, now) {
  const [orbit, tilt, zoom] = BEST[part] || BEST.span;
  if (now || calm) Object.assign(lens, { orbit, tilt, zoom, to: null });
  else lens.to = { orbit, tilt, zoom };
}
function drift(dt) {
  if (!lens.to) return;
  const k = 1 - Math.exp(-dt * 4);
  let left = 0;
  for (const what in lens.to) {
    const gap = lens.to[what] - lens[what];
    lens[what] += gap * k;
    left = Math.max(left, Math.abs(gap));
  }
  if (left < 0.004) lens.to = null;
}

export function moveCamera(dt) {
  const W = innerWidth,
    H = innerHeight,
    wide = W >= 900,
    sh = covers(),
    onMap = app.mode === 'map' || app.mode === 'year';
  const { left, bottom } = room(dt);
  if (onMap) return stage.map.aim(camera, W, H, { left, bottom }, dt);
  camera.aspect = W / H;
  const py = wide ? 0 : sh;
  camera.fov = W < H ? 50 : 40;
  camera.clearViewOffset();
  camera.setViewOffset(W, H, -left / 2, bottom / 2 - 18, W, H);
  camera.updateProjectionMatrix();
  let L = new THREE.Vector3(),
    E = new THREE.Vector3(),
    k = 1 - Math.exp(-dt * 5);
  const p = app.plane.root.position;
  if (isChased(app.mode)) {
    chase(dt, eye, look, lens.snap, { wide: W - left, tall: H - bottom });
    return aimAt(p, dt);
  }
  if (app.mode === 'bench') {
    drift(dt);
    lens.orbit += lens.spinIdle * dt;
    const vis = wide ? 1 : (H - py) / H,
      d =
        (lens.zoom *
          (wide ? 1.75 : 0.98) *
          Math.max(app.plane.span, app.plane.L) *
          (W < H ? (1.12 / Math.max(0.42, (W / H) * 1.05)) * 0.92 : 0.95)) /
        Math.sqrt(Math.max(0.5, vis * 1.35));
    L.set(0, app.plane.H + 0.4, 0);
    E.set(
      Math.cos(lens.orbit) * d * Math.cos(lens.tilt),
      app.plane.H + Math.sin(lens.tilt) * d + 0.5,
      Math.sin(lens.orbit) * d * Math.cos(lens.tilt),
    );
    k = 1 - Math.exp(-dt * 9);
  } else {
    L.copy(p).add({ x: 0, y: 2, z: 0 });
    E.copy(eye);
  }
  if (lens.snap) k = 1;
  look.lerp(L, k);
  eye.lerp(E, k);
  eye.y = Math.max(1.6 + strip.heightAt(eye.x, eye.z), eye.y);
  aimAt(p, dt);
}

// Point the camera, with any shaking on top
function aimAt(p, dt) {
  lens.snap = false;
  camera.position.copy(eye);
  if (lens.shake > 0.02 && !calm) {
    camera.position.x += (Math.random() - 0.5) * lens.shake;
    camera.position.y += (Math.random() - 0.5) * lens.shake;
  }
  lens.shake *= Math.exp(-dt * 4.5);
  camera.lookAt(look);
  strip.light.aim(p);
}
