// Gets things ready before they're needed, so the first tap, the first crash and the first look at the map don't freeze.
import { host, startLoading } from '../load.js';
import { app, stage } from '../state.js';
import * as THREE from 'three';
import { makeMap } from '../view/map.js';
import { buildLittlePlane } from '../view/plane/little.js';
import { warmEffects } from './effects.js';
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
export const firstPicture = () => translate(start.scene ?? strip.scene);

// One job at a time, each at a moment when nothing moves and nobody is touching the phone.
const jobs = [
  () => translate(strip.scene), // the page opens in the hangar, so the first look outside comes later
  () => translate(app.plane.root, strip.scene),
  () => translate(warmEffects(), strip.scene),
  () => (stage.map ??= makeMap()),
  () => {
    const plane = buildLittlePlane(app.design);
    stage.map.scene.add(plane.root);
    return translate(stage.map.scene).then(() => plane.dispose());
  },
];
export function getReady() {
  startLoading();
  setTimeout(async function check() {
    if (isQuiet() || app.mode === 'start') await jobs.shift()();
    if (jobs.length) setTimeout(check, 400);
  }, 400);
}
