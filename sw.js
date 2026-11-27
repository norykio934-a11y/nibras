const CACHE_NAME = 'nibras-pwa-v52';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './css/base.css',
  './css/features.css',
  './js/logo.js',
  './js/core.js',
  './js/ai-teacher.js',
  './js/onboarding.js',
  './js/teacher-live.js',
  './js/certificates.js',
  './js/medicine.js',
  './js/study-planner.js',
  './js/quiz-battle.js',
  './js/assignments.js',
  './js/mistake-notebook.js',
  './js/parent-portal.js',
  './js/ai-study-gen.js',
  './js/course-bundles.js',
  './js/university-depts.js',
  './js/mock-exam.js',
  './js/analytics.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // لا تخزن دوال Netlify أو Firebase أو طلبات خارجية ديناميكية
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/.netlify/') ||
    url.pathname.includes('firebase-messaging-sw.js')
  ) {
    return;
  }

  // Cache-first للأيقونات الثابتة لسرعة الفتح الفوري
  if (/\/icon-(?:192|512)\.png$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          const ct = (res && res.headers && res.headers.get('content-type')) || '';
          if (res && res.status === 200 && ct.indexOf('image/') === 0) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first لصفحة المنصة وملفات CSS/JS حتى تصل التحديثات فوراً وتعمل أوفلاين عند انقطاع النت
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((c) => c || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
