/* 패스메이트 웹앱 서비스 워커 — HAE
   인터넷이 되면 늘 새 파일을 먼저 받아 쓰고(업데이트가 바로 보이게), 받은 파일은 저장해 두었다가
   인터넷이 끊기면 저장해 둔 파일로 열어요. Firebase 같은 다른 사이트 요청은 건드리지 않아요. */
const CACHE = 'passmate-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './css/style.css', './css/engine.css',
  './js/catalog.js', './js/firebase-config.js', './js/store.js', './js/charts.js', './js/excel.js', './js/engine.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png', './fonts/PretendardVariable.woff2'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Firebase·글꼴 등 다른 사이트는 그대로
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
