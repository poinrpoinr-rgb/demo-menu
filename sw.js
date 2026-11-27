/* ========== Service Worker للعمل الكامل بدون إنترنت (Offline PWA) ========== */
const CACHE_NAME = "demo-menu-cache-v1";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./games.html",
  "./manifest.json",
  "./css/style.css?v=1",
  "./js/app.js?v=1",
  "./js/menu.js?v=1",
  "./js/animations.js?v=1",
  "./js/refresh.js?v=1",
  "./js/extras.js?v=1",
  "./js/firebase-sync.js?v=1",
  "./data/menu.json",
  "./assets/images/logo.svg",
  "./assets/images/game/shawarma.svg",
  "./assets/images/game/burger.svg",
  "./assets/images/game/pizza.svg",
  "./assets/images/game/fries.svg",
  "./assets/images/game/drink.svg",
  "./assets/images/game/bird-idle.svg",
  "./assets/images/game/bird-flap.svg",
  "./assets/images/game/bird-eat.svg",
  "./assets/images/game/bird-happy.svg"
];

/* 1) مرحلة التثبيت: تخزين الملفات الأساسية في الجهاز */
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        CORE_ASSETS.map((url) => cache.add(url).catch(() => {}))
      );
    })
  );
  self.skipWaiting();
});

/* 2) مرحلة التفعيل: حذف أي كاش قديم عند تحديث الإصدار */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

/* 3) اعتراض الطلبات: الشبكة أولاً مع تحديث الكاش، والرجوع للكاش عند انقطاع الإنترنت */
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // تجاهل طلبات Firebase و Google APIs الخارجية (تُدار عبر localStorage أوفلاين)
  if (
    url.hostname.includes("googleapis.com") ||
    url.hostname.includes("firebase") ||
    url.hostname.includes("gstatic.com")
  ) {
    // خطوط Google Fonts نخزنها بالكاش إذا توفرت
    if (url.hostname.includes("fonts.googleapis.com") || url.hostname.includes("fonts.gstatic.com")) {
      event.respondWith(
        caches.match(req).then((cached) => {
          return (
            cached ||
            fetch(req)
              .then((res) => {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((c) => c.put(req, copy));
                return res;
              })
              .catch(() => cached)
          );
        })
      );
    }
    return;
  }

  // تجاهل صفحة الإدارة admin.html لأنها تحتاج إنترنت لتسجيل الدخول
  if (/admin/i.test(url.pathname)) return;

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
        }
        return networkRes;
      })
      .catch(() => {
        return caches.match(req, { ignoreSearch: true }).then((cachedRes) => {
          if (cachedRes) return cachedRes;
          if (req.mode === "navigate") {
            return caches.match("./index.html");
          }
        });
      })
  );
});
