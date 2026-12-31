const root = self.registration.scope;
const prefix = "LingLongCalcUI:" + root;
const cacheName = prefix + "0ece710be2fa9165";
const assets = (root.endsWith("/rebuild/") ? ["./","index.html"] : ["./","dist/LingLong-Calc.html","manifest.webmanifest",
  "icon-180.png","icon-192.png","icon-512.png"]).map(path => new URL(path,root).href);
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await cache.addAll(assets.map(url => new Request(url,{cache:"reload"})));
  await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const key of await caches.keys())
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  url.search = "";
  if (event.request.method !== "GET" || !assets.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const res = await fetch(event.request,{cache:"no-store",signal:AbortSignal.timeout(8000)});
      if (res.ok && !res.redirected) {
        await cache.put(url.href,res.clone()).catch(() => {});
        return res;
      }
      return await cache.match(url.href) || res;
    } catch {
      return await cache.match(url.href) || Response.error();
    }
  })());
});
