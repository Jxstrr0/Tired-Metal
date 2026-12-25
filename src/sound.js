// All sound is made here from noise and simple waves: no files to download.
let ac, out, noise, eng, wind;
export let on = true;
export function wake() {
  // phones only allow sound after a touch
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ac = new A();
    out = ac.createGain();
    out.gain.value = 0.7;
    const c = ac.createDynamicsCompressor();
    out.connect(c);
    c.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(),
      f = ac.createBiquadFilter();
    wind = ac.createGain();
    s.buffer = noise;
    s.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 500;
    f.Q.value = 0.5;
    wind.gain.value = 0;
    s.connect(f);
    f.connect(wind);
    wind.connect(out);
    s.start();
    eng = { g: ac.createGain(), o: [] };
    eng.g.gain.value = 0;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    eng.g.connect(lp);
    lp.connect(out);
    for (const k of [1, 1.013, 2.02]) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 62 * k;
      o.connect(eng.g);
      o.start();
      eng.o.push([o, k]);
    }
  }
  if (ac.state !== 'running') ac.resume();
}
const ok = () => ac && ac.state === 'running' && on;
export function setOn(v) {
  on = v;
  if (ac) out.gain.setTargetAtTime(v ? 0.7 : 0, ac.currentTime, 0.03);
}
export function engine(v, w = 0) {
  if (!ac) return;
  const t = ac.currentTime;
  eng.g.gain.setTargetAtTime(v * 0.16, t, 0.12);
  wind.gain.setTargetAtTime(w * 0.25, t, 0.1);
  eng.o.forEach(([o, k]) => o.frequency.setTargetAtTime((48 + v * 50) * k, t, 0.2));
}
function burst(type, f, q, v, dur, to = f) {
  const t = ac.currentTime,
    s = ac.createBufferSource(),
    F = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = noise;
  F.type = type;
  F.Q.value = q;
  F.frequency.setValueAtTime(f, t);
  F.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(F);
  F.connect(g);
  g.connect(out);
  s.start(t, Math.random());
  s.stop(t + dur);
}
function tone(type, f, v, dur, to = f, when = 0) {
  const t = ac.currentTime + when,
    o = ac.createOscillator(),
    g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + dur);
}
export const tick = () => ok() && burst('bandpass', 1500, 5, 0.18, 0.04);
export const creak = (k) => {
  if (!ok()) return;
  const f = 170 + Math.random() * 160;
  tone('sawtooth', f, 0.05 + 0.07 * k, 0.22, f * 1.35);
  burst('bandpass', 700 + Math.random() * 500, 8, 0.3 * k, 0.1);
};
export const snap = () => {
  if (!ok()) return;
  burst('highpass', 1800, 0.6, 1, 0.16);
  burst('lowpass', 2600, 0.5, 1.2, 0.6, 160);
  tone('sine', 120, 1, 0.6, 30);
};
export const crash = () => {
  if (!ok()) return;
  burst('lowpass', 1900, 0.5, 1.2, 0.9, 120);
  tone('sine', 80, 1, 0.9, 26);
};
export const pop = () => {
  if (!ok()) return;
  burst('lowpass', 3000, 0.5, 1, 0.14, 300);
};
export const coin = () => {
  if (!ok()) return;
  tone('triangle', 880, 0.1, 0.1);
  tone('triangle', 1320, 0.1, 0.22, 1320, 0.06);
};
export const good = () => {
  if (!ok()) return;
  [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0.16, 0.4, f, i * 0.1));
};
export const thunder = () => {
  if (!ok()) return;
  burst('lowpass', 500, 0.4, 1.1, 1.8, 60);
};
