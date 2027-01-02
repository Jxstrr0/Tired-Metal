// Runs the clock at a pace the phone can keep up: fewer pixels while things move if it's struggling, full sharpness
// as soon as they stop.
import { loadAgain } from '../load.js';
import { counted, rested, setTier } from './smooth.js';
import { renderer, setShadowSize, sharpest } from './stage.js';
import { drawRate, setMostFrames, wakeView } from './wake.js';
import { app } from '../state.js';

const BATCH = 45; // frames to watch before deciding anything
const SLOW = 21; // ms a frame. 60 a second is 16.7
const SOFTEST = 1.25; // never fewer pixels than this

// The Graphics choice in Settings. 'auto' softens the picture only while the phone can't keep up. 'sharp' never does.
// 'saver' always draws fewer pixels, half as often.
let quality = 'auto';
const top = () => (quality === 'saver' ? Math.min(1.5, sharpest()) : sharpest());
export function setQuality(q) {
  quality = q;
  setTier(q);
  setMostFrames(q === 'saver' ? 30 : 60);
  setShadowSize(q === 'saver' ? 512 : 1024);
  ratio = top();
  batch = [];
  before = null;
  settled = q !== 'auto';
  setRatio(ratio);
  wakeView();
}

let ratio = sharpest(); // pixels per point while moving
let batch = []; // how long each recent frame took, ms
let before = null; // { ratio, ms }: what it was like before the last change
let settled = false; // true once fewer pixels stopped helping, as in Low Power Mode

// What the phone managed, by mode: { frames, ms, slow }. phone.js reports it.
export const timings = {};

function note(ms) {
  const t = (timings[app.mode] ??= { frames: 0, ms: 0, slow: 0 });
  t.frames++;
  t.ms += ms;
  if (ms > 25) t.slow++;
}

function setRatio(r) {
  if (renderer.getPixelRatio() !== r) renderer.setPixelRatio(r);
}

function watch(ms) {
  if (ms > 250) return; // a hiccup, like a new place being built
  note(ms);
  batch.push(ms);
  if (batch.length < BATCH) return;
  const typical = batch.sort((a, b) => a - b)[BATCH >> 1];
  batch = [];
  if (settled) return;
  if (before && typical > before.ms * 0.9) {
    ratio = before.ratio; // it didn't help, so put the sharpness back
    settled = true;
  } else if (typical > SLOW && ratio > SOFTEST) {
    before = { ratio, ms: typical };
    ratio = Math.max(SOFTEST, ratio - 0.25);
  } else before = null;
}

// Calls frame(dt) for as long as the game is open.
export function run(frame) {
  let last = performance.now(),
    asleep = false;
  requestAnimationFrame(function loop(now) {
    requestAnimationFrame(loop);
    if (renderer.getContext().isContextLost()) return; // the phone took the 3D picture away, see below
    const rate = drawRate(now);
    if (!rate) {
      if (asleep) return;
      asleep = true;
      batch = [];
      rested();
      setRatio(top()); // one last frame, as sharp as it gets
      frame(0.001);
      return;
    }
    const gap = now - last;
    if (!asleep && gap < 1000 / rate - 4) return; // too soon, on a 120 Hz screen or when 30 is plenty
    last = now;
    if (asleep) {
      asleep = false;
      frame(1 / 60);
      return;
    }
    if (rate === 60) watch(gap);
    counted(now, rate, app.mode !== 'start'); // for the play counts and the ?fps=1 readout (smooth.js)
    setRatio(ratio);
    frame(Math.min(0.05, gap / 1000));
  });
}

// iPhones can drop the 3D picture while you're in another app. Usually it comes back; if not, start the page again.
let lost;
renderer.domElement.addEventListener('webglcontextlost', () => {
  lost = setInterval(() => {
    if (document.hidden) return;
    clearInterval(lost);
    try {
      if (Date.now() - (sessionStorage.getItem('tired-metal-restart') || 0) < 60000) return; // just tried that
      sessionStorage.setItem('tired-metal-restart', Date.now());
      location.reload();
    } catch {}
  }, 4000);
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  clearInterval(lost);
  loadAgain();
  wakeView();
});
