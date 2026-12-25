// All sound is made here from noise and simple waves: no files to download.
// audio.js starts and stops it, and hands us `ac` and `out`.
import { ac, onStart, out, ready as ok } from './audio.js';
export { on, setOn, wake } from './audio.js';
let noise, eng, wind, want = [0, 0];           // want: the last engine and wind asked for
onStart(() => {
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(); wind = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = .5; wind.gain.value = 0; s.connect(f); f.connect(wind); wind.connect(out); s.start();
  eng = { g: ac.createGain(), o: [] }; eng.g.gain.value = 0; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; eng.g.connect(lp); lp.connect(out); for (const k of [1, 1.013, 2.02]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 62 * k; o.connect(eng.g); o.start(); eng.o.push([o, k]); }
  ac.addEventListener('statechange', () => engine(...want));   // back from a call: carry on at the right level
});
export function engine(v, w = 0) { want = [v, w]; if (!ok()) return; const t = ac.currentTime; eng.g.gain.setTargetAtTime(v * .16, t, .12); wind.gain.setTargetAtTime(w * .25, t, .1); eng.o.forEach(([o, k]) => o.frequency.setTargetAtTime((48 + v * 50) * k, t, .2)); }
function burst(type, f, q, v, dur, to = f) { const t = ac.currentTime, s = ac.createBufferSource(), F = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; F.type = type; F.Q.value = q; F.frequency.setValueAtTime(f, t); F.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(F); F.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur); }
function tone(type, f, v, dur, to = f, when = 0) { const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur); }
export const tick = () => ok() && burst('bandpass', 1500, 5, .18, .04);
export const creak = k => { if (!ok()) return; const f = 170 + Math.random() * 160; tone('sawtooth', f, .05 + .07 * k, .22, f * 1.35); burst('bandpass', 700 + Math.random() * 500, 8, .3 * k, .1); };
export const snap = () => { if (!ok()) return; burst('highpass', 1800, .6, 1, .16); burst('lowpass', 2600, .5, 1.2, .6, 160); tone('sine', 120, 1, .6, 30); };
export const crash = () => { if (!ok()) return; burst('lowpass', 1900, .5, 1.2, .9, 120); tone('sine', 80, 1, .9, 26); };
export const pop = () => { if (!ok()) return; burst('lowpass', 3000, .5, 1, .14, 300); };
export const coin = () => { if (!ok()) return; tone('triangle', 880, .1, .1); tone('triangle', 1320, .1, .22, 1320, .06); };
export const good = () => { if (!ok()) return;[523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, .16, .4, f, i * .1)); };
export const thunder = () => { if (!ok()) return; burst('lowpass', 500, .4, 1.1, 1.8, 60); };
// Knuckles on metal: good skin rings, a crack goes thud.
export const knock = dull => { if (!ok()) return; burst('bandpass', dull ? 420 : 1900, 3, .5, .05); if (dull) { tone('triangle', 150, .5, .13, 105); burst('bandpass', 260, 9, .5, .16); } else { tone('sine', 740, .28, .55, 735); tone('sine', 1985, .1, .4, 1975); } };
