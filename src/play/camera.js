// Where the camera goes in each mode. It leaves room for the sheet at the bottom of the screen.
import { camera, strip } from './stage.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { sheet } from '../ui/sheet.js';
import { calm, clamp } from '../util.js';

let sway = 0; // the slow drift over the map

const look = new THREE.Vector3();

const eye = new THREE.Vector3(-20, 8, 20);

export function moveCamera(dt) {
  const W = innerWidth,
    H = innerHeight,
    wide = W >= 900,
    sh = sheet.offsetHeight,
    onMap = app.mode === 'map' || app.mode === 'year';
  camera.aspect = W / H;
  const px = wide && sh ? 460 : 0,
    py = wide ? 0 : sh;
  camera.fov = onMap ? 40 : W < H ? 50 : 40;
  camera.clearViewOffset();
  camera.setViewOffset(W, H, -px / 2, py / 2 - (onMap ? 0 : 18), W, H);
  camera.updateProjectionMatrix();
  if (onMap) {
    const f = clamp(
      1.25 * (H / Math.max(260, H - py)) * Math.max(1, 0.62 / (W / Math.max(260, H - py))) * 0.68,
      0.8,
      2.3,
    );
    sway += dt * 0.1;
    camera.position.set(Math.sin(sway) * 0.6, 27 * f, 25 * f);
    camera.lookAt(0, 0, -2.6);
    return;
  }
  let L = new THREE.Vector3(),
    E = new THREE.Vector3(),
    k = 1 - Math.exp(-dt * 5);
  const p = app.plane.root.position;
  if (app.mode === 'bench') {
    lens.orbit += lens.spinIdle * dt;
    const vis = wide ? 1 : (H - py) / H,
      d =
        ((wide ? 1.75 : 1.17) *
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
    E.set(p.x - 30 + app.clock * 1.6, 8, 24 - app.clock);
  } else if (app.mode === 'climb') {
    L.copy(p).add({ x: 3, y: 2, z: 0 });
    E.set(p.x - 36 + app.clock * 3, p.y + 3, 26);
    k = 1 - Math.exp(-dt * 7);
  } else if (app.mode === 'pull' || app.mode === 'storm') {
    const a = app.flight.head + 3.5 + (app.mode === 'storm' ? 2.2 : 0),
      d = Math.max(26, app.plane.span * 1.55);
    L.copy(p);
    E.set(p.x + Math.cos(a) * d, p.y + 7, p.z + Math.sin(a) * d);
    k = 1 - Math.exp(-dt * 10);
  } else if (app.mode === 'fall') {
    L.copy(p);
    E.set(p.x - Math.cos(app.flight.head) * 44, Math.max(9, p.y + 12), p.z - Math.sin(app.flight.head) * 44);
    k = 1 - Math.exp(-dt * 4);
  } else if (app.mode === 'slide') {
    L.set(p.x + 6, 3, p.z);
    E.set(p.x - 26, 11, 27);
  } else {
    L.copy(p).add({ x: 0, y: 2, z: 0 });
    E.copy(eye);
  }
  if (lens.snap) {
    k = 1;
    lens.snap = false;
  }
  if (app.mode === 'pull' || app.mode === 'climb' || app.mode === 'roll' || app.mode === 'storm') {
    const v = p.clone().sub(app.flight.last || p);
    eye.add(v);
    look.add(v);
  }
  app.flight.last = p.clone();
  look.lerp(L, k);
  eye.lerp(E, k);
  eye.y = Math.max(1.6, eye.y);
  camera.position.copy(eye);
  if (lens.shake > 0.02 && !calm) {
    camera.position.x += (Math.random() - 0.5) * lens.shake;
    camera.position.y += (Math.random() - 0.5) * lens.shake;
  }
  lens.shake *= Math.exp(-dt * 4.5);
  camera.lookAt(look);
  strip.sun.position.copy(p).add({ x: -40, y: 70, z: 45 });
  strip.sun.target.position.copy(p);
}
