/* Like Daniel service worker: offline shell, background reminders, notification taps. */
const VERSION = "likedaniel-v5";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "badge-96.png", "launchpad-config.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("likedaniel-v") && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if (!new URL(req.url).pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone(); caches.open(VERSION).then((c) => c.put("index.html", copy));
      return res;
    }).catch(() => caches.open(VERSION).then((c) => c.match("index.html"))));
    return;
  }
  e.respondWith(caches.open(VERSION).then((c) => c.match(req)).then((hit) => hit || fetch(req)));
});

/* The page mirrors its next reminders into Cache Storage. When the browser wakes this
   worker (periodic background sync), it shows a reminder that came due in the last 90 minutes. */
async function remindIfDue() {
  const c = await caches.open("likedaniel-state");
  const res = await c.match("./__state"); if (!res) return;
  const { list = [] } = await res.json();
  const last = Number(await (await c.match("./__last"))?.text() || 0);
  const now = Date.now();
  const due = list.filter((x) => x.at <= now && x.at > now - 90 * 60 * 1000 && x.at > last).pop();
  if (!due) return;
  await self.registration.showNotification(due.title, { body: due.body, icon: "icon-192.png", badge: "badge-96.png", tag: "likedaniel", renotify: true, data: { url: "./" } });
  await c.put("./__last", new Response(String(due.at)));
}
self.addEventListener("periodicsync", (e) => { if (e.tag === "likedaniel-reminder") e.waitUntil(remindIfDue()); });

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Like Daniel", { body: d.body || "It's time to pray.", icon: "icon-192.png", badge: "badge-96.png", tag: "likedaniel", data: { url: "./" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const client of list) if ("focus" in client && client.url.startsWith(self.registration.scope)) return client.focus();
    return self.clients.openWindow("./");
  }));
});
