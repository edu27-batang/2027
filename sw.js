/*
 * 바탕화면 서비스 워커 (V9)
 * - 화면 파일(HTML·JS·CSS): "저장본 우선". 휴대폰에 저장해 둔 한 벌로 바로 연다(인터넷을 기다리지 않는다).
 *   배포로 이 파일이 바뀌면 뒤에서 새 한 벌을 통째로 받아 두고, 다음에 열 때부터 쓴다.
 * - VERSION과 FILES는 손으로 고치지 않는다. 화면 파일을 고친 뒤 node tests/sync-apps-script.js 를 돌리면 저절로 바뀐다.
 *   (안 바꾸면 학우에게 옛 화면이 계속 보인다. 자동 테스트가 이것을 확인한다.)
 * - 새로 받은 파일이 FILES의 지문과 다르면(배포 도중 옛 파일이 섞여 온 경우) 그 한 벌은 버리고 다음에 다시 받는다.
 * - 이미지·아이콘도 "저장본 우선". 서버(script.google.com)·글꼴 등 다른 주소, POST 요청, 관리자 화면은 건드리지 않는다.
 *
 * 비상 해제: 문제가 생기면 이 파일 내용을 아래 세 줄로 바꿔 배포하면 모든 기기에서 서비스 워커가 꺼진다.
 *   self.addEventListener('install', function () { self.skipWaiting(); });
 *   self.addEventListener('activate', function () { self.registration.unregister(); });
 *   self.addEventListener('fetch', function () { });
 */
var VERSION = 'v9-05ab460d19';
var FILES = {'index.html': 'b6de19a489882ad9', 'styles.css': 'f81e2963ea1fd459', 'logos.js': 'a7d24de980d2529c', 'common.js': '550e9f9a710653e1', 'app.js': '5c33266698df5070'};
var CACHE = 'bth-' + VERSION;
var IMAGES = ['config.js', 'offline.html', 'manifest.webmanifest', 'img/taang_sorry.svg', 'img/icon-192.png', 'img/favicon.png', 'img/logo-hwamyeon.webp', 'img/logo-circle.webp'];

function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 16); }
/* 화면 파일 하나를 받아 지문을 확인하고 담는다. 다르면 설치 전체가 취소되고, 지금 쓰던 한 벌이 그대로 남는다 */
function take(c, name) {
  return fetch(new Request(name + '?b=' + VERSION, { cache: 'reload' })).then(function (res) {
    if (!res.ok) throw new Error(name + ' ' + res.status);
    return res.clone().arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(function (d) {
      if (hex(d) !== FILES[name]) throw new Error(name + ' 지문이 달라요');
      return c.put(name, res);
    });
  });
}
self.addEventListener('install', function (e) {
  e.waitUntil(caches.has(CACHE).then(function (had) {
    return caches.open(CACHE).then(function (c) {
      return Promise.all(Object.keys(FILES).map(function (n) { return take(c, n); })
        .concat(IMAGES.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () { }); })));
    }).catch(function (err) { // 받다 만 새 한 벌만 버린다. 쓰던 한 벌은 지우지 않는다
      return (had ? Promise.resolve() : caches.delete(CACHE)).then(function () { throw err; });
    });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('bth-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* 관리자 화면이 쓰는 파일(?admin=)은 늘 새로 받는다 */
function isAdmin(url) { return /\/admin(\.html|\.js|\.css)?$/.test(url.pathname) || url.searchParams.has('admin'); }
function isAsset(url) { return /\.(png|webp|svg|jpg|jpeg|gif|ico)$/i.test(url.pathname); }
function nameOf(url) { return url.pathname.slice(new URL(self.registration.scope).pathname.length) || 'index.html'; }
function fromStore(name) { return caches.open(CACHE).then(function (c) { return c.match(name); }); }

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || isAdmin(url)) return;
  var name = nameOf(url);
  if (req.mode === 'navigate') { // 화면 열기: 저장본 → 없으면 새로 받기 → 인터넷이 끊겼으면 안내
    var net = function () { return fetch(req).catch(function () { return caches.match('offline.html'); }); };
    e.respondWith(name === 'index.html' ? fromStore(name).then(function (hit) { return hit || net(); }) : net());
    return;
  }
  if (isAsset(url)) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      });
    }));
    return;
  }
  if (FILES[name] || name === 'config.js') e.respondWith(fromStore(name).then(function (hit) { return hit || fetch(req); }));
});
