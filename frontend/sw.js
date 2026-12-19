/* Blanket Run — Offline App Shell Service Worker (Network-First) */

const CACHE_NAME = "blanket-run-shell-v19";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/tokens.css",
  "./css/base.css",
  "./css/components.css",
  "./css/layout.css",
  "./css/pages.css",
  "./js/app.js",
  "./js/config.js",
  "./js/utils.js",
  "./js/icons.js",
  "./js/mock-backend.js",
  "./js/api.js",
  "./js/compliance.js",
  "./js/store.js",
  "./js/router.js",
  "./js/ui.js",
  "./js/charts.js",
  "./js/map.js",
  "./js/pages/home.js",
  "./js/pages/login.js",
  "./js/pages/donor.js",
  "./js/pages/shelter.js",
  "./js/pages/volunteer.js",
  "./js/pages/admin.js",
  "./js/pages/map.js",
  "./js/pages/profile.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first so code updates appear immediately on normal reload,
  // with cached shell fallback when genuinely offline.
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          return caches.match("./index.html");
        })
      )
  );
});
