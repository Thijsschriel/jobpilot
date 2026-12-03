const cacheName = 'jobpilot-shell-v7';
const files = new Set(['/', '/style.css?v=7', '/app.js?v=7', '/icons.js', '/model.js', '/cv.js', '/vacancy-map.js', '/icon.svg', '/manifest.webmanifest']);
self.addEventListener('install', event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll([...files].map(path=>new Request(new URL(path,self.location.origin),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('jobpilot-shell-')&&key!==cacheName).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event=>{
  const url = new URL(event.request.url);
  const path=event.request.mode==='navigate' && url.pathname==='/' ? '/' : url.pathname+url.search;
  if(event.request.method !== 'GET' || url.origin !== self.location.origin || !files.has(path)) return;
  event.respondWith(fetch(event.request,{cache:'no-store'}).catch(async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(path) || Response.error();
  }));
});
