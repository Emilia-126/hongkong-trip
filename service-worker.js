const CACHE_PREFIX = 'hk-mobile-planner-';
const CACHE_NAME = `${CACHE_PREFIX}v7`;
const APP_FILES = [
  './', './index.html', './packing.html', './styles.css', './app.js', './packing.js', './manifest.json',
  './data/itinerary.json', './data/budget.json', './data/packing.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './icons/Andy.jpg'
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()).then(() => self.clients.matchAll({type:'window'})).then((clients) => clients.forEach((client) => client.postMessage({type:'CACHE_READY', version:CACHE_NAME}))));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const appRoot = new URL('./', self.location.href);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(appRoot.href)) return;
  event.respondWith(fetch(request).then((response) => {
    if (response.ok) return caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone())).then(() => response);
    throw new Error('Network request failed');
  }).catch(() => caches.match(request).then((cached) => {
    if (cached) return cached;
    if (request.mode === 'navigate') return caches.match('./index.html');
    return new Response('離線時無法取得此資料。', {status:503, headers:{'Content-Type':'text/plain; charset=utf-8'}});
  })));
});
