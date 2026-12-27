const BUILD_VERSION = 'f3aa499da85f05bc';
const BUILD_FILES = ["styles.css","data/campus.js","assets/sprites.js","js/core.js","js/api.js","js/account.js","js/home.js","js/catalog.js","js/insights.js","js/diary.js","js/meal.js","js/app.js","award.css","js/celebration.js","storage.js","insights.js","device.js","diary.js","mobile.css","manifest.webmanifest","rice-192.png","rice-512.png","rice-maskable.png","index.html"];
'use strict';

// build.mjs supplies the content hash and the complete, relative file list.
const prefix = 'campus-food-' + self.registration.scope + '-';
const cacheName = prefix + BUILD_VERSION;

self.addEventListener('install',event => {
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
        BUILD_FILES.map(file => new Request(new URL(file,self.registration.scope),{cache:'reload'}))
    )));
});
self.addEventListener('activate',event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) {
            if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});
self.addEventListener('fetch',event => {
    if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
    const url = new URL(event.request.url);
    if (url.pathname === new URL(self.registration.scope).pathname) url.pathname += 'index.html';
    event.respondWith(caches.open(cacheName).then(async cache =>
        await cache.match(url.href,{ignoreSearch:true}) || fetch(event.request)));
});
