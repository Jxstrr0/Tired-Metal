// Gets things ready before they're needed, so the first tap, the first crash and the first look at the map don't freeze.
import { host, startLoading } from '../load.js';
import { app, stage } from '../state.js';
import * as THREE from 'three';
import { place } from '../sim/places.js';
import { makeMap } from '../view/map.js';
import { buildLittlePlane } from '../view/plane/little.js';
import { loadJets } from '../view/plane/models.js';
import { warmEffects } from './effects.js';
import { allTaken, pictureOf } from './portrait.js';
import { camera, renderer, strip } from './stage.js';
import { start } from './start.js';
import { drawRate, isQuiet, wakeView } from './wake.js';

host.upload = (texture) => (renderer.initTexture(texture), true);
host.wake = wakeView;
// In the air is when a stutter shows. Everywhere else the view stands still or sleeps.
host.busy = () => !['start', 'bench', 'map', 'hangar', ''].includes(app.mode) && drawRate() > 0;

// The graphics chip has to translate each kind of paint before it can draw it. three.js can wait for that without
// freezing the page, so do it while the title is still up. Never wait long: drawing it anyway works too.
const translate = (scene, lights) =>
  Promise.race([
    renderer.compileAsync(scene, camera, lights).catch(() => {}),
    new Promise((go) => setTimeout(go, 4000)),
  ]);
// The start page is in the hangar, so dress the airstrip and get it ready behind the loading screen too. Then a quick tap on
// First flight doesn't freeze, and the ground's pictures come in while you're still on the start page. Shadows only get
// their paint when something is really drawn, so draw it once. The hangar goes on top.
export async function firstPicture() {
  const { root } = app.plane;
  strip.set(place(app.route));
  await Promise.all([translate(start.scene ?? strip.scene), translate(strip.scene), translate(root, strip.scene)]);
  const home = root.parent;
  strip.scene.add(root);
  camera.position.set(30, 9, 30); // about where you stand before the first take-off
  camera.lookAt(0, 3, 0);
  renderer.setViewport(0, 0, 1, 1); // a dot is enough, and quick to fill
  renderer.render(strip.scene, camera);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
  home.add(root);
}

// One job at a time, each at a moment when nothing moves and nobody is touching the phone.
const jobs = [
  () => loadJets(),
  () => translate(warmEffects(), strip.scene),
  () => (stage.map ??= makeMap()),
  () => {
    const plane = buildLittlePlane(app.design);
    stage.map.scene.add(plane.root);
    return translate(stage.map.scene).then(() => plane.dispose());
  },
  () => app.game.planes.slice(0, 20).forEach(pictureOf), // side-on, for the lists. They take turns by themselves
];
// True once it's all done, side-on pictures too. From then on, a view where nothing moves costs nothing.
export const allReady = () => !jobs.length && allTaken();

export function getReady() {
  startLoading();
  setTimeout(async function check() {
    if (isQuiet() || app.mode === 'start') await jobs.shift()();
    if (jobs.length) setTimeout(check, 400);
  }, 400);
}
