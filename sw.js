// Keeps a copy of the game's files so it opens with no signal. With a signal you always get the newest files.
// It only ever touches this game's own cache, and only this game's own files.
'use strict';
const CACHE = 'tired-metal-files';
const PATIENCE = 4000; // ms to wait for the page before using the copy
let offline = false; // decided when the page is opened, so one visit never mixes old files with new

const newest = async (request) => {
  const answer = await fetch(request, { cache: 'no-cache' }); // asks whether the file changed, and rarely downloads it
  if (answer.ok) (await caches.open(CACHE)).put(request, answer.clone());
  return answer;
};
const copyOf = (request) => caches.match(request, { cacheName: CACHE, ignoreSearch: true });

async function openPage(request) {
  const kept = await copyOf(request);
  offline = false;
  try {
    if (!kept) return await newest(request);
    const answer = await Promise.race([
      newest(request),
      new Promise((_, giveUp) => setTimeout(giveUp, PATIENCE, Error('too slow'))),
    ]);
    if (!answer.ok) throw Error(answer.status); // a busy server: the copy is better than its error page
    return answer;
  } catch (e) {
    if (!kept) throw e;
    offline = true;
    return kept;
  }
}

async function getFile(request) {
  const kept = await copyOf(request);
  if (offline && kept) return kept;
  try {
    const answer = await newest(request);
    return answer.ok || !kept ? answer : kept;
  } catch (e) {
    if (kept) return kept;
    throw e;
  }
}

addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('tired-metal-') && name !== CACHE) await caches.delete(name);
      await clients.claim();
    })(),
  ),
);

addEventListener('fetch', (e) => {
  const { request } = e,
    url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/passport-stamp.html') || request.cache === 'no-store') return;
  e.respondWith(request.mode === 'navigate' ? openPage(request) : getFile(request));
});

// The page sends the files it loaded before this worker was running.
addEventListener('message', (e) => {
  const mine = (e.data?.keep || []).filter((u) => typeof u === 'string' && u.startsWith(location.origin + '/'));
  e.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(mine.map(async (u) => (await cache.match(u)) || cache.add(u).catch(() => {}))),
    ),
  );
});
