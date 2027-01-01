/* 인터넷이 없어도 앱이 열리게 화면 파일만 저장해요. 여행 데이터는 여기 저장하지 않아요. */
const VERSION = 'f0e4f71fde';
const FILES = ["./", "css/app.css", "fonts/PretendardVariable.woff2", "icons/apple-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "js/app.js", "js/backend.js", "js/book.js", "js/detail.js", "js/firebase-config.js", "js/logic.js", "js/map.js", "js/maps-key.js", "js/money.js", "js/more.js", "js/plan.js", "js/store.js", "js/today.js", "js/ui.js", "manifest.webmanifest", "vendor/firebase-app-compat.js", "vendor/firebase-auth-compat.js", "vendor/firebase-database-compat.js"];
self.addEventListener('install', e => e.waitUntil(caches.open('app-' + VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('app-') && k !== 'app-' + VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open('app-' + VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
