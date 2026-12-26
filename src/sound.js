// Every sound effect is made here from noise and simple waves: no files to download. The music is in music.js.
// audio.js starts and stops it, and hands us `ac` and `out`. Each kind of engine is in sound/engines.js.
import { ac, onStart, out, ready as ok } from './audio.js';
import { makeEngine } from './sound/engines.js';
export { on, setOn, wake } from './audio.js';

let noise, drive;
let want = [0, 0]; // the last engine and wind asked for
let fitted = {}; // which engines the plane has

onStart(() => {
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  drive = makeEngine(ac, out, noise);
  ac.addEventListener('statechange', () => engine(...want)); // back from a call: carry on at the right level
});

// Tell the sound which plane this is: `kind` is a buildPlane plane's `sounds`.
export function setEngines(kind) {
  fitted = kind;
}

// power and wind both run from 0 to 1
export function engine(power, wind = 0) {
  want = [power, wind];
  if (ok()) drive(power, wind, fitted);
}

const any = (low, high) => low + Math.random() * (high - low);

// A puff of filtered noise that dies away. `to` is where its pitch ends up.
function burst({ type = 'lowpass', f, to = f, q = 0.6, v, dur, when = 0 }) {
  const t = ac.currentTime + when,
    s = ac.createBufferSource(),
    filter = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = noise;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(filter).connect(g).connect(out);
  s.start(t, Math.random());
  s.stop(t + dur);
}

// A plain note that dies away.
function tone({ type = 'sine', f, to = f, v, dur, when = 0 }) {
  const t = ac.currentTime + when,
    o = ac.createOscillator(),
    g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur);
}

// Struck metal: these uneven steps between notes are what makes a beam clang where a bell would sing.
const BEAM = [1, 2.76, 5.4, 8.93];
const clang = (f, v, dur, when = 0) =>
  BEAM.forEach((step, i) => tone({ f: f * step * any(0.99, 1.01), v: v / (i + 1.4), dur: dur / (1 + i * 0.7), when }));

// Lots of small breaks, close together at first.
function crunch(n, over, v) {
  for (let i = 0; i < n; i++) {
    const when = over * (i / n) ** 1.5 + any(0, 0.03),
      quiet = 1 - (0.7 * i) / n;
    burst({ type: 'bandpass', f: any(500, 3200), q: any(1, 5), v: v * quiet, dur: any(0.03, 0.13), when });
    if (i % 3 === 0) clang(any(170, 520), v * 0.13 * quiet, any(0.15, 0.4), when);
  }
}

// Metal groaning: it sticks and slips many times a second, and the whole wing rings with it.
function groan(k) {
  const t = ac.currentTime,
    dur = any(0.25, 0.5) + k * 0.25,
    slip = ac.createOscillator(),
    g = ac.createGain(),
    f = any(24, 38),
    body = any(190, 300);
  slip.type = 'sawtooth';
  slip.frequency.setValueAtTime(f, t);
  slip.frequency.linearRampToValueAtTime(f * any(1.3, 2.1), t + dur * 0.6);
  slip.frequency.linearRampToValueAtTime(f * any(0.8, 1.2), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5 + k, t + dur * 0.35);
  g.gain.linearRampToValueAtTime(0, t + dur);
  slip.connect(g);
  for (const step of [1, 1.62, 2.76, 4.3]) {
    const ring = ac.createBiquadFilter();
    ring.type = 'bandpass';
    ring.Q.value = 14;
    ring.frequency.setValueAtTime(body * step, t);
    ring.frequency.linearRampToValueAtTime(body * step * (1 + 0.12 * k), t + dur);
    g.connect(ring).connect(out);
  }
  slip.start(t);
  slip.stop(t + dur);
}

// Thin skin popping in and out, like the bottom of an oil can.
const buckle = (k) => {
  tone({ f: any(230, 330), to: any(80, 110), v: 0.35 * k, dur: 0.11 });
  burst({ type: 'bandpass', f: any(900, 1700), q: 3, v: 0.4 * k, dur: 0.04 });
};

export const tick = () => ok() && burst({ type: 'bandpass', f: 1500, q: 5, v: 0.18, dur: 0.04 });

// k: 0 to 1, how close it is to breaking
export function creak(k) {
  if (!ok()) return;
  groan(k);
  if (k > 0.62 && Math.random() < k) buckle(k);
}

// A wing letting go: a crack like a rifle, the skin tearing, and the ring of what's left.
export function snap() {
  if (!ok()) return;
  burst({ type: 'highpass', f: 1800, v: 1.1, dur: 0.09 });
  burst({ f: 2600, to: 160, v: 1.2, dur: 0.6 });
  tone({ f: 130, to: 28, v: 1, dur: 0.7 });
  clang(210, 0.4, 1.1, 0.01);
  crunch(12, 0.55, 0.6);
}

export function crash() {
  if (!ok()) return;
  burst({ f: 1900, to: 110, v: 1.2, dur: 1 });
  tone({ f: 82, to: 25, v: 1, dur: 1 });
  crunch(18, 1.3, 0.55);
  for (let i = 0; i < 7; i++) tone({ f: any(2600, 5200), v: 0.03, dur: any(0.08, 0.25), when: any(0.15, 1.1) }); // glass
}

// Tires meeting the strip: a chirp as they start to turn, and a thump up the legs. k: 0 to 1, how hard.
export function touchdown(k) {
  if (!ok()) return;
  for (const when of [0, 0.06]) burst({ type: 'bandpass', f: 1500, to: 900, q: 6, v: 0.35 + 0.3 * k, dur: 0.16, when });
  tone({ f: 120, to: 45, v: 0.4 + 0.6 * k, dur: 0.22 });
  clang(240, 0.05 * k, 0.2, 0.03);
}

// A tire bursting
export function pop() {
  if (!ok()) return;
  burst({ f: 3400, to: 300, v: 2.2, dur: 0.16 });
  tone({ f: 170, to: 50, v: 1, dur: 0.16 });
  for (let i = 1; i < 7; i++) burst({ f: 700, to: 200, v: 0.8 / i ** 0.5, dur: 0.06, when: i * 0.075 }); // the loose rubber flapping
}

export function thunder() {
  if (!ok()) return;
  burst({ f: 2200, to: 200, v: 0.9, dur: 0.25 });
  for (let i = 0; i < 5; i++)
    burst({
      f: any(200, 480),
      to: 50,
      v: any(1.4, 2.4) / (1 + i * 0.35),
      dur: any(0.9, 1.6),
      when: i * any(0.18, 0.4),
    });
}

let paid = 0; // when the last one rang, so a big fleet doesn't make a racket
export function coin() {
  if (!ok() || Math.abs(ac.currentTime - paid) < 0.16) return;
  paid = ac.currentTime;
  tone({ type: 'triangle', f: 880, v: 0.1, dur: 0.1 });
  tone({ type: 'triangle', f: 1320, v: 0.1, dur: 0.22, when: 0.06 });
}

export function good() {
  if (ok()) [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f, v: 0.16, dur: 0.4, when: i * 0.1 }));
}

// The year is over: up two notes if you made money, down two if you didn't.
export function tally(ahead) {
  if (ok()) (ahead ? [523, 784] : [330, 247]).forEach((f, i) => tone({ type: 'triangle', f, v: 0.15, dur: 0.35, when: i * 0.13 }));
}

// You reached a goal: a run up to a chord that's held.
export function fanfare() {
  if (!ok()) return;
  [523, 659, 784].forEach((f, i) => tone({ type: 'triangle', f, v: 0.15, dur: 0.25, when: i * 0.09 }));
  [523, 659, 784, 1047].forEach((f) => tone({ type: 'triangle', f, v: 0.1, dur: 1.1, when: 0.3 }));
}

// Knuckles on metal: good skin rings, a crack goes thud.
export function knock(dull) {
  if (!ok()) return;
  burst({ type: 'bandpass', f: dull ? 420 : 1900, q: 3, v: 0.5, dur: 0.05 });
  if (dull) {
    tone({ type: 'triangle', f: 150, to: 105, v: 0.5, dur: 0.13 });
    burst({ type: 'bandpass', f: 260, q: 9, v: 0.5, dur: 0.16 });
  } else clang(740, 0.35, 0.55);
}
