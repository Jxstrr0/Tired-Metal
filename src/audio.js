// The plumbing under the sound: starting it, getting it back when the iPhone takes it away, and remembering Sound off.
// The sounds themselves are in sound.js.
const KEY = 'tired-metal-sound';

export let ac; // the audio context: everything we hear goes through it
export let out; // connect sounds to this
export let on = true;
try {
  on = localStorage.getItem(KEY) !== 'off';
} catch {}

let build; // makes the sounds that are always there, like the engine
let stuck = false; // a tap didn't bring the sound back, so the next one starts fresh

// `fn(ac, out)` runs each time a context is made. That can happen again mid-game, so keep nothing from the old one.
export const onStart = (fn) => (build = fn);

export const ready = () => on && ac?.state === 'running';

function start() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  ac?.close().catch(() => {});
  // Play along with your own music, and stay quiet when the phone is on silent.
  try {
    navigator.audioSession.type = 'ambient';
  } catch {}
  ac = new Context();
  out = ac.createGain();
  out.gain.value = 0.7;
  const squeeze = ac.createDynamicsCompressor(); // keeps loud moments from crackling
  out.connect(squeeze);
  squeeze.connect(ac.destination);
  stuck = false;
  build?.(ac, out);
}

// Phones only allow sound after a touch, and take it away for a call or when you leave the page.
export function wake() {
  if (!on || document.hidden) return;
  if (!ac || stuck) start();
  if (!ac || ac.state === 'running') return;
  ac.resume().catch(() => {});
  const asked = ac;
  setTimeout(() => {
    if (ac === asked && on && !document.hidden && ac.state !== 'running') stuck = true;
  }, 700);
}

export function setOn(v) {
  on = v;
  try {
    localStorage.setItem(KEY, v ? 'on' : 'off');
  } catch {}
  if (v) wake();
  out?.gain.setTargetAtTime(v ? 0.7 : 0, ac.currentTime, 0.03);
  if (!v) setTimeout(() => on || ac?.suspend().catch(() => {}), 200); // off means off: no battery spent on silence
}

for (const touch of ['pointerup', 'touchend', 'click', 'keydown'])
  addEventListener(touch, () => ready() || wake(), { capture: true, passive: true });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) ac?.suspend().catch(() => {});
  else if (ac) wake();
});

export const audioState = () => (on ? (ac?.state ?? 'not started') + (stuck ? ', stuck' : '') : 'off');
