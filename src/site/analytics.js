// Anonymous play counts, the same as in the other Longlight games (copied from Late Checkout's js/analytics.js).
//
// They show Kelbo where people start, how far they get and where they stop. Each batch is one small POST to PostHog,
// built here: no SDK, no cookies, no id, no recordings, and nothing stored on the phone for it.
// clean() lets through numbers, true or false and short plain words only. Never a save, a code or anything typed.
// year_flown and $pageleave also say how smoothly it ran, as one word (smooth, okay or slow), and the Graphics choice
// (play/smooth.js). Never a number of frames, and nothing about the phone.
//
// Off everywhere but the live address, and off when Play counts is Off in Settings. That choice is kept in
// tired-metal-analytics, only while it's off. Keep https://longlight.games/privacy.html in step with this file.
//
//   startAnalytics()      once at start
//   track(name, props)    queue a note (sent 1.5 s later, several at once)
//   playCountsPref() / setPlayCounts(on)   the switch in Settings
import { howItRan } from '../play/smooth.js';
import { app } from '../state.js';
import { LIVE_HOST, VERSION } from '../version.js';

const TOKEN = 'phc_pu8YscfDveLzvjrL9YFFZUVsnMKpKj5unJZwBQKvpbAP'; // PostHog's public project token: it can only send notes, never read them
const URL_IN = 'https://us.i.posthog.com/i/v0/e/';
export const PLAY_COUNTS_KEY = 'tired-metal-analytics';
const WAIT = 1500; // notes go out together 1.5 s after the first
const MAX = 400;   // at most 400 a visit, so a loop can't flood the free plan
const EVENT = /^\$?[a-z_]{1,32}$/;

const queue = [];
const t0 = Date.now();
let sent = 0;
let timer = 0;
let base = null;
let started = false;
let choice = ''; // this visit's switch, in case storage is blocked

function storage() { try { return globalThis.localStorage || null; } catch (e) { return null; } }
/** "off" once the player has switched Play counts off on this phone, else "on". */
export function playCountsPref(store = storage()) {
  try { return store && store.getItem(PLAY_COUNTS_KEY) === 'off' ? 'off' : 'on'; } catch (e) { return 'on'; }
}
/** Notes go only from the live address, and only while the switch is On. */
export function playCountsOn(host = globalThis.location?.hostname, pref = choice || playCountsPref()) {
  return host === LIVE_HOST && pref !== 'off';
}
/** The Settings switch: On removes the key (nothing stored while on); Off stores "off" and drops what is waiting. */
export function setPlayCounts(on, store = storage()) {
  choice = on ? 'on' : 'off';
  if (!on) queue.length = 0;
  try {
    if (on) store?.removeItem(PLAY_COUNTS_KEY);
    else store?.setItem(PLAY_COUNTS_KEY, 'off');
  } catch (e) { /* storage blocked: the choice lasts this visit only */ }
}

/** Only plain facts leave: a finite number, true or false, or a short word of letters, digits, spaces and . : + - _ */
export function clean(p) {
  const o = {};
  if (!p || typeof p !== 'object') return o;
  for (const k of Object.keys(p)) {
    const v = p[k];
    if (!/^[a-z_]{1,24}$/.test(k)) continue;
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) o[k] = v;
    else if (typeof v === 'string' && /^[\w .:+-]{1,40}$/.test(v)) o[k] = v;
  }
  return o;
}
export const eventName = (name) => typeof name === 'string' && EVENT.test(name);

// An address with everything after the path cut off, so nothing in a query or a # can ride along.
function bare(u) { try { const x = new URL(u); return x.origin + x.pathname; } catch (e) { return ''; } }

// The facts every note shares, worked out once: where the game is, the kind of device, how it was reached.
function baseFacts() {
  if (base) return base;
  const ua = navigator.userAgent || '';
  const ref = bare(document.referrer);
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  let pwa = false;
  try { pwa = !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e) {}
  base = {
    distinct_id: '$posthog_cookieless', $cookieless_mode: true, $process_person_profile: false, $lib: 'longlight-lite', token: TOKEN, // cookieless: PostHog makes the daily code itself
    $host: location.host, $pathname: location.pathname, $current_url: location.origin + location.pathname,
    $raw_user_agent: ua, $timezone: tz, $browser_language: navigator.language || '', // PostHog needs the browser's own description to make the daily code, then drops it
    $device_type: /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|iPhone|iPod|Android/i.test(ua) ? 'Mobile' : 'Desktop',
    $os: /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chrome OS' : /Mac OS X/.test(ua) ? 'Mac OS X' : /Linux/.test(ua) ? 'Linux' : '',
    $browser: /Edg\//.test(ua) ? 'Microsoft Edge' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '',
    $screen_width: screen.width, $screen_height: screen.height, $viewport_width: innerWidth, $viewport_height: innerHeight,
    $referrer: ref || '$direct', $referring_domain: ref ? new URL(ref).hostname : '$direct',
    site: LIVE_HOST, version: VERSION, pwa,
  };
  return base;
}

function send(beacon) {
  clearTimeout(timer);
  timer = 0;
  if (!queue.length) return;
  const body = JSON.stringify({ api_key: TOKEN, batch: queue.splice(0), sent_at: new Date().toISOString() });
  try {
    if (beacon && navigator.sendBeacon) { navigator.sendBeacon(URL_IN, new Blob([body], { type: 'text/plain' })); return; } // the page is going away: a beacon outlives it
    fetch(URL_IN, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'omit' }).catch(() => {});
  } catch (e) { /* offline or blocked: the notes are dropped, never kept */ }
}

/** Queue a note. Does nothing before startAnalytics, off the live address or with the switch Off. */
export function track(name, props) {
  try {
    if (!started || !playCountsOn() || sent >= MAX || !eventName(name)) return;
    sent++;
    const p = Object.assign(clean(props), baseFacts());
    p.played_s = Math.round((Date.now() - t0) / 1000);
    queue.push({ event: name, properties: p, timestamp: new Date().toISOString() });
    if (!timer) timer = setTimeout(send, WAIT);
  } catch (e) { /* a note is never worth an error */ }
}

/** Once, at start: a tap on a Support Longlight link, sending as the game is put away, and the $pageview. */
export function startAnalytics() {
  if (started || typeof document === 'undefined') return;
  started = true;
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href^="https://longlight.games/support"]');
    if (a) track('support_tapped', { from: app.view || 'page' });
  }, true);
  // A phone often never says goodbye: send what is waiting whenever the game is put away.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(true); });
  window.addEventListener('pagehide', () => { track('$pageleave', howItRan()); send(true); });
  track('$pageview', {});
}
