// The 3D stage: the renderer, the camera, the airstrip and the plane standing on it.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { clearBits } from './effects.js';
import { wakeView } from './wake.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { $, say, tags } from '../ui/sheet.js';
import { buildPlane } from '../view/plane.js';
import { makeStrip } from '../view/strip.js';

export const renderer = new THREE.WebGLRenderer({
  canvas: $('#c'),
  antialias: true,
  powerPreference: 'high-performance',
});

export const sharpest = () => Math.min(2, devicePixelRatio);

export const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 6000);

renderer.setPixelRatio(sharpest()); // pace.js lowers it if the phone can't keep up
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;

export const strip = makeStrip();

// Swap the plane on the strip for one built from this design.
// `paint` is for another airline's plane: { colors, name }.
export function setPlane(d = app.design, mk = app.game.mk + 1, tired = 0, paint) {
  wakeView();
  app.plane?.dispose();
  app.plane = buildPlane(d, mk, tired, paint);
  sound.setEngines(app.plane.sounds);
  strip.scene.add(app.plane.root);
  app.plane.root.position.set(0, 0, 0);
  fitShadow();
}

// The sun only draws shadows in a square around the plane. Make it big enough for the widest ones.
function fitShadow() {
  const half = Math.max(26, Math.max(app.plane.span, app.plane.L) * 0.62),
    view = strip.sun.shadow.camera;
  Object.assign(view, { left: -half, right: half, top: half, bottom: -half });
  view.updateProjectionMatrix();
}

// Back to the airstrip, in good weather, at the place you're designing for.
export function goToStrip(d = app.design, mk, tired) {
  tags.innerHTML = '';
  strip.weather(false);
  clearBits();
  strip.set(sim.place(app.route));
  setPlane(d, mk, tired);
  app.plane.bend((-0.012 * d.span) / 2);
  say('');
  sound.engine(0);
  lens.snap = true;
}

addEventListener('resize', fitScreen);

export function fitScreen() {
  wakeView();
  renderer.setSize(innerWidth, innerHeight, false);
  lens.snap = true;
}
