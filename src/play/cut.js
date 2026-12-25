// Moves from one view to another with a quick fade, instead of a jump. The old view stays up as a still picture while the
// new one is drawn under it, so it costs one extra frame and nothing after that.
import { camera, renderer } from './stage.js';

const FADE = 280; // ms
let shown = null, // what was drawn last
  waiting = false; // a still is up, and the new view hasn't been drawn yet
let still, pen;

function makeStill() {
  still = document.createElement('canvas');
  pen = still.getContext('2d');
  Object.assign(still.style, { opacity: 0, pointerEvents: 'none' });
  still.setAttribute('aria-hidden', 'true');
  renderer.domElement.after(still);
}

// Call it before you change anything in the view: move the plane, build another, leave the hangar.
export function cut() {
  if (!shown || waiting || window.TM?.skip) return;
  if (!still) makeStill();
  renderer.render(shown, camera); // a canvas forgets its picture after each frame, so draw it once more
  if (still.width !== innerWidth || still.height !== innerHeight)
    Object.assign(still, { width: innerWidth, height: innerHeight });
  pen.drawImage(renderer.domElement, 0, 0, innerWidth, innerHeight);
  still.getAnimations().forEach((a) => a.cancel());
  still.animate({ opacity: [1, 0] }, { duration: FADE, easing: 'ease-out' });
  waiting = true;
}

// Every frame goes through here.
export function draw(scene) {
  if (shown && shown !== scene) cut();
  renderer.render(scene, camera);
  shown = scene;
  waiting = false;
}
