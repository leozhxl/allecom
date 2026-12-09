// ALL.ECOMM Time — service worker mínimo. Nunca guarda marcações nem respostas de API:
// o ponto só vale com confirmação do servidor. Offline, mostra uma página explicativa.
const CACHE = "allecom-v1";
const SHELL = ["/offline.html", "/brand/allecomm.png", "/icons/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
