/* ============================================================
   RutaPesada · sw.js — modo sin conexión (Plan Maestro §20)
   La app (shell) y la red vial (data/network.json) quedan en caché
   tras la primera visita: el ruteo y las reglas funcionan sin red.
   El mapa base (tiles OSM) y la geocodificación siguen requiriendo
   conexión; la app lo avisa. Sin servicios adicionales.
   ============================================================ */
const SHELL = "rp-shell-v1";
const NET = "rp-net-v1";
const ASSETS = ["index.html", "css/styles.css", "js/app.js", "js/data.js", "js/router.js", "README.md"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== NET).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);

  // navegación: shell primero
  if (e.request.mode === "navigate") {
    e.respondWith(
      caches.match("index.html").then(hit => hit || fetch(e.request))
        .catch(() => caches.match("index.html"))
    );
    return;
  }

  // red vial: red primero (puede pesar MBs), caché como respaldo
  if (url.pathname.endsWith("data/network.json")) {
    e.respondWith(
      fetch(e.request).then(r => {
        const copy = r.clone();
        caches.open(NET).then(c => c.put(e.request, copy)).catch(() => {});
        return r;
      }).catch(() => caches.match(e.request))
    );
    return;
  }

  // estáticos propios: caché primero
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
        const copy = r.clone();
        caches.open(SHELL).then(c => c.put(e.request, copy)).catch(() => {});
        return r;
      }))
    );
    return;
  }

  // CDN / tiles: red con caché de respaldo
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(SHELL).then(c => c.put(e.request, copy)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request))
  );
});
