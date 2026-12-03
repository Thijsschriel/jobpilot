const cacheName = 'jobpilot-shell-v4';
const files = ['/', '/style.css', '/app.js', '/icons.js', '/model.js', '/cv.js', '/icon.svg','/manifest.webmanifest'];
self.addEventListener('install', event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files))));
self.addEventListener('activate', event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(x=>x.startsWith('jobpilot-shell-') && x!==cacheName).map(x=>caches.delete(x))))));
self.addEventListener('fetch', event=>{
  const url = new URL(event.request.url);
  if(event.request.method !== 'GET' || url.origin !== self.location.origin || !files.includes(url.pathname)) return;
  event.respondWith(fetch(event.request).catch(()=>caches.match(event.request)));
});
