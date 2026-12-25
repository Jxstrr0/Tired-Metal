// Cloud backup: a copy of the airline on Longlight's own save service, under a private code. Off until you switch it on.
// The code is the only key to the copy, so it stays on this phone: it's never in a save, a backup code or a request's body.
// The service is .github/worker/saves.js in Kelbo.Website. Not to be confused with cloud.js, the private claude.ai page's copy.
import { LIVE_HOST } from '../version.js';
import { fromCode, toCode } from './backup.js';

const SERVICE = 'https://saves.longlight.games/v1/tiredmetal/';
const KEY = 'tired-metal-cloud';
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0, 1, I, L or O to misread
const PAUSE = 4000; // ms after a save before the copy goes
const AGAIN = 30000; // ms before trying again

export const canGoOnline = globalThis.location?.hostname === LIVE_HOST; // the service only answers the live address

// { code, on, last (when a copy last arrived), failed }
export const online = { code: null, on: false, last: 0, failed: false };
try {
  const old = JSON.parse(localStorage.getItem(KEY));
  if (cleanCode(old.code)) Object.assign(online, { code: old.code, on: old.on === true, last: +old.last || 0 });
} catch {}

let waiting = null, // the copy that hasn't gone yet
  timer = 0,
  busy = false;

function keep() {
  try {
    const { code, on, last } = online;
    localStorage.setItem(KEY, JSON.stringify({ code, on, last }));
  } catch {}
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
  keep();
  if (on) return copy(text, 0);
  waiting = null;
}

// Every save comes through here. It's squeezed at once, so it's ready to go if the page is closed.
export async function copy(text, pause = PAUSE) {
  if (!canGoOnline || !online.on) return;
  waiting = { savedAt: Date.now(), code: await toCode(text) };
  clearTimeout(timer);
  if (!pause) return send();
  timer = setTimeout(send, pause);
}

async function send(leaving = false) {
  if (!waiting || !online.on || (busy && !leaving)) return;
  clearTimeout(timer);
  const going = waiting;
  busy = true;
  try {
    const answer = await fetch(SERVICE + online.code, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(going),
      keepalive: leaving, // finishes even though the page is going away
      cache: 'no-store',
    });
    if (!answer.ok) throw Error(answer.status);
    if (waiting === going) waiting = null;
    Object.assign(online, { last: going.savedAt, failed: false });
    keep();
  } catch {
    online.failed = true;
  }
  busy = false;
  if (waiting) timer = setTimeout(send, online.failed ? AGAIN : PAUSE);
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
    return read.text ? { text: read.text, savedAt: +found.savedAt || 0, code } : read;
  } catch {
    return { problem: "Couldn't reach the cloud. Check your connection and try again." };
  }
}

// This phone carries on under the code it just restored from.
export function carryOn(code, savedAt) {
  waiting = null;
  Object.assign(online, { code, on: true, last: savedAt, failed: false });
  keep();
}

if (canGoOnline) {
  document.addEventListener('visibilitychange', () => document.hidden && send(true));
  addEventListener('online', () => send());
}
