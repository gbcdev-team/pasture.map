// 서비스 워커: 정적 파일만 캐시한다. Supabase 등 다른 출처(명단·출석)는 건드리지 않는다.
const CACHE = "pasture-map-v1";
const CDN_HOSTS = ["cdnjs.cloudflare.com", "cdn.jsdelivr.net"];

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ?v=N이 바뀌면 URL이 달라지므로, 같은 경로의 옛 버전 항목을 지운다.
async function put(cache, req, res) {
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    for (const old of await cache.keys()) {
      const u = new URL(old.url);
      if (u.pathname === url.pathname && u.search !== url.search) await cache.delete(old);
    }
  }
  await cache.put(req, res);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  if (!sameOrigin && !CDN_HOSTS.includes(url.hostname)) return;

  // 화면(HTML)은 네트워크 우선 — 새 버전을 바로 받고, 오프라인이면 캐시로 연다.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => put(c, req, copy)); return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("./")))
    );
    return;
  }

  // 나머지 정적 파일은 캐시 먼저, 뒤에서 갱신.
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      const fresh = fetch(req)
        .then((res) => { if (res.ok || res.type === "opaque") put(cache, req, res.clone()); return res; })
        .catch(() => hit);
      return hit || fresh;
    })
  );
});
