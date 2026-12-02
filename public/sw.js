// 서비스 워커: 화면 파일은 미리 담고, 레시피 읽기는 네트워크 우선, 사진은 캐시 우선.
// 화면 파일을 바꿔 배포할 때는 CACHE 이름의 숫자를 올린다(옛 캐시가 지워진다).
const CACHE = "recipe-v1";
const SHELL = [
  "/",
  "/app.css",
  "/manifest.webmanifest",
  "/fonts/PretendardVariable.woff2",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/js/api.js",
  "/js/cook.js",
  "/js/detail.js",
  "/js/form.js",
  "/js/lib.js",
  "/js/list.js",
  "/js/login.js",
  "/js/main.js",
  "/js/photo.js",
  "/js/ui.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw new Error("offline");
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

// 화면 파일: 캐시를 바로 주고, 뒤에서 새로 받아 다음 방문에 반영한다.
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  const refresh = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);
  return hit ?? (await refresh) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return; // 로그인·저장·삭제는 항상 서버로 간다
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname === "/api/recipes" || /^\/api\/recipes\/\d+$/.test(url.pathname)) {
    event.respondWith(networkFirst(request));
  } else if (url.pathname.startsWith("/api/")) {
    return; // /api/me 등은 캐시하지 않는다
  } else if (url.pathname.startsWith("/uploads/")) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request));
  }
});
