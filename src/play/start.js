// The start page's view: your newest plane, parked in the hangar. Until the hall's own pictures have arrived, a still of it
// (#still, also behind the loading screen) stands in front. It was taken from the same spot, so then the plane fades in and
// nothing else moves. The buttons work all along.
import * as THREE from 'three';
import { first, parts, picture } from '../load.js';
import * as sound from '../sound.js';
import { app, lens } from '../state.js';
import { $, say, tags } from '../ui/sheet.js';
import { calm, clamp } from '../util.js';
import { homeView, makeHangar } from '../view/hangar.js';
import { cut } from './cut.js';
import { camera, setPlane, strip } from './stage.js';

const DRIFT = 0.07; // radians, the slow walk from side to side
const TURN = 0.5; // radians, how far a thumb can turn the view before it meets a wall
const ROOF = 1.36; // radians from straight up, as high as it can go
const MARGIN = 1.08; // room left beside the wings when they're turned to face you
const PICTURES = ['hangar', 'hangar-floor', 'hangar-around'].map((name) => `textures/world/${name}.webp`);
const PATIENCE = 8000; // ms. With no signal the still goes anyway, and there's a plain dark hall
const FADE = 500; // ms, as in css/menu.css

export const start = { scene: null }; // only there while you're on the page
let hall,
  still = false, // the camera stays put until the still picture has faded
  slide = [0, 0]; // how far the picture has moved to make room for the words, in pixels: across (on a wide screen) and down
const from = new THREE.Vector3(),
  look = new THREE.Vector3(),
  spot = new THREE.Spherical();

// Park the plane. Coming back to the page from Settings or Help carries on where it was.
export function parkInHangar() {
  if (app.mode === 'start') return;
  leaveStart();
  cut();
  const p = app.game.planes.at(-1);
  setPlane(p?.d, p?.mk, p?.tired);
  hall = makeHangar(size());
  strip.indoors(true);
  hall.scene.add(app.plane.root);
  start.scene = hall.scene;
  tags.innerHTML = '';
  say('');
  sound.engine(0);
  app.mode = 'start';
  app.clock = 0;
  slide = [0, 0];
  Object.assign(lens, { orbit: 0, tilt: 0, zoom: 1 });
  uncover(hall);
}

// Take the still away once there's something as good behind it.
async function uncover(mine) {
  still = true;
  $('#still').classList.remove('gone');
  first(PICTURES);
  const arrived = [parts('models/hangar.bin.gz'), ...PICTURES.map((path) => new Promise((then) => picture(path, { then })))];
  while ($('#boot')) await pause(100); // pictures only start coming once the game can be played
  await Promise.race([Promise.all(arrived).catch(() => {}), pause(PATIENCE)]);
  await pause(100); // it has to be drawn once
  if (hall !== mine) return;
  $('#still').classList.add('gone');
  await pause(FADE);
  if (hall === mine) still = false;
}
const pause = (ms) => new Promise((go) => setTimeout(go, ms));

// Call it before going anywhere else. It does nothing if you weren't on the start page.
export function leaveStart() {
  $('#still').classList.add('gone');
  if (!hall) return;
  cut();
  app.plane.root.removeFromParent();
  hall.dispose();
  strip.indoors(false);
  hall = start.scene = null;
  Object.assign(lens, { orbit: 0.62, tilt: 0.12 }); // where the design screen looks from
}

const size = () => Math.max(app.plane.span, app.plane.L);

export function startTick(dt) {
  if (!calm && !still) app.clock += dt;
  const W = innerWidth,
    H = innerHeight,
    wide = W >= 900,
    view = homeView(size());
  lens.orbit = clamp(lens.orbit, -TURN, TURN);
  // The same camera as the still, then turned by your thumb and the drift
  look.copy(view.look);
  spot.setFromVector3(from.subVectors(view.eye, look));
  spot.theta -= lens.orbit + Math.sin(app.clock * 0.16) * DRIFT;
  spot.phi = clamp(spot.phi - Math.max(0, lens.tilt - 0.04), ROOF, spot.phi);
  spot.radius += stepBack(spot, view.fov, W / H) * THREE.MathUtils.smoothstep(Math.abs(lens.orbit), 0, TURN * 0.7); // none at rest, to match the still
  camera.position.setFromSpherical(spot).add(look);
  camera.lookAt(look);
  camera.aspect = W / H;
  camera.fov = view.fov;
  camera.clearViewOffset();
  camera.updateMatrixWorld();
  const to = [wide ? W * 0.1 : 0, middle(wide) - planeAt(H)];
  if (!still) slide = slide.map((at, i) => (calm ? to[i] : at + (to[i] - at) * (1 - Math.exp(-dt * 2.5))));
  camera.setViewOffset(W, H, -slide[0], -slide[1], W, H);
  hall.show(camera);
}

// How much farther off the camera has to be to get both wingtips, the nose and the tail in
function stepBack({ theta, radius }, fov, aspect) {
  const { span, L } = app.plane,
    half = (Math.tan((fov * Math.PI) / 360) * aspect) / MARGIN;
  let more = 0;
  for (const [x, z] of [[L / 2, 0], [-L / 2, 0], [0, span / 2], [0, -span / 2]]) {
    const across = Math.abs(x * Math.cos(theta) - z * Math.sin(theta)),
      closer = x * Math.sin(theta) + z * Math.cos(theta);
    more = Math.max(more, across / half + closer - radius);
  }
  return more;
}

// The middle of the space between the title and the buttons, wherever they end up on this phone. Settings and Help have
// neither, so there it's what the panel leaves. On a wide screen the title is beside the plane, not above it.
const middle = (wide) =>
  (((!wide && $('#sheet .title')?.getBoundingClientRect().bottom) || 0) + ($('#doors') ?? $('#sheet')).getBoundingClientRect().top) / (wide ? 1.7 : 2);
// and how far down the screen the plane is
const planeAt = (H) => ((1 - from.set(0, app.plane.H, 0).project(camera).y) / 2) * H;
