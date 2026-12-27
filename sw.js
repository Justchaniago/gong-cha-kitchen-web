// Gong Cha Kitchen — service worker
// Cache-first for same-origin assets, network-only for /webhook/ (API is never cached).
const CACHE = "gc-kitchen-batch-sync-v23";
const PRECACHE = [
  "./",
  "./index.html",
  "./login-studio.html",
  "./dashboard.html",
  "./production.html",
  "./waste.html",
  "./manifest.json",
  "./assets/report-page.css",
  "./assets/report-page.js",
  "./assets/dashboard-page.js",
  "./assets/sku-catalogue.js",
  "./assets/n8n-client.js",
  "./assets/session.js",
  "./assets/logo/app-icon-1024.png",
  "./assets/logo/gong-cha-logo.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  // API webhook: network-only, no cache.
  if (url.pathname.startsWith("/webhook/")) {
    e.respondWith(fetch(e.request));
    return;
  }

  // Navigation: network-first with cache fallback (fresh HTML when online).
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request).then(r => r || caches.match("./login-studio.html")))
    );
    return;
  }

  // Aset lain: cache-first.
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }))
  );
});
