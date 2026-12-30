/* بنك أسئلة — Service Worker: بيخلي الصفحات تفتح بدون إنترنت
   لو غيّرت أي ملف في الموقع، غيّر رقم CACHE_VERSION عشان الطلاب ياخدوا النسخة الجديدة لوحدهم. */
const CACHE_VERSION = 'v8'; // إصلاح صندوق التصحيح 30-12 10:55م
const CACHE_NAME = 'question-bank-' + CACHE_VERSION;

const PAGES = [
  './',
  './index.html',
  './accounting.html',
  './analysis.html',
  './emanagement.html',
  './hr.html',
  './macro.html',
  './statistics.html',
  './strategy.html'
];

const ASSETS = [
  './shakl1.png',
  './icon-192.png',
  './icon-512.png',
  './manifest.json'
];

const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap';
const NETWORK_TIMEOUT = 2000;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // الصفحات وملفاتها
    await Promise.all(
      [...PAGES, ...ASSETS].map(url =>
        cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
      )
    );

    // خط Tajawal: ملف الـCSS وملفات الخط نفسها
    try {
      const res = await fetch(FONT_CSS, { cache: 'reload' });
      if (res && res.ok) {
        const css = await res.clone().text();
        await cache.put(FONT_CSS, res);
        const urls = [...css.matchAll(/url\((https:\/\/[^)]+\.woff2)\)/g)].map(m => m[1]);
        await Promise.all(
          urls.map(u => fetch(u).then(r => (r && r.ok ? cache.put(u, r) : null)).catch(() => {}))
        );
      }
    } catch (e) { /* الخط مش أساسي: الصفحة بتشتغل بخط النظام لو مش موجود */ }

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(k => k.indexOf('question-bank-') === 0 && k !== CACHE_NAME)
        .map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // التنقل بين الصفحات
  if (req.mode === 'navigate') {
    event.respondWith(navigationHandler(req));
    return;
  }

  // خط جوجل (خارج الموقع)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(req));
    return;
  }

  // ملفات الموقع نفسها
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(req));
  }
});

async function navigationHandler(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req, { ignoreSearch: true });

  const networkPromise = fetch(req)
    .then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);

  if (cached) {
    // لو النت بطيء بنعرض النسخة المحفوظة فوراً، والتحديث بيكمل في الخلفية
    const fresh = await Promise.race([networkPromise, delay(NETWORK_TIMEOUT)]);
    return fresh || cached;
  }

  const fresh = await networkPromise;
  if (fresh) return fresh;

  return (
    (await cache.match('./index.html', { ignoreSearch: true })) ||
    (await cache.match('./', { ignoreSearch: true })) ||
    Response.error()
  );
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req, { ignoreSearch: true });

  if (cached) {
    fetch(req)
      .then(res => { if (res && res.ok) cache.put(req, res.clone()); })
      .catch(() => {});
    return cached;
  }

  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    return Response.error();
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(() => resolve(null), ms));
}
