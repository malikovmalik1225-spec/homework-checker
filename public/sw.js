// Service worker: ilova qobig'ini (HTML, CSS, JS, ikonkalar) keshlaydi, shunda u tez ochiladi
// va internet bo'lmaganda ham ochiladi. Ma'lumotlar (/api) hech qachon keshlanmaydi.
const CACHE = "hc-shell-v2";
const SHELL = [
  "/",
  "/index.html",
  "/css/app.css",
  "/js/app.js",
  "/js/api.js",
  "/js/ui.js",
  "/js/teacher.js",
  "/js/student.js",
  "/js/editor.js",
  "/js/submission.js",
  "/js/study.js",
  "/js/generators.js",
  "/manifest.webmanifest",
  "/icons/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Avval tarmoqdan (yangi versiya darhol yetib borishi uchun), tarmoq sekin yoki yo'q bo'lsa — keshdan.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  const cacheKey = request.mode === "navigate" ? "/index.html" : request;
  const network = fetch(request).then(async (response) => {
    if (response.ok && response.type === "basic") {
      const cache = await caches.open(CACHE);
      await cache.put(cacheKey, response.clone());
    }
    return response;
  });
  event.waitUntil(network.catch(() => {}));

  event.respondWith(
    Promise.race([
      network,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), NETWORK_TIMEOUT_MS)),
    ]).catch(async () => (await caches.match(cacheKey, { ignoreSearch: true })) || network)
  );
});
