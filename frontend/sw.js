const CACHE_NAME = 'maha-care-app-v11';

const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/register.html',
  '/dashboard.html',
  '/doctors.html',
  '/book-appointment.html',
  '/appointment-history.html',
  '/profile.html',
  '/admin-login.html',
  '/admin-dashboard.html',
  '/doctor-login.html',
  '/doctor-dashboard.html',
  '/css/styles.css',
  '/js/api.js',
  '/js/i18n.js',
  '/js/auth.js',
  '/js/register.js',
  '/js/dashboard.js',
  '/js/doctors.js',
  '/js/book-appointment.js',
  '/js/appointment-history.js',
  '/js/profile.js',
  '/js/admin-login.js',
  '/js/admin-dashboard.js',
  '/js/doctor-login.js',
  '/js/doctor-dashboard.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon.svg'
];

const API_PATH_PREFIXES = [
  '/login',
  '/register',
  '/logout',
  '/dashboard',
  '/departments',
  '/doctors',
  '/appointments',
  '/profile',
  '/admin/',
  '/doctor/',
  '/health'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(APP_SHELL_ASSETS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

function isApiRequest(url) {
  if (
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.json')
  ) {
    return false;
  }
  return API_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache live API responses
  if (isApiRequest(url)) {
    event.respondWith(
      (async () => {
        return await fetch(request);
      })()
    );
    return;
  }

  // Network-first with cache fallback for HTML/CSS/JS/icons
  event.respondWith(
    (async () => {
      try {
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok) {
          const clone = networkRes.clone();
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, clone);
        }
        return networkRes;
      } catch (_err) {
        return await caches.match(request);
      }
    })()
  );
});
