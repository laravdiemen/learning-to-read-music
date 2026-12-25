/**
 * sw.js — De service worker: zorgt dat de app ook zonder internet opent.
 *
 * Werkwijze: "eerst het netwerk, anders de opgeslagen versie".
 * - Met internet haalt de app altijd de nieuwste bestanden op (en bewaart
 *   die meteen). Na een push naar GitHub heb je de nieuwe versie dus vanzelf.
 * - Zonder internet krijg je de laatst opgeslagen versie.
 *
 * Voeg je een nieuw bestand toe aan de app? Zet het dan ook in APP_FILES,
 * zodat het meteen bij de eerste keer offline beschikbaar is.
 */

const CACHE_NAME = 'noten-v1';

const APP_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'fonts/fraunces-600.woff2',
  'fonts/inter.woff2',
  'fonts/noto-music.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'js/app.js',
  'js/challenge.js',
  'js/chords.js',
  'js/hardest.js',
  'js/intervals.js',
  'js/keyboard.js',
  'js/listen.js',
  'js/melody.js',
  'js/notes.js',
  'js/quiz.js',
  'js/settings-view.js',
  'js/sound.js',
  'js/staff.js',
  'js/stream.js',
  'js/store.js',
  'js/survival.js',
];

// Bij installeren: alle bestanden alvast opslaan.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting()),
  );
});

// Bij activeren: oude opslag (van een vorige CACHE_NAME) opruimen.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Alleen de bestanden van de app zelf; al het andere gewoon doorlaten.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(networkFirst(request));
});

const NETWORK_TIMEOUT_MS = 4000; // trage verbinding? Dan na 4 seconden de opgeslagen versie

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await withTimeout(fetch(request, { cache: 'no-cache' }), NETWORK_TIMEOUT_MS);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    // Onbekende pagina zonder internet: toon de app.
    if (request.mode === 'navigate') return cache.match('./');
    throw new Error('Offline en niet opgeslagen');
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Te traag')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}
