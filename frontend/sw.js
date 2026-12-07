const CACHE_NAME = 'maha-care-app-v9';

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
  '/health'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isApiRequest(url) {
  if (url.pathname.endsWith('.html') || url.pathname.endsWith('.css') || url.pathname.endsWith('.js') || url.pathname.endsWith('.png') || url.pathname.endsWith('.svg') || url.pathname.endsWith('.json')) {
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
    event.respondWith(fetch(request));
    return;
  }

  // Network-first with cache fallback for HTML/CSS/JS/icons
  event.respondWith(
    fetch(request)
      .then((networkRes) => {
        if (networkRes && networkRes.ok) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return networkRes;
      })
      .catch(() => caches.match(request))
  );
});
