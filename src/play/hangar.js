// The hangar at night: one plane of the fleet, a torch, and a camera that can lean in on any spot.
// The crack card uses it to show you the damage.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { camera, setPlane } from './stage.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { say, sheet, tags } from '../ui/sheet.js';
import { clamp } from '../util.js';
import { axes, dress } from '../view/cracks.js';
import { makeHangar } from '../view/hangar.js';
import { spotsOf } from '../view/spots.js';

export const hangar = {
  scene: null, // only there while you're in it
  p: null, // the plane from the fleet that's standing there
  spots: [],
  near: null, // where the camera is leaning in: { at, out, from, view }
};
let hall, marks;
const eye = new THREE.Vector3(),
  look = new THREE.Vector3();

// You walk in from the side that `facing` (a spot id) is on, and the camera glides from there.
export function goToHangar(p, facing = 'R') {
  leaveHangar();
  setPlane(p.d, p.mk, p.tired);
  hall = makeHangar(Math.max(app.plane.span, app.plane.L));
  hall.scene.add(app.plane.root);
  app.plane.root.rotation.set(0, 0, 0);
  Object.assign(hangar, { scene: hall.scene, p, spots: spotsOf(app.plane), near: null });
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
  marks.undress();
  app.plane.root.removeFromParent();
  hall.dispose();
  hall = marks = hangar.scene = hangar.p = null;
  camera.near = 0.3;
}
// Draw the cracks and repairs again, after one of them changed.
export function showMarks() {
  marks?.undress();
  const { p, spots } = hangar;
  marks = dress(app.plane, p, { spots, t: sim.ageing(app.game, p.d) });
}

// Bring the camera up close to a spot. `view` is how far away it stops, in metres.
export function leanIn(spotId, view) {
  const spot = hangar.spots.find((s) => s.id === spotId);
  if (!spot) return;
  const { at, z } = axes(spot),
    from = eye.clone().sub(at).normalize();
  hangar.near = { at, out: z, from, view: view ?? spot.view ?? 2.6 };
}

export function hangarTick(dt) {
  const W = innerWidth,
    H = innerHeight,
    wide = W >= 900,
    py = wide ? 0 : sheet.offsetHeight,
    seen = wide ? 1 : (H - py) / H, // how much of the screen the sheet leaves
    size = Math.max(app.plane.span, app.plane.L),
    { near } = hangar,
    toLook = new THREE.Vector3(0, app.plane.H * 0.9, 0),
    toEye = new THREE.Vector3();
  if (near) {
    const far = near.view / Math.sqrt(Math.max(0.45, seen));
    toLook.copy(near.at);
    toEye.copy(near.out).multiplyScalar(0.85).addScaledVector(near.from, 0.55).setLength(far).add(near.at);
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
  camera.near = 0.1; // close enough to lean right in
  camera.setViewOffset(W, H, wide ? -230 : 0, py / 2, W, H);
  camera.position.copy(eye);
  camera.lookAt(look);
  camera.updateProjectionMatrix();

  const { torch } = hall;
  torch.position.copy(eye).y += 0.3;
  torch.target.position.copy(look);
  torch.angle = clamp(near ? 0.36 : 0.2, 0.1, 0.5);
  torch.intensity = near ? 2.4 : 2;
}
