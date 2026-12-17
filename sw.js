// Firechat service worker: lets the app open instantly and work as a Home Screen app.
// Always tries the internet first, so updates show up straight away.
const CACHE = "firechat-v2";
const SHELL = [
  "./", "index.html", "style.css", "app.js", "config.js", "manifest.webmanifest",
  "icons/icon-180.png", "icons/icon-192.png", "icons/logo.png",
  "fonts/orbitron-latin-700-normal.woff2", "fonts/orbitron-latin-900-normal.woff2",
  "fonts/chakra-petch-latin-400-normal.woff2", "fonts/chakra-petch-latin-600-normal.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
  );
});

// ---------- Notifications ----------
// The Worker sends these through Firebase Cloud Messaging.

self.addEventListener("push", (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { /* not JSON */ }
  const n = p.notification || {};
  const d = p.data || {};
  const link = (p.fcmOptions && p.fcmOptions.link) || d.link || "./";
  const tag = n.tag || d.chatId || "firechat";
  event.waitUntil(self.registration.showNotification(n.title || d.senderName || "Firechat", {
    body: n.body || d.preview || "New message",
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    tag,
    renotify: true,
    data: { link },
  }));
});

// Tapping a notification opens Firechat on that chat
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.link) || "./", self.registration.scope);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of windows) {
      if (w.url.startsWith(self.registration.scope)) {
        await w.focus();
        w.postMessage({ openHash: url.hash });
        return;
      }
    }
    await self.clients.openWindow(url.href);
  })());
});
