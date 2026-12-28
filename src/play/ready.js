// Gets things ready before they're needed, so the first tap, the first crash and the first look at the map don't freeze.
import { ahead, host, startFetching, startLoading } from '../load.js';
import { app, stage } from '../state.js';
import * as THREE from 'three';
import { fetchHangar } from '../view/hangar.js';
import { place } from '../sim/places.js';
import { nextStep } from '../sim/step.js';
import { makeMap, mapSteps } from '../view/map.js';
import { buildLittlePlane } from '../view/plane/little.js';
import { loadJets, loadLater } from '../view/plane/models.js';
import { warmEffects } from './effects.js';
import { allTaken, pictureOf } from './portrait.js';
import { camera, renderer, strip } from './stage.js';
import { start } from './start.js';
import { drawRate, isQuiet, wakeView } from './wake.js';

host.upload = (texture) => (renderer.initTexture(texture), true);
host.wake = wakeView;
// In the air is when a stutter shows. Everywhere else the view stands still or sleeps. A storm can be over a place you haven't
// seen today, though, and a bare plain for the whole flight is worse than a stutter as it starts.
host.busy = () => !['start', 'bench', 'map', 'hangar', ''].includes(app.mode) && drawRate() > 0 && performance.now() - strip.newAt > 2500;

// The graphics chip has to translate each kind of paint before it can draw it. three.js can wait for that without
// freezing the page, so do it while the title is still up. Never wait long: drawing it anyway works too.
// three.js has its own way to wait (compileAsync), but that stops with an error if a plane or a place is thrown away meanwhile.
export async function translate(scene, lights) {
  const paints = [...renderer.compile(scene, camera, lights)],
    late = performance.now() + 4000,
    notYet = (paint) => renderer.properties.get(paint).currentProgram?.isReady() === false; // thrown away: nothing to wait for
  do await new Promise((go) => setTimeout(go, 10));
  while (performance.now() < late && paints.some(notYet));
}
// Only what you'll see first holds up the loading screen: the hangar, or the game itself if the page had to restart.
// The line is free meanwhile, so the hangar's pictures come down, then the airstrip's for a quick tap on First flight.
export function firstPicture() {
  startFetching();
  ahead(strip.pictures(place(app.route)));
  return translate(start.scene ?? strip.scene);
}

// The start page is in the hangar, so get the airstrip ready behind it. Then a tap on First flight doesn't freeze, and the
// ground's pictures come in early. It runs while the still picture of the hangar is up, where a stutter can't be seen.
// Shadows only get their paint when something is really drawn, so draw it once.
async function readyStrip() {
  const r = place(app.route);
  while (app.mode === 'start' && strip.ahead([r])) await breath();
  if (app.mode !== 'start') return; // you're already out there
  strip.set(r);
  await breath();
  await Promise.all([translate(strip.scene), translate(app.plane.root, strip.scene)]);
  if (app.mode !== 'start') return;
  const { root } = app.plane,
    home = root.parent,
    eye = camera.clone();
  eye.clearViewOffset();
  eye.position.set(30, 9, 30); // about where you stand before the first take-off
  eye.lookAt(0, 3, 0);
  strip.scene.add(root);
  renderer.setViewport(0, 0, 1, 1); // a dot is enough, and quick to fill
  renderer.render(strip.scene, eye);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
  home.add(root);
  renderer.render(start.scene, camera); // put the hangar back before anyone sees the dot
}
const breath = () => new Promise((go) => setTimeout(go, 30)); // lets a tap in

// One job at a time, each at a moment when nothing moves and nobody is touching the phone.
const jobs = [
  readyStrip,
  () => loadJets(),
  () => loadLater(),
  () => translate(warmEffects(), strip.scene),
  ...mapSteps,
  () => (stage.map ??= makeMap()),
  () => {
    const plane = buildLittlePlane(app.design);
    stage.map.scene.add(plane.root);
    return translate(stage.map.scene).then(() => plane.dispose());
  },
  () => app.game.planes.slice(0, 20).forEach(pictureOf), // side-on, for the lists. They take turns by themselves
  () => fetchHangar(),
  () => app.game.planes.length && nextStep(app.game), // tries hundreds of rough planes the first time, and remembers them
];
// Where the next flight may be: the place you're designing for, then wherever your planes go
const likely = () => [...new Set([app.route, ...app.game.planes.map((p) => p.route)])].map(place).filter(Boolean);

// True once there's nothing left to do, side-on pictures too. From then on, a view where nothing moves costs nothing.
let done = false;
export const allReady = () => done && allTaken();

export function getReady() {
  startLoading();
  setTimeout(async function check() {
    if (isQuiet() || app.mode === 'start') {
      if (jobs.length) await jobs.shift()();
      else done = !strip.ahead(likely());
    }
    setTimeout(check, done ? 3000 : 400);
  }, 100);
}
