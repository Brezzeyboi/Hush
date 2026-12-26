// Static resources only. Navigation always respects the private site's sign-in gate.
const VERSION = "hush-react-1";
self.addEventListener("install", (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("hush-ui-") && name !== VERSION)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request,
    u = new URL(req.url);
  if (
    req.method !== "GET" ||
    u.origin !== location.origin ||
    req.headers.has("Range")
  )
    return;
  if (req.mode === "navigate" && u.pathname === "/") {
    e.respondWith(
      fetch(req).catch(
        () =>
          new Response(
            '<!doctype html><meta name=viewport content="width=device-width, initial-scale=1"><title>Hush</title><body style="background:#000000;color:ivory;font:17px system-ui;padding:10vh 7vw"><h1>You’re offline</h1><p>Reconnect to stream music. Your saved library stays on this device.</p><a href="/" style="color:#cfebe4">Try again</a>',
            { headers: { "Content-Type": "text/html;charset=utf-8" } },
          ),
      ),
    );
    return;
  }
  if (!/^\/[\w-]+[.](js|css|ttf|png)$/.test(u.pathname)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match(req);
      if (hit && /\.(png|webp|ttf)$/.test(u.pathname)) return hit;
      try {
        let r = await fetch(req);
        if (
          r.ok &&
          !r.redirected &&
          !r.headers.get("Content-Type")?.includes("text/html")
        )
          await cache.put(req, r.clone()).catch(() => {});
        return r;
      } catch (err) {
        if (hit) return hit;
        throw err;
      }
    })(),
  );
});
