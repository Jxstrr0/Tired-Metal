// The hangar at night: one plane of the fleet, a torch, and a camera that can lean in on any spot.
// The crack card uses it to show you the damage, and the inspection to let you hunt for it.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { room } from './camera.js';
import { cut } from './cut.js';
import { camera, setPlane, strip } from './stage.js';
import { wakeView } from './wake.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { covers, say, tags } from '../ui/sheet.js';
import { beside, clamp } from '../util.js';
import { axes, dress, skins } from '../view/cracks.js';
import { makeHangar } from '../view/hangar.js';

export const hangar = {
  scene: null, // only there while you're in it
  p: null, // the plane from the fleet that's standing there
  bright: false, // the lamps are up, so you don't need the torch
  spots: [],
  near: null, // where the camera is leaning in: { at, dir, view, start }
  scuffs: [], // spots with a harmless scratch, so not every mark is a crack
  onTap: null, // called with what the thumb hit: { point, face, object }. Only the inspection listens.
};
let hall, marks, targets, lit;
let rings = []; // the ripples where you knocked
let soon = null; // { t, fn }: something about to happen
const eye = new THREE.Vector3(),
  look = new THREE.Vector3();

// You walk in from the side that `facing` (a spot id) is on, and the camera glides from there.
// `lamps` is how bright they burn. The factory turns them up.
export function goToHangar(p, facing = 'R', lamps = 0.55) {
  cut();
  leaveHangar();
  setPlane(p.d, p.mk, p.tired, p.paint); // only a plane you sold has its own paint
  hall = makeHangar(Math.max(app.plane.span, app.plane.L), { lamps }); // dim, so the torch matters
  strip.indoors(true);
  hall.scene.add(app.plane.root);
  app.plane.root.rotation.set(0, 0, 0);
  Object.assign(hangar, { scene: hall.scene, p, bright: lamps >= 1, spots: app.plane.spots, near: null, scuffs: [], onTap: null });
  app.plane.root.updateWorldMatrix(true, true);
  targets = app.plane.pickables;
  lit = null;
  showMarks();
  tags.innerHTML = '';
  say('');
  sound.engine(0);
  app.mode = 'hangar';
  const size = Math.max(app.plane.span, app.plane.L);
  eye.set(size * 0.5, size * 0.32, size * (facing.endsWith('L') && facing !== 'doorL' ? -0.6 : 0.6));
  look.set(0, app.plane.H, 0);
}
// Call it whenever you go somewhere else. It does nothing if you weren't in the hangar.
export function leaveHangar() {
  if (!hall) return;
  cut();
  marks.undress();
  rings.forEach((o) => o.material.dispose());
  rings = [];
  soon = null;
  app.plane.root.removeFromParent();
  hall.dispose();
  strip.indoors(false);
  hall = marks = hangar.scene = hangar.p = null;
  camera.near = 0.3;
}
// Draw the cracks and repairs again, after one of them changed.
export function showMarks() {
  marks?.undress();
  const { p, spots, scuffs } = hangar;
  marks = dress(app.plane, p, { spots, scuffs, targets, t: sim.ageing(app.game, p.d) });
  wakeView();
}

// Which way to look from: a bit toward where you were standing, unless another part of the plane is in the way.
function clearView(at, out, from, view) {
  const side = from.clone().addScaledVector(out, -from.dot(out)), // only the part along the skin
    turned = side.clone().cross(out),
    parts = skins(app.plane),
    from0 = at.clone().addScaledVector(out, 0.25);
  const ways = [
    [0.55, 0],
    [0, 0],
    [-0.55, 0],
    [0, 0.7],
    [0, -0.7],
    [1.2, 0],
    [-1.2, 0],
  ].map(([a, b]) => out.clone().addScaledVector(side, a).addScaledVector(turned, b).normalize());
  const clear = (dir) => {
    ray.set(from0, dir);
    ray.far = view * 1.3;
    const blocked = ray.intersectObjects(parts, false).length;
    ray.far = Infinity;
    return !blocked && at.y + dir.y * view > 0.35; // and not under the floor
  };
  return ways.find(clear) ?? ways[0];
}

// Bring the camera up close to a spot. `near` under 1 gets closer than usual.
export function leanIn(spotId, near = 1) {
  const spot = hangar.spots.find((s) => s.id === spotId);
  if (!spot) return;
  const { at, z } = axes(spot),
    from = eye.clone().sub(at).normalize();
  leanTo(at, z, from, spot.view * near);
}
function leanTo(at, out, from, view) {
  hangar.near = { at, dir: clearView(at, out, from, view), view, start: at.clone() };
  wakeView();
}
export function stepBack() {
  hangar.near = null;
  wakeView();
}
// The spot closest to a point, and how far off it is in metres.
export function nearestSpot(point) {
  let best = null;
  for (const spot of hangar.spots) {
    const gap = axes(spot).at.distanceTo(point);
    if (!best || gap < best.gap) best = { spot, gap };
  }
  return best;
}
// Lean in where the thumb landed. Close to a weak place it lines you up, so a thumb needn't be exact. Returns that spot, if any.
export function leanInAt(hit) {
  const near = nearestSpot(hit.point),
    spot = near && near.gap < near.spot.view * 0.4 ? near.spot : null;
  if (spot) leanIn(spot.id);
  else {
    const from = eye.clone().sub(hit.point).normalize(),
      out = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (out.dot(from) < 0) out.negate();
    leanTo(hit.point.clone(), out, from, 2.8);
  }
  return spot;
}
const RING = new THREE.RingGeometry(0.8, 1, 28);
// A ripple where you knocked: white where it rang, orange where it went thud.
export function ripple(point, dull) {
  const o = new THREE.Mesh(
    RING,
    new THREE.MeshBasicMaterial({ color: dull ? '#ff8a2a' : '#ffffff', transparent: true, side: 2, depthTest: false }),
  );
  o.position.copy(point);
  o.lookAt(camera.position);
  o.userData.age = 0;
  hall.scene.add(o);
  rings.push(o);
  wakeView();
}
// Do something in `t` seconds, unless you've left the hangar by then.
export const soonDo = (t, fn) => (soon = { t, fn });

// ---- one thumb ----
const ray = new THREE.Raycaster();
function under(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  return ray.intersectObjects(targets, false)[0];
}
export function tapHangar(x, y) {
  const hit = hangar.onTap && under(x, y);
  if (hit) hangar.onTap(hit);
}
// Drag to walk around the plane, or to slide along the skin once you've leaned in. The torch follows your thumb.
export function dragHangar(x, y, dx, dy) {
  const { near } = hangar;
  if (!near) {
    lens.orbit += dx * 0.009;
    lens.tilt = clamp(lens.tilt + dy * 0.006, -0.02, 1.35);
    lit = under(x, y)?.point ?? lit;
    return;
  }
  const k = near.view * 0.0026,
    move = new THREE.Vector3(-dx * k, dy * k, 0).applyQuaternion(camera.quaternion);
  near.at.add(move).sub(near.start).clampLength(0, 1.3).add(near.start);
}

export function hangarTick(dt) {
  const W = innerWidth,
    H = innerHeight,
    wide = beside(),
    py = wide ? 0 : covers(),
    seen = wide ? 1 : (H - py) / H, // how much of the screen the sheet leaves
    size = Math.max(app.plane.span, app.plane.L),
    { near } = hangar,
    toLook = new THREE.Vector3(0, app.plane.H * 0.9, 0),
    toEye = new THREE.Vector3();
  if (near) {
    const far = near.view / Math.sqrt(Math.max(0.45, seen));
    toLook.copy(near.at);
    toEye.copy(near.dir).multiplyScalar(far).add(near.at);
  } else {
    const far = ((W < H ? 0.8 / Math.max(0.42, (W / H) * 1.05) : 0.86) * size) / Math.sqrt(Math.max(0.5, seen * 1.35));
    toEye.set(
      Math.cos(lens.orbit) * Math.cos(lens.tilt),
      Math.sin(lens.tilt),
      Math.sin(lens.orbit) * Math.cos(lens.tilt),
    );
    toEye.multiplyScalar(far).add(toLook);
  }
  toEye.y = Math.max(0.35, toEye.y);
  const k = 1 - Math.exp(-dt * (near ? 3.5 : 6));
  eye.lerp(toEye, k);
  look.lerp(toLook, k);

  camera.aspect = W / H;
  camera.fov = W < H ? 50 : 40;
  camera.near = clamp(eye.distanceTo(look) * 0.02, 0.1, 0.6); // close enough to lean right in
  const { left, bottom } = room(dt);
  camera.setViewOffset(W, H, -left / 2, bottom / 2, W, H);
  camera.position.copy(eye);
  camera.lookAt(look);
  camera.updateProjectionMatrix();

  const { torch } = hall;
  torch.position.copy(eye).y += 0.3;
  torch.target.position.lerp(near || !lit ? look : lit, k);
  torch.angle = clamp(near ? 0.36 : 0.2, 0.1, 0.5);
  torch.intensity = hangar.bright ? 0 : near ? 2.4 : 2;

  hall.show(camera);

  for (const o of rings) {
    o.userData.age += dt;
    o.scale.setScalar(0.05 + o.userData.age * 0.8);
    o.material.opacity = Math.max(0, 1 - o.userData.age / 0.6);
  }
  rings = rings.filter((o) => {
    if (o.userData.age < 0.6) return true;
    o.removeFromParent();
    o.material.dispose();
  });
  if (soon && (soon.t -= dt) <= 0) {
    const { fn } = soon;
    soon = null;
    fn();
  }
}
