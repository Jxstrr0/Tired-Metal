// The music: one quiet piece at a time, picked by where you are and what year it is. It goes through audio.js like every other
// sound, so Sound off, the volume, the silent switch and leaving the page all work on it too.
// The files are made by tools/music/loop.py. Nothing is fetched until sound is running and the pictures are in.
import { ac, on, out, ready } from './audio.js';
import { allLoaded } from './load.js';
import { app } from './state.js';

// How many seconds of each file repeat, from LEAD on. loop.py prints it.
const TRACKS = { hangar: 103.373, map: 88.433, late: 96.006 };
const LEAD = 0.25;
const LATE = 2000; // the airline's music changes in this year
const RATE = 32000; // unpacked at this rate, a piece takes about 25 MB. So only one is kept
const LEVEL = 0.4,
  IN_THE_AIR = 0.3; // of LEVEL, so the engines have the sky to themselves
const SETTLE = 3; // seconds on a new screen before the music follows, so a quick look somewhere doesn't change it

let allowed = true; // the Music choice in Settings
let now = null; // what's playing: { name, sound, source, gain, level, clock, start }
let loading = ''; // what's on its way
let next = { name: '', since: 0 }; // what suits where you are, and since when
let tries = 0,
  again = 0; // not before this, after a piece didn't arrive
const left = {}; // where each piece was when it stopped, in seconds, to carry on from there

const INDOORS = ['start', 'hangar', 'bench', ''],
  MAP = ['map', 'year'];
const flying = () => !INDOORS.includes(app.mode) && !MAP.includes(app.mode); // every other mode is a moment of a flight

function suits() {
  if (MAP.includes(app.mode)) return app.game.year >= LATE ? 'late' : 'map';
  return flying() ? now?.name : 'hangar'; // a flight keeps what's on
}

// Asking afresh: the switch, or coming back to the game
const retry = () => (tries = again = 0);
document.addEventListener('visibilitychange', retry);

export function setMusic(v) {
  allowed = v;
  retry();
  listen();
}

// Runs twice a second, whatever the 3D view is doing.
function listen() {
  if (!allowed || !on) return stop();
  if (!ready()) return;
  if (now && now.clock !== ac) play(now.name, now.sound); // the iPhone took the sound away, and audio.js began again
  const level = flying() ? LEVEL * IN_THE_AIR : LEVEL;
  if (now && now.level !== level) now.gain.gain.setTargetAtTime((now.level = level), ac.currentTime, 0.6);

  const name = suits();
  if (name !== next.name) next = { name, since: performance.now() };
  const settled = !now || performance.now() - next.since > SETTLE * 1000;
  if (name && name !== now?.name && settled && !loading && tries < 3 && performance.now() >= again) change(name);
}

async function change(name) {
  loading = name;
  try {
    await allLoaded();
    const answer = await fetch(`music/${name}.mp3`, { priority: 'low' });
    if (!answer.ok) throw Error(answer.status);
    const sound = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await answer.arrayBuffer());
    if (allowed && ready() && suits() === name) play(name, sound); // if not, listen() asks again
    tries = 0;
  } catch {
    again = performance.now() + (tries++ ? 15000 : 5000); // no signal, most likely. Three goes, with a wait between
  }
  loading = '';
}

function play(name, sound) {
  stop(2);
  const source = ac.createBufferSource(),
    gain = ac.createGain(),
    start = left[name] ?? 0;
  source.buffer = sound;
  source.loop = true;
  source.loopStart = LEAD;
  source.loopEnd = LEAD + TRACKS[name];
  gain.gain.value = 0; // listen() brings it up
  source.connect(gain).connect(out);
  source.start(0, LEAD + start);
  now = { name, sound, source, gain, level: 0, clock: ac, start: ac.currentTime - start };
}

// Fades it out over `slow` seconds, and lets go of its memory.
function stop(slow = 0) {
  if (!now) return;
  const { name, source, gain, clock, start } = now,
    t = clock.currentTime;
  left[name] = (t - start) % TRACKS[name];
  if (slow && clock === ac) {
    gain.gain.setTargetAtTime(0, t, slow / 4);
    source.stop(t + slow);
  } else {
    source.stop(); // a looped piece never ends by itself, and is kept in memory until it does
    source.disconnect();
  }
  now = null;
}

setInterval(listen, 500);

// For the checks
export const musicState = () => (now ? now.name : loading ? 'loading' : 'none');
