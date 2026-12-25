// Gets things ready before they're needed, so the first tap, the first crash and the first look at the map don't freeze.
import { host, startLoading } from '../load.js';
import { app, stage } from '../state.js';
import * as THREE from 'three';
import { fetchHangar } from '../view/hangar.js';
import { makeMap } from '../view/map.js';
import { buildLittlePlane } from '../view/plane/little.js';
import { loadJets } from '../view/plane/models.js';
import { warmEffects } from './effects.js';
import { camera, renderer, strip } from './stage.js';
import { drawRate, isQuiet, wakeView } from './wake.js';

host.upload = (texture) => (renderer.initTexture(texture), true);
host.wake = wakeView;
// In the air is when a stutter shows. Everywhere else the view stands still or sleeps. A storm can be over a place you haven't
// seen today, though, and a bare plain for the whole flight is worse than a stutter as it starts.
host.busy = () => !['start', 'bench', 'map', 'hangar', ''].includes(app.mode) && drawRate() > 0 && performance.now() - strip.newAt > 2500;

// The graphics chip has to translate each kind of paint before it can draw it. three.js can wait for that without
// freezing the page, so do it while the title is still up. Never wait long: drawing it anyway works too.
const translate = (scene, lights) =>
  Promise.race([
    renderer.compileAsync(scene, camera, lights).catch(() => {}),
    new Promise((go) => setTimeout(go, 4000)),
  ]);
export const firstPicture = () => translate(strip.scene);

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
  () => fetchHangar(),
];
export function getReady() {
  startLoading();
  setTimeout(async function check() {
    if (isQuiet() || app.mode === 'start') await jobs.shift()();
    if (jobs.length) setTimeout(check, 400);
  }, 400);
}
