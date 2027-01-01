/* 인터넷이 없어도 앱이 열리게 화면 파일만 저장해요. 여행 데이터는 여기 저장하지 않아요. */
const VERSION = '28e5ee2821';
const FILES = ["./", "css/app.css", "fonts/PretendardVariable.woff2", "icons/apple-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "js/all.js", "js/app.js", "js/art.js", "js/backend.js", "js/book.js", "js/detail.js", "js/drive.js", "js/edit.js", "js/files.js", "js/firebase-config.js", "js/fly.js", "js/logic.js", "js/map.js", "js/money.js", "js/more.js", "js/places.js", "js/plan.js", "js/spots.js", "js/store.js", "js/today.js", "js/ui.js", "manifest.webmanifest", "vendor/firebase-app-compat.js", "vendor/firebase-auth-compat.js", "vendor/firebase-database-compat.js"];
self.addEventListener('install', e => e.waitUntil(caches.open('app-' + VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// 처음 두 버전은 스스로 새로 고치지 못해서, 그 버전이 남아 있으면 여기서 새 화면으로 바꿔줘요
const OLD = ['app-f0e4f71fde', 'app-9e81ce4819'];
self.addEventListener('activate', e => e.waitUntil((async () => {
  const ks = await caches.keys(), old = ks.some(k => OLD.includes(k));
  await Promise.all(ks.filter(k => k.startsWith('app-') && k !== 'app-' + VERSION).map(k => caches.delete(k)));
  await self.clients.claim();
  if (old) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open('app-' + VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
