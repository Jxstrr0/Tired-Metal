// The start page's view: your newest plane, out flying over the place it works.
import * as THREE from 'three';
import * as sim from '../sim/index.js';
import { app, lens } from '../state.js';
import { $ } from '../ui/sheet.js';
import { calm, clamp } from '../util.js';
import { camera, goToStrip, strip } from './stage.js';

const RADIUS = 230; // m, the wide circle it flies
const HEIGHT = 74; // m, clear of the trees and the mine
const SPEED = 38; // m/s, slow enough to admire
const LEAN = 0.3; // radians, into the turn
const LOOK_BACK = 0.62; // radians: the camera sits off the nose, so you see the plane coming

const at = new THREE.Vector3(),
  aim = new THREE.Vector3();

// Put the plane in the air. Coming back to the page from Settings or Help carries on where it was.
export function flyPast() {
  if (app.mode === 'start') return;
  const p = app.game.planes.at(-1),
    designing = app.route;
  if (sim.place(p?.route)) app.route = p.route; // over the place it works, just for the view
  goToStrip(p?.d, p?.mk, p?.tired);
  app.route = designing;
  const { plane } = app;
  plane.gearUp(0);
  plane.root.rotation.order = 'YXZ'; // turn first, then lean into the turn
  plane.root.rotation.x = -LEAN;
  app.mode = 'start';
  app.clock = 0;
  lens.orbit = lens.tilt = 0;
}

export function startTick(dt) {
  const { plane } = app;
  if (!calm) app.clock += dt;
  const turn = 0.55 + (app.clock * SPEED) / RADIUS, // how far around the circle
    swell = Math.sin(app.clock * 0.7);
  at.set(strip.len / 2 + Math.sin(turn) * RADIUS, HEIGHT + swell * 1.2, 60 + Math.cos(turn) * RADIUS);
  plane.root.position.copy(at);
  plane.root.rotation.y = turn;
  plane.bend(plane.span * (0.022 + swell * 0.004)); // the wings breathe a little
  plane.spin(20, dt);
  look(turn);
}

// Between the title and the buttons, wherever they end up on this phone.
function look(turn) {
  const W = innerWidth,
    H = innerHeight,
    top = $('#title')?.getBoundingClientRect().bottom ?? 0,
    bottom = ($('#doors') ?? $('#sheet')).getBoundingClientRect().top,
    middle = W >= 900 ? H / 2 : (top + bottom) / 2,
    { plane } = app,
    size = Math.max(plane.span, plane.L),
    around = turn + LOOK_BACK + lens.orbit + Math.sin(app.clock * 0.11) * 0.35;
  camera.aspect = W / H;
  camera.fov = W < H ? 46 : 36;
  const wide = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, // how much fits across, at 1 m
    d = (size * (W < H ? 1.2 : 1.9)) / wide;
  camera.setViewOffset(W, H, W >= 900 ? -W * 0.16 : 0, H / 2 - middle, W, H);
  camera.updateProjectionMatrix();
  const tilt = clamp(lens.tilt - 0.06, -0.35, 0.8);
  aim.copy(at).y += plane.H;
  // the nose points along +x when turn is 0
  camera.position.set(
    aim.x + Math.cos(around) * Math.cos(tilt) * d,
    aim.y + Math.sin(tilt) * d,
    aim.z - Math.sin(around) * Math.cos(tilt) * d,
  );
  camera.lookAt(aim);
  strip.sun.position.copy(at).add({ x: -40, y: 70, z: 45 });
  strip.sun.target.position.copy(at);
}
