// How smoothly the game ran, judged against what it was trying to draw at the time.
//
// pace.js tells this file about each frame it draws, in the loop that runs anyway, so nothing here keeps a resting view
// awake. Every full second of play makes one sample: the frames drawn, as a share of the frames asked for (60 in the air,
// 30 on Battery saver or while only the scenery drifts). So a pace the game chose itself is never called slow. A resting
// view, the start page and a game put away make no samples. Only three counts are kept: no frame times, nothing about the phone.
//
//   counted(now, rate, inPlay)   after each frame pace.js draws
//   rested()                     when the view goes to sleep
//   howItRan(sinceLast)          { fps: 'smooth' | 'okay' | 'slow', tier } for the play counts (site/analytics.js)
//
// With ?fps=1 in the address, the last second shows in a corner: "58 of 60 fps · auto". It's for Kelbo's screenshots.
const SMOOTH = 0.85; // at least this share of the frames asked for is smooth
const OKAY = 0.55; // at least this is okay, and under it is slow
const FEWEST = 5; // seconds of play before there's anything to say

let tier = 'auto'; // the Graphics choice in Settings: auto, sharp or saver
let aim = 0; // frames a second the game is asking for in this sample. 0 between samples
let playing = false; // whether this sample is play, or the start page
let from = 0; // when this sample started, ms
let lastAt = 0; // the frame before this one
let frames = 0;
let visit = [0, 0, 0]; // seconds that were slow, okay and smooth, since the page opened
let stretch = [0, 0, 0]; // the same, since the last howItRan(true)

export function setTier(q) {
  tier = q;
}

/** The middle one of the seconds counted, as a word. Nothing when there were fewer than five. */
export function word([slow, okay, smooth]) {
  const n = slow + okay + smooth;
  if (n < FEWEST) return undefined;
  const mid = n >> 1; // where the middle one stands, when they're lined up from slow to smooth
  return slow > mid ? 'slow' : slow + okay > mid ? 'okay' : 'smooth';
}

/** Called after each frame that's drawn. `rate` is what the game was trying for, and `inPlay` is false on the start page. */
export function counted(now, rate, inPlay) {
  // A new pace, onto or off the start page, or back from a rest or another app: start a fresh second from this frame.
  if (rate !== aim || inPlay !== playing || now - lastAt > 1000) {
    aim = rate;
    playing = inPlay;
    from = lastAt = now;
    frames = 0;
    return;
  }
  lastAt = now;
  frames++;
  if (now - from < 1000) return;
  const fps = (frames * 1000) / (now - from),
    i = fps >= rate * SMOOTH ? 2 : fps >= rate * OKAY ? 1 : 0;
  from = now;
  frames = 0;
  if (readout) readout.textContent = `${Math.round(fps)} of ${rate} fps · ${tier}`;
  if (!playing) return; // the start page shows its number with ?fps=1, and isn't play
  visit[i]++;
  stretch[i]++;
}

/** The view went to sleep: what's left of this second doesn't count. */
export function rested() {
  aim = 0;
  if (readout) readout.textContent = `resting · ${tier}`;
}

/** For the play counts. With `sinceLast`, how it ran since the last time this was asked that way, else the whole visit. */
export function howItRan(sinceLast) {
  const fps = word(sinceLast ? stretch : visit);
  if (sinceLast) stretch = [0, 0, 0];
  return fps ? { fps, tier } : { tier };
}

// The readout. Without ?fps=1 there is none, and the lines above that write to it do nothing.
let readout = null;
try {
  if (/[?&]fps=1(&|$)/.test(location.search)) {
    readout = document.createElement('div');
    readout.id = 'fps';
    readout.textContent = 'fps';
    document.body.append(readout);
  }
} catch {
  /* no page, as in the tests */
}
