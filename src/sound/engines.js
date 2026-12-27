// What each kind of engine sounds like. Three layers make them all: a growl (the blades or the pistons),
// a rush of air, and a whine. Newer engines are quieter, as they were in real life.

//   loud     how loud it is flat out
//   (Phone speakers can't play anything very low, so the growls sit a little higher than real ones.)
//   growl    pitch of the growl at idle and flat out, in hertz; `wave` is its shape and `muffle` cuts its harsh top
//   beat     how much it throbs
//   air      loudness of the rush, its pitch at idle and flat out, and how narrow it is
//   whine    loudness, and pitch at idle and flat out
const VOICES = {
  piston: {
    loud: 1,
    growl: [46, 124],
    wave: 'sawtooth',
    muffle: 1200,
    beat: 0.75,
    air: [0.12, 500, 900, 0.6],
    whine: [0, 300, 600],
  },
  t80: {
    loud: 1,
    growl: [62, 116],
    wave: 'sawtooth',
    muffle: 820,
    beat: 0.45,
    air: [0.35, 500, 1100, 0.7],
    whine: [0.05, 1500, 2700],
  },
  q90: {
    loud: 0.75,
    growl: [78, 142],
    wave: 'triangle',
    muffle: 900,
    beat: 0.25,
    air: [0.35, 350, 800, 0.6],
    whine: [0.025, 1300, 2200],
  },
  hybrid: {
    loud: 0.6,
    growl: [92, 168],
    wave: 'triangle',
    muffle: 700,
    beat: 0.18,
    air: [0.28, 300, 650, 0.6],
    whine: [0.06, 380, 1250],
  },
  jet1: {
    loud: 1.1,
    growl: [56, 88],
    wave: 'sawtooth',
    muffle: 420,
    beat: 0.1,
    air: [1.25, 700, 1700, 0.45],
    whine: [0.1, 1700, 3600],
  },
  fan2: {
    loud: 0.95,
    growl: [48, 104],
    wave: 'sawtooth',
    muffle: 640,
    beat: 0.12,
    air: [0.95, 320, 850, 0.45],
    whine: [0.06, 750, 1900],
  },
  fan3: {
    loud: 0.8,
    growl: [46, 92],
    wave: 'sawtooth',
    muffle: 520,
    beat: 0.1,
    air: [0.85, 240, 620, 0.45],
    whine: [0.045, 560, 1400],
  },
  gear4: {
    loud: 0.65,
    growl: [58, 98],
    wave: 'triangle',
    muffle: 560,
    beat: 0.12,
    air: [0.8, 180, 430, 0.45],
    whine: [0.03, 420, 980],
  },
  // After oil: electric motors hum and barely growl, and bare blades beat the air
  cell: {
    loud: 0.45,
    growl: [104, 196],
    wave: 'triangle',
    muffle: 620,
    beat: 0.1,
    air: [0.24, 260, 560, 0.6],
    whine: [0.085, 420, 1480],
  },
  solid: {
    loud: 0.55,
    growl: [92, 176],
    wave: 'triangle',
    muffle: 640,
    beat: 0.12,
    air: [0.28, 250, 540, 0.6],
    whine: [0.075, 340, 1180],
  },
  hydro: {
    loud: 0.55,
    growl: [84, 158],
    wave: 'triangle',
    muffle: 660,
    beat: 0.16,
    air: [0.34, 280, 600, 0.6],
    whine: [0.055, 300, 980],
  },
  open: {
    loud: 0.9,
    growl: [72, 138],
    wave: 'sawtooth',
    muffle: 600,
    beat: 0.4,
    air: [0.7, 220, 560, 0.5],
    whine: [0.04, 520, 1300],
  },
  hydrojet: {
    loud: 0.7,
    growl: [52, 94],
    wave: 'triangle',
    muffle: 540,
    beat: 0.1,
    air: [0.85, 210, 500, 0.45],
    whine: [0.05, 480, 1250],
  },
  cold: {
    loud: 0.45,
    growl: [64, 108],
    wave: 'triangle',
    muffle: 500,
    beat: 0.06,
    air: [0.7, 160, 380, 0.45],
    whine: [0.05, 260, 860],
  },
};
// An engine added later sounds like the nearest one here until it gets its own voice.
const voiceOf = (id, jet) => VOICES[id] || VOICES[jet ? 'fan2' : 't80'];

const between = ([a, b], k) => a + (b - a) * k;

// Builds the running engine and hands back a function to drive it:
// power 0 to 1, wind 0 to 1, id (which engine), jet, count (how many).
export function makeEngine(ac, out, noise) {
  const gain = (to, value = 0) => {
    const g = ac.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const filter = (type, to, q = 0.7) => {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const wave = (to, tune = 1) => {
    const o = ac.createOscillator();
    o.connect(to);
    o.start();
    return { o, tune };
  };
  const hiss = (to) => {
    const s = ac.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.connect(to);
    s.start(0, Math.random());
  };

  const all = gain(out);
  // Two engines are never quite in step. That slow throb is the sound of a twin.
  const muffle = filter('lowpass', all),
    throb = gain(muffle, 1),
    growl = [1, 1.012, 2.01, 3.02].map((tune, i) => wave(gain(throb, [0.5, 0.5, 0.22, 0.12][i]), tune));
  const depth = gain(throb.gain),
    beat = wave(depth);
  const airLevel = gain(all),
    air = filter('bandpass', airLevel);
  hiss(air);
  const whineLevel = gain(all),
    whine = [1, 1.008, 1.5].map((tune, i) => wave(gain(whineLevel, [0.5, 0.4, 0.15][i]), tune));
  const windLevel = gain(out),
    wind = filter('bandpass', windLevel, 0.5);
  hiss(wind);

  return function drive(power, windy, { id, jet = false, count = 2 } = {}) {
    const v = voiceOf(id, jet),
      t = ac.currentTime,
      go = (param, value, lag = 0.15) => param.setTargetAtTime(value, t, lag);
    // jets take their time to spool up
    const lag = jet ? 0.45 : 0.18;
    go(all.gain, power ? v.loud * (0.05 + 0.15 * power) * (count > 2 ? 1.15 : 1) : 0, 0.14);
    for (const { o, tune } of growl) {
      if (o.type !== v.wave) o.type = v.wave;
      go(o.frequency, between(v.growl, power) * tune, lag);
    }
    go(muffle.frequency, v.muffle * (0.5 + 0.7 * power), lag);
    go(beat.o.frequency, count > 2 ? 3.1 : 1.6 + 1.2 * power);
    go(depth.gain, v.beat * 0.5);
    const [rush, low, high, narrow] = v.air;
    go(airLevel.gain, rush * (0.3 + 1.5 * power), lag);
    go(air.frequency, between([low, high], power), lag);
    go(air.Q, narrow);
    go(whineLevel.gain, v.whine[0] * (0.5 + 0.8 * power), lag);
    for (const { o, tune } of whine) go(o.frequency, between(v.whine.slice(1), power) * tune, lag * 1.4);
    go(windLevel.gain, windy * 0.25, 0.1);
    go(wind.frequency, 380 + windy * 420, 0.2);
  };
}
