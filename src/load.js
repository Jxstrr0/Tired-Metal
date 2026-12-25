// Models and pictures from files. Nothing here holds the game up: a picture is a plain colour until its file arrives.
//   parts('models/engines.bin')                    a promise of the file's bytes, unpacked if it was gzipped
//   picture('textures/gravel.webp', { color })     a texture you can use straight away. then(texture) is called once it's here
//   drop(texture)                                  gives its memory back. Ask for the picture again to have it again.
//   ahead(['textures/snow.webp'])                  fetch now, quietly, so it's quick to get later
//   first(['textures/world/hangar.webp'])          these are on screen, so they go to the front of the line
// Paths start from the game's own folder. Pictures aren't flipped, so v runs down from the top, as in glTF files.
import * as T from 'three';

// The game fills these in (play/ready.js), so this file works without it, as in tools/studio.html.
export const host = {
  upload: () => false, // hand a texture to the graphics chip. True once it's there
  wake() {}, // draw again: something changed
  busy: () => false, // true when a stutter would show, like in the air
};

const AT_ONCE = 3; // downloads at the same time
const TRIES = 3;
const pause = (ms) => new Promise((go) => setTimeout(go, ms));

async function get(path, priority) {
  const answer = await fetch(path, { priority });
  if (!answer.ok) throw Error(`${answer.status} ${path}`);
  return answer;
}

// ---- models ----
const files = new Map(); // path to its bytes, so every plane shares one copy
export function parts(path) {
  if (!files.has(path)) {
    const bytes = get(path, 'high').then(async (answer) => unpack(await answer.arrayBuffer()));
    bytes.catch(() => files.delete(path)); // so asking again tries again
    files.set(path, bytes);
  }
  return files.get(path);
}
// A gzipped file always starts with these two bytes. GitHub Pages doesn't squeeze files of our own kind, so we do.
async function unpack(bytes) {
  const [a, b] = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  if (a !== 0x1f || b !== 0x8b) return bytes;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

// ---- pictures ----
const pictures = new Map(); // path to { path, texture, plain, bytes, tries }
let queue = []; // jobs waiting for their turn to download
let downloading = 0;
let playing = false; // nothing downloads until the game can be played
let turn = Promise.resolve(); // pictures go to the graphics chip one after the other
let idle = []; // called once there's nothing left to do

// color: what it looks like until it arrives. repeat: for tiling. data: true if it holds numbers, not colours.
// keep: true for a picture that shiny things reflect: three.js has to see how big it is.
// mipmaps: false saves a quarter of the memory, for a sky that's never far away.
export function picture(path, { color = '#8a8f94', repeat = false, data = false, mipmaps = true, sharp = 4, keep = false, then } = {}) {
  const had = pictures.get(path);
  if (had) {
    if (then) had.bytes ? queueMicrotask(() => then(had.texture)) : had.then.push(then);
    return had.texture;
  }
  const plain = document.createElement('canvas');
  plain.width = plain.height = 1;
  const pen = plain.getContext('2d');
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const texture = new T.Texture(plain);
  texture.name = path;
  texture.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.flipY = false;
  texture.generateMipmaps = mipmaps;
  if (!mipmaps) texture.minFilter = T.LinearFilter;
  texture.anisotropy = sharp;
  texture.needsUpdate = true;
  const p = { path, texture, plain, bytes: 0, tries: 0, keep, then: then ? [then] : [] };
  pictures.set(path, p);
  queue.push({ path, p });
  next();
  return texture;
}

export function drop(texture) {
  const p = pictures.get(texture.name);
  if (p?.texture !== texture) return;
  pictures.delete(p.path);
  queue = queue.filter((job) => job.p !== p);
  texture.dispose();
}

export function first(paths) {
  queue.sort((a, b) => paths.includes(b.path) - paths.includes(a.path));
}

export function ahead(paths) {
  for (const path of paths) if (!pictures.has(path)) queue.push({ path });
  next();
}

// The game can be played now, so the pictures may start coming in.
export function startLoading() {
  playing = true;
  next();
}

// The phone took the 3D picture away and gave it back empty, so every file has to go in again.
export function loadAgain() {
  for (const p of pictures.values()) if (p.bytes) queue.push({ path: p.path, p });
  next();
}

const wanted = (p) => pictures.get(p.path) === p;

function next() {
  while (playing && queue.length && downloading < AT_ONCE) {
    const at = Math.max(0, queue.findIndex((job) => job.p)); // what's on screen first, then what might be
    download(queue.splice(at, 1)[0]);
  }
  if (playing && !downloading && !queue.length) idle.splice(0).forEach((go) => go());
}

async function download({ path, p }) {
  downloading++;
  try {
    const blob = await (await get(path, 'low')).blob();
    if (p && wanted(p)) {
      const image = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      await (turn = turn.then(() => put(p, image)));
    }
  } catch {
    // No signal, most likely. The plain colour stays, and it tries again in a while.
    if (p && ++p.tries < TRIES) setTimeout(() => (queue.push({ path, p }), next()), 5000 * p.tries);
  }
  downloading--;
  next();
}

// Swap the plain colour for the picture, when nobody would notice a stutter.
async function put(p, image) {
  while (host.busy()) await pause(250);
  if (!wanted(p)) return image.close();
  const { texture } = p;
  texture.dispose(); // its size changes
  texture.image = image;
  texture.needsUpdate = true;
  p.bytes = Math.round(image.width * image.height * 4 * (texture.generateMipmaps ? 4 / 3 : 1));
  if (host.upload(texture) && !p.keep) {
    texture.image = p.plain; // it's on the graphics chip now, so the phone needn't keep a second copy
    image.close();
  }
  p.then.splice(0).forEach((go) => go(texture));
  host.wake();
  await pause(30); // a frame in between, so two never land in the same one
}

// For shaders: 1 once a picture is here, 0 while it's still a plain colour. It asks the picture itself, so it's also right
// after the phone drops everything on the graphics chip and the pictures come in again one by one.
export const HERE = 'float here(sampler2D t) { return textureSize(t, 0).x > 1 ? 1. : 0.; }';

// ---- for the checks ----
// How much of the graphics chip's memory pictures take, in bytes: all of them, or just the one from `path`
export const pictureMemory = (path) => [...pictures.values()].reduce((sum, p) => sum + (path && p.path !== path ? 0 : p.bytes), 0);
export const allLoaded = () => new Promise((go) => (idle.push(go), next()));
