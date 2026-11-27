"use strict";

/* =========================================
   FoodWise - Progressive Web App
   Offline Support + Cache Management
========================================= */

const CACHE_PREFIX = "foodwise-pwa-";
const CACHE_VERSION = "v1";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

const APP_SCOPE = self.registration.scope;

const APP_FILES = [
  new URL("./index.html", APP_SCOPE).href
];

const OPTIONAL_FILES = [
  new URL("./icon-192.png", APP_SCOPE).href,
  new URL("./icon-512.png", APP_SCOPE).href
];


/* =========================================
   INSTALL
   ذخیره فایل اصلی برای اجرای آفلاین
========================================= */

self.addEventListener("install", event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // فایل اصلی برنامه باید حتماً Cache شود.
      await cache.addAll(APP_FILES);

      // آیکون‌ها اختیاری هستند و نبودن آن‌ها
      // نباید نصب Service Worker را خراب کند.
      await Promise.allSettled(
        OPTIONAL_FILES.map(file => cache.add(file))
      );

      await self.skipWaiting();
    })()
  );
});


/* =========================================
   ACTIVATE
   حذف Cache نسخه‌های قدیمی
========================================= */

self.addEventListener("activate", event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys.map(key => {
          if (
            key.startsWith(CACHE_PREFIX) &&
            key !== CACHE_NAME
          ) {
            return caches.delete(key);
          }
        })
      );

      await self.clients.claim();
    })()
  );
});


/* =========================================
   FETCH
   پشتیبانی از حالت آفلاین
========================================= */

self.addEventListener("fetch", event => {
  const request = event.request;

  // فقط درخواست‌های GET
  if (request.method !== "GET") return;

  const requestURL = new URL(request.url);

  // فایل‌های اینترنتی و دامنه‌های خارجی Cache نمی‌شوند.
  if (requestURL.origin !== self.location.origin) return;

  // درخواست‌های خارج از محدوده برنامه نادیده گرفته می‌شوند.
  if (!requestURL.href.startsWith(APP_SCOPE)) return;

  // صفحات اصلی: ابتدا اینترنت، سپس نسخه Cache شده
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);

          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(APP_FILES[0], response.clone());
          }

          return response;

        } catch (error) {
          const cachedPage = await caches.match(APP_FILES[0]);

          if (cachedPage) {
            return cachedPage;
          }

          return new Response(
            "FoodWise is currently unavailable offline.",
            {
              status: 503,
              headers: {
                "Content-Type": "text/plain; charset=utf-8"
              }
            }
          );
        }
      })()
    );

    return;
  }

  // فایل‌های محلی: ابتدا Cache و سپس شبکه
  event.respondWith(
    (async () => {
      const cachedResponse = await caches.match(request);

      if (cachedResponse) {
        return cachedResponse;
      }

      try {
        const response = await fetch(request);

        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }

        return response;

      } catch (error) {
        return new Response("", {
          status: 503,
          statusText: "Offline"
        });
      }
    })()
  );
});