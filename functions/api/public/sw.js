self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Always fetch live data from the network (no stale API/search caches)
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});
