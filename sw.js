// 離線快取：App 本體與教材先存起來，沒有網路也能學習
const VERSION = 'n5-v2.3.0';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/main.js', './js/util.js', './js/store.js', './js/srs.js', './js/tts.js', './js/ui.js', './js/data.js', './js/romaji.js', './js/audio.js', './js/wordcard.js', './js/stories.js', './js/scenes.js', './js/plan.js', './js/quizgen.js',
  './js/views/runners.js', './js/views/home.js', './js/views/session.js', './js/views/learn.js', './js/views/review.js', './js/views/quiz.js', './js/views/me.js', './js/views/onboarding.js', './js/views/story.js',
  './data/n5/kana.json', './data/n5/vocab.json', './data/n5/kanji.json', './data/n5/grammar.json', './data/n5/reading.json', './data/n5/listening.json', './data/n5/questions.json', './data/n5/daily.json', './data/n5/stories.json', './data/n5/readings.json', './data/n5/audio.json', './data/n5/news.json',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-32.png',
];
const STROKES = 'n5-strokes', AUDIO = 'n5-audio-1';

self.addEventListener('install', e => {
  // 略過瀏覽器暫存，確保拿到剛上傳的檔案；裝好就直接換成新版
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== STROKES && k !== AUDIO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 漢字筆順（KanjiVG）：看過一次就存起來
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/kanjivg')) {
    e.respondWith(caches.open(STROKES).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // 發音音檔：播過就存起來。Safari 會分段要檔案，所以要自己切出那一段回傳
  if (url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3')) {
    e.respondWith(caches.open(AUDIO).then(async c => {
      let hit = await c.match(url.href);
      if (!hit) { const res = await fetch(url.href); if (!res.ok) return res; await c.put(url.href, res.clone()); hit = res; }
      const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || '');
      if (!m) return hit;
      const buf = await hit.arrayBuffer(), a = +m[1], b = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
      if (a >= buf.byteLength) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${buf.byteLength}` } });
      return new Response(buf.slice(a, b + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(b - a + 1), 'Content-Range': `bytes ${a}-${b}/${buf.byteLength}` } });
    }));
    return;
  }

  // 頁面：先試網路，離線時用快取
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  // 每日短篇：先試網路（才會有新文章），3 秒內沒回應就用快取
  if (url.pathname.endsWith('/stories.json')) {
    e.respondWith(caches.open(VERSION).then(async c => {
      const net = fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) c.put(req, res.clone()); return res.ok ? res : null; }).catch(() => null);
      const fast = await Promise.race([net, new Promise(r => setTimeout(() => r(null), 3000))]);
      return fast || await c.match(req, { ignoreSearch: true }) || await net || Response.error();
    }));
    return;
  }
  // 其他檔案：先用快取，背景更新
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
