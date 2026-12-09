const CACHE = "xiaomo-k1-v1";
const FILES = [
  "./",
  './NOTICE.md',
  './README.md',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/words/da-ren.jpg',
  './assets/words/da-shan.jpg',
  './assets/words/da-xiang.jpg',
  './assets/words/da-xiao.jpg',
  './assets/words/er-zi.jpg',
  './assets/words/fu-mu.jpg',
  './assets/words/fu-qin.jpg',
  './assets/words/fu-zi.jpg',
  './assets/words/gao-da.jpg',
  './assets/words/gao-shan.jpg',
  './assets/words/gao-xing.jpg',
  './assets/words/hai-zi.jpg',
  './assets/words/mu-qin.jpg',
  './assets/words/mu-zi.jpg',
  './assets/words/nv-er.jpg',
  './assets/words/nv-sheng.jpg',
  './assets/words/nv-zai.jpg',
  './assets/words/san-ge.jpg',
  './assets/words/san-jiao.jpg',
  './assets/words/san-yue.jpg',
  './assets/words/shan-shang.jpg',
  './assets/words/shan-yang.jpg',
  './assets/words/zi-mu.jpg',
  './assets/words/zi-nv.jpg',
  './assets/xiao-mo/front.png',
  './assets/xiao-mo/happy.png',
  './assets/xiao-mo/point.png',
  './assets/xiao-mo/think.png',
  './assets/xiao-mo/thumb.png',
  './css/style.css',
  './index.html',
  './js/app.js',
  './js/grade.js',
  './js/lessons.js',
  './js/speech.js',
  './js/strokes.js',
  './manifest.webmanifest'
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("xiaomo-") && k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((hit) => hit || fetch(event.request))
  );
});
