/* 바탕화면 공통 스크립트 — 서버 호출, 화면 도우미(버튼 기다림·창·휴대폰 뒤로), 로고·아이콘 */

/*
 * 서버 호출. 어디서 열렸는지에 따라 알아서 고른다.
 *  1) Apps Script 웹앱 안: google.script.run.api(name, payload)
 *  2) 미리보기·테스트: window.LocalApi(name, payload)
 *  3) GitHub Pages: config.js의 BATANG_API(…/exec)로 fetch POST.
 *     Content-Type을 text/plain으로 보내야 브라우저 사전 확인(preflight) 없이 Apps Script와 통신된다.
 */
var CALL_TIMEOUT_MS = 40000;
function call(name, payload) {
  payload = payload || {};
  var done = function (r) {
    if (r && r.ok) return r.data;
    var e = new Error((r && r.error) || '잠시 문제가 생겼어요.'); if (r && r.auth) e.auth = true; throw e;
  };
  if (window.google && google.script && google.script.run) {
    return new Promise(function (resolve, reject) {
      google.script.run
        .withSuccessHandler(function (r) { try { resolve(done(r)); } catch (e) { reject(e); } })
        .withFailureHandler(function () { reject(new Error('연결이 불안정해요. 다시 시도해 주세요.')); })
        .api(name, payload);
    });
  }
  if (window.LocalApi) {
    return new Promise(function (res) { setTimeout(res, 260); }).then(function () { return done(window.LocalApi(name, payload)); });
  }
  var url = window.BATANG_API || '';
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url) && !window.BATANG_API_DEV) {
    return Promise.reject(new Error('서버 주소가 설정되지 않았어요. 학생회에 알려 주세요.'));
  }
  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, CALL_TIMEOUT_MS) : null;
  return fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ name: name, payload: payload }),
    credentials: 'omit', redirect: 'follow', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined
  }).then(function (res) {
    return res.text().then(function (text) {
      try { return JSON.parse(text); } catch (e) { throw new Error('서버 응답을 읽을 수 없어요. 잠시 뒤 다시 시도해 주세요.'); }
    });
  }, function (err) {
    if (err && err.name === 'AbortError') throw new Error('응답이 늦어요. 이미 처리됐을 수 있으니 목록을 확인한 뒤 다시 시도해 주세요.');
    throw new Error('연결이 불안정해요. 다시 시도해 주세요.');
  }).then(function (r) { if (timer) clearTimeout(timer); return done(r); },
    function (e) { if (timer) clearTimeout(timer); throw e; });
}

function $(s, el) { return (el || document).querySelector(s); }
function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
/* onclick="f('…')"처럼 HTML 속성 안의 JS 문자열에 넣을 값. esc만 쓰면 브라우저가 &#39;를 '로 되돌려 문자열이 깨진다 */
function jsq(s) { return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n\u2028\u2029]/g, ' ')); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

var toastTimer;
function toast(msg) {
  var t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2800);
}

/* 버튼 기다림 표시. 큰 카드 버튼(.big·.pill-btn 등)은 내용을 지우지 않고 크기를 그대로 둔 채 빙글 표시만 얹는다. */
/* label을 주면 누르는 즉시 '○○하고 있어요'로 바뀐다. 끝났다는 표시는 서버가 확인한 뒤에만 한다 */
function busy(btn, on, label) {
  if (!btn) return;
  var keep = !btn.classList.contains('btn');
  if (on) {
    if (keep) { btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); btn.disabled = true; return; }
    btn.style.minWidth = btn.offsetWidth + 'px';
    btn.dataset.label = btn.innerHTML; btn.textContent = label || ''; btn.classList.add('loading'); btn.disabled = true;
  } else {
    if (keep) { btn.classList.remove('busy'); btn.removeAttribute('aria-busy'); btn.disabled = false; return; }
    btn.innerHTML = btn.dataset.label || btn.innerHTML; btn.classList.remove('loading'); btn.disabled = false; btn.style.minWidth = '';
  }
}

/* ── 부드러운 전환 ── */
function isTouch() { return !!((window.matchMedia && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0 || 'ontouchstart' in window); }
function reduceMotion() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
/* 열린 창(overlay) 목록. 휴대폰 '뒤로'를 누르면 맨 위 창부터 닫힌다. */
var OVERLAYS = [];
function openOverlay(m, onClose) {
  m._onClose = onClose || null;
  m._returnFocus = document.activeElement;
  OVERLAYS.push(m);
  document.body.appendChild(m);
  document.body.classList.add('locked');
  // 키보드·화면 읽기 사용자: 창이 열리면 창 안으로 초점을 옮긴다.
  // 휴대폰(터치)에서는 입력칸에 초점을 주면 키패드가 바로 튀어나오고 창이 밀려 올라가므로, 창 자체에만 초점을 둔다.
  // 컴퓨터에서는 첫 화면에 보이는 입력칸, 없으면 첫 버튼(설명서처럼 입력칸이 맨 아래에 있으면 버튼).
  setTimeout(function () {
    if (!m.parentNode) return;
    var box = m.querySelector('[role=dialog]') || m.firstElementChild, f = null;
    if (isTouch()) { if (box) { box.setAttribute('tabindex', '-1'); f = box; } }
    else {
      var inp = m.querySelector('input:not([type=hidden]):not(.hide),textarea,select');
      f = inp && box && inp.getBoundingClientRect().top < box.getBoundingClientRect().top + box.clientHeight - 40 ? inp : m.querySelector('button,[href],[tabindex]');
    }
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) { } }
  }, 60);
  return m;
}
/* 창(overlay)을 바로 지우지 않고 살짝 내려가며 사라지게 */
function closeOverlay(m) {
  if (!m || !m.parentNode || m.classList.contains('closing')) return;
  var i = OVERLAYS.indexOf(m); if (i >= 0) OVERLAYS.splice(i, 1);
  if (!OVERLAYS.length) document.body.classList.remove('locked');
  if (m.id) m.removeAttribute('id');
  var cb = m._onClose; m._onClose = null;
  if (cb) cb();
  var back = m._returnFocus; m._returnFocus = null;
  if (back && back.focus && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { } }
  if (reduceMotion()) return m.remove();
  m.classList.add('closing'); m.style.pointerEvents = 'none';
  setTimeout(function () { m.remove(); }, 200);
}
function closeTopOverlay() { var m = OVERLAYS[OVERLAYS.length - 1]; if (!m) return false; closeOverlay(m); return true; }
/* Esc로 맨 위 창 닫기, Tab은 창 안에서만 돈다 */
document.addEventListener('keydown', function (e) {
  var m = OVERLAYS[OVERLAYS.length - 1]; if (!m) return;
  if (e.key === 'Escape') { e.preventDefault(); closeOverlay(m); return; }
  if (e.key !== 'Tab') return;
  var list = Array.prototype.filter.call(m.querySelectorAll('button,[href],input,textarea,select,[tabindex]:not([tabindex="-1"])'),
    function (x) { return !x.disabled && x.offsetParent !== null; });
  if (!list.length) return;
  var first = list[0], last = list[list.length - 1];
  if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/*
 * 휴대폰 '뒤로'(안드로이드 뒤로 버튼·아이폰 밀어서 뒤로)를 앱 안의 뒤로로 쓴다.
 * 방문 기록에 한 칸을 더 쌓아 두고, 뒤로가 오면 앱이 처리한 뒤 다시 쌓는다.
 * handler()가 false면 첫 화면이다: 한 번 더 누르면 나간다.
 */
function installBackTrap(handler) {
  if (window.google && google.script) return; // Apps Script 안(iframe)에서는 쓰지 않는다
  try {
    history.replaceState({ bth: 0 }, '');
    history.pushState({ bth: 1 }, '');
  } catch (e) { return; }
  var lastRoot = 0;
  window.addEventListener('popstate', function (e) {
    if (e.state && e.state.bth === 1) return; // 앞으로 가기
    var rearm = function () { try { history.pushState({ bth: 1 }, ''); } catch (x) { } };
    if (closeTopOverlay() || handler()) return rearm();
    if (Date.now() - lastRoot < 2200) { history.back(); return; }
    lastRoot = Date.now(); rearm();
    toast('한 번 더 누르면 바탕화면을 나가요');
  });
}

/*
 * 화면 넘김: 휴대폰 앱처럼 '쌓고(push) 걷어 내는(pop)' 방식.
 *  - push(앞으로): 새 화면이 오른쪽에서 통째로 들어와 덮는다. 지금 화면의 복사본은 아래에서 살짝 왼쪽으로 물러나며 어두워진다.
 *  - pop(뒤로): 지금 화면의 복사본이 오른쪽으로 빠져나가고, 아래에 이미 그려 둔 이전 화면이 드러난다.
 * 두 화면이 반투명하게 겹치는 순간이 없다(항상 한 화면이 다른 화면을 불투명하게 덮는다). 새 화면은 아래에서 바로 그려지므로 코드 흐름은 그대로다.
 * 복사본(.nav-ghost)을 돌려준다. '동작 줄이기' 설정이면 아무것도 하지 않고 null.
 */
var NAV_MS = { push: 360, pop: 320 };
function ghostOut(el, mode) {
  var prev = document.getElementById('navGhost'); if (prev) prev.remove();
  if (reduceMotion() || !el || !el.firstElementChild) return null;
  var r = el.getBoundingClientRect();
  var wrap = document.createElement('div'); wrap.id = 'navGhost'; wrap.className = 'nav-ghost ' + mode;
  wrap.setAttribute('aria-hidden', 'true');
  var mover = document.createElement('div'); mover.className = 'nav-mover';
  var c = el.cloneNode(true); c.removeAttribute('id');
  Array.prototype.forEach.call(c.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
  Array.prototype.forEach.call(c.querySelectorAll('.nav-push'), function (x) { x.classList.remove('nav-push'); });
  c.style.cssText = 'position:absolute;margin:0;left:' + r.left + 'px;width:' + r.width + 'px;top:' + r.top + 'px';
  mover.appendChild(c); wrap.appendChild(mover); document.body.appendChild(wrap);
  setTimeout(function () { wrap.remove(); }, NAV_MS[mode] + 80);
  return wrap;
}
/* 아이폰의 '화면 가장자리 밀어서 뒤로'는 브라우저가 스스로 넘김 효과를 보여 준다. 그 직후에는 우리 효과를 겹쳐 틀지 않는다. */
var edgeSwipeAt = 0;
document.addEventListener('touchstart', function (e) {
  var t = e.touches && e.touches[0]; if (!t) return;
  if (t.clientX < 28 || t.clientX > window.innerWidth - 28) edgeSwipeAt = Date.now();
}, { passive: true });
function justEdgeSwiped() { return Date.now() - edgeSwipeAt < 1500; }

/* 화면 안 확인 창 (confirm 대신) */
function ask(title, desc, okLabel) {
  return new Promise(function (resolve) {
    var m = document.createElement('div'); m.className = 'overlay';
    m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><b style="font-size:19px;display:block">' + esc(title) + '</b>' +
      (desc ? '<p class="lead" style="margin:8px 0 0">' + esc(desc) + '</p>' : '') +
      '<div class="row" style="margin-top:20px"><button class="btn soft" data-v="0">아니요</button><button class="btn primary" data-v="1">' + esc(okLabel || '확인') + '</button></div></div>';
    var answer = false;
    m.onclick = function (e) {
      var b = e.target.closest('[data-v]');
      if (b || e.target === m) { answer = !!(b && b.dataset.v === '1'); closeOverlay(m); }
    };
    openOverlay(m, function () { resolve(answer); });
  });
}

var store = {
  get: function (k) { try { return JSON.parse(localStorage.getItem('bth_' + k) || 'null'); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem('bth_' + k, JSON.stringify(v)); } catch (e) { } }
};

/* 로고: logos.js(Apps Script에선 Logos.html)의 LOGO_HWAMYEON('바탕화면' 글자) / LOGO_CIRCLE(동그라미) */
function logoHw(w, cls) { return '<img class="logo-hw' + (cls ? ' ' + cls : '') + '" src="' + (window.LOGO_HWAMYEON || '') + '" alt="바탕화면" width="' + w + '" style="width:' + w + 'px" decoding="async">'; }
function logoCircle(size) { return '<img src="' + (window.LOGO_CIRCLE || '') + '" alt="바탕" width="' + size + '" height="' + size + '" style="display:block">'; }

/* 사진을 휴대폰에서 줄여서 보낸다: 긴 변 1600px, JPEG 80% */
function shrinkPhoto(file, maxSide) {
  return new Promise(function (resolve, reject) {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('사진 파일만 올릴 수 있어요.'));
    var fr = new FileReader();
    fr.onerror = function () { reject(new Error('사진을 읽을 수 없어요.')); };
    fr.onload = function () {
      var img = new Image();
      img.onerror = function () { reject(new Error('이 사진 형식은 열 수 없어요. 다른 사진을 골라 주세요.')); };
      img.onload = function () {
        var max = maxSide || 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/* ── 이달의 캘린더(학우·관리자 공용): 인스타 '이달의 캘린더'와 같은 분류·색. 여러 날 일정은 막대로 이어진다 ── */
var CAL_CATS = ['공약', '정기행사', '운영', '학사', '임용/한능검'];
function catCls(c) { var i = CAL_CATS.indexOf(c); return 'c' + (i < 0 ? 2 : i); }
function ymdOfDate(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function addYmd(ymd, n) { var d = new Date(ymd + 'T12:00:00'); d.setDate(d.getDate() + n); return ymdOfDate(d); }
/* 학과 일정마다 줄(0~5)을 정해 준다: 여러 날 일정이 매일 같은 줄에 이어지게 */
function calSlots(events, first, last) {
  var taken = {};
  events.filter(function (e) { return e.kind === 'event' && (e.end || e.date) >= first && e.date <= last; })
    .sort(function (a, b) { return a.date.localeCompare(b.date) || (b.end || b.date).localeCompare(a.end || a.date); })
    .forEach(function (e) {
      var from = e.date < first ? first : e.date, to = (e.end || e.date) > last ? last : (e.end || e.date), d;
      for (var k = 0; k < 6; k++) {
        var free = true;
        for (d = from; d <= to; d = addYmd(d, 1)) if (taken[d + '#' + k]) { free = false; break; }
        if (!free) continue;
        for (d = from; d <= to; d = addYmd(d, 1)) taken[d + '#' + k] = e;
        break;
      }
    });
  return taken;
}
/* 한 달 칸. items: [{kind:'event'|그 밖, date, end, category}] — event는 색 막대, 그 밖은 회색 점 */
function calMonthGrid(ym, items, selected, today) {
  var y = Number(ym.slice(0, 4)), mo = Number(ym.slice(5, 7));
  var lead = new Date(y, mo - 1, 1).getDay(), days = new Date(y, mo, 0).getDate();
  var taken = calSlots(items, ym + '-01', ym + '-' + ('0' + days).slice(-2)), cells = '';
  for (var i = 0; i < lead; i++) cells += '<span class="cd blank"></span>';
  for (var dd = 1; dd <= days; dd++) {
    var ymd = ym + '-' + ('0' + dd).slice(-2), wd = (lead + dd - 1) % 7, bars = '', more = 0, n = 0, mine = 0;
    items.forEach(function (x) { if (x.date <= ymd && (x.end || x.date) >= ymd) { n++; if (x.kind !== 'event') mine++; } });
    for (var k = 0; k < 6; k++) {
      var e = taken[ymd + '#' + k]; if (!e) continue;
      if (k >= 3) { more++; continue; }
      var st = e.date === ymd || wd === 0, en = (e.end || e.date) === ymd || wd === 6;
      bars += '<i class="bar ' + catCls(e.category) + (st ? ' st' : '') + (en ? ' en' : '') + '" style="top:' + (k * 8) + 'px"></i>';
    }
    cells += '<button class="cd' + (ymd === today ? ' today' : '') + (ymd === selected ? ' on' : '') + (wd === 0 ? ' sun' : wd === 6 ? ' sat' : '') + '" data-d="' + ymd + '" aria-label="' + mo + '월 ' + dd + '일' + (n ? ', 일정 ' + n + '개' : '') + '" aria-pressed="' + (ymd === selected) + '">' +
      '<span class="n">' + dd + '</span><span class="bars">' + bars + '</span><span class="dots">' + (mine ? '<i class="mine"></i>' : '') + (more ? '<b>+' + more + '</b>' : '') + '</span></button>';
  }
  return '<div class="wk">' + ['일', '월', '화', '수', '목', '금', '토'].map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div><div class="cgrid">' + cells + '</div>';
}
function calLegend(withMine) {
  return '<div class="cal-legend">' + CAL_CATS.map(function (c) { return '<span><i class="' + catCls(c) + '"></i>' + c + '</span>'; }).join('') +
    (withMine ? '<span class="me"><i class="mine"></i>앱에서만 · 공지 마감·내 반납·내 예약</span>' : '') + '</div>';
}

function svg(d, sw) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; }
var I = {
  home: svg('<path d="M4 11l8-7 8 7v8.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z"/><path d="M9.5 21v-6h5v6"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>', 2.2),
  chev: svg('<path d="M9 5l7 7-7 7"/>', 2.2).replace('<svg', '<svg class="chev"'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 3),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 2.2),
  book: svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7"/>'),
  ret: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  box: svg('<path d="M3.5 8L12 3.5 20.5 8v8L12 20.5 3.5 16z"/><path d="M3.5 8L12 12.5 20.5 8M12 12.5v8"/>'),
  door: svg('<path d="M5 21V4.5A1.5 1.5 0 0 1 6.5 3h11A1.5 1.5 0 0 1 19 4.5V21"/><path d="M3 21h18"/><circle cx="15" cy="12.5" r="1" fill="currentColor"/>'),
  chat: svg('<path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.4A7.5 7.5 0 1 1 20 12z"/><path d="M8.5 11h7M8.5 14h4"/>'),
  gift: svg('<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8.5h14V12M12 8v12.5"/><path d="M12 8C10.5 4 6.5 4.5 7.5 7c.4 1 2.2 1 4.5 1zM12 8c1.5-4 5.5-3.5 4.5-1-.4 1-2.2 1-4.5 1z"/>'),
  cal: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  bell: svg('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
  help: svg('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><path d="M12 16.8v.2"/>'),
  hist: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4.5l3 2"/>'),
  img: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8.5"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
  cam: svg('<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2.5h6L16.5 7h2A1.5 1.5 0 0 1 20 8.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z"/><circle cx="12" cy="13" r="3.5"/>'),
  ext: svg('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', 2.2),
  sheet: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9h17M3.5 14.5h17M9.5 9v11.5"/>'),
  memo: svg('<path d="M5 19.5h4l10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M14.5 8l3 3"/>'),
  qr: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3M21 14v.01M14 21h3M21 18v3h-1"/>'),
  phone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 2.2),
  list: svg('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', 2.2),
  horn: svg('<path d="M4 10v4a1 1 0 0 0 1 1h2.5l7.5 4V5L7.5 9H5a1 1 0 0 0-1 1z"/><path d="M18 9.5a3.5 3.5 0 0 1 0 5"/><path d="M8 15.5l1 4h2.2"/>'),
  share: svg('<path d="M12 15V4M8 7.5L12 3.5l4 4"/><path d="M6 12.5v6A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5v-6"/>'),
  pin: svg('<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 2.4)
};

/* 타앙이: assets의 TAANG[name] (default, hello, guide, point, surprised, success, thinking, sorry, loading, thanks, book, letter, room) */
function taang(name, w, cls) {
  var src = (window.TAANG || {})[name] || (window.TAANG || {})['default'] || '';
  return '<img class="taang' + (cls ? ' ' + cls : '') + '" src="' + src + '" alt="" aria-hidden="true" width="' + w + '" height="' + Math.round(w * 560 / 720) + '">';
}

/* 사용 설명서(? 아이콘). sections: [{key, title, html}], getWhere: 지금 화면 이름(버그 신고에 붙는다) */
var HELP = null;
/* faq: {render(box)} 를 주면 설명서 위에 [앱 사용법 | 자주 묻는 질문] 탭이 생긴다(학우 화면) */
function setupHelp(getSections, getOpenKey, getWhere, faq) { HELP = { sections: getSections, openKey: getOpenKey, where: getWhere, faq: faq || null }; }
function helpBtn() { return '<button class="icon-btn help-btn" aria-label="' + (HELP && HELP.faq ? '사용 설명서 · 자주 묻는 질문' : '사용 설명서') + '" onclick="openHelp()">?</button>'; }
function openHelp(tab) {
  if (!HELP) return;
  if (typeof tab !== 'string') tab = '';
  var secs = HELP.sections(), open = HELP.openKey ? HELP.openKey() : '';
  var m = document.createElement('div'); m.className = 'overlay help';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="사용 설명서">' +
    '<div class="help-head">' + taang('guide', 56) + '<div class="grow"><b>타앙이의 사용 설명서</b><small>궁금한 곳을 눌러 보세요</small></div>' +
    '<button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button>' +
    // 탭은 위에 붙은 머리글 안에 둔다: 아래로 내려도 늘 보이고, 머리글에 가려 잘리지 않는다
    (HELP.faq ? '<div class="seg help-tabs" role="tablist"><button role="tab" data-tab="guide">앱 사용법</button><button role="tab" data-tab="faq">자주 묻는 질문</button></div>' : '') + '</div>' +
    (HELP.faq ? '<div id="helpFaq" class="help-faq" hidden></div>' : '') +
    '<div id="helpGuide">' + secs.map(function (s) {
      return '<details class="help-sec"' + (s.key === open ? ' open' : '') + '><summary>' + s.title + '</summary><div class="help-body"><div class="help-in">' + s.html + '</div></div></details>';
    }).join('') +
    '<div class="bug">' + taang('sorry', 64) + '<div class="grow"><b>오류·버그 신고</b><small>이상한 점을 적어 주면 학생회에 바로 전해져요. 이름은 저장하지 않아요.</small></div></div>' +
    '<label class="field" style="margin:10px 0 8px"><textarea id="bugText" maxlength="1000" style="min-height:96px" placeholder="예: 반납하기에서 물품을 눌러도 선택이 안 돼요"></textarea></label>' +
    '<div class="row" style="justify-content:flex-end"><span class="grow bug-done" id="bugDone"></span><button class="btn sm primary" id="bugBtn">보내기</button></div>' +
    '</div></div>';
  var show = function (t) {
    if (!HELP.faq) return;
    m.querySelectorAll('.help-tabs button').forEach(function (b) { var on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    m.querySelector('#helpGuide').hidden = t === 'faq';
    var f = m.querySelector('#helpFaq'); f.hidden = t !== 'faq';
    if (t === 'faq' && !f.dataset.ready) { f.dataset.ready = '1'; HELP.faq.render(f); }
    var sh = m.querySelector('.sheet'); if (sh) sh.scrollTop = 0;
  };
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) return closeOverlay(m);
    var tb = e.target.closest('.help-tabs [data-tab]'); if (tb) show(tb.dataset.tab);
  };
  m.querySelectorAll('.help-sec summary').forEach(function (sm) { sm.addEventListener('click', function (e) { e.preventDefault(); toggleSec(sm.parentNode); }); });
  m.querySelector('#bugBtn').onclick = function () { sendBug(this, HELP.where ? HELP.where() : ''); };
  show(tab === 'faq' ? 'faq' : 'guide');
  openOverlay(m);
  // 지금 화면의 설명이 첫 칸이 아니면 그 칸이 머리글 바로 아래에 오게 내린다(첫 칸이면 그대로: 머리글에 가리지 않게)
  var o = tab === 'faq' ? null : m.querySelector('#helpGuide details[open]');
  if (o && o.previousElementSibling) setTimeout(function () {
    var sh = m.querySelector('.sheet'), hd = m.querySelector('.help-head');
    sh.scrollTo({ top: Math.max(0, o.offsetTop - hd.offsetHeight - 8), behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, 80);
}
/* 설명 펼치기·접기를 높이 애니메이션으로 부드럽게 */
function toggleSec(d) {
  var body = d.querySelector('.help-body');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { d.open = !d.open; return; }
  if (d.dataset.anim) return;
  d.dataset.anim = '1';
  var done = function () { body.style.height = ''; body.style.overflow = ''; delete d.dataset.anim; body.removeEventListener('transitionend', done); };
  body.style.overflow = 'hidden';
  if (!d.open) {
    d.open = true; d.classList.add('opening');
    var h = body.scrollHeight;
    body.style.height = '0px'; body.getBoundingClientRect();
    body.style.height = h + 'px';
    body.addEventListener('transitionend', function f() { body.removeEventListener('transitionend', f); d.classList.remove('opening'); done(); });
    setTimeout(function () { if (d.dataset.anim) { d.classList.remove('opening'); done(); } }, 500);
    setTimeout(function () { d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 260);
  } else {
    body.style.height = body.scrollHeight + 'px'; body.getBoundingClientRect();
    d.classList.add('closing'); body.style.height = '0px';
    var fin = function () { body.removeEventListener('transitionend', fin); d.open = false; d.classList.remove('closing'); done(); };
    body.addEventListener('transitionend', fin);
    setTimeout(function () { if (d.dataset.anim) fin(); }, 500);
  }
}
function sendBug(btn, where) {
  var t = document.getElementById('bugText'), text = t.value.trim();
  if (text.length < 5) { toast('어떤 문제인지 5자 이상 적어 주세요'); return t.focus(); }
  var ua = navigator.userAgent, dev = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : '기타';
  var app = /KAKAOTALK/i.test(ua) ? ' · 카카오톡 앱' : /NAVER/i.test(ua) ? ' · 네이버 앱' : '';
  busy(btn, true);
  call('suggest', { category: '버그 신고', anonymous: true, content: text + '\n\n— 신고한 화면: ' + (where || '알 수 없음') + ' · 기기: ' + dev + app })
    .then(function (r) {
      busy(btn, false); btn.disabled = true; btn.textContent = '보냈어요'; t.value = ''; t.disabled = true;
      var codes = store.get('codes') || []; codes.unshift(r.code); store.set('codes', codes.slice(0, 20));
      document.getElementById('bugDone').textContent = '고마워요! 접수번호 ' + r.code;
    }).catch(function (e) { busy(btn, false); toast(e.message); });
}
/* 하단 고정 버튼이 있는 화면 표시(토스트 위치 등) */
function syncFab() { document.body.classList.toggle('has-bottom', !!document.querySelector('#app .bottom')); }
