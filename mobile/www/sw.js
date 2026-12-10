/* Hamzeh Center - sw.js
   کش آفلاین رابط برنامه و مدیریت درخواست‌های شبکه */

'use strict';

var CACHE_VERSION = 'hamzeh-center-v1.0.0';

var APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './db.js',
  './auth.js',
  './sync.js',
  './app.js',
  './manifest.webmanifest'
];

/* ---------- نصب و ذخیره فایل‌های اصلی ---------- */

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(function (cache) {
        return cache.addAll(APP_SHELL);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

/* ---------- حذف نسخه‌های قدیمی کش ---------- */

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            if (
              key.indexOf('hamzeh-center-') === 0 &&
              key !== CACHE_VERSION
            ) {
              return caches.delete(key);
            }

            return null;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

/* ---------- تشخیص درخواست‌های API ---------- */

function isApiRequest(url) {
  return (
    url.pathname.indexOf('/api/') === 0 ||
    url.pathname.indexOf('/admin/') === 0
  );
}

/* ---------- پاسخ آفلاین صفحه اصلی ---------- */

function offlinePage() {
  return caches.match('./index.html')
    .then(function (response) {
      return response || caches.match('./');
    });
}

/* ---------- مدیریت درخواست‌ها ---------- */

self.addEventListener('fetch', function (event) {
  var request = event.request;

  if (request.method !== 'GET') {
    return;
  }

  var url;

  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }

  /*
   * داده‌های API هیچ‌وقت داخل کش عمومی ذخیره نمی‌شوند.
   * اطلاعات برنامه در IndexedDB نگهداری می‌شود.
   */
  if (isApiRequest(url)) {
    event.respondWith(
      fetch(request).catch(function () {
        return new Response(
          JSON.stringify({
            detail: 'اتصال به سرور در دسترس نیست.',
            offline: true
          }),
          {
            status: 503,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store'
            }
          }
        );
      })
    );

    return;
  }

  /*
   * برای فایل‌های محلی ابتدا کش بررسی می‌شود.
   * اگر فایل در کش نبود، از شبکه گرفته و برای دفعات بعد ذخیره می‌شود.
   */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request)
        .then(function (cached) {
          if (cached) {
            return cached;
          }

          return fetch(request)
            .then(function (response) {
              if (
                !response ||
                response.status !== 200 ||
                response.type === 'opaque'
              ) {
                return response;
              }

              var copy = response.clone();

              caches.open(CACHE_VERSION)
                .then(function (cache) {
                  return cache.put(request, copy);
                })
                .catch(function () {
                  /* خطای کش نباید مانع نمایش فایل شود. */
                });

              return response;
            })
            .catch(function () {
              if (request.mode === 'navigate') {
                return offlinePage();
              }

              return new Response('', {
                status: 504,
                statusText: 'Offline'
              });
            });
        })
    );
  }
});

/* ---------- دریافت پیام از برنامه ---------- */

self.addEventListener('message', function (event) {
  var data = event.data || {};

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (data.type === 'CLEAR_APP_CACHE') {
    event.waitUntil(
      caches.delete(CACHE_VERSION)
        .then(function () {
          return caches.open(CACHE_VERSION);
        })
        .then(function (cache) {
          return cache.addAll(APP_SHELL);
        })
    );
  }
});

/* پایان فایل sw.js */
