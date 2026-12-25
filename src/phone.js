// How the game runs on the real phone: speed, sharpness, sound and saving. It's only kept beside the save in your own
// Claude account, so the people building the game can look instead of asking. On a website it does nothing.
import { cloudWorks, noteToCloud } from './cloud.js';
import { audioState } from './audio.js';
import { timings } from './play/pace.js';
import { renderer } from './play/stage.js';

const report = () => ({
  at: new Date().toISOString(),
  screen: `${innerWidth} x ${innerHeight} at ${devicePixelRatio}`,
  sharpness: renderer.getPixelRatio(),
  sound: audioState(),
  modes: Object.fromEntries(
    Object.entries(timings).map(([mode, t]) => [
      mode,
      { frames: t.frames, ms: +(t.ms / t.frames).toFixed(1), slow: +(t.slow / t.frames).toFixed(3) },
    ]),
  ),
  memory: { ...renderer.info.memory },
});

export function watchPhone() {
  let sent = 0;
  document.addEventListener('visibilitychange', send);
  setInterval(send, 60000);
  function send() {
    const frames = Object.values(timings).reduce((a, t) => a + t.frames, 0);
    if (!cloudWorks() || frames - sent < 600) return; // nothing new to say
    sent = frames;
    noteToCloud('phone', report());
  }
}
