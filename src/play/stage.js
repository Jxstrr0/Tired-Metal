// The 3D stage: the renderer, the camera, the airstrip and the plane standing on it.
import * as sim from '../sim/index.js';
import * as sound from '../sound.js';
import { cut } from './cut.js';
import { clearBits } from './effects.js';
import { wakeView } from './wake.js';
import { app, lens } from '../state.js';
import * as THREE from 'three';
import { $, say, tags } from '../ui/sheet.js';
import { buildPlane } from '../view/plane.js';
import { setUpRenderer } from '../view/light.js';
import { makeStrip } from '../view/strip.js';

export const renderer = new THREE.WebGLRenderer({
  canvas: $('#c'),
  antialias: true,
  powerPreference: 'high-performance',
});

export const sharpest = () => Math.min(2, devicePixelRatio);

export const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 6000);

renderer.setPixelRatio(sharpest()); // pace.js lowers it if the phone can't keep up
setUpRenderer(renderer);

export const strip = makeStrip();
// How high the land is there. The pieces of a plane need it.
export const ground = (x, z) => strip.heightAt(x, z);

export function setShadowSize(n) {
  const { shadow } = strip.light.sun;
  if (shadow.mapSize.x === n) return;
  shadow.mapSize.set(n, n);
  shadow.map?.dispose();
  shadow.map = null; // three.js makes a new one of this size
}

// Swap the plane on the strip for one built from this design.
// `paint` is for another airline's plane: { colors, name }.
export function setPlane(d = app.design, mk = app.game.mk + 1, tired = 0, paint) {
  clearTimeout(soon);
  soon = 0;
  wakeView();
  app.plane?.dispose();
  app.plane = buildPlane(d, mk, tired, paint);
  sound.setEngines(app.plane.sounds);
  strip.scene.add(app.plane.root);
  app.plane.root.position.set(0, 0, 0);
  fitShadow();
}

// For a slider: shows your design as it is a moment from now. The phone gets as long a rest between planes as each one
// took to build, so the slider and its numbers keep up with your thumb.
let soon = 0,
  took = 0;
export function setPlaneSoon() {
  soon ||= setTimeout(() => {
    const start = performance.now();
    setPlane();
    took = Math.min(150, performance.now() - start);
  }, took);
}

// The sun only draws shadows in a square around the plane. Make it big enough for the widest ones.
function fitShadow() {
  strip.light.aim(app.plane.root.position, Math.max(26, Math.max(app.plane.span, app.plane.L) * 0.62));
}

// Back to the airstrip, in good weather, at the place you're designing for.
export function goToStrip(d = app.design, mk, tired) {
  cut();
  tags.innerHTML = '';
  lens.zoom = 1;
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
