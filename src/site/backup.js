// Backup codes: the whole airline as text you can keep in a note and paste back in on any phone.
//
//   TM1:z<the save, squeezed with deflate, in base64url>.<7 check letters>      (p instead of z: not squeezed)
//
// The check letters catch a code that was cut short. Adapted from Late-Checkout js/save.js (25 December 2026).
// Never drop a way of reading old codes: they're all some players have.
const START = 'TM1:';
const MOST = 4 * 1024 * 1024; // far past any real save, so a tiny code can't unpack into something huge
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toLetters(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += LETTERS[(n >> 18) & 63] + LETTERS[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += LETTERS[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += LETTERS[n & 63];
  }
  return out;
}

const fromLetters = (text) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// FNV-1a, a quick fingerprint, as 7 letters and numbers
function checkLetters(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).padStart(7, '0');
}

const through = (bytes, machine) => new Blob([bytes]).stream().pipeThrough(machine);

async function unsqueeze(bytes) {
  const reader = through(bytes, new DecompressionStream('deflate-raw')).getReader(),
    parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts).text();
    size += value.length;
    if (size > MOST) {
      await reader.cancel();
      throw Error('too big');
    }
    parts.push(value);
  }
}

// A save's text as a code.
export async function toCode(text) {
  const bytes = new TextEncoder().encode(text);
  let body;
  try {
    const small = await new Response(through(bytes, new CompressionStream('deflate-raw'))).arrayBuffer();
    body = START + 'z' + toLetters(new Uint8Array(small));
  } catch {
    body = START + 'p' + toLetters(bytes); // an old browser that can't squeeze
  }
  return body + '.' + checkLetters(body);
}

// A code came from outside, so nothing in it is trusted: only plain words and numbers, the way the game writes them.
// (Screens put names from the save into the page, so a < in there could do harm.)
function plain(x, depth = 0) {
  if (typeof x === 'string') return x.length <= 200 && !/[<>&"`]/.test(x) && !(x in {}); // 'constructor' is in every table
  if (typeof x !== 'object' || x === null) return true;
  if (depth > 12) return false;
  // a space too: the spring flight's books are kept under names like "Parked planes"
  return Object.entries(x).every(([k, v]) => /^[\w -]{1,60}$/.test(k) && k !== '__proto__' && plain(v, depth + 1));
}

// Reads a pasted code. Returns { text }, the save as it was, or { problem }, in words for the player.
export async function fromCode(pasted) {
  // chat and note apps add spaces and line breaks, and turn - into a longer dash
  const code = String(pasted).replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, '').replace(/[\u2010-\u2015\u2212]/g, '-');
  if (!code) return { problem: 'Paste a backup code first.' };
  if (!code.startsWith(START)) return { problem: `That isn't a Tired Metal backup code. They start with ${START}` };
  const dot = code.lastIndexOf('.'),
    body = code.slice(0, dot);
  if (dot < 0 || checkLetters(body) !== code.slice(dot + 1).toLowerCase())
    return { problem: 'Part of that code is missing. Copy all of it and try again.' };
  try {
    const bytes = fromLetters(body.slice(START.length + 1)),
      text = body[START.length] === 'z' ? await unsqueeze(bytes) : new TextDecoder().decode(bytes);
    if (plain(JSON.parse(text))) return { text };
  } catch {}
  return { problem: "That code doesn't hold an airline this version can open." };
}
