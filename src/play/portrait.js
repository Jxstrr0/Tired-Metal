// Side-on pictures of planes, for the lists, the slider and the yearly report. Each is taken once with the game's own
// renderer, off the screen, and kept as a small picture. They wait for a moment when nobody is touching the phone.
import * as THREE from 'three';
import { app } from '../state.js';
import { buildPlane } from '../view/plane.js';
import { ready } from '../view/plane/models.js';
import { daylight } from '../view/light.js';
import { renderer } from './stage.js';
import { drawRate, sinceTouch } from './wake.js';

const W = 480, // the biggest one is 160 points wide, and an iPhone has 3 dots a point. About 50 KB each
  H = 192,
  FINE = 1.5, // photographed bigger than that, then shrunk, which smooths the edges
  MOST = 40; // pictures kept. After that the oldest goes
const taken = new Map(), // picture addresses, by the plane they show
  wanted = new Map(); // planes waiting for theirs

// Planes that would look the same share a picture. Wear counts in quarters.
const nameOf = ({ d, mk, tired = 0, paint }) => JSON.stringify([d, mk, Math.round(Math.min(1, tired) * 4), paint]);
const last = new Map(); // the newest picture of each model, to show while a changed one waits for its own

// What to put in a tag so that it shows this plane, now or as soon as there's a picture. `p` is a plane, or anything
// with a design `d` and a model number `mk`.
export function pictureOf(p) {
  const name = ask(p),
    url = taken.get(name) ?? taken.get(last.get(p.mk));
  return `data-plane-picture="${name.replace(/"/g, '&quot;')}"${url ? ` style="background-image:url(${url})"` : ''}`;
}
// The same for a tag that's already on the page. It keeps its old picture until the new one is there.
export function changePicture(box, p) {
  const name = ask(p);
  box.dataset.planePicture = name;
  if (taken.has(name)) put(box, taken.get(name));
}
const put = (box, url) => (box.style.backgroundImage = `url(${url})`);

function ask(p) {
  const name = nameOf(p);
  if (!taken.has(name)) {
    wanted.set(name, p);
    waiting ||= setTimeout(takeNext, 60);
  }
  return name;
}

let waiting = 0,
  taking = false;
// True when no plane is waiting for its picture
export const allTaken = () => !wanted.size && !taking;

async function takeNext() {
  waiting = 0;
  const [first] = wanted;
  if (!first) return;
  const flying = !['start', 'bench', 'map', 'hangar', ''].includes(app.mode) && drawRate() > 0;
  if (document.hidden || flying || !ready() || sinceTouch() < 250) return (waiting = setTimeout(takeNext, 150));
  const [name, p] = first;
  wanted.delete(name);
  taking = true;
  const url = await take(p).finally(() => (taking = false));
  taken.set(name, url);
  last.set(p.mk, name);
  if (taken.size > MOST) forget(taken.keys().next().value);
  for (const box of document.querySelectorAll('[data-plane-picture]'))
    if (box.dataset.planePicture === name) put(box, url);
  if (allTaken()) putAway();
  else waiting ||= setTimeout(takeNext, 60);
}
function forget(name) {
  URL.revokeObjectURL(taken.get(name));
  taken.delete(name);
}

let studio;
function setUp() {
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(),
    film = new THREE.WebGLRenderTarget(W * FINE, H * FINE, { colorSpace: THREE.SRGBColorSpace });
  // three.js only finishes colours for the screen, or for a headset's screen. Calling it one gets the same colours as the
  // 3D view, and the same paint that's already been made ready for it.
  film.isXRRenderTarget = true;
  return { scene, camera, film, light: daylight(scene, { shadows: 512 }) };
}

// This never touches the picture on the screen, so don't wake the view for it: with a big fleet it would never sleep.
async function take(p) {
  studio ??= setUp();
  const { scene, camera, film, light } = studio,
    plane = buildPlane(p.d, p.mk, p.tired, p.paint);
  plane.bend((-0.012 * p.d.span) / 2);
  scene.add(plane.root);
  frame(camera, plane);
  light.aim(plane.root.position, Math.max(plane.span, plane.L) * 0.62);
  const before = { film: renderer.getRenderTarget(), clear: renderer.getClearAlpha() };
  renderer.setRenderTarget(film);
  renderer.setClearAlpha(0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setClearAlpha(before.clear);
  renderer.setRenderTarget(before.film);
  plane.root.removeFromParent();
  plane.dispose();
  const pixels = new Uint8Array(film.width * film.height * 4);
  await renderer.readRenderTargetPixelsAsync(film, 0, 0, film.width, film.height, pixels);
  return develop(new ImageData(new Uint8ClampedArray(pixels.buffer), film.width, film.height));
}

// Look at it from the right-hand side, a little from above, with its nose and tail at the edges and its wheels at the bottom
function frame(camera, plane) {
  const box = new THREE.Box3().setFromObject(plane.body),
    { y: top } = new THREE.Box3().setFromObject(plane.root).max,
    wide = Math.max((box.max.x - box.min.x) * 1.03, (top * 1.12 * W) / H), // a tall tail needs a wider picture
    tall = (wide * H) / W,
    middle = (box.max.x + box.min.x) / 2;
  Object.assign(camera, { left: -wide / 2, right: wide / 2, top: tall * 0.94, bottom: -tall * 0.06, near: 1, far: 400 });
  camera.position.set(middle, 12, 150);
  camera.lookAt(middle, 0, 0);
  camera.updateProjectionMatrix();
}

// Give back the memory it draws in. three.js makes it again for the next picture.
function putAway() {
  studio.film.dispose();
  studio.light.sun.shadow.dispose();
}

// Shrink it, turn it the right way up, and make it something the page can show
async function develop(negative) {
  const big = new OffscreenCanvas(negative.width, negative.height),
    small = new OffscreenCanvas(W, H),
    pen = small.getContext('2d');
  big.getContext('2d').putImageData(negative, 0, 0);
  pen.imageSmoothingQuality = 'high';
  pen.setTransform(1, 0, 0, -1, 0, H);
  pen.drawImage(big, 0, 0, W, H);
  return URL.createObjectURL(await small.convertToBlob());
}
