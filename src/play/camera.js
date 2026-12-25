// Where the camera goes in each mode. It leaves room for the sheet at the bottom of the screen.
import { camera, strip } from './stage.js';
import { app, lens, stage } from '../state.js';
import * as THREE from 'three';
import { sheet } from '../ui/sheet.js';
import { calm } from '../util.js';

const look = new THREE.Vector3();

const eye = new THREE.Vector3(-20, 8, 20);

// The part of the screen the panel covers. When the panel changes size this follows smoothly, so the view slides instead
// of jumping.
const covered = { left: 0, bottom: 0 };
let placed = false;
export function room(dt) {
  const wide = innerWidth >= 900,
    tall = sheet.offsetHeight,
    k = !placed || calm ? 1 : 1 - Math.exp(-dt * 11);
  placed = true;
  covered.left += ((wide && tall ? 460 : 0) - covered.left) * k;
  covered.bottom += ((wide ? 0 : tall) - covered.bottom) * k;
  return covered;
}

export function moveCamera(dt) {
  const W = innerWidth,
    H = innerHeight,
    wide = W >= 900,
    sh = sheet.offsetHeight,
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
  const p = app.plane.root.position,
    size = Math.max(1, Math.max(app.plane.span, app.plane.L) / 26); // stand farther back from a big plane
  if (app.mode === 'bench') {
    lens.orbit += lens.spinIdle * dt;
    const vis = wide ? 1 : (H - py) / H,
      d =
        (lens.zoom *
          (wide ? 1.75 : 1.17) *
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
  } else if (app.mode === 'roll') {
    L.copy(p).add({ x: 7, y: 4, z: 0 });
    E.set(p.x - (30 - app.clock * 1.6) * size, 8 * size, (24 - app.clock) * size);
  } else if (app.mode === 'climb' || app.mode === 'ridge') {
    L.copy(p).add({ x: 3, y: 2, z: 0 });
    E.set(p.x - (36 - app.clock * 3) * size, p.y + 3 * size, 26 * size);
    k = 1 - Math.exp(-dt * 7);
  } else if (['pull', 'storm', 'out'].includes(app.mode)) {
    const a = app.flight.head + 3.5 + (app.mode === 'storm' ? 2.2 : 0),
      d = Math.max(26, app.plane.span * 1.55);
    L.copy(p);
    E.set(p.x + Math.cos(a) * d, p.y + 7, p.z + Math.sin(a) * d);
    k = 1 - Math.exp(-dt * 10);
  } else if (app.mode === 'fall') {
    L.copy(p);
    const back = 44 * size;
    E.set(p.x - Math.cos(app.flight.head) * back, Math.max(9, p.y + 12 * size), p.z - Math.sin(app.flight.head) * back);
    k = 1 - Math.exp(-dt * 4);
  } else if (['slide', 'sink', 'overrun', 'splash'].includes(app.mode)) {
    L.set(p.x + 6, 3, p.z);
    E.set(p.x - 26 * size, 11 * size, 27 * size);
  } else {
    L.copy(p).add({ x: 0, y: 2, z: 0 });
    E.copy(eye);
  }
  if (lens.snap) {
    k = 1;
    lens.snap = false;
  }
  if (['pull', 'climb', 'roll', 'storm', 'out', 'ridge', 'overrun'].includes(app.mode)) {
    const v = p.clone().sub(app.flight.last || p);
    eye.add(v);
    look.add(v);
  }
  app.flight.last = p.clone();
  look.lerp(L, k);
  eye.lerp(E, k);
  eye.y = Math.max(1.6 + strip.heightAt(eye.x, eye.z), eye.y);
  camera.position.copy(eye);
  if (lens.shake > 0.02 && !calm) {
    camera.position.x += (Math.random() - 0.5) * lens.shake;
    camera.position.y += (Math.random() - 0.5) * lens.shake;
  }
  lens.shake *= Math.exp(-dt * 4.5);
  camera.lookAt(look);
  strip.light.aim(p);
}
