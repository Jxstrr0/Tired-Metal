// Cloud backup: a copy of the airline on Longlight's own save service, under a private code. Off until you switch it on.
// The code is the only key to the copy, so it stays on this phone: it's never in a save, a backup code or a request's body.
// Two devices can share a code, so it looks before it sends. If another device's airline is there, it stops and asks.
// Each copy also says which one it means to replace (`over`), so the service turns it away if another landed after the look.
// The service is .github/worker/saves.js in Kelbo.Website. Not to be confused with cloud.js, the private claude.ai page's copy.
import { LIVE_HOST } from '../version.js';
import { fromCode, toCode } from './backup.js';

const SERVICE = 'https://saves.longlight.games/v1/tiredmetal/';
const KEY = 'tired-metal-cloud';
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0, 1, I, L or O to misread
const PAUSE = 4000; // ms after a save before the copy goes
const BETWEEN = 25000; // ms at least from one timed send to the next: the service only answers 30 looks in ten minutes
const AGAIN = 30000; // ms before trying again
const MOST_LEAVING = 60000; // letters a browser will still send once the page is gone

export const canGoOnline = globalThis.location?.hostname === LIVE_HOST; // the service only answers the live address

// ours: the check letters of the last few copies this device sent or restored, so it knows its own when it looks
// owed: there's a copy that hasn't arrived. other: another device's copy is online, { savedAt, letters, text (if it opens) }
export const online = { code: null, on: false, last: 0, failed: false, ours: [], owed: false, other: null };
try {
  const old = JSON.parse(localStorage.getItem(KEY));
  if (cleanCode(old.code))
    Object.assign(online, { code: old.code, on: old.on === true, last: +old.last || 0, ours: Array.isArray(old.ours) ? old.ours : [], owed: old.owed === true });
} catch {}

// screens/saves.js fills this in: it's called when `online.other` turns up, changes or goes away.
export const paused = { ask() {} };

let waiting = null, // the copy that hasn't gone yet
  timer = 0,
  newest = 0, // counts the copies being made, so a slow one can't take a later one's place
  busy = false,
  looked = 0; // when the last send looked

const due = (pause) => Math.max(pause, looked + BETWEEN - Date.now());

// The copies any tab on this device sent under this code.
function sentHere() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    return kept.code === online.code && Array.isArray(kept.ours) ? kept.ours : [];
  } catch {
    return [];
  }
}

function keep() {
  try {
    const { code, on, last, owed } = online,
      // each one's latest place. This tab's last two go last of all, so neither is cut: the copy seen online and the one going
      ours = [...new Set([...online.ours, ...sentHere(), ...online.ours.slice(-2)].reverse())].reverse().slice(-6);
    localStorage.setItem(KEY, JSON.stringify({ code, on, last, ours, owed }));
  } catch {}
}

// The save holds the time it was made, so the check letters at the end of a code name one exact copy.
const lettersOf = (code) => String(code).split('.').pop();
const know = (letters) => (online.ours = [...online.ours.filter((l) => l !== letters), letters].slice(-6));

function setOther(other) {
  const changed = online.other?.letters !== other?.letters;
  online.other = other;
  if (changed) paused.ask();
}

function newCode() {
  let code = '';
  while (code.length < 16)
    for (const b of crypto.getRandomValues(new Uint8Array(24)))
      if (b < 248 && code.length < 16) code += LETTERS[b % 31]; // 248 is 8 x 31, so every letter is as likely
  return code;
}
export const showCode = (code) => code.replace(/(.{4})(?=.)/g, '$1-');
export function cleanCode(typed) {
  const code = String(typed).toUpperCase().replace(/[^0-9A-Z]/g, '');
  return code.length === 16 && [...code].every((c) => LETTERS.includes(c)) ? code : null;
}

// Switch it on or off. Turning it on sends this airline right away.
export function setOnline(on, text) {
  online.on = on;
  online.code ||= newCode();
  if (!on) {
    waiting = null;
    online.owed = false;
    setOther(null);
  }
  keep();
  if (on) return copy(text, 0);
}

// Every save comes through here. It's squeezed at once, so it's ready to go if the page is closed.
export async function copy(text, pause = PAUSE) {
  if (!canGoOnline || !online.on) return;
  online.owed = true;
  keep();
  const mine = ++newest,
    code = await toCode(text);
  if (mine !== newest) return;
  waiting = { savedAt: Date.now(), code };
  clearTimeout(timer);
  if (!pause || document.hidden) return send(); // the player asked, or the page is going away
  timer = setTimeout(send, due(pause));
}

// The game has just opened: a copy that never arrived last time goes now.
export const catchUp = (savedText) => online.owed && copy(savedText());

// Is the copy online ours to replace? Returns { over }, which copy that is, or null. Throws if there's no telling.
async function look(address) {
  const answer = await fetch(address, { cache: 'no-store' });
  if (answer.status === 404) return { over: 0 }; // nothing there yet
  if (!answer.ok) throw Error(answer.status);
  const there = await answer.json(),
    letters = lettersOf(there.code),
    ours = { over: Number.isSafeInteger(there.receivedAt) ? there.receivedAt : undefined }; // an old answer may not say
  // before 0.7.0.1 only the time of the last copy was kept
  if (online.ours.includes(letters) || (!online.ours.length && online.last && there.savedAt === online.last)) {
    know(letters);
    return ours;
  }
  if (sentHere().includes(letters)) {
    // another tab here sent it. If it's later than what's waiting, this tab is the one behind and has nothing to add
    if (waiting && there.savedAt > waiting.savedAt) {
      waiting = null;
      online.owed = false;
      setOther(null);
    }
    know(letters);
    return ours;
  }
  const { text } = await fromCode(there.code);
  // the player may have turned it off or restored something meanwhile
  if (online.on && address === SERVICE + online.code && !online.ours.includes(letters)) setOther({ savedAt: +there.savedAt || 0, letters, text });
  return null;
}

// Looks, then sends if it may. False if another copy landed between the two: nothing was written then.
async function lookAndSend(address) {
  const there = await look(address);
  if (!there || !waiting || !online.on || address !== SERVICE + online.code) return true;
  setOther(null);
  const going = waiting;
  know(lettersOf(going.code)); // before it goes: the answer can get lost when the copy didn't
  keep();
  const answer = await fetch(address, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...going, ...there }),
    keepalive: document.hidden && going.code.length < MOST_LEAVING, // finishes even though the page is going away
    cache: 'no-store',
  });
  if (answer.status === 409) return false;
  if (!answer.ok) throw Error(answer.status);
  if (waiting === going) waiting = null;
  if (address === SERVICE + online.code) {
    Object.assign(online, { last: going.savedAt, owed: !!waiting });
    keep();
  }
  return true;
}

// Only ever one at a time. While paused, each new save looks again, so the pause ends by itself if the copy online is ours.
async function send() {
  if (!waiting || !online.on || busy) return;
  clearTimeout(timer);
  const address = SERVICE + online.code;
  busy = true;
  looked = Date.now();
  try {
    // turned away: look once more, and if that's no use either, leave it for later
    if (!(await lookAndSend(address)) && !(await lookAndSend(address))) throw Error(409);
    online.failed = false;
  } catch {
    online.failed = true;
  }
  busy = false;
  clearTimeout(timer); // or a timer set while this one was busy would go too soon
  if (waiting && !online.other) timer = setTimeout(send, online.failed ? AGAIN : due(PAUSE));
}

// The player chose this device's airline over the other one. If that one has changed since, the look asks again.
export function keepMine(text) {
  know(online.other.letters);
  online.other = null;
  return copy(text, 0);
}

// Looks up someone's cloud code. Returns { text, savedAt }, or { problem } in words for the player.
export async function findOnline(typed) {
  const code = cleanCode(typed);
  if (!code) return { problem: 'A cloud code has 16 letters and numbers, like K7QF-2MXP-9WCD-HT4R.' };
  try {
    const answer = await fetch(SERVICE + code, { cache: 'no-store' });
    if (answer.status === 404) return { problem: 'Nothing is saved under that code. Check each letter.' };
    if (!answer.ok) throw Error(answer.status);
    const found = await answer.json(),
      read = await fromCode(found?.code);
    return read.text ? { text: read.text, savedAt: +found.savedAt || 0, code, letters: lettersOf(found.code) } : read;
  } catch {
    return { problem: "Couldn't reach the cloud. Check your connection and try again." };
  }
}

// This phone carries on under the code it just restored from.
export function carryOn(code, savedAt, letters) {
  waiting = null;
  Object.assign(online, { code, on: true, last: savedAt, failed: false, ours: letters ? [letters] : [] });
  setOther(null);
  keep();
}

if (canGoOnline) {
  document.addEventListener('visibilitychange', () => document.hidden && send()); // if there's no time, it's owed
  addEventListener('online', () => send());
}
