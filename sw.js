/* Service worker: شبكة أولاً، وإذا ما في إنترنت بيفتح آخر نسخة محفوظة */
const V = 'store-v5';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest?v=3',
  'icon-192.png?v=3',
  'icon-512.png?v=3',
  'apple-touch-icon.png?v=3',
  'notif-badge.png?v=1'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r).then(res => {
      if (res && res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(r).then(m => m || caches.match('index.html')))
  );
});
// لما الزبون يضغط على إشعار تغيّر حالة الطلب: افتح المتجر
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => (l.length ? l[0].focus() : clients.openWindow('./'))));
});
