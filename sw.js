// 一度開いたら、通信がなくても遊べるようにする。
// 中身を変えたら、V をほかのファイルの ?v= と同じ数にする。
const V = '15', NAME = `bakuten-${V}`, q = f => `${f}?v=${V}`;
const CORE = ['./', 'manifest.webmanifest', 'vendor/three.min.js', 'img/icon.svg', q('style.css'), ...['main', 'config', 'game', 'body', 'figure', 'scene', 'replay', 'eyes', 'sound', 'music', 'more', 'ads', 'guide'].map(f => q(`js/${f}.js`)), ...['me.bin', 'me.webp', 'coach.bin', 'coach.webp'].map(f => q(`assets/${f}`)), q('lang/ja.json'), q('lang/en.json')];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('bakuten-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  const keep = res => { if (res.ok) { const c = res.clone(); e.waitUntil(caches.open(NAME).then(b => b.put(r, c))); } return res; };
  // 画面は新しい方を先に、数字の付いたファイルは手元の物を先に使う
  if (r.mode === 'navigate') e.respondWith(fetch(r).then(keep).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('./'))));
  else if (u.searchParams.get('v') === V || u.pathname.includes('/vendor/')) e.respondWith(caches.match(r).then(m => m || fetch(r).then(keep)));
  else e.respondWith(fetch(r).then(keep).catch(() => caches.match(r).then(m => m || Response.error())));
});
