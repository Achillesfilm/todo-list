// App shell cache: the app opens offline; data requests to Supabase always go to the network.
const CACHE = "todo-shell-v4";
const SHELL = ["/", "/config.js", "/vendor/supabase.js", "/js/load.js", "/js/part-01.js", "/js/part-02.js", "/js/part-03.js", "/js/part-04.js", "/js/part-05.js", "/js/part-06.js", "/js/part-07.js", "/js/part-08.js", "/js/part-09.js", "/js/part-10.js", "/css/app-1.css", "/css/app-2.css", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // network first so a new deploy shows up right away; fall back to the cache offline
  e.respondWith(
    fetch(e.request)
      .then(res => { if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request).then(m => m || (e.request.mode === "navigate" ? caches.match("/") : undefined)))
  );
});
