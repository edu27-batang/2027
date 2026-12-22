/* 바탕화면 학우 화면 (V9): 로그인 · 홈 · 공지 · 물품대여 · 강의실 예약 · 건의 · 혜택
 * 원칙: 화면을 넘길 때 서버를 기다리지 않는다. 이미 받은 정보로 먼저 그리고, 새 정보는 뒤에서 받아 조용히 바꾼다. */
var APP = '바탕화면';
var ORG = store.get('org') || "교육학과 제45대 학생회 '바탕'";
var S = {
  home: store.get('home'), // 마지막으로 받은 홈 정보(내 대여·예약 포함) — 앱을 열자마자 그린다
  // 물품 대여
  mut: 0, homeAt: 0, homeMut: -1, renting: false, // mut: 빌리기·반납·예약처럼 서버 기록을 바꿀 때마다 1씩 올린다(그 전에 출발한 응답은 버린다)
  cat: null, catAt: 0, tab: '전공서적', q: '', picked: [], sel: [], result: null, reports: {},
  // 강의실
  room: null, roomAt: 0, group: null, month: null, day: null, range: null, roomMine: null, roomTarget: null, photos: [], roomResult: null,
  // 건의
  sgCat: null, sgText: '', anon: true, sgResult: null,
  links: null,
  // 공지: 목록(내용 포함)을 한 번 받아 두고, 상세는 기다리지 않고 연다
  notices: null, ntAt: 0, ntQ: '', ntCat: '전체', ntId: null, ntShowClosed: false,
  me: store.get('user') || { studentId: '', name: '', phone: '', email: '', member: false },
  token: loadToken(),
  resetTok: null, forgotMail: ''
};

/*
 * 속도(V9): 지난번에 받은 공지·캘린더·혜택·자주 묻는 질문·물품 목록을 이 휴대폰에 저장해 두고,
 * 화면을 열면 저장본을 먼저 보여 준 뒤 뒤에서 새로 받아 바뀐 것만 바꾼다. 받은 시각(At)은 0으로 두어 늘 한 번은 새로 확인한다.
 * 빌리기·예약처럼 '지금 남아 있는지'가 중요한 일은 누르는 순간 서버가 다시 확인하므로 저장본 때문에 잘못 빌려지지 않는다.
 */
var KEEP = { notices: 'ntAt', cal: 'calAt', links: 'linksAt', faq: 'faqAt', cat: 'catAt', room: 'roomAt' };
function keepCopy(k) { try { store.set('c_' + k, S[k]); } catch (e) { } }
function restoreKept() { Object.keys(KEEP).forEach(function (k) { var v = store.get('c_' + k); if (v && S[k] == null) { S[k] = v; S[KEEP[k]] = 0; } });
  // 강의실은 오늘 받은 것만 쓴다(날짜가 바뀌면 고를 수 있는 날이 달라진다). 지난 시간은 휴대폰 시계로 먼저 막고, 서버가 곧 다시 알려 준다
  if (S.room) { if (S.room.today !== ymdToday()) S.room = null; else S.room.nowHour = Math.max(S.room.nowHour, new Date().getHours()); }
}
function forgetKept() { try { Object.keys(KEEP).forEach(function (k) { localStorage.removeItem('bth_c_' + k); }); } catch (e) { } }

/* ── 로그인 토큰: '로그인 상태 유지'면 localStorage, 아니면 이 탭에서만(sessionStorage) ── */
function loadToken() {
  try { return localStorage.getItem('bth_token') || sessionStorage.getItem('bth_token') || ''; } catch (e) { return ''; }
}
function saveLogin(token, user, keep) {
  S.token = token; S.me = user;
  try {
    localStorage.removeItem('bth_token'); sessionStorage.removeItem('bth_token');
    (keep ? localStorage : sessionStorage).setItem('bth_token', token);
  } catch (e) { }
  store.set('user', user);
}
/* 서버가 새로 준 토큰으로 바꾼다(로그인 유지 기간 연장). 원래 저장하던 곳(이 기기·이 탭)을 그대로 쓴다 */
function renewToken(token) {
  S.token = token;
  try { (localStorage.getItem('bth_token') ? localStorage : sessionStorage).setItem('bth_token', token); } catch (e) { }
}
function clearLogin() {
  S.token = ''; S.me = { studentId: '', name: '', phone: '', email: '', member: false };
  try { ['bth_token', 'bth_user', 'bth_home'].forEach(function (k) { localStorage.removeItem(k); }); sessionStorage.removeItem('bth_token'); } catch (e) { }
  S.home = null; S.cat = null; S.catAt = 0; S.roomMine = null; S.notices = null; S.ntAt = 0;
  S.hist = null; S.prefs = null; S.cal = null; S.calAt = 0; S.links = null; S.faq = null;
  forgetKept();
}
/* 서버 호출에 토큰을 붙이고, 로그인이 풀렸으면 로그인 화면으로 */
var rawCall = call;
call = function (name, payload) {
  var p = Object.assign({}, payload || {});
  if (S.token && !p.token) p.token = S.token; // 익명 건의에도 붙는다: 서버가 '한 사람당 한도'를 세는 데만 쓰고 저장하지 않는다
  return rawCall(name, p).catch(function (e) {
    if (e && e.auth && S.token) { clearLogin(); stack = []; go('login'); toast('다시 로그인해 주세요'); }
    throw e;
  });
};

/* ───────── 화면 이동 ───────── */
var AUTH_VIEWS = { intro: 1, login: 1, signup: 1, forgot: 1, forgotSent: 1, reset: 1, resetDone: 1 };
var stack = [];
var poll = null;
var navBack = false, noGhost = false; // navBack: 이번 이동은 '뒤로'(걷어 내기) · noGhost: 이번 이동은 넘김 효과 없이
var navFromPop = false;                // 휴대폰 '뒤로'(방문 기록)에서 온 이동인지
var scrollMemo = {};                   // 화면 깊이별 스크롤 위치: 뒤로 오면 보던 자리로 돌아온다
/*
 * 3월 정식 오픈 전 가림막: 서버가 rentOpen/roomOpen을 false로 보내면 물품대여·강의실 예약 화면으로 가는 모든 길(타일·바로 가기·알림·캘린더)을 막고 안내만 띄운다.
 * 시트 [설정]의 '물품대여 열기'·'강의실 예약 열기'를 "사용"으로 바꾸면 열린다. 없애려면 이 블록과 tile()·homeTiles()의 '가림막' 부분을 지운다.
 */
var GATE_VIEWS = { rent: 'rent', pick: 'rent', rented: 'rent', mine: 'rent', returned: 'rent', room: 'room', roomForm: 'room', roomDone: 'room', roomMine: 'room', checkout: 'room', checkedOut: 'room' };
function gateClosed(kind) { var h = S.home; return !!h && (kind === 'rent' ? h.rentOpen === false : h.roomOpen === false); }
function showSoon(kind) {
  var name = kind === 'rent' ? '물품대여는' : '강의실 예약은';
  var m = document.createElement('div'); m.className = 'overlay';
  m.innerHTML = '<div class="sheet soon-sheet" role="dialog" aria-modal="true" aria-labelledby="soonT">' + taang(kind === 'rent' ? 'book' : 'room', 120) +
    '<b id="soonT">' + name + ' 3월에 열려요</b><p class="lead">정식 오픈 준비 중이에요. 그동안 공지·이달의 캘린더·건의·혜택은 지금 바로 쓸 수 있어요.</p>' +
    '<button class="btn primary" data-x>알겠어요</button></div>';
  m.onclick = function (e) { if (e.target === m || e.target.closest('[data-x]')) closeOverlay(m); };
  openOverlay(m);
}
/*
 * 아래 메뉴(앱처럼 늘 보이는 네 칸). 빌리기·예약·건의처럼 아래에 큰 버튼이 있는 화면에서는 숨긴다.
 * 메뉴끼리는 넘김 효과 없이 바로 바뀌고, 칸마다 보던 자리를 기억한다. 지금 칸을 한 번 더 누르면 맨 위로 간다.
 */
var TABS = [['home', 'home', '홈'], ['notices', 'horn', '공지'], ['cal', 'cal', '캘린더'], ['profile', 'user', '내 정보']];
var TAB_OF = { home: 'home', notices: 'notices', cal: 'cal', profile: 'profile', links: 'home', sgMine: '' }; // 메뉴가 보이는 화면 → 켜질 칸('' = 들어온 칸 그대로)
var tabNow = 'home', tabY = {};
function isTab(view) { return TABS.some(function (t) { return t[0] === view; }); }
function goTab(view) {
  var cur = stack.length === 1 && isTab(stack[0]) ? stack[0] : null;
  if (cur === view) { window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); return; }
  if (cur) tabY[cur] = window.scrollY || 0;
  noGhost = true;
  if (view === 'home') home(); else { stack = []; scrollMemo = {}; go(view); }
  if (tabY[view]) window.scrollTo(0, tabY[view]);
}
function paintTabs() {
  var v = stack[stack.length - 1], bar = $('#tabs'), on = v in TAB_OF && !!S.token;
  if (!bar) { bar = document.createElement('nav'); bar.id = 'tabs'; bar.setAttribute('aria-label', '주 메뉴'); document.body.appendChild(bar); }
  document.body.classList.toggle('has-tabs', on);
  if (!on) return;
  tabNow = TAB_OF[v] || (isTab(stack[0]) ? stack[0] : tabNow);
  var un = unreadNotices().length;
  var html = '<div class="in">' + TABS.map(function (t) {
    var n = t[0] === 'notices' ? un : 0;
    return '<button data-tab="' + t[0] + '"' + (t[0] === tabNow ? ' class="on" aria-current="page"' : '') + ' onclick="goTab(\'' + t[0] + '\')"><span class="tb-i">' + I[t[1]] +
      (n ? '<i>' + (n > 9 ? '9+' : n) + '</i>' : '') + '</span><span>' + t[2] + (n ? '<span class="sr"> 안 읽은 공지 ' + n + '개</span>' : '') + '</span></button>';
  }).join('') + '</div>';
  if (bar.innerHTML !== html) bar.innerHTML = html;
}
function go(view, push) {
  if (view === 'rent') view = 'pick'; // 물품대여는 바로 목록부터 연다
  var gk = GATE_VIEWS[view];
  if (gk && gateClosed(gk)) {
    while (stack.length > 1 && GATE_VIEWS[stack[stack.length - 1]]) stack.pop(); // 바로 가기가 미리 쌓아 둔 칸은 걷는다
    if (!$('#app .fade') || AUTH_VIEWS[stack[stack.length - 1]]) { stack = ['home']; go('home', false); } // 바로 가기로 들어온 경우 홈부터
    return showSoon(gk);
  }
  var fromY = window.scrollY || 0;
  if (push !== false) stack.push(view);
  while (closeTopOverlay()) { /* 열린 창은 모두 닫는다 */ }
  if (poll) { clearInterval(poll); poll = null; }
  if (!AUTH_VIEWS[view] && !S.token) { stack = ['login']; view = 'login'; }
  var back = navBack; navBack = false;
  var mode = (noGhost || push === false) ? '' : (back ? 'pop' : 'push'); noGhost = false;
  // 아이폰에서 가장자리를 밀어 뒤로 오면 브라우저가 이미 넘김 효과를 보여 줬다
  if (mode === 'pop' && navFromPop && justEdgeSwiped()) mode = '';
  if (mode === 'push') scrollMemo[stack.length - 2] = fromY;
  var ghost = mode ? ghostOut($('#app'), mode) : null;
  $('#app').innerHTML = '<div class="fade' + (ghost && mode === 'push' ? ' nav-push' : '') + '">' + VIEWS[view]() + '</div>';
  window.scrollTo(0, mode === 'pop' ? (scrollMemo[stack.length - 1] || 0) : push === false ? fromY : 0);
  if (ghost && mode === 'push') {
    // 새 화면은 들어오는 동안만 화면에 고정된 한 장(layer)이고, 다 들어오면 보통 문서 흐름으로 돌아간다
    var layer = $('#app > .fade'), settled = false;
    var settle = function () { if (settled) return; settled = true; layer.classList.remove('nav-push'); ghost.remove(); };
    layer.addEventListener('animationend', function (e) { if (e.target === layer) settle(); });
    setTimeout(settle, NAV_MS.push + 60);
  }
  document.body.classList.toggle('authed', !AUTH_VIEWS[view]);
  syncFab(); paintTabs();
  if (AFTER[view]) AFTER[view]();
  // 뒤로 왔으면 보던 자리로(목록은 AFTER에서 그려지므로 그 뒤에 한 번 더 맞춘다)
  if (mode === 'pop' && scrollMemo[stack.length - 1]) window.scrollTo(0, scrollMemo[stack.length - 1]);
}
/* 화면 위 화살표 */
function back() {
  if (stack.length <= 1) return sysBack();
  stack.pop(); navBack = true; go(stack.pop() || 'home');
  return true;
}
/* 휴대폰 '뒤로'. 첫 화면이면 false(한 번 더 누르면 나간다) */
function sysBack() {
  navFromPop = true; setTimeout(function () { navFromPop = false; }, 0);
  if (stack.length > 1) return back();
  var v = stack[0];
  if (S.token && v !== 'home') { noGhost = isTab(v); home(); return true; }
  if (!S.token && v && v !== 'login' && v !== 'intro') { stack = []; navBack = true; go('login'); return true; }
  return false;
}
function home() { stack = []; scrollMemo = {}; S.picked = []; S.reports = {}; S.sel = []; S.q = ''; S.range = null; S.photos = []; navBack = true; go('home'); }
function to(view) { go(view); }

function topbar(title, right) {
  return '<div class="top"><button class="icon-btn" onclick="back()" aria-label="뒤로">' + I.back + '</button>' +
    '<div class="ttl">' + (title || '') + '</div><div class="top-r">' + (right || '') + helpBtn() + '</div></div>';
}
/* 첫머리: 큰 제목 하나 + 한 줄 설명 + 탕이. 아래 메뉴에서 바로 연 화면에는 뒤로 화살표가 없다 */
function phead(title, lead, pose, right, leadId) {
  return '<div class="top phd">' + (stack.length > 1 ? '<button class="icon-btn" onclick="back()" aria-label="뒤로">' + I.back + '</button>' : '') +
    '<h1 class="ph-t">' + title + '</h1><div class="top-r">' + (right || '') + helpBtn() + '</div></div>' +
    (lead == null ? '' : '<div class="ph-l"><p class="lead"' + (leadId ? ' id="' + leadId + '"' : '') + '>' + lead + '</p>' + (pose ? taang(pose, 72) : '') + '</div>');
}
/* 홈 타일 이름: '물품대여 화면'처럼 끝의 '화면'을 은은하게 */
function hw(name) { return esc(name) + ' <span class="hl">화면</span>'; }
function hero(title, lead, pose, leadId) {
  return '<div class="hero"><div class="grow"><h1 class="title">' + title + '</h1>' +
    '<p class="lead"' + (leadId ? ' id="' + leadId + '"' : '') + '>' + lead + '</p></div>' + taang(pose, 104) + '</div>';
}
function doneMark(pose) { return taang(pose || 'success', 168); }
function oops(msg, pose) { return '<div class="oops">' + taang(pose || 'sorry', 110) + '<div>' + esc(msg) + '</div></div>'; }
function bottom(html) { return '<div class="bottom"><div class="in">' + html + '</div></div>'; }
function skel(n) { var s = ''; for (var i = 0; i < (n || 3); i++) s += '<div class="skel"></div>'; return '<div class="list" aria-busy="true">' + s + '</div>'; }
/* 숫자만 입력 */
function digitsOnly(el, max) { var v = el.value.replace(/\D/g, '').slice(0, max); if (v !== el.value) el.value = v; }
/* 반납 기한 짧게: '오늘까지' · '내일까지' · '11월 8일 (일)까지' */
function dueShort(r) { return (r.dueRel ? r.dueRel : r.due) + '까지'; }
/* 대여 정지 규칙(주황 박스) */
function ruleNote(c, late) {
  return '<div class="note rule"><b class="mk">!</b><div>' + (late ? '지금 이번 학기 연체 <b>' + late + '회</b>예요.<br>' : '') +
    '이번 학기에 연체 횟수가 <b>' + c.lateLimit + '회</b>가 되거나 <b>분실·파손</b>이 확인되면 <b>' + c.banDays + '일</b> 동안 대여가 정지돼요.</div></div>';
}

var VIEWS = {
  /* ───────── 홈 ───────── */
  home: function () {
    return '<div class="home-head">' + logoHw(170, 'home-logo') + '<div class="top-r">' + bellBtn() + helpBtn() + '</div></div>' +
      '<div id="myBox">' + myBox() + '</div>' +
      '<div class="tiles" id="tiles">' + homeTiles() + '</div>' +
      '<div id="ntBox">' + noticeStrip() + '</div>' + a2hsCard() +
      '<p class="foot" id="homeFoot">' + esc(ORG) + '</p>';
  },

  /* ───────── 물품대여 ───────── */
  pick: function () {
    return rentHead('pick') + '<div id="rentNote">' + rentNoteHtml(S.cat) + '</div>' +
      '<div class="chips" role="tablist" aria-label="물품 구분" id="seg"></div>' +
      '<label class="search">' + I.search + '<input id="q" type="search" placeholder="이름이나 번호로 찾기" autocomplete="off" aria-label="물품 찾기" value="' + esc(S.q) + '"></label>' +
      '<div id="items">' + skel(4) + '</div><div id="rentRule">' + rentRuleHtml(S.cat) + '</div>' +
      bottom('<button class="btn primary" id="pickBtn" disabled onclick="openCheck()">골라 주세요</button>');
  },
  rented: function () {
    var r = S.result, rep = r.reported || [];
    var repCard = rep.length ? '<div class="h2">학생회에 알린 물품</div><div class="card">' + rep.map(function (x) {
      return '<div class="row line"><span class="num">' + esc(x.id) + '</span><span class="grow nm">' + esc(x.name) + '</span><span class="chip bad">' + (x.kind === 'missing' ? '자리에 없어요' : '파손') + '</span></div>';
    }).join('') + '</div>' : '';
    if (!r.items.length) {
      return '<div class="done">' + doneMark('thanks') +
        '<h1 class="title" style="margin-top:14px">알려 줘서 고마워요</h1><p class="lead">학생회가 확인하고 정리할게요</p></div>' + repCard +
        bottom('<button class="btn primary" onclick="home()">확인</button>');
    }
    var same = r.items.every(function (x) { return x.due === r.items[0].due; });
    return '<div class="done">' + doneMark('success') +
      '<h1 class="title" style="margin-top:14px">빌렸어요</h1><p class="lead" style="margin:0">' + (same ? '반납 기한' : '가장 빠른 반납 기한') + '</p>' +
      '<div class="due">' + esc(r.dueRel ? r.dueRel + ' 23:59' : r.due) + '</div>' +
      (r.dueRel ? '<p class="lead" style="margin:0">' + esc(r.due) + '</p>' : '<p class="lead" style="margin:0">23:59까지</p>') + '</div>' +
      '<div class="card" style="margin-top:22px">' + r.items.map(function (it) {
        return '<div class="row line"><span class="num">' + esc(it.id) + '</span><span class="grow nm">' + esc(it.name) + '</span>' +
          (same ? '' : '<span class="chip ' + (it.dueRel ? 'warn' : 'mute') + '">' + esc(dueShort(it)) + '</span>') + '</div>';
      }).join('') + '</div>' + repCard +
      '<p class="foot" style="margin-top:16px">물품에 적힌 번호가 맞는지 확인해 주세요</p>' +
      bottom('<button class="btn primary" onclick="home()">확인</button>');
  },
  mine: function () {
    var list = rentMine();
    if (list === null) return rentHead('mine') + '<div id="mineBox">' + skel(2) + '</div>';
    var open = list.filter(function (r) { return r.status === '대여중'; });
    var waiting = list.filter(function (r) { return r.status !== '대여중'; });
    var html = rentHead('mine');
    if (!list.length) {
      return html + '<div class="done">' + taang('thinking', 150) + '<h2 class="title" style="margin-top:14px">빌린 물품이 없어요</h2></div>' +
        bottom('<button class="btn soft" onclick="rentTab(\'pick\')">물품 보러 가기</button>');
    }
    var loc = (S.cat && S.cat.location) || (S.home && S.home.location) || '';
    if (open.length) {
      html += '<div class="h2">반납하려면 ' + esc(loc ? loc + '에' : '제자리에') + ' 돌려놓고 골라 주세요</div>';
      html += '<div class="list">' + open.map(function (r) {
        var on = S.sel.indexOf(r.rid) >= 0;
        var chip = r.overdue ? '<span class="chip bad">' + r.daysLate + '일 지남</span>' : '<span class="chip ' + (r.dueRel ? 'warn' : 'mute') + '">' + esc(dueShort(r)) + '</span>';
        return '<button class="item' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="toggleSel(\'' + jsq(r.rid) + '\', this)"><span class="num">' + esc(r.itemId) + '</span>' +
          '<div class="grow"><div class="nm">' + esc(r.itemName) + '</div><div class="ds">' + chip + '</div></div><span class="check">' + I.check + '</span></button>';
      }).join('') + '</div>';
    }
    if (waiting.length) {
      html += '<div class="h2">학생회가 확인하고 있어요</div><div class="list">' + waiting.map(function (r) {
        return '<div class="item" disabled><span class="num">' + esc(r.itemId) + '</span><div class="grow"><div class="nm">' + esc(r.itemName) + '</div></div><span class="chip warn">반납 확인 중</span></div>';
      }).join('') + '</div>';
    }
    html += open.length
      ? bottom('<button class="btn primary" id="retBtn" ' + (S.sel.length ? '' : 'disabled') + ' onclick="submitReturn(this)">' + (S.sel.length ? '제자리에 돌려놓았어요' : '골라 주세요') + '</button>')
      : bottom('<button class="btn soft" onclick="rentTab(\'pick\')">물품 보러 가기</button>');
    return html;
  },
  returned: function () {
    return '<div class="done">' + doneMark('thanks') +
      '<h1 class="title" style="margin-top:14px">반납했어요</h1><p class="lead">학생회가 확인하면 메일로 알려 드려요</p></div>' +
      bottom('<button class="btn primary" onclick="home()">확인</button>');
  },

  /* ───────── 강의실 예약 ───────── */
  room: function () {
    return phead('강의실 예약', esc(roomLeadText(S.room)), 'room', '<button class="pill-btn" onclick="openRoomMine(this)">' + I.list + '내 예약</button>', 'roomLead') +
      '<div class="h2" style="margin-top:4px">몇 명이 쓰나요?</div><div class="seg group" id="groupSeg"></div>' +
      '<div class="row" style="justify-content:space-between;margin-top:18px"><div class="months" id="months"></div></div>' +
      '<p class="hint" id="openNote" style="margin-top:8px"></p>' +
      '<div class="cal" id="cal"><div class="skel" style="height:260px;border-radius:12px"></div></div>' +
      '<div id="dayBox"></div>' +
      bottom('<button class="btn primary" id="bookBtn" disabled onclick="go(\'roomForm\')">날짜와 시간을 골라 주세요</button>');
  },
  roomForm: function () {
    var r = S.room, g = S.range, two = S.group === 2, min3 = Math.max(3, r.minPeople || 2);
    if (!two && !(parseInt(S.people, 10) >= min3)) S.people = String(min3);
    return topbar('강의실 예약') +
      '<h1 class="title">' + (two ? '이대로 예약할까요?' : '몇 명이 쓰나요?') + '</h1>' +
      '<div class="card" style="margin-bottom:18px"><div class="kv"><span>강의실</span><b>' + esc(r.room) + '</b></div>' +
      '<div class="kv"><span>날짜</span><b>' + esc(dayLabel(S.day)) + '</b></div>' +
      '<div class="kv"><span>시간</span><b>' + hh(g.start) + '~' + hh(g.end) + ' · ' + (g.end - g.start) + '시간</b></div>' +
      (two ? '<div class="kv"><span>인원</span><b>2명</b></div>' : '') + '</div>' +
      (two ? '' :
      '<div class="field"><span>사용 인원 · ' + min3 + '~' + (r.cap || 30) + '명</span><div class="stepper">' +
      '<button type="button" aria-label="한 명 줄이기" onclick="stepPeople(-1)">−</button>' +
      '<input id="k_people" inputmode="numeric" maxlength="3" value="' + (S.people || '') + '" placeholder="몇 명" aria-label="사용 인원" oninput="S.people=this.value.replace(/\\D/g,\'\')">' +
      '<span class="unit">명</span><button type="button" aria-label="한 명 늘리기" onclick="stepPeople(1)">+</button></div></div>') +
      '<label class="field"><span>사용 목적 (선택)</span><input id="k_purpose" maxlength="60" placeholder="예: 전공 스터디, 발표 연습"></label>' +
      bottom('<button class="btn primary" id="roomBtn" onclick="submitRoom(this)">' + hh(g.start) + '~' + hh(g.end) + ' 예약하기</button>');
  },
  roomDone: function () {
    var r = S.roomResult;
    return '<div class="done">' + doneMark('success') +
      '<h1 class="title" style="margin-top:14px">예약했어요</h1><p class="lead" style="margin:0">' + esc(r.room) + '</p>' +
      '<div class="due">' + esc(r.dateLabel) + '</div><div class="due" style="font-size:26px;margin-top:0">' + esc(r.time) + '</div>' +
      '<p class="lead" style="margin:6px 0 0">' + r.people + '명이 써요</p></div>' +
      (r.entry ? '<div class="note info" style="margin-top:24px"><b class="mk">i</b><div>' + esc(r.entry) + '</div></div>' : '') +
      '<div class="note"><b class="mk">!</b><div>다 쓴 뒤에는 원래 상태로 정리하고, <b>내 예약 → 퇴실 사진 올리기</b>에서 강의실 사진을 올려 주세요.</div></div>' +
      bottom('<button class="btn primary" onclick="home()">확인</button>');
  },
  roomMine: function () {
    var list = S.roomMine;
    var html = phead('내 예약', '최근 2주와 앞으로의 예약');
    if (list === null) return html + '<div id="rmBox">' + skel(2) + '</div>';
    if (!list.length) {
      return html + '<div class="done">' + taang('thinking', 150) + '<h2 class="title" style="margin-top:14px">예약이 없어요</h2></div>' +
        bottom('<button class="btn primary" onclick="stack=[\'home\'];go(\'room\')">예약하러 가기</button>');
    }
    html += list.map(function (r) {
      var acts = '';
      if (r.canCheckout) acts += '<button class="btn primary" onclick="openCheckout(\'' + jsq(r.rid) + '\')">' + I.cam.replace('<svg', '<svg width="20" height="20"') + ' 퇴실 사진 올리기</button>';
      if (r.canCancel) acts += '<button class="btn line" onclick="cancelRoom(\'' + jsq(r.rid) + '\', this)">예약 취소</button>';
      return '<div class="rv"><div class="row"><div class="grow"><div class="when">' + esc(r.dateLabel) + '</div>' +
        '<div class="ds" style="font-size:15px;font-variant-numeric:tabular-nums">' + esc(r.time) + (r.people ? ' · ' + r.people + '명' : '') + (r.purpose ? ' · ' + esc(r.purpose) : '') + '</div></div>' + roomChip(r) + '</div>' +
        (acts ? '<div class="acts">' + acts + '</div>' : '') + '</div>';
    }).join('');
    return html + bottom('<button class="btn soft" onclick="stack=[\'home\'];go(\'room\')">새로 예약하기</button>');
  },
  checkout: function () {
    var r = S.roomTarget, info = S.room || {};
    var orig = (info.originals || []);
    return topbar('퇴실하기') +
      '<h1 class="title">원래 상태 그대로,<br>강의실 사진을 찍어 주세요</h1>' +
      '<p class="lead">' + esc(r.dateLabel) + ' · ' + esc(r.time) + ' · 1~3장</p>' +
      '<div class="photos" id="photoBox">' + photoSlots() + '</div>' +
      '<div class="h2" style="margin-top:30px">원래 모습</div>' +
      (info.exit ? '<div class="note" style="margin-top:0"><b class="mk">!</b><div>' + esc(info.exit) + '</div></div>' : '') +
      (orig.length
        ? '<div class="orig">' + orig.map(function (o) { return '<figure><img src="' + esc(o.url) + '" alt="' + esc(o.name) + '" loading="lazy" decoding="async"><figcaption>' + esc(o.name) + '</figcaption></figure>'; }).join('') + '</div>'
        : '<div class="orig-empty" style="margin-top:12px">원본 사진이 아직 없어요.</div>') +
      bottom('<button class="btn primary" id="outBtn" ' + (S.photos.length ? '' : 'disabled') + ' onclick="submitCheckout(this)">' + outLabel() + '</button>');
  },
  checkedOut: function () {
    return '<div class="done">' + doneMark('thanks') +
      '<h1 class="title" style="margin-top:14px">퇴실했어요</h1><p class="lead">깨끗하게 써 줘서 고마워요.<br>학생회가 사진을 확인해요.</p></div>' +
      bottom('<button class="btn primary" onclick="home()">확인</button>');
  },

  /* ───────── 건의 ───────── */
  suggest: function () {
    var cats = [['해 주세요', '~해 주세요'], ['불편해요', '~이 불편해요'], ['기능 추가', '~기능을 넣어 주세요'], ['버그 신고', '~이 안 돼요'], ['기타', '그 밖의 이야기']];
    var mineN = (store.get('codes') || []).length;
    return phead('건의', '학생회만 읽어요', 'letter', '<button class="pill-btn" onclick="go(\'sgMine\')">' + (mineN ? I.list + '내 건의 ' + mineN : I.search + '찾기') + '</button>') +
      '<div class="h2" style="margin-top:6px">어떤 건의인가요?</div>' +
      '<div class="cats">' + cats.map(function (c) {
        return '<button class="cat' + (S.sgCat === c[0] ? ' on' : '') + '" onclick="pickCat(\'' + c[0] + '\', this)"><b>' + c[0] + '</b><small>' + c[1] + '</small></button>';
      }).join('') + '</div>' +
      '<div class="h2">내용</div>' +
      '<label class="field" style="margin-bottom:6px"><textarea id="sg_text" maxlength="1000" aria-label="건의 내용" placeholder="예: 과방 콘센트가 부족해요. 멀티탭을 하나 더 놓아 주세요.">' + esc(S.sgText) + '</textarea>' +
      '<span class="count" id="sg_count">' + S.sgText.length + ' / 1000</span></label>' +
      '<div class="h2">보내는 사람</div>' +
      '<div class="seg"><button id="anonY" class="' + (S.anon ? 'on' : '') + '" onclick="setAnon(true)">익명</button><button id="anonN" class="' + (S.anon ? '' : 'on') + '" onclick="setAnon(false)">실명</button></div>' +
      '<div id="anonBox" style="margin-top:12px"></div>' +
      bottom('<button class="btn primary" id="sgBtn" onclick="submitSuggest(this)">보내기</button>');
  },
  sgDone: function () {
    var r = S.sgResult;
    return '<div class="done">' + doneMark('success') +
      '<h1 class="title" style="margin-top:14px">건의를 보냈어요</h1><p class="lead" style="margin:0">접수번호</p>' +
      '<div class="code">' + esc(r.code) + '</div>' +
      '<p class="lead" style="margin-top:6px">이 번호로 답변을 볼 수 있어요.<br>이 휴대폰에는 기억해 둘게요.</p>' +
      '<button class="btn sm soft" onclick="copyText(\'' + jsq(r.code) + '\')">번호 복사</button></div>' +
      bottom('<button class="btn primary" onclick="home()">확인</button>');
  },
  sgMine: function () {
    return phead('내 건의', '학생회 답변을 접수번호로 확인해요', 'thinking') +
      '<div class="row"><label class="search grow" style="margin-top:0">' + I.search + '<input id="sg_find" maxlength="8" placeholder="접수번호 6자리" aria-label="접수번호" autocomplete="off" style="text-transform:uppercase"></label>' +
      '<button class="btn sm primary" style="height:48px" onclick="findCode(this)">찾기</button></div>' +
      '<div id="sgList">' + skel(1) + '</div>';
  },

  /* ───────── 공지 ───────── */
  notices: function () {
    return phead('공지', esc(noticeLead()), 'guide', '', 'ntLead') +
      '<label class="search" style="margin-top:0">' + I.search + '<input id="nt_q" type="search" placeholder="제목·내용·대상으로 찾기" autocomplete="off" aria-label="공지 찾기" value="' + esc(S.ntQ) + '"></label>' +
      '<div class="chips" id="ntChips" role="tablist" aria-label="분류"></div>' +
      '<div id="ntList">' + (noticeList() ? '' : skel(4)) + '</div>';
  },
  notice: function () {
    var n = findNotice(S.ntId);
    if (!n) return topbar('공지') + '<div class="done">' + taang('thinking', 150) + '<h1 class="title" style="margin-top:14px">내려간 공지예요</h1><p class="lead">학생회가 내렸거나 마감한 지 오래된 공지예요</p></div>' +
      bottom('<button class="btn soft" onclick="back()">공지 목록으로</button>');
    var body = n.content === undefined ? skel(2) : (n.content ? '<div class="nt-body">' + linkify(n.content) + '</div>' : '');
    return topbar('공지', '<button class="icon-btn" aria-label="공지 공유하기" onclick="shareNotice()">' + I.share + '</button>') +
      '<div class="nt-tags"><span class="chip mute">' + esc(n.category) + '</span>' + ddayChip(n, true) + (n.important ? '<span class="chip g">중요</span>' : '') + '</div>' +
      '<h1 class="title nt-title">' + esc(n.title) + '</h1>' +
      '<div class="card nt-meta">' +
      '<div class="kv"><span>마감 기한</span><b>' + (n.deadline ? esc(dueText(n)) + '까지' : '상시 (마감 없음)') + '</b></div>' +
      '<div class="kv"><span>대상</span><b>' + esc(n.target || '교육학과 학우') + '</b></div>' +
      (n.atLabel ? '<div class="kv"><span>올린 날</span><b>' + esc(n.atLabel) + (n.edited ? ' · 수정됨' : '') + '</b></div>' : '') + '</div>' +
      (n.closed ? '<div class="note" style="margin-top:14px"><b class="mk">!</b><div>마감된 공지예요. 궁금한 점은 학생회에 문의해 주세요.</div></div>' : '') +
      '<div id="ntBody">' + body + '</div>' + '<div id="ntPhotos">' + photoStrip(n.photos, '공지 사진') + '</div>' +
      (n.link ? bottom('<a class="btn primary" href="' + esc(n.link) + '" target="_blank" rel="noopener noreferrer">' + (n.closed ? '안내 페이지 열기' : '신청·안내 페이지 열기') + ' ' + I.ext.replace('<svg', '<svg width="20" height="20"') + '</a>') : '');
  },

  /* ───────── 이달의 캘린더 ───────── */
  cal: function () {
    if (!S.calMonth) { S.calDay = ymdToday(); S.calMonth = S.calDay.slice(0, 7); }
    return phead('이달의 캘린더') +
      '<div class="cal-head"><button class="icon-btn" aria-label="이전 달" onclick="calMove(-1)">' + I.left + '</button><b id="calTitle" class="grow" aria-live="polite"></b>' +
      '<button class="btn sm soft" onclick="openCal()">오늘</button><button class="icon-btn" aria-label="다음 달" onclick="calMove(1)">' + I.right + '</button></div>' +
      '<div class="card calc"><div id="calGrid"></div>' + calLegend(true) + '</div>' +
      '<div id="calAgenda"></div>';
  },
  /* ───────── 혜택 ───────── */
  links: function () {
    return phead('혜택', '국민대 시스템과 대학생 혜택', 'point') +
      '<div id="linkBox">' + (S.links ? linksHtml(S.links) : skel(3)) + '</div>';
  }
};

function tile(view, pose, name, sub) {
  var shut = GATE_VIEWS[view] && gateClosed(GATE_VIEWS[view]); // 가림막
  if (shut) sub = '3월에 열려요';
  return '<button class="tile' + (shut ? ' soon' : '') + '" onclick="to(\'' + view + '\')"' + (shut ? ' aria-label="' + (view === 'rent' ? '물품대여' : '강의실 예약') + ', 3월에 열려요"' : '') + '>' + taang(pose, 86, 'tg') + '<div class="tt"><b>' + name + '</b><small id="sub_' + view + '">' + esc(sub) + '</small></div></button>';
}
/* 홈 타일: 설명 대신 지금 상태 */
function homeTiles() {
  var h = S.home || {}, n = function (v) { return v != null; };
  var newAns = newAnswers().length;
  return tile('rent', 'book', hw('물품대여'), n(h.itemsAvailable) ? '빌릴 수 있는 물품 ' + h.itemsAvailable + '개' : '전공서적·복지물품') +
    tile('room', 'room', hw('강의실 예약'), n(h.roomFreeToday) ? (h.roomFreeToday ? '오늘 빈 시간 ' + h.roomFreeToday + '시간' : '오늘은 예약이 다 찼어요') : (h.roomName || '북악관 1005호')) +
    tile('suggest', 'letter', hw('건의'), newAns ? '새 답변 ' + newAns + '개' : '학생회에 건의해요') +
    tile('links', 'point', hw('혜택'), '학교 시스템·대학생 혜택');
}
/* ── 공지 ──
 * 홈에는 진행 중인 공지의 제목·마감만(S.home.notices) 실려 오고, 공지 화면을 열면 내용까지 한 번에 받는다(S.notices).
 * 읽은 공지는 이 휴대폰에 기억해 두고(ntSeen), 안 읽은 수를 아래 메뉴 [공지]에 보여 준다. */
function noticeList() { return S.notices ? S.notices.list : null; }
function noticeBrief() { return (noticeList() || (S.home && S.home.notices) || []).filter(function (n) { return !n.closed; }); }
function findNotice(id) {
  var hit = (noticeList() || []).filter(function (n) { return n.id === id; })[0];
  return hit || ((S.home && S.home.notices) || []).filter(function (n) { return n.id === id; })[0] || null;
}
function seenNotices() { return store.get('ntSeen') || []; }
function unreadNotices() { var seen = seenNotices(); return noticeBrief().filter(function (n) { return seen.indexOf(n.id) < 0; }); }
function markNoticeSeen(id) { var seen = seenNotices(); if (seen.indexOf(id) < 0) { seen.push(id); store.set('ntSeen', seen.slice(-300)); } }
/* 마감이 있는지는 deadline(빈 글자면 상시)으로 본다. 마감이 없으면 daysLeft가 비어 올 수 있다(google.script.run은 null 칸을 빼고 보낸다) */
function hasDue(n) { return !!n.deadline; }
function isSoon(n) { return hasDue(n) && !n.closed && n.daysLeft >= 0 && n.daysLeft <= 3; }
/* '11월 12일 (목) 18:00' — 예전에 받아 둔 정보(시각 없음)는 그날 23:59 */
function dueText(n) { return n.deadlineLabel && /\d:\d\d$/.test(n.deadlineLabel) ? n.deadlineLabel : (n.deadlineLabel || '') + ' 23:59'; }
function dueClock(n) { var t = n.dueTime || '23:59'; return t === '23:59' ? '' : t + ' '; }
/* 마감 칩: 오늘 마감 · 내일 마감 · D-5 · 상시 · 마감 */
function ddayChip(n, long) {
  if (n.closed) return '<span class="chip mute">마감</span>';
  if (!hasDue(n)) return '<span class="chip ok">상시</span>';
  if (n.daysLeft <= 0) return '<span class="chip bad">오늘 ' + dueClock(n) + '마감</span>';
  if (n.daysLeft === 1) return '<span class="chip warn">내일 ' + dueClock(n) + '마감</span>';
  return '<span class="chip ' + (n.daysLeft <= 3 ? 'warn' : 'mute') + '">D-' + n.daysLeft + '</span>';
}
function noticeLead() {
  var b = noticeBrief(), today = b.filter(function (n) { return hasDue(n) && n.daysLeft <= 0; }).length;
  if (!noticeList() && !b.length) return ' ';
  if (!b.length) return '지금 진행 중인 공지가 없어요';
  return '진행 중 ' + b.length + '개' + (today ? ' · 오늘 마감 ' + today + '개' : '');
}
/* 홈의 '곧 마감': 3일 안에 마감하거나 중요한 공지 가운데 안 읽은 것부터 두 개 */
function noticeStrip() {
  var seen = seenNotices();
  var pick = noticeBrief().filter(function (n) { return isSoon(n) || (n.important && seen.indexOf(n.id) < 0); })
    .sort(function (a, b) { // 안 읽은 것 먼저, 그다음 마감이 가까운 순
      var d = (seen.indexOf(a.id) >= 0) - (seen.indexOf(b.id) >= 0);
      return d || (hasDue(a) ? a.daysLeft : 99) - (hasDue(b) ? b.daysLeft : 99);
    }).slice(0, 2);
  if (!pick.length) return '';
  return '<div class="h2" style="margin-top:30px">놓치지 마세요</div><div class="quick">' + pick.map(function (n) {
    var tone = hasDue(n) && n.daysLeft <= 0 ? ' bad' : isSoon(n) ? ' warn' : '';
    return '<button class="qbar' + tone + '" onclick="openNotice(\'' + jsq(n.id) + '\')"><span class="qi">' + I.horn + '</span>' +
      '<span class="qt"><b>' + esc(n.title) + '</b><small>' + (n.deadline ? esc(dueText(n)) + '까지' : '상시') + (n.target ? ' · ' + esc(n.target) : '') + '</small></span>' +
      ddayChip(n) + '<span class="qc" aria-hidden="true">›</span></button>';
  }).join('') + '</div>';
}
function openNotice(id) { S.ntId = id; go('notice'); }
function loadNotices(force) {
  if (S.notices && !force && Date.now() - S.ntAt < 60000) return Promise.resolve(S.notices);
  return once('notices', function () { return call('notices'); }).then(function (r) {
    S.notices = r; S.ntAt = Date.now(); keepCopy('notices');
    if (S.home) { S.home.notices = r.list.filter(function (n) { return !n.closed; }).map(function (n) { var c = Object.assign({}, n); delete c.content; delete c.link; return c; }); store.set('home', S.home); }
    return r;
  });
}
function noticeMatches(n) {
  if (S.ntCat !== '전체' && n.category !== S.ntCat) return false;
  var q = S.ntQ.trim().toLowerCase().replace(/\s/g, '');
  return !q || (n.title + n.category + (n.target || '') + (n.content || '')).toLowerCase().replace(/\s/g, '').indexOf(q) >= 0;
}
function noticeRow(n, seen) {
  var unread = !n.closed && seen.indexOf(n.id) < 0;
  return '<button class="nt' + (n.closed ? ' closed' : '') + (unread ? ' unread' : '') + '" onclick="openNotice(\'' + jsq(n.id) + '\')">' +
    '<span class="nt-dot" aria-hidden="true"></span><span class="nt-t">' + (n.important && !n.closed ? '<span class="nt-pin" aria-label="중요">' + I.pin + '</span>' : '') + esc(n.title) +
    (unread ? '<span class="sr"> (안 읽음)</span>' : '') + '</span>' + ddayChip(n) + '</button>';
}
/* 목록과 분류 칩만 다시 그린다(찾는 글자를 치는 동안 입력칸이 그대로 있도록) */
function renderNotices() {
  var box = $('#ntList'), chips = $('#ntChips'), list = noticeList(); if (!box || !list) return;
  var lead = $('#ntLead'); if (lead) lead.textContent = noticeLead();
  var cats = ['전체'].concat(((S.notices && S.notices.categories) || []).filter(function (c) { return list.some(function (n) { return n.category === c; }); }));
  if (cats.indexOf(S.ntCat) < 0) S.ntCat = '전체';
  chips.innerHTML = cats.length > 2 ? cats.map(function (c) {
    var n = c === '전체' ? list.filter(function (x) { return !x.closed; }).length : list.filter(function (x) { return x.category === c && !x.closed; }).length;
    return '<button role="tab" aria-selected="' + (S.ntCat === c) + '" class="' + (S.ntCat === c ? 'on' : '') + '" onclick="setNoticeCat(\'' + c + '\')">' + c + (n ? ' <i>' + n + '</i>' : '') + '</button>';
  }).join('') : '';
  var hit = list.filter(noticeMatches), seen = seenNotices(), searching = !!S.ntQ.trim();
  if (!list.length) { box.innerHTML = '<div class="done" style="padding-top:28px">' + taang('thinking', 150) + '<h2 class="title" style="font-size:22px;margin-top:10px">아직 올라온 공지가 없어요</h2><p class="lead">새 공지가 올라오면 아래 메뉴의 공지에 숫자가 떠요</p></div>'; return; }
  if (!hit.length) {
    box.innerHTML = '<div class="card" style="margin-top:14px">' + oops(searching ? '"' + S.ntQ.trim() + '"에 맞는 공지가 없어요' : S.ntCat + ' 공지가 없어요', 'thinking') +
      '<button class="btn sm soft" style="margin:0 auto 6px" onclick="clearNoticeFilter()">전체 공지 보기</button></div>'; return;
  }
  var top = hit.filter(function (n) { return !n.closed && n.important; });
  var always = hit.filter(function (n) { return !n.closed && !n.important && !hasDue(n); });
  var dated = hit.filter(function (n) { return !n.closed && !n.important && hasDue(n); });
  var closed = hit.filter(function (n) { return n.closed; });
  var sec = function (title, rows, sub) {
    return rows.length ? '<div class="h2 nt-h">' + title + (sub ? '<small>' + sub + '</small>' : '') + '</div><div class="list nt-list">' + rows.map(function (n) { return noticeRow(n, seen); }).join('') + '</div>' : '';
  };
  var html = sec('중요 공지', top, '') + sec('상시 공지', always, '마감 없이 늘 열려 있어요') + sec('진행 중', dated, '마감이 가까운 순');
  if (closed.length) {
    // 찾는 중이면 마감된 공지도 바로 보여 준다
    var open = searching || S.ntShowClosed || (!top.length && !always.length && !dated.length);
    html += '<button class="nt-more" aria-expanded="' + open + '" onclick="toggleClosedNotices()">마감된 공지 ' + closed.length + '개<span class="nt-chev' + (open ? ' up' : '') + '">' + I.chev + '</span></button>' +
      (open ? '<div class="list nt-list">' + closed.map(function (n) { return noticeRow(n, seen); }).join('') + '</div><p class="foot" style="margin-top:12px">마감한 지 ' + ((S.notices && S.notices.keepDays) || 30) + '일이 지나면 목록에서 사라져요</p>' : '');
  }
  box.innerHTML = html;
}
function setNoticeCat(c) { S.ntCat = c; renderNotices(); }
function toggleClosedNotices() { S.ntShowClosed = !S.ntShowClosed; renderNotices(); }
function clearNoticeFilter() { S.ntQ = ''; S.ntCat = '전체'; var q = $('#nt_q'); if (q) q.value = ''; renderNotices(); }
/* 본문의 주소를 누를 수 있게 */
function linkify(text) {
  return esc(text).replace(/https?:\/\/[^\s<]+[^\s<.,)\]!?]/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>'; });
}
function shareNotice() {
  var n = findNotice(S.ntId); if (!n) return;
  var text = '[교육학과 공지] ' + n.title + '\n마감: ' + (n.deadline ? dueText(n) + '까지' : '상시') + (n.target ? '\n대상: ' + n.target : '') +
    (n.content ? '\n\n' + n.content : '') + (n.link ? '\n\n' + n.link : '');
  if (navigator.share) { navigator.share({ title: n.title, text: text }).catch(function () { }); return; }
  try { navigator.clipboard.writeText(text).then(function () { toast('공지 내용을 복사했어요'); }, function () { toast('복사하지 못했어요. 내용을 길게 눌러 복사해 주세요'); }); }
  catch (e) { toast('복사하지 못했어요. 내용을 길게 눌러 복사해 주세요'); }
}

/* 아직 열어 보지 않은 답변 */
function newAnswers() {
  var seen = store.get('seenAns') || [];
  return ((S.home && S.home.answered) || []).filter(function (c) { return seen.indexOf(c) < 0; });
}
/* 홈 아래: 내 대여·예약 바로 가기 */
function myBox() {
  var h = S.home || {}, rows = '';
  var bar = function (fn, icon, title, sub, chip, tone) {
    return '<button class="qbar' + (tone ? ' ' + tone : '') + '" onclick="' + fn + '()"><span class="qi">' + icon + '</span>' +
      '<span class="qt"><b>' + title + '</b><small>' + sub + '</small></span>' + (chip || '') + '<span class="qc" aria-hidden="true">›</span></button>';
  };
  var rent = h.rentMine || [];
  if (rent.length) {
    var out = rent.filter(function (r) { return r.status === '대여중'; });
    var late = rent.filter(function (r) { return r.overdue; }).length;
    rows += out.length
      ? bar('openMineFromHome', I.box, '반납하기', late ? '반납 기한이 지난 물품 ' + late + '개' : '빌린 물품 ' + out.length + '개 · ' + esc(dueShort(out[0])),
        late ? '<span class="chip bad">연체</span>' : (out[0].dueRel ? '<span class="chip warn">' + esc(out[0].dueRel) + '</span>' : ''), late ? 'bad' : (out[0].dueRel === '오늘' ? 'warn' : ''))
      : bar('openMineFromHome', I.box, '대여 현황', '학생회가 반납을 확인하고 있어요', '');
  }
  var rooms = (h.roomMine || []).filter(function (r) { return r.status === '예약확정'; });
  if (rooms.length) {
    var r0 = rooms[0], need = rooms.filter(function (r) { return r.canCheckout; }).length;
    rows += need
      ? bar('openRoomMineFromHome', I.cam, '퇴실 사진 올리기', '강의실 사용이 끝나면 사진을 올려 주세요', '<span class="chip warn">퇴실</span>', 'warn')
      : bar('openRoomMineFromHome', I.door, '내 예약', esc(r0.dateLabel + ' ' + r0.time) + (rooms.length > 1 ? ' 외 ' + (rooms.length - 1) + '건' : ''), '');
  }
  return rows ? '<div class="h2" style="margin-top:14px">' + esc(S.me.name) + '님의 이용</div><div class="quick">' + rows + '</div>' : '';
}
/* 홈 화면에 추가 안내: 처음 한 번, 닫으면 다시 안 뜬다. 이미 앱으로 열었으면 안 뜬다. */
var installEvt = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
window.addEventListener('appinstalled', function () { installEvt = null; closeA2hs(); });
/* 서비스 워커: 화면 파일을 휴대폰에 저장해 두고 바로 연다(sw.js). 새 버전은 뒤에서 받아 다음에 열 때 쓴다.
 * 앱을 닫지 않고 오래 두는 학우도 있어서, 다시 돌아왔을 때 새 버전이 와 있고 아무것도 하던 중이 아니면 조용히 새로 연다.
 * Apps Script 화면(iframe) 안에서는 쓰지 않는다. */
if ('serviceWorker' in navigator && location.protocol === 'https:' && !(window.google && google.script)) {
  window.addEventListener('load', function () {
    var had = !!navigator.serviceWorker.controller, fresh = false, checkedAt = Date.now(), leftAt = 0;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (had) fresh = true; had = true; });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { leftAt = Date.now(); return; }
        if (fresh && Date.now() - leftAt > 60000 && stack.length === 1 && stack[0] in { home: 1, notices: 1, cal: 1 } && !OVERLAYS.length) return location.reload();
        if (Date.now() - checkedAt > 3600000) { checkedAt = Date.now(); reg.update().catch(function () { }); }
      });
    }).catch(function () { });
  });
}
function isStandalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
function a2hsCard() {
  if (isStandalone() || store.get('a2hs') || (window.google && google.script)) return '';
  return '<div class="a2hs" id="a2hs">' + logoCircle(40) + '<div class="grow"><b>홈 화면에 추가하기</b><small>앱처럼 바로 열 수 있어요</small></div>' +
    '<button class="btn sm primary" onclick="addToHome()">추가</button><button class="icon-btn" aria-label="안내 닫기" onclick="closeA2hs()">' + I.close + '</button></div>';
}
function closeA2hs() { store.set('a2hs', 1); var c = $('#a2hs'); if (c) { c.classList.add('gone'); setTimeout(function () { c.remove(); }, 240); } }
function addToHome() {
  if (installEvt) { installEvt.prompt(); installEvt.userChoice.then(function (r) { if (r && r.outcome === 'accepted') closeA2hs(); installEvt = null; }); return; }
  var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua), iosOther = ios && /CriOS|FxiOS|EdgiOS|Whale/i.test(ua), samsung = /SamsungBrowser/i.test(ua);
  var steps = inApp
    ? '<li>오른쪽 아래(또는 위) <b>⋯</b> 메뉴에서 <b>다른 브라우저로 열기</b>를 눌러요.</li><li>' + (ios ? 'Safari' : 'Chrome') + '에서 열리면 [추가]를 다시 눌러요.</li>'
    : iosOther ? '<li>주소창 오른쪽의 <b>공유</b> 버튼(네모에서 화살표가 나오는 모양)을 눌러요. 없으면 <b>⋯</b> 메뉴 안에 있어요.</li><li><b>홈 화면에 추가</b>를 눌러요.</li><li>오른쪽 위 <b>추가</b>를 누르면 끝!</li>' +
      '<li class="hint">메뉴에 없으면 Safari로 열어서 해 주세요.</li>'
    : ios ? '<li>아래쪽 <b>공유</b> 버튼(네모에서 화살표가 나오는 모양)을 눌러요. 주소창이 위에 있으면 오른쪽 위에 있어요.</li><li>목록을 올려 <b>홈 화면에 추가</b>를 눌러요.</li><li>오른쪽 위 <b>추가</b>를 누르면 끝!</li>'
    : samsung ? '<li>아래쪽 <b>≡</b> 메뉴를 눌러요.</li><li><b>현재 페이지 추가</b> → <b>홈 화면</b>을 눌러요.</li>'
      : '<li>오른쪽 위 <b>⋮</b> 메뉴를 눌러요.</li><li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 눌러요.</li>';
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="a2T"><div class="row"><b id="a2T" class="grow" style="font-size:19px">홈 화면에 추가하기</b>' +
    '<button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div><ol class="steps-ol">' + steps + '</ol>' +
    '<button class="btn primary" data-x style="margin-top:14px">알겠어요</button></div>';
  m.onclick = function (e) { if (e.target === m || e.target.closest('[data-x]')) closeOverlay(m); };
  openOverlay(m);
}

var AFTER = {
  home: function () { if (Date.now() - S.homeAt > 15000 || S.homeMut !== S.mut) refreshHome(); },
  pick: function () {
    var q = $('#q');
    q.addEventListener('input', function () { S.q = q.value; renderItems(); });
    if (S.cat) { renderSeg(); renderItems(); }
    if (!S.cat || catStale()) loadCatalog(true).then(paintRent).catch(function (e) { var b = $('#items'); if (b) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
  },
  mine: function () {
    var before = JSON.stringify(rentMine()), had = rentMine() !== null;
    loadCatalog(true).then(function (c) {
      if (stack[stack.length - 1] !== 'mine' || JSON.stringify(c.mine) === before) return;
      // 그사이 학생회가 처리했으면(예: 자리에 없어요) 새 목록으로 다시 그린다. 고른 것은 그대로 둔다
      var openIds = c.mine.filter(function (r) { return r.status === '대여중'; }).map(function (r) { return r.rid; });
      S.sel = S.sel.filter(function (id) { return openIds.indexOf(id) >= 0; });
      if (!had) presetSel();
      noGhost = true; go('mine', false);
    }).catch(function (e) { var b = $('#mineBox'); if (b) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
  },
  room: function () {
    if (S.room) { renderGroup(); renderRoom(); }
    loadRoom(!!S.room).catch(function (e) { var c = $('#cal'); if (c) c.innerHTML = oops(e.message); });
    poll = setInterval(function () { if (!document.hidden) loadRoom(true).catch(function () { }); }, 30000);
  },
  roomMine: function () {
    var fresh = S.roomMine !== null;
    call('roomMine', {}).then(function (list) {
      var changed = JSON.stringify(list) !== JSON.stringify(S.roomMine);
      S.roomMine = list;
      if ((changed || !fresh) && stack[stack.length - 1] === 'roomMine') go('roomMine', false);
    }).catch(function (e) { var b = $('#rmBox'); if (b) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
  },
  suggest: function () {
    var t = $('#sg_text');
    t.addEventListener('input', function () { S.sgText = t.value; $('#sg_count').textContent = t.value.length + ' / 1000'; });
    renderAnon();
  },
  sgMine: function () {
    $('#sg_find').addEventListener('keydown', function (e) { if (e.key === 'Enter') findCode(null); });
    loadCodes(store.get('codes') || []);
  },
  notices: function () {
    var q = $('#nt_q');
    q.addEventListener('input', function () { S.ntQ = q.value; renderNotices(); });
    if (noticeList()) renderNotices();
    var before = JSON.stringify(noticeList());
    loadNotices(!!S.notices).then(function (r) {
      if (stack[stack.length - 1] !== 'notices' || JSON.stringify(r.list) === before) return;
      renderNotices();
    }).catch(function (e) { var b = $('#ntList'); if (b && !noticeList()) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
  },
  notice: function () {
    var id = S.ntId, n = findNotice(id);
    if (n && seenNotices().indexOf(id) < 0 && /^N/.test(id)) call('noticeRead', { id: id }).catch(function () { }); // 관리자 화면의 '읽음 N명'
    if (n) { markNoticeSeen(id); }
    S.viewPhotos = (n && n.photos) || [];
    if (n && n.content !== undefined) return;
    // 홈의 '놓치지 마세요'에서 바로 왔으면 제목·마감부터 보여 주고 내용은 뒤에서 받는다
    loadNotices(true).then(function () {
      if (stack[stack.length - 1] !== 'notice' || S.ntId !== id) return;
      var m = findNotice(id), b = $('#ntBody');
      if (!m || m.content === undefined || (m.link && !$('#app .bottom'))) { noGhost = true; return go('notice', false); }
      if (b) { b.innerHTML = m.content ? '<div class="nt-body">' + linkify(m.content) + '</div>' : ''; b.classList.add('pane-in'); }
      S.viewPhotos = m.photos || []; var ph = $('#ntPhotos'); if (ph) ph.innerHTML = photoStrip(m.photos, '공지 사진');
    }).catch(function (e) { var b = $('#ntBody'); if (b) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
  },
  cal: function () {
    S.calLoading = !S.cal;
    paintCal();
    loadCal().then(function () { S.calLoading = false; if (stack[stack.length - 1] === 'cal') paintCal(); })
      .catch(function (e) {
        S.calLoading = false; if (stack[stack.length - 1] !== 'cal') return;
        paintCal(); var a = $('#calAgenda'); if (a) a.insertAdjacentHTML('afterbegin', '<div class="card" style="margin-top:14px">' + oops(e.message) + '</div>');
      });
    $('#calGrid').addEventListener('click', function (e) {
      var b = e.target.closest('[data-d]'); if (!b) return;
      S.calDay = b.dataset.d; paintCal();
    });
    var sx = null, g = $('#calGrid');
    g.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    g.addEventListener('touchend', function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) calMove(dx < 0 ? 1 : -1); sx = null; });
  },
  profile: function () {
    call('history').then(function (h) { S.hist = h; paintHist(); }).catch(function (e) { var b = $('#histBox'); if (b) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
    call('prefs').then(function (p) { S.prefs = p; var b = $('#prefBox'); if (b) b.innerHTML = prefsHtml(); }).catch(function (e) { var b = $('#prefBox'); if (b) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
    if (S.profileTo) { var t = $('#' + S.profileTo + 'H'); S.profileTo = null; if (t) setTimeout(function () { t.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' }); }, 380); }
  },
  links: function () {
    var fresh = S.links && Date.now() - (S.linksAt || 0) < 60000;
    (fresh ? Promise.resolve(S.links) : once('links', function () { return call('links'); })).then(function (g) {
      var same = JSON.stringify(g) === JSON.stringify(S.links);
      S.links = g; S.linksAt = Date.now(); keepCopy('links');
      var box = $('#linkBox'); if (box && (!same || !box.querySelector('.lk'))) box.innerHTML = linksHtml(g);
    }).catch(function (e) { var b = $('#linkBox'); if (b) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
  }
};
/* 화면이 바뀌어도 진행 중인 '같은 요청'은 한 번만 */
var inflight = {};
function once(key, fn) {
  if (!inflight[key]) inflight[key] = fn().then(function (v) { delete inflight[key]; return v; }, function (e) { delete inflight[key]; throw e; });
  return inflight[key];
}

/* ── 홈 ── */
/* 미리 받기(V9 속도): 홈을 받은 뒤, 오래된 것만 한 번의 요청으로 뒤에서 받아 둔다. 눌렀을 때 기다리지 않게 */
var prefetchAt = 0;
function prefetch() {
  if (!S.token || document.hidden || Date.now() - prefetchAt < 60000) return;
  var stale = function (at, ms) { return !at || Date.now() - at > ms; };
  var want = [];
  if (stale(S.ntAt, 60000)) want.push('notices');
  if (stale(S.calAt, 120000)) want.push('calendar');
  if (stale(S.linksAt, 300000)) want.push('links');
  if (stale(S.faqAt, 300000)) want.push('faq');
  // 물품·강의실은 따로(동시에) 받는다: 양이 많아도 공지가 늦어지지 않게. 가림막이 닫혀 있으면 받지 않는다
  var use = [], start = S.mut;
  if (!gateClosed('rent') && stale(S.catAt, 120000)) use.push('catalog');
  if (!gateClosed('room') && stale(S.roomAt, 120000)) use.push('room');
  if (!want.length && !use.length) return;
  prefetchAt = Date.now();
  if (use.length) once('bundleUse', function () { return call('bundle', { want: use }); }).then(function (b) {
    if (start !== S.mut) return; // 가는 동안 빌리기·예약이 있었으면 버린다
    var v = stack[stack.length - 1];
    if (b.catalog && v !== 'pick' && v !== 'mine') takeCatalog(b.catalog);
    if (b.room && v !== 'room' && v !== 'roomForm') { S.room = b.room; S.roomAt = Date.now(); keepCopy('room'); }
  }).catch(function () { });
  if (!want.length) return;
  once('bundle', function () { return call('bundle', { want: want }); }).then(function (b) {
    var now = Date.now();
    if (b.notices && !inflight.notices) { S.notices = b.notices; S.ntAt = now; keepCopy('notices'); }
    if (b.calendar && !inflight.cal) { S.cal = b.calendar; S.calAt = now; keepCopy('cal'); }
    if (b.links) { S.links = b.links; S.linksAt = now; keepCopy('links'); }
    if (b.faq) { S.faq = b.faq; S.faqAt = now; keepCopy('faq'); }
  }).catch(function () { prefetchAt = 0; });
}
function refreshHome() {
  var start = S.mut;
  return once('home' + start, function () { return call('home', { codes: store.get('codes') || [] }); }).then(function (h) {
    if (start !== S.mut) return refreshHome(); // 가는 동안 빌리기·반납이 있었으면 버리고 다시
    var wasMember = S.me.member;
    var wasGate = S.home ? String(S.home.rentOpen) + S.home.roomOpen : ''; // 가림막이 열리거나 닫히면 홈을 다시 그린다
    S.home = h; S.homeAt = Date.now(); S.homeMut = start;
    if (S.cat && h.rentMine) S.cat.mine = h.rentMine;
    if (h.me) { S.me = h.me; store.set('user', h.me); }
    if (h.token) renewToken(h.token);
    if (h.orgName && h.orgName !== ORG) { ORG = h.orgName; store.set('org', ORG); }
    var keep = Object.assign({}, h); store.set('home', keep);
    setTimeout(prefetch, 600);
    if (stack[stack.length - 1] !== 'home') return;
    if (wasMember !== S.me.member || (wasGate && wasGate !== String(h.rentOpen) + h.roomOpen)) { noGhost = true; return go('home', false); }
    var fresh = document.createElement('div'); fresh.innerHTML = homeTiles();
    ['rent', 'room', 'suggest', 'links'].forEach(function (k) {
      var a = $('#sub_' + k), b = fresh.querySelector('#sub_' + k);
      if (a && b && a.textContent !== b.textContent) a.textContent = b.textContent;
    });
    var box = $('#myBox'); if (box) { var html = myBox(); if (box.innerHTML !== html) { box.innerHTML = html; box.classList.add('pane-in'); } }
    var nb = $('#ntBox'); if (nb) { var nh = noticeStrip(); if (nb.innerHTML !== nh) { nb.innerHTML = nh; nb.classList.add('pane-in'); } }
    paintBell(); paintTabs();
    var f = $('#homeFoot'); if (f) f.textContent = ORG;
  }).catch(function () { });
}
function openMineFromHome() { stack = ['home']; presetSel(); go('mine'); }
function openRoomMineFromHome() { stack = ['home', 'room']; S.roomMine = (S.home && S.home.roomMine) || null; go('roomMine'); }

/* ── 물품대여 ── */
function catStale() { return !S.cat || Date.now() - S.catAt > 30000; }
function loadCatalog(force) {
  if (S.cat && !force) return Promise.resolve(S.cat);
  var start = S.mut;
  return once('catalog' + start, function () { return call('catalog'); }).then(function (c) {
    if (start !== S.mut) return loadCatalog(true); // 가는 동안 빌리기·반납이 있었으면 버리고 다시
    return takeCatalog(c);
  });
}
function takeCatalog(c) {
  S.cat = c; S.catAt = Date.now(); keepCopy('cat');
  if (S.home) { S.home.rentMine = c.mine; store.set('home', S.home); }
  return c;
}
function rentLead(c) {
  if (!c) return ' ';
  var loc = c.location, max = c.maxPerPerson;
  return (loc ? loc + ' · ' : '') + '한 사람 ' + (max || 3) + '개까지';
}
function rentMine() { return S.cat ? S.cat.mine : (S.home && S.home.rentMine) || null; }
/* 물품대여 첫머리: 제목 하나와 [빌리기 | 내 대여] */
function rentHead(on) {
  var m = rentMine() || [];
  var tab = function (v, label) { return '<button role="tab" aria-selected="' + (on === v) + '" class="' + (on === v ? 'on' : '') + '" onclick="rentTab(\'' + v + '\')">' + label + '</button>'; };
  return phead('물품대여', esc(rentLead(S.cat || S.home)), 'book', '', 'rentLead') +
    '<div class="seg rent-tabs" role="tablist" aria-label="물품대여" id="rentTabs">' + tab('pick', '빌리기') + tab('mine', '내 대여' + (m.length ? ' ' + m.length : '')) + '</div>';
}
function rentTab(v) {
  if (stack[stack.length - 1] === v) return;
  if (v === 'mine') presetSel();
  stack.pop(); if (!stack.length) stack = ['home'];
  noGhost = true; go(v);
}
/* 위쪽 알림: 지금 정지 중이거나 이번 학기에 연체가 있을 때만. 보통 때 규칙은 목록 아래에 한 줄로 둔다 */
function rentNoteHtml(c) {
  if (!c) return '';
  if (c.ban) return '<div class="note bad"><b class="mk">!</b><div><b>' + esc(c.ban.until) + '까지 물품 대여가 정지돼 있어요</b><br>사유: ' + esc(c.ban.reason) + '<br>반납은 그대로 할 수 있어요.</div></div>';
  return c.lateCount ? ruleNote(c, c.lateCount) : '';
}
function rentRuleHtml(c) {
  return !c || c.ban || c.lateCount ? '' : '<p class="foot rule-foot">이번 학기 연체 ' + c.lateLimit + '회, 또는 분실·파손이 확인되면 ' + c.banDays + '일 동안 대여가 정지돼요</p>';
}
/* 새로 받은 물품 정보로 바뀐 곳만 고친다(찾는 글자를 치는 중이어도 그대로) */
function paintRent(c) {
  if (stack[stack.length - 1] !== 'pick') return;
  var l = $('#rentLead'); if (l) l.textContent = rentLead(c);
  var set = function (id, html) { var n = $(id); if (n && n.innerHTML !== html) n.innerHTML = html; };
  set('#rentNote', rentNoteHtml(c)); set('#rentRule', rentRuleHtml(c));
  var t = $('#rentTabs button:last-child'); if (t) t.textContent = '내 대여' + (c.mine && c.mine.length ? ' ' + c.mine.length : '');
  renderSeg(); renderItems();
}
function presetSel() {
  S.sel = [];
  var m = rentMine() || [], open = m.filter(function (r) { return r.status === '대여중'; });
  if (open.length === 1) S.sel = [open[0].rid];
}
function pickedItems() {
  if (!S.cat) return [];
  return S.picked.map(function (id) { return S.cat.items.filter(function (it) { return it.id === id; })[0]; }).filter(Boolean);
}
function renderSeg() {
  var seg = $('#seg'); if (!seg || !S.cat) return;
  seg.innerHTML = ['전공서적', '복지물품'].map(function (t) {
    var n = S.cat.items.filter(function (it) { return it.type === t && it.available; }).length;
    var lock = typeLocked(t);
    return '<button role="tab" aria-selected="' + (S.tab === t) + '" class="' + (S.tab === t ? 'on' : '') + (lock ? ' locked' : '') + '" onclick="setTab(\'' + t + '\')">' + t + ' ' + (lock ? '<span class="lk-ic" aria-label="납부자 전용">' + I.lock + '</span>' : n) + '</button>';
  }).join('');
}
function setTab(t) { S.tab = t; renderSeg(); renderItems(); }
/* 학생회비 미납부자: 복지물품은 목록을 흐리게 보여 주고 잠금 안내를 얹는다(전공서적은 누구나) */
function typeLocked(t) { var c = S.cat || {}; return (c.memberOnly || ['복지물품']).indexOf(t) >= 0 && !(c.member != null ? c.member : S.me.member); }
var ITEM_STATE = {
  '점검중': ['warn', '점검 중', '학생회가 상태를 확인하고 있어요'],
  '반납확인중': ['warn', '반납 확인 중', '학생회가 반납을 확인하고 있어요']
};
function renderItems() {
  var box = $('#items'); if (!box || !S.cat) return;
  var q = S.q.trim().toLowerCase().replace(/\s/g, '');
  var list = S.cat.items.filter(function (it) {
    if (q) return (it.name + it.id + it.desc).toLowerCase().replace(/\s/g, '').indexOf(q) >= 0;
    return it.type === S.tab;
  });
  list.sort(function (a, b) { return (b.available - a.available) || a.id.localeCompare(b.id); });
  var locked = !q && typeLocked(S.tab);
  if (!list.length && !locked) box.innerHTML = '<div class="card">' + oops(q ? '찾는 물품이 없어요' : '아직 등록된 물품이 없어요', q ? 'thinking' : 'sorry') + '</div>';
  else box.innerHTML = (locked ? '<div class="lock-wrap"><div class="lock-card" role="note">' + '<span class="lock-badge">' + I.lock + '</span>' +
      '<b>복지물품은 학생회비 납부자만 빌릴 수 있어요</b><small>전공서적은 누구나 빌릴 수 있어요. 학생회비를 냈는데 잠겨 있다면 학생회에 알려 주세요.</small>' +
      '<button class="btn sm soft" onclick="setTab(\'전공서적\')">전공서적 보러 가기</button></div><div class="list lock-blur" aria-hidden="true" inert>' : '<div class="list">') + (list.length ? '' : '<div class="item"></div><div class="item"></div><div class="item"></div>') + list.map(function (it) {
    var on = S.picked.indexOf(it.id) >= 0, st = ITEM_STATE[it.status];
    if (q && typeLocked(it.type)) return '<button class="item" disabled><span class="num">' + esc(it.id) + '</span><div class="grow"><div class="nm">' + esc(it.name) + '</div><div class="ds">학생회비 납부자만 빌릴 수 있어요</div></div><span class="chip mute">' + I.lock.replace('<svg', '<svg width="12" height="12"') + ' 납부자 전용</span></button>';
    var sub = it.available ? '<span class="due-tag' + (/당일|익일/.test(it.dueLabel) ? ' soon' : '') + '">' + esc(it.dueLabel) + '</span>' + (it.desc ? ' ' + esc(it.desc) : '')
      : st ? st[2] : (it.due ? esc(it.due) + ' 반납 예정' : '대여 중');
    return '<button class="item' + (on ? ' on' : '') + '" ' + (it.available ? 'aria-pressed="' + on + '"' : 'disabled') + ' onclick="togglePick(\'' + jsq(it.id) + '\')">' +
      '<span class="num">' + esc(it.id) + '</span><div class="grow"><div class="nm">' + esc(it.name) + '</div><div class="ds">' + sub + '</div></div>' +
      (it.available ? '<span class="check">' + I.check + '</span>' : '<span class="chip ' + (st ? st[0] : 'mute') + '">' + (st ? st[1] : '대여 중') + '</span>') + '</button>';
  }).join('') + '</div>' + (locked ? '</div>' : '');
  var btn = $('#pickBtn');
  btn.disabled = !S.picked.length;
  btn.textContent = S.picked.length ? S.picked.length + '개 빌리기' : '골라 주세요';
}
function togglePick(id) {
  if (S.cat && S.cat.ban) { toast(S.cat.ban.until + '까지 물품 대여가 정지돼 있어요'); return; }
  var i = S.picked.indexOf(id);
  if (i >= 0) { S.picked.splice(i, 1); delete S.reports[id]; }
  else {
    var max = (S.cat && S.cat.maxPerPerson) || 3;
    if (S.picked.length >= max) { toast('한 번에 ' + max + '개까지 빌릴 수 있어요'); return; }
    S.picked.push(id);
  }
  renderItems();
}

/* ── 빌리기 직전: 물품 상태가 어떤가요? (이 창에서 바로 빌린다) ── */
/* S.reports[id] = {kind:'missing'|'damaged', detail} · 없으면 좋아요 */
function openCheck() {
  if (!S.picked.length) return;
  var m = document.createElement('div'); m.className = 'overlay chk'; m.id = 'chk';
  m.onclick = function (e) { if (e.target === m) closeOverlay(m); };
  openOverlay(m);
  renderCheck();
}
function renderCheck() {
  var m = $('#chk'); if (!m) return;
  var y = m.firstChild ? m.firstChild.scrollTop : 0;
  var seg = function (id, val, cur, label, tone) {
    return '<button class="' + (cur === val ? 'on ' + tone : '') + '" aria-pressed="' + (cur === val) + '" onclick="setCheck(\'' + jsq(id) + '\',\'' + val + '\')">' + label + '</button>';
  };
  var items = pickedItems();
  var rentN = items.filter(function (it) { return !S.reports[it.id]; }).length, repN = items.length - rentN;
  var label = !repN ? (items.length > 1 ? items.length + '개 빌릴게요' : '빌릴게요') : rentN ? '신고하고 ' + rentN + '개 빌릴게요' : '신고할게요';
  m.innerHTML = '<div class="sheet chk-sheet" role="dialog" aria-modal="true" aria-labelledby="chkT">' +
    '<div class="chk-head">' + taang('surprised', 112) + '<div class="grow"><b id="chkT">물품 상태가 어떤가요?</b>' +
    '<small>가져가기 전에 한번 살펴봐 주세요.</small></div>' +
    '<button class="icon-btn" aria-label="닫기" onclick="closeTopOverlay()">' + I.close + '</button></div>' +
    items.map(function (it) {
      var r = S.reports[it.id], cur = r ? r.kind : 'ok';
      var html = '<div class="ck"><div class="row"><span class="num">' + esc(it.id) + '</span><div class="grow"><div class="nm">' + esc(it.name) + '</div><div class="ds">' + esc(it.dueLabel) + '</div></div></div>' +
        '<div class="ck-seg">' + seg(it.id, 'ok', cur, '좋아요', 'good') + seg(it.id, 'missing', cur, '자리에 없어요', 'bad') + seg(it.id, 'damaged', cur, '파손됐어요', 'bad') + '</div>';
      if (cur !== 'ok') html += '<p class="ck-hint">이 물품은 빼고 빌려요. 학생회가 확인할게요.</p>';
      if (cur === 'damaged') {
        html += '<label class="field ck-detail"><span>자세히 어느 부분이 어떻게 파손되어 있는지 알려주세요.</span>' +
          '<textarea id="ckd_' + esc(it.id) + '" maxlength="300" placeholder="예: 표지 모서리가 찢어졌고, 30~40쪽에 낙서가 있어요" oninput="S.reports[\'' + jsq(it.id) + '\'].detail=this.value">' + esc(r.detail || '') + '</textarea></label>';
      }
      return html + '</div>';
    }).join('') +
    '<button class="btn primary" id="rentBtn" style="margin-top:16px" onclick="submitRent(this)">' + label + '</button></div>';
  m.firstChild.scrollTop = y;
}
function setCheck(id, kind) {
  if (S.renting) return;
  if (kind === 'ok') delete S.reports[id];
  else if (!S.reports[id] || S.reports[id].kind !== kind) S.reports[id] = { kind: kind, detail: '' };
  renderCheck();
  if (kind === 'damaged') { var t = $('#ckd_' + id); if (t) t.focus(); }
}
function submitRent(btn) {
  if (S.renting) return;
  for (var i = 0; i < S.picked.length; i++) {
    var id = S.picked[i], r = S.reports[id];
    if (r && r.kind === 'damaged' && String(r.detail || '').trim().length < 4) {
      toast('어느 부분이 어떻게 파손됐는지 알려 주세요'); var t = $('#ckd_' + id); if (t) t.focus(); return;
    }
  }
  busy(btn, true, '처리하고 있어요'); S.renting = true; S.mut++;
  var reports = S.picked.filter(function (id) { return S.reports[id]; }).map(function (id) {
    return { itemId: id, kind: S.reports[id].kind, detail: S.reports[id].detail || '' };
  });
  call('rent', { itemIds: S.picked, reports: reports })
    .then(function (r) {
      S.renting = false; S.mut++;
      S.result = r; S.picked = []; S.reports = {}; S.catAt = 0;
      if (S.home) S.home.itemsAvailable = null;
      stack = []; go('rented');
      loadCatalog(true).catch(function () { }); // 반납하기 화면에 바로 보이도록 뒤에서 새로 받는다
    })
    .catch(function (e) { S.renting = false; busy(btn, false); toast(e.message); });
}

/* ── 반납하기 ── */
function toggleSel(rid, el) {
  var i = S.sel.indexOf(rid);
  if (i >= 0) S.sel.splice(i, 1); else S.sel.push(rid);
  var on = S.sel.indexOf(rid) >= 0;
  el.classList.toggle('on', on); el.setAttribute('aria-pressed', on);
  var b = $('#retBtn');
  b.disabled = !S.sel.length;
  b.textContent = S.sel.length ? '제자리에 돌려놓았어요' : '골라 주세요';
}
function submitReturn(btn) {
  busy(btn, true, '반납하고 있어요'); S.mut++;
  call('requestReturn', { rentalIds: S.sel })
    .then(function (r) {
      S.mut++;
      if (S.cat) S.cat.mine = r.mine;
      if (S.home) { S.home.rentMine = r.mine; store.set('home', S.home); }
      S.sel = []; S.catAt = 0; stack = []; go('returned');
    })
    .catch(function (e) { busy(btn, false); toast(e.message); });
}

/* ── 강의실 예약 ── */
function hh(h) { return (h < 10 ? '0' : '') + h + ':00'; }
var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
function parseYmd(s) { var t = s.split('-').map(Number); return new Date(t[0], t[1] - 1, t[2]); }
function ymd(d) { return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate(); }
function dayLabel(s) { var d = parseYmd(s); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEK[d.getDay()] + ')'; }
function takenMap(date) {
  var m = {};
  (S.room.booked || []).forEach(function (b) { if (b.date === date) for (var h = b.start; h < b.end; h++) m[h] = true; });
  return m;
}
function hourPassed(date, h) {
  var r = S.room;
  if (date !== r.today) return false;
  return h + 1 <= r.nowHour; // 그 시간이 이미 끝났다
}
function freeCount(date) {
  var r = S.room, t = takenMap(date), n = 0, total = r.end - r.start;
  var d = parseYmd(date).getDay();
  if (!r.weekend && (d === 0 || d === 6)) return { free: 0, total: total };
  for (var h = r.start; h < r.end; h++) if (!t[h] && !hourPassed(date, h)) n++;
  return { free: n, total: total };
}
function roomLeadText(r) {
  if (!r) return (S.home && S.home.roomName) || '북악관 1005호';
  return r.room + ' · 1시간 단위 · ' + hh(r.start) + '~' + hh(r.end) + (r.weekend ? '' : ' · 평일만');
}
function loadRoom(silent) {
  return once('roomInfo', function () { return call('roomInfo'); }).then(function (r) {
    var prev = S.room && JSON.stringify(S.room.booked) + S.room.nowHour + S.room.until;
    S.room = r; S.roomAt = Date.now(); keepCopy('room');
    if (!S.month) S.month = r.today.slice(0, 7);
    if (S.day && (S.day < r.today || S.day > r.until)) { S.day = null; S.range = null; }
    if (S.range && S.day) {
      var t = takenMap(S.day), clash = false;
      for (var h = S.range.start; h < S.range.end; h++) if (t[h] || hourPassed(S.day, h)) clash = true;
      if (clash) { S.range = null; toast('고른 시간이 방금 예약됐어요. 다시 골라 주세요'); }
    }
    if (!$('#cal')) return;
    if ($('#roomLead')) $('#roomLead').textContent = roomLeadText(r);
    if (silent && prev === JSON.stringify(r.booked) + r.nowHour + r.until) return; // 바뀐 게 없으면 다시 그리지 않는다
    renderGroup(); renderRoom();
  });
}
/* 인원 고르기: 2명 → 하루 2시간까지, 3명 이상 → 3시간까지 */
function maxHours() { var r = S.room; return S.group === 2 ? r.maxTwo : r.maxPer; }
function renderGroup() {
  var r = S.room, seg = $('#groupSeg'); if (!seg) return;
  var opt = function (g, label, sub) {
    return '<button class="' + (S.group === g ? 'on' : '') + '" aria-pressed="' + (S.group === g) + '" onclick="setGroup(' + g + ')"><b>' + label + '</b><small>' + sub + '</small></button>';
  };
  seg.innerHTML = (r.minPeople <= 2 ? opt(2, '2명', '하루 ' + r.maxTwo + '시간까지') : '') + opt(3, '3명 이상', '한 번에 ' + r.maxPer + '시간까지');
}
function setGroup(g) {
  S.group = g; S.people = g === 2 ? '2' : '';
  if (S.range && S.range.end - S.range.start > maxHours()) { S.range = null; toast('2명은 ' + maxHours() + '시간까지라 시간을 다시 골라 주세요'); }
  renderGroup(); renderDay();
}
function renderRoom() {
  var r = S.room;
  var months = [], d0 = parseYmd(r.today), last = parseYmd(r.until);
  for (var m = new Date(d0.getFullYear(), d0.getMonth(), 1); m <= last; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) months.push(ymd(m).slice(0, 7));
  if (months.indexOf(S.month) < 0) S.month = months[0];
  $('#months').innerHTML = months.map(function (mm) {
    return '<button class="' + (mm === S.month ? 'on' : '') + '" onclick="S.month=\'' + mm + '\';renderRoom()">' + Number(mm.slice(5)) + '월</button>';
  }).join('');
  $('#openNote').textContent = r.openNote;
  var first = parseYmd(S.month + '-01'), y = first.getFullYear(), mo = first.getMonth();
  var cells = '';
  for (var i = 0; i < first.getDay(); i++) cells += '<span></span>';
  var dim = new Date(y, mo + 1, 0).getDate();
  for (var dd = 1; dd <= dim; dd++) {
    var ds = ymd(new Date(y, mo, dd));
    var inWin = ds >= r.today && ds <= r.until;
    var fc = inWin ? freeCount(ds) : { free: 0, total: 1 };
    var cls = 'day' + (ds === r.today ? ' today' : '') + (ds === S.day ? ' on' : '') + (inWin && fc.free === 0 ? ' full' : '');
    cells += '<button class="' + cls + '" ' + (inWin ? '' : 'disabled') + ' onclick="pickDay(\'' + ds + '\')" aria-label="' + dayLabel(ds) + (inWin ? ' 빈 시간 ' + fc.free + '칸' : '') + '">' +
      dd + '<i><em style="width:' + (inWin ? Math.round(fc.free / fc.total * 100) : 0) + '%"></em></i></button>';
  }
  $('#cal').innerHTML = '<div class="wk">' + WEEK.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div>' +
    '<div class="days">' + cells + '</div><div class="legend"><span><i></i>빈 시간</span></div>';
  renderDay();
}
function pickDay(ds) {
  if (S.day !== ds) S.range = null;
  S.day = ds; renderRoom();
  setTimeout(function () { var b = $('#dayBox'); if (b) b.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); }, 30);
}
function renderDay() {
  var box = $('#dayBox'), btn = $('#bookBtn'); if (!box) return;
  var r = S.room;
  if (!S.day) { box.innerHTML = ''; btn.disabled = true; btn.textContent = '날짜와 시간을 골라 주세요'; return; }
  var d = parseYmd(S.day).getDay();
  var closed = !r.weekend && (d === 0 || d === 6);
  var t = takenMap(S.day), g = S.range;
  var html = '<div class="h2" style="margin-top:22px">' + dayLabel(S.day) + '</div>';
  if (closed) html += '<div class="card empty">주말에는 예약할 수 없어요</div>';
  else {
    html += '<div class="slots">';
    for (var h = r.start; h < r.end; h++) {
      var past = hourPassed(S.day, h), taken = t[h];
      var on = g && h >= g.start && h < g.end;
      html += '<button class="slot' + (on ? ' on' : '') + '" ' + (past || taken ? 'disabled' : '') + ' onclick="pickHour(' + h + ')">' +
        '<b>' + hh(h) + '</b><small>' + (taken ? '예약됨' : past ? '지남' : '~' + hh(h + 1)) + '</small></button>';
    }
    html += '</div><p class="hint">시작과 끝 시간을 차례로 눌러요</p>';
  }
  box.innerHTML = html;
  btn.disabled = !g || !S.group;
  btn.textContent = !S.group ? '몇 명이 쓰는지 골라 주세요' : g ? hh(g.start) + '~' + hh(g.end) + ' · ' + (g.end - g.start) + '시간 예약' : '시간을 골라 주세요';
}
function pickHour(h) {
  if (!S.group) { toast('먼저 몇 명이 쓰는지 골라 주세요'); var gs = $('#groupSeg'); if (gs) gs.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' }); return; }
  var g = S.range, t = takenMap(S.day), mx = maxHours();
  var single = { start: h, end: h + 1 };
  if (!g) S.range = single;
  else if (h >= g.start && h < g.end) S.range = (g.end - g.start === 1) ? null : single;
  else {
    var lo = Math.min(g.start, h), hi = Math.max(g.end, h + 1), freeAll = true;
    for (var k = lo; k < hi; k++) if (t[k] || hourPassed(S.day, k)) freeAll = false;
    if (freeAll && hi - lo <= mx) S.range = { start: lo, end: hi };
    else { S.range = single; if (freeAll) toast(S.group === 2 ? '2명은 하루 ' + mx + '시간까지 예약할 수 있어요' : '한 번에 ' + mx + '시간까지 예약할 수 있어요'); }
  }
  renderDay();
}
function stepPeople(d) {
  var el = $('#k_people'), cap = (S.room && S.room.cap) || 30, min3 = Math.max(3, (S.room && S.room.minPeople) || 2);
  var v = Math.min(cap, Math.max(min3, (parseInt(el.value, 10) || 0) + d));
  el.value = v; S.people = String(v);
}
function submitRoom(btn) {
  var cap = (S.room && S.room.cap) || 30, two = S.group === 2;
  var people = two ? 2 : parseInt($('#k_people').value, 10), min3 = Math.max(3, (S.room && S.room.minPeople) || 2);
  if (!two && !(people >= 1)) { toast('사용 인원을 적어 주세요'); return $('#k_people').focus(); }
  if (!two && people < min3) { toast('2명이면 앞 화면에서 [2명]을 골라 주세요'); return $('#k_people').focus(); }
  if (people > cap) { toast('이 강의실은 ' + cap + '명까지 쓸 수 있어요'); return $('#k_people').focus(); }
  busy(btn, true, '예약하고 있어요'); S.mut++;
  call('roomBook', { date: S.day, start: S.range.start, end: S.range.end, people: people, purpose: $('#k_purpose').value.trim() })
    .then(function (r) { S.roomResult = r; S.range = null; S.roomMine = null; stack = []; go('roomDone'); loadRoom(true).catch(function () { }); })
    .catch(function (e) {
      busy(btn, false); toast(e.message);
      if (/방금 다른 사람이|지난 시간/.test(e.message)) { S.range = null; loadRoom(true).catch(function () { }); }
    });
}
function openRoomMine(btn) { if (S.roomMine === null && S.home && S.home.roomMine) S.roomMine = S.home.roomMine; go('roomMine'); }
function roomChip(r) {
  if (r.status === '예약확정') {
    if (r.noPhoto) return '<span class="chip bad">사진 필요</span>';
    if (r.started) return '<span class="chip warn">이용 중</span>';
    return '<span class="chip g">예약확정</span>';
  }
  if (r.status === '퇴실확인중') return '<span class="chip warn">확인 중</span>';
  if (r.status === '확인완료') return '<span class="chip ok">퇴실 완료</span>';
  if (r.status === '원상복구 안 됨') return '<span class="chip bad">원상복구 안 됨</span>';
  return '<span class="chip mute">' + esc(r.status) + '</span>';
}
function cancelRoom(rid, btn) {
  ask('예약을 취소할까요?', '취소한 시간은 바로 다른 학우가 예약할 수 있어요.', '취소하기').then(function (yes) {
    if (!yes) return;
    busy(btn, true);
    S.mut++;
    call('roomCancel', { rid: rid })
      .then(function (r) { toast('예약을 취소했어요'); S.roomMine = r.roomMine; noGhost = true; go('roomMine', false); loadRoom(true).catch(function () { }); })
      .catch(function (e) { busy(btn, false); toast(e.message); });
  });
}
function openCheckout(rid) {
  S.roomTarget = (S.roomMine || []).filter(function (r) { return r.rid === rid; })[0];
  S.photos = [];
  go('checkout');
  if (!S.room) loadRoom().then(function () { if (stack[stack.length - 1] === 'checkout') { noGhost = true; go('checkout', false); } }).catch(function () { });
}
function photoSlots() {
  var slots = '';
  for (var i = 0; i < 3; i++) {
    slots += S.photos[i]
      ? '<div class="ph"><img src="' + S.photos[i] + '" alt="올릴 사진 ' + (i + 1) + '"><button class="x" aria-label="사진 빼기" onclick="dropPhoto(' + i + ')">' + I.close + '</button></div>'
      : (i === S.photos.length ? '<label class="ph add">' + I.cam + '사진 ' + (i + 1) + (i === 0 ? ' (필수)' : '') +
        '<input type="file" accept="image/*" class="hide" onchange="addPhotos(this)" multiple></label>' : '<div class="ph" style="background:var(--card2);box-shadow:none"></div>');
  }
  return slots;
}
function outLabel() { return S.photos.length ? '사진 ' + S.photos.length + '장 올리고 퇴실 완료' : '사진을 1장 이상 올려 주세요'; }
/* 사진을 넣고 뺄 때는 사진 칸과 버튼만 바꾼다 */
function paintPhotos() {
  var box = $('#photoBox'), b = $('#outBtn');
  if (box) box.innerHTML = photoSlots();
  if (b) { b.disabled = !S.photos.length; b.textContent = outLabel(); }
}
function addPhotos(input) {
  var files = Array.prototype.slice.call(input.files || []).slice(0, 3 - S.photos.length);
  if (!files.length) return;
  Promise.all(files.map(function (f) { return shrinkPhoto(f); })).then(function (urls) {
    S.photos = S.photos.concat(urls).slice(0, 3);
    if ((input.files || []).length > files.length) toast('사진은 3장까지 올릴 수 있어요');
    paintPhotos();
  }).catch(function (e) { toast(e.message); });
}
function dropPhoto(i) { S.photos.splice(i, 1); paintPhotos(); }
function submitCheckout(btn) {
  busy(btn, true, '사진을 올리고 있어요'); S.mut++;
  call('roomCheckout', { rid: S.roomTarget.rid, photos: S.photos })
    .then(function () { S.photos = []; S.roomMine = null; stack = []; go('checkedOut'); })
    .catch(function (e) { busy(btn, false); toast(e.message); });
}

/* ── 건의 ── */
function pickCat(c, el) { S.sgCat = c; $$('.cat').forEach(function (b) { b.classList.toggle('on', b === el); }); }
function setAnon(a) {
  S.anon = a; $('#anonY').classList.toggle('on', a); $('#anonN').classList.toggle('on', !a); renderAnon();
}
function renderAnon() {
  var box = $('#anonBox'); if (!box) return;
  box.innerHTML = S.anon
    ? '<div class="note info" style="margin-top:0"><b class="mk">i</b><div>이름·학번은 저장하지 않아요. 보낸 뒤 나오는 <b>접수번호</b>로 답변을 봐요.</div></div>'
    : '<div class="note info" style="margin-top:0"><b class="mk">i</b><div><b>' + esc(S.me.name) + '</b> 이름으로 보내고, 답변은 <b>' + esc(S.me.email) + '</b>(으)로도 알려 드려요.</div></div>';
}
function submitSuggest(btn) {
  var text = $('#sg_text').value.trim();
  if (!S.sgCat) return toast('어떤 건의인지 골라 주세요');
  if (text.length < 5) { toast('내용을 5자 이상 적어 주세요'); return $('#sg_text').focus(); }
  busy(btn, true);
  call('suggest', { category: S.sgCat, content: text, anonymous: S.anon }).then(function (r) {
    var codes = store.get('codes') || []; codes.unshift(r.code); store.set('codes', codes.slice(0, 20));
    S.sgResult = r; S.sgText = ''; S.sgCat = null; stack = []; go('sgDone');
  }).catch(function (e) { busy(btn, false); toast(e.message); });
}
function copyText(t) {
  try { navigator.clipboard.writeText(t).then(function () { toast('복사했어요'); }, function () { toast('번호를 길게 눌러 복사해 주세요'); }); }
  catch (e) { toast('번호를 길게 눌러 복사해 주세요'); }
}
function loadCodes(codes) {
  var box = $('#sgList');
  if (!codes.length) { box.innerHTML = '<div class="card" style="margin-top:14px">' + oops('이 휴대폰으로 보낸 건의가 없어요. 접수번호가 있다면 위에서 찾아 주세요.', 'default') + '</div>'; return Promise.resolve(); }
  return call('suggestStatus', { codes: codes }).then(function (list) {
    // 본 답변은 홈의 '새 답변'에서 뺀다
    var seen = store.get('seenAns') || [];
    list.forEach(function (s) { if (s.answer && seen.indexOf(s.code) < 0) seen.push(s.code); });
    store.set('seenAns', seen.slice(-40));
    box.innerHTML = list.length ? list.map(function (s) {
      var done = s.status === '완료';
      return '<div class="sg"><div class="row"><span class="chip mute">' + esc(s.category) + '</span><span class="meta grow">' + esc(s.code) + ' · ' + esc(s.at) + '</span>' +
        '<span class="chip ' + (done ? 'ok' : 'mute') + '">' + (done ? (s.answer ? '답변 완료' : '처리 완료') : '답변 기다리는 중') + '</span></div>' +
        '<div class="txt">' + esc(s.content) + '</div>' +
        (s.answer ? '<div class="answer"><b>학생회 답변</b>' + esc(s.answer) + '</div>' : '') + '</div>';
    }).join('') : '<div class="card empty" style="margin-top:14px">찾는 건의가 없어요</div>';
  }).catch(function (e) { box.innerHTML = '<div class="card empty">' + esc(e.message) + '</div>'; });
}
function findCode(btn) {
  var c = $('#sg_find').value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (c.length !== 6) return toast('접수번호 6자리를 적어 주세요');
  busy(btn, true);
  call('suggestStatus', { codes: [c] }).then(function (l) {
    busy(btn, false);
    if (!l.length) return toast('그 번호의 건의가 없어요');
    var codes = store.get('codes') || [];
    if (codes.indexOf(c) < 0) { codes.unshift(c); store.set('codes', codes.slice(0, 20)); }
    loadCodes(store.get('codes') || [c]);
  }).catch(function (e) { busy(btn, false); toast(e.message); });
}

/* ── 혜택 ── */
function linksHtml(g) {
  return g.length ? g.map(function (grp) {
    return '<div class="h2">' + esc(grp.group) + '</div><div class="list">' + grp.items.map(function (l) {
      var inner = '<div class="grow"><div class="nm">' + esc(l.name) + '</div>' + (l.desc ? '<div class="ds">' + esc(l.desc) + '</div>' : '') + '</div>';
      if (l.photos && l.photos.length) return '<button class="lk" onclick="openLink(\'' + jsq(l.id) + '\')">' + inner +
        '<span class="lk-pics">' + I.img + l.photos.length + '</span><span class="ext" aria-hidden="true">' + I.chev + '</span></button>';
      return '<a class="lk" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + inner + '<span class="ext" aria-hidden="true">' + I.ext + '</span></a>';
    }).join('') + '</div>';
  }).join('') : '<div class="card empty">아직 등록된 링크가 없어요</div>';
}

/* ── 사용 설명서 (? 아이콘) ── */
var HELP_OF = { cal: 'start', login: 'account', signup: 'account', forgot: 'account', forgotSent: 'account', reset: 'account', resetDone: 'account', profile: 'account', home: 'start',
  rent: 'rent', pick: 'rent', rented: 'rent', mine: 'rent', returned: 'rent',
  room: 'room', roomForm: 'room', roomDone: 'room', roomMine: 'room', checkout: 'room', checkedOut: 'room',
  suggest: 'suggest', sgDone: 'suggest', sgMine: 'suggest', links: 'links', notices: 'notices', notice: 'notices' };
function helpSections() {
  var h = S.home || {}, n = function (v, d) { return v != null && v !== '' ? v : d; };
  var days = n(h.rentDays, 7), maxP = n(h.maxPerPerson, 3), loc = h.location || '보관 장소';
  var rs = n(h.roomStart, 9), re = n(h.roomEnd, 22), rmax = n(h.roomMaxPer, 3), rday = n(h.roomMaxDay, 3), od = n(h.openDay, 1);
  var lim = n(h.lateLimit, 3), bd = n(h.banDays, 7);
  var room = h.roomName || '북악관 1005호';
  return [
    { key: 'start', title: '바탕화면은 어떤 곳인가요?', html:
      '<p>교육학과 학우를 위한 한 화면이에요. 과방·강의실에 붙은 QR 하나로 다섯 가지를 할 수 있어요.</p>' +
      '<ul><li><b>공지</b> 학과 공지를 마감 순서로 한눈에 보기</li><li><b>물품대여</b> 전공서적·복지물품 빌리고 반납하기</li><li><b>강의실 예약</b> ' + esc(room) + ' 시간 단위 예약</li>' +
      '<li><b>건의</b> 학생회에 건의하기(익명 가능)</li><li><b>혜택</b> 학교 시스템·대학생 혜택 바로가기(찾아가는 안내 사진 포함)</li></ul>' +
      '<p>그 밖에 홈 오른쪽 위의 <b>종</b>(오늘 챙길 알림: 반납·예약·답변·곧 마감 공지·학과 일정), 아래 메뉴의 <b>캘린더</b>(인스타 \'이달의 캘린더\'와 같은 학과 일정 + 공지 마감·내 반납일·내 예약)가 있어요. 이 창 위의 <b>[자주 묻는 질문]</b> 탭도 함께 봐 주세요.</p>' +
      '<div class="tip">전공서적은 누구나, 복지물품은 학생회비 납부자만 빌릴 수 있어요. 납부했는데 복지물품이 잠겨 있으면 학생회에 문의해 주세요.</div>' },
    { key: 'notices', title: '공지', html:
      '<ol><li>아래 메뉴의 <b>공지</b>를 눌러요. 빨간 숫자는 아직 안 읽은 공지 수예요.</li>' +
      '<li>목록에는 <b>제목</b>과 <b>마감</b>만 보여요. 눌러서 마감 기한·대상·자세한 내용을 봐요.</li>' +
      '<li>위의 찾기 칸과 분류(학사·행사·장학…)로 필요한 공지를 골라 볼 수 있어요.</li></ol>' +
      '<ul><li><b>중요 공지</b>는 맨 위에, <b>상시 공지</b>는 마감이 없어서 늘 그 아래에 있어요.</li><li><b>진행 중</b>인 공지는 마감이 가까운 순서예요. 오늘 18:00 마감·내일 마감·D-3처럼 표시돼요. 정확한 마감 시각은 공지를 누르면 보여요.</li>' +
      '<li>마감이 지나면 저절로 <b>마감된 공지</b>로 내려가고, 30일 뒤에 목록에서 사라져요.</li>' +
      '<li>3일 안에 마감하는 공지는 홈의 <b>놓치지 마세요</b>에도 떠요. 오른쪽 위 공유 버튼으로 친구에게 보낼 수 있어요.</li></ul>' },
    { key: 'rent', title: '물품대여', html:
      '<p><b>빌리기</b></p><ol><li>[물품대여]를 열면 바로 목록이 나와요. 빌릴 물품을 골라요. 한 사람이 동시에 ' + maxP + '개까지예요.</li>' +
      '<li><b>물품 상태가 어떤가요?</b> 창에서 물품을 살펴보고 골라요. <b>자리에 없어요</b>나 <b>파손됐어요</b>(어디가 어떻게 파손됐는지 적기)면 그 물품은 빼고 빌리고, 학생회가 확인해요.</li>' +
      '<li>[빌릴게요]를 누르면 끝. 물품에 붙은 번호(B-001, W-001)가 화면과 같은지 보고 가져가요.</li></ol>' +
      '<p><b>반납 기한</b></p><ul><li>물품마다 달라요: <b>당일 반납</b>(그날 23:59), <b>익일 반납</b>(다음 날 23:59), 전공서적은 보통 <b>' + days + '일</b>.</li><li>목록에서 물품 이름 아래에 적혀 있어요. 빌리면 메일로도 와요.</li></ul>' +
      '<p><b>반납하기</b></p><ol><li>물품을 ' + esc(loc) + '에 돌려놓아요.</li><li>[물품대여] 위쪽의 <b>[내 대여]</b>(또는 홈 맨 위 [반납하기]) → 돌려놓은 물품을 골라 [제자리에 돌려놓았어요].</li><li>학생회가 확인하면 메일이 와요.</li></ol>' +
      '<p><b>대여 정지</b></p><ul><li>이번 학기 연체 횟수가 <b>' + lim + '회</b>가 되면 ' + bd + '일 동안 빌릴 수 없어요. 학기가 바뀌거나 정지가 끝나면 0회부터 다시 세요.</li>' +
      '<li>분실하거나, 내가 쓴 뒤 파손·분실 신고가 들어와 학생회가 확인하면 ' + bd + '일 동안 빌릴 수 없어요.</li><li>정지 중에도 반납은 할 수 있어요.</li></ul>' },
    { key: 'room', title: '강의실 예약', html:
      '<ol><li><b>몇 명이 쓰는지</b> 골라요. 팀 활동용이라 <b>2명부터</b> 예약할 수 있어요.<br>2명: 하루 ' + n(h.roomMaxTwo, 2) + '시간까지 · 3명 이상: 한 번에 ' + rmax + '시간(하루 ' + rday + '시간)까지</li>' +
      '<li>날짜를 눌러요. 날짜 아래 막대가 길수록 빈 시간이 많아요.</li><li>시작 시간과 끝 시간을 차례로 눌러요. ' + pad(rs) + ':00~' + pad(re) + ':00 사이예요.</li>' +
      '<li>3명 이상이면 사용 인원(최대 ' + n(h.roomCap, 30) + '명)을 적고 예약하면 바로 확정돼요. 확정 메일이 와요.</li></ol>' +
      '<p><b>다 쓴 뒤에는</b> 원래 상태로 정리하고 [내 예약] → [퇴실 사진 올리기]에서 사진 1~3장을 올려요.</p>' +
      '<div class="tip">매달 ' + od + '일에 다음 달 예약이 열려요. 취소는 시작 전까지 [내 예약]에서 할 수 있어요. 사진을 올리지 않거나 원상복구가 안 되면 예약이 한동안 중지될 수 있어요.</div>' },
    { key: 'suggest', title: '건의', html:
      '<ol><li>어떤 건의인지 골라요: 해 주세요 · 불편해요 · 기능 추가 · 버그 신고 · 기타</li><li>내용을 적고 익명 또는 실명을 골라 보내요.</li></ol>' +
      '<p><b>익명</b>이면 이름·학번을 전혀 저장하지 않아요. 보낸 뒤 나오는 <b>접수번호 6자리</b>로 답변을 봐요.</p>' +
      '<p><b>실명</b>이면 내 이름으로 보내고, 답변을 가입한 이메일로도 알려 드려요.</p>' },
    { key: 'links', title: '혜택', html: '<p>국민대 시스템(강의실 대여, 학식, 셔틀, 도서관 DB 등)과 대학생 할인·AI 도구 혜택을 모아 두었어요.</p>' },
    { key: 'account', title: '로그인·회원가입', html:
      '<ol><li><b>처음이면 회원가입</b>: 학번·이름·비밀번호(숫자 6자리)·학교 이메일·전화번호를 한 번만 적어요.</li>' +
      '<li><b>학교 이메일 인증</b>: @kookmin.ac.kr 주소를 적고 [인증번호 받기]를 누르면 6자리 숫자가 메일로 와요. 10분 안에 적어 주세요.</li>' +
      '<li><b>다음부터는 학번과 비밀번호</b>만 넣으면 돼요.</li><li><b>로그인 상태 유지</b>를 켜 두면 다시 묻지 않아요. 반년 넘게 앱을 열지 않으면 보안을 위해 다시 로그인해요.</li></ol>' +
      '<p><b>비밀번호를 잊었다면</b> 로그인 화면의 [비밀번호를 잊었어요] → 가입한 이메일로 온 버튼을 30분 안에 눌러 새로 정해요.</p>' +
      '<p>아래 메뉴의 <b>내 정보</b>에 이용 기록(지난 대여·강의실), 알림 설정(반납·예약 전날 메일), 연락처 수정, 로그아웃이 있어요. 이메일을 바꾸면 새 주소로 인증번호를 받아요.</p>' +
      '<p><b>회원 탈퇴</b>는 [내 정보] 맨 아래에서 바로 할 수 있어요(빌린 물품을 반납한 뒤). <b>내가 가입하지 않았는데 이미 가입한 학번</b>이라고 나오면 학생회에 알려 주세요.</p>' }
  ];
}
function pad(n) { return (n < 10 ? '0' : '') + n; }

var VIEW_NAME = { home: '홈', rent: '물품대여', pick: '물품대여', rented: '대여 완료', mine: '내 대여', returned: '반납 완료',
  room: '강의실 예약', roomForm: '예약 정보 입력', roomDone: '예약 완료', roomMine: '내 예약', checkout: '퇴실 사진', checkedOut: '퇴실 완료',
  suggest: '건의', sgDone: '건의 완료', sgMine: '내 건의', links: '혜택', notices: '공지 목록', notice: '공지 내용', cal: '이달의 캘린더',
  intro: '인트로', login: '로그인', signup: '회원가입', forgot: '비밀번호 찾기', forgotSent: '재설정 메일 보냄', reset: '비밀번호 다시 정하기', resetDone: '비밀번호 변경 완료', profile: '내 정보' };
setupHelp(helpSections, function () { return HELP_OF[stack[stack.length - 1]] || 'start'; },
  function () { var v = stack[stack.length - 1]; return (VIEW_NAME[v] || v || '홈') + (v === 'room' && S.day ? ' (' + S.day + ')' : ''); },
  { render: renderHelpFaq });

/* ───────── 로그인 · 회원가입 · 비밀번호 재설정 · 내 정보 ───────── */
function numField(id, label, max, ph, extra) {
  return '<label class="field"><span>' + label + '</span><input id="' + id + '" inputmode="numeric" pattern="[0-9]*" maxlength="' + max + '" placeholder="' + ph + '" autocomplete="off"' +
    ' oninput="digitsOnly(this,' + max + ')"' + (extra || '') + '></label>';
}
Object.assign(VIEWS, {
  login: function () {
    var last = store.get('lastSid') || '';
    return '<div class="login">' +
      '<div class="login-hero">' + logoHw(260, 'login-logo') +
      '<div class="parade" aria-hidden="true">' +
      taang('book', 78, 'p1') + taang('room', 78, 'p2') + taang('hello', 118, 'p3') + taang('letter', 78, 'p4') + taang('point', 78, 'p5') +
      '</div></div>' +
      '<div class="card login-card">' +
      numField('l_id', '학번', 8, '20261234', ' value="' + esc(last) + '" autocomplete="username"') +
      '<label class="field"><span>비밀번호</span><input id="l_pw" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••••" autocomplete="current-password" oninput="digitsOnly(this,6)"></label>' +
      '<button class="agree on keep" id="keep" aria-pressed="true" onclick="this.classList.toggle(\'on\');this.setAttribute(\'aria-pressed\',this.classList.contains(\'on\'))"><span class="check">' + I.check + '</span><div><b>로그인 상태 유지</b></div></button>' +
      '<button class="btn primary" id="loginBtn" style="margin-top:14px" onclick="doLogin(this)">로그인</button>' +
      '<div class="login-links"><button onclick="go(\'forgot\')">비밀번호를 잊었어요</button></div></div>' +
      '<div class="join"><button class="btn soft" onclick="go(\'signup\')">회원가입</button></div>' +
      '<p class="foot">' + esc(ORG) + '</p></div>';
  },
  signup: function () {
    return topbar('회원가입') +
      hero('처음 한 번만<br>적어 주세요', '다음부터는 학번과 비밀번호로 들어와요', 'guide') +
      numField('s_id', '학번', 8, '20261234') +
      '<label class="field"><span>이름</span><input id="s_name" autocomplete="name" maxlength="20" placeholder="김바탕"></label>' +
      '<label class="field"><span>비밀번호 · 숫자 6자리</span><input id="s_pw" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••••" autocomplete="new-password" oninput="digitsOnly(this,6)"></label>' +
      '<label class="field"><span>비밀번호 확인</span><input id="s_pw2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••••" autocomplete="new-password" oninput="digitsOnly(this,6)"></label>' +
      mailField('s_email', '학교 이메일 · 안내 메일과 비밀번호 찾기에 써요', '', 'signup') +
      '<label class="field"><span>전화번호</span><input id="s_phone" inputmode="tel" autocomplete="tel" placeholder="010-0000-0000"></label>' +
      '<div class="consent"><button class="agree" id="agree" aria-pressed="false" onclick="this.classList.toggle(\'on\');this.setAttribute(\'aria-pressed\',this.classList.contains(\'on\'))"><span class="check">' + I.check + '</span><div><b>개인정보 수집·이용에 동의해요 (필수)</b>' +
      '<small>자세한 사항은 아래를 참고해 주세요</small></div></button>' +
      '<details class="consent-more"><summary>자세히 보기</summary><table>' +
      '<tr><th>수집 항목</th><td>학번, 이름, 이메일, 전화번호, 비밀번호(암호화해 저장)</td></tr>' +
      '<tr><th>이용 목적</th><td>본인 확인과 로그인, 학생회비 납부 여부 확인, 물품대여·강의실 예약 관리, 반납·예약·건의 안내 메일, 비밀번호 재설정</td></tr>' +
      '<tr><th>보관 기간</th><td>탈퇴하거나 졸업할 때까지. 탈퇴는 [내 정보]에서 바로 할 수 있어요. 대여·예약 기록은 물품 관리를 위해 남고, 일주일마다 만드는 시트 백업에는 최대 8주 동안 남아요</td></tr>' +
      '<tr><th>보관 곳</th><td>교육학과 학생회 \'바탕\' 공용 구글 계정의 시트(학생회 임원만 열람)</td></tr>' +
      '</table></details></div>' +
      bottom('<button class="btn primary" id="signupBtn" onclick="doSignup(this)">가입하기</button>');
  },
  forgot: function () {
    return topbar('비밀번호 찾기') +
      hero('비밀번호를<br>잊었나요?', '가입한 이메일로 새로 정하는 링크를 보내 드려요', 'thinking') +
      numField('f_id', '학번', 8, '20261234', ' value="' + esc(store.get('lastSid') || '') + '"') +
      bottom('<button class="btn primary" onclick="doForgot(this)">재설정 메일 받기</button>');
  },
  forgotSent: function () {
    return '<div class="done">' + taang('letter', 168) +
      '<h1 class="title" style="margin-top:14px">메일을 보냈어요</h1>' +
      '<p class="lead" style="margin:0"><b>' + esc(S.forgotMail) + '</b></p>' +
      '<p class="lead" style="margin-top:8px">30분 안에 메일 속 [비밀번호 다시 정하기]를 눌러 주세요.<br>메일이 안 보이면 스팸함도 확인해 주세요.</p></div>' +
      bottom('<button class="btn primary" onclick="stack=[];go(\'login\')">로그인으로</button>');
  },
  reset: function () {
    return '<div class="top"><span></span></div>' +
      hero('새 비밀번호<br>정하기', '숫자 6자리로 정해 주세요', 'guide') +
      '<label class="field"><span>새 비밀번호</span><input id="r_pw" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••••" autocomplete="new-password" oninput="digitsOnly(this,6)"></label>' +
      '<label class="field"><span>새 비밀번호 확인</span><input id="r_pw2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••••" autocomplete="new-password" oninput="digitsOnly(this,6)"></label>' +
      bottom('<button class="btn primary" onclick="doReset(this)">바꾸기</button>');
  },
  resetDone: function () {
    return '<div class="done">' + taang('success', 168) +
      '<h1 class="title" style="margin-top:14px">비밀번호를 바꿨어요</h1><p class="lead">새 비밀번호로 로그인해 주세요.<br>다른 기기의 로그인은 모두 풀렸어요.</p></div>' +
      bottom('<button class="btn primary" onclick="stack=[];go(\'login\')">로그인하기</button>');
  },
  profile: function () {
    var m = S.me;
    return phead(esc(m.name) + '님', esc(m.studentId) + ' · ' + (m.member ? '학생회비 납부자' : '학생회비 미납부'), m.member ? 'hello' : 'default') +
      '<div class="h2" id="histH">이용 기록</div><div id="histBox">' + historyHtml() + '</div>' +
      '<button class="qbar" style="margin-top:10px" onclick="go(\'sgMine\')"><span class="qi">' + I.chat + '</span><span class="qt"><b>내 건의</b><small>보낸 건의와 학생회 답변</small></span><span class="qc" aria-hidden="true">›</span></button>' +
      '<div class="h2" id="prefsH" style="margin-top:28px">알림 설정</div><div id="prefBox">' + prefsHtml() + '</div>' +
      '<div class="h2" style="margin-top:28px">연락처</div>' +
      mailField('p_email', '이메일 · 바꾸면 새 주소로 인증번호를 받아요', m.email, 'change') +
      '<label class="field"><span>전화번호</span><input id="p_phone" inputmode="tel" value="' + esc(m.phone) + '"></label>' +
      '<button class="btn soft" onclick="saveProfile(this)">연락처 저장</button>' +
      '<div class="row" style="margin-top:12px"><button class="btn line" onclick="pwByMail(this)">비밀번호 바꾸기</button><button class="btn line" onclick="logout()">로그아웃</button></div>' +
      '<p class="foot">학번·이름을 바꾸려면 학생회에 문의해 주세요</p>' +
      '<p class="foot" style="margin-top:4px"><button class="linkish" onclick="openWithdraw()">회원 탈퇴</button></p>';
  }
});

/* 회원 탈퇴: 비밀번호를 한 번 더 받는다 */
function openWithdraw() {
  var m = document.createElement('div'); m.className = 'overlay';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wdT"><b id="wdT" style="font-size:19px;display:block">바탕화면에서 탈퇴할까요?</b>' +
    '<p class="lead" style="margin:8px 0 0">회원 정보(이름·이메일·전화번호·비밀번호)가 바로 지워져요. 다시 쓰려면 새로 가입해야 해요. 빌린 물품이 있으면 반납한 뒤에 탈퇴할 수 있어요.</p>' +
    '<label class="field" style="margin-top:14px"><span>비밀번호 6자리</span><input id="wd_pw" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" oninput="digitsOnly(this,6)"></label>' +
    '<div class="row" style="margin-top:16px"><button class="btn soft" onclick="closeOverlay(this.closest(\'.overlay\'))">그만두기</button><button class="btn danger" onclick="doWithdraw(this)">탈퇴하기</button></div></div>';
  m.onclick = function (e) { if (e.target === m) closeOverlay(m); };
  openOverlay(m);
}
function doWithdraw(btn) {
  var pw = $('#wd_pw').value;
  if (pw.length !== 6) { toast('비밀번호 6자리를 적어 주세요'); return $('#wd_pw').focus(); }
  busy(btn, true);
  call('withdraw', { password: pw }).then(function () {
    closeTopOverlay();
    try { ['bth_codes', 'bth_seenAns', 'bth_ntSeen', 'bth_lastSid'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { }
    clearLogin(); stack = []; go('login'); toast('탈퇴했어요. 그동안 고마웠어요');
  }).catch(function (e) { busy(btn, false); toast(e.message); });
}
function arrive(msg) {
  stack = []; go('home');
  document.body.classList.add('arrive'); setTimeout(function () { document.body.classList.remove('arrive'); }, 900);
  toast(msg);
}
function doLogin(btn) {
  var sid = $('#l_id').value, pw = $('#l_pw').value, keep = $('#keep').classList.contains('on');
  if (sid.length !== 8) { toast('학번 8자리를 적어 주세요'); return $('#l_id').focus(); }
  if (pw.length !== 6) { toast('비밀번호 6자리를 적어 주세요'); return $('#l_pw').focus(); }
  busy(btn, true);
  rawCall('login', { studentId: sid, password: pw }).then(function (r) {
    forgetOtherUser(sid);
    store.set('lastSid', sid);
    saveLogin(r.token, r.user, keep);
    S.home = null;
    leaveThen(function () { arrive(r.user.name + '님, 반가워요'); });
  }).catch(function (e) { busy(btn, false); $('#l_pw').value = ''; toast(e.message); });
}
/* 이 휴대폰을 앞서 다른 학우가 썼다면, 그 학우의 건의 접수번호·읽은 답변·읽은 공지 표시를 지운다 */
function forgetOtherUser(sid) {
  var last = store.get('lastSid');
  if (!last || last === sid) return;
  forgetKept();
  try { ['bth_codes', 'bth_seenAns', 'bth_ntSeen'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { }
}
/* 지금 화면을 부드럽게 내보낸 뒤 다음 화면으로 */
function leaveThen(next) {
  if (reduceMotion()) return next();
  var app = $('#app'); app.classList.add('leaving');
  setTimeout(function () { app.classList.remove('leaving'); noGhost = true; next(); }, 320);
}
function doSignup(btn) {
  var f = { studentId: $('#s_id').value, name: $('#s_name').value.trim(), password: $('#s_pw').value,
    email: $('#s_email').value.trim().toLowerCase(), phone: $('#s_phone').value.trim(), code: $('#s_email_code').value.trim() };
  if (f.studentId.length !== 8) { toast('학번 8자리를 적어 주세요'); return $('#s_id').focus(); }
  if (f.name.length < 2) { toast('이름을 적어 주세요'); return $('#s_name').focus(); }
  if (f.password.length !== 6) { toast('비밀번호를 숫자 6자리로 정해 주세요'); return $('#s_pw').focus(); }
  if (f.password !== $('#s_pw2').value) { toast('비밀번호 확인이 달라요'); return $('#s_pw2').focus(); }
  if (!SCHOOL_MAIL.test(f.email)) { toast('학교 메일(@kookmin.ac.kr)을 적어 주세요'); return $('#s_email').focus(); }
  if (f.code.length !== 6) { toast('메일로 받은 인증번호 6자리를 적어 주세요'); return $('#s_email_code').focus(); }
  if (!/^01\d{8,9}$/.test(f.phone.replace(/\D/g, ''))) { toast('전화번호를 확인해 주세요'); return $('#s_phone').focus(); }
  if (!$('#agree').classList.contains('on')) return toast('개인정보 수집·이용 동의가 필요해요');
  f.agree = true;
  busy(btn, true);
  rawCall('signup', f).then(function (r) {
    forgetOtherUser(f.studentId);
    store.set('lastSid', f.studentId);
    saveLogin(r.token, r.user, true);
    S.home = null;
    leaveThen(function () { arrive('가입했어요. ' + r.user.name + '님, 반가워요'); });
  }).catch(function (e) { busy(btn, false); toast(e.message); });
}
function doForgot(btn) {
  var sid = $('#f_id').value;
  if (sid.length !== 8) { toast('학번 8자리를 적어 주세요'); return $('#f_id').focus(); }
  busy(btn, true);
  rawCall('forgot', { studentId: sid }).then(function (r) { S.forgotMail = r.email; stack = ['login']; go('forgotSent'); })
    .catch(function (e) { busy(btn, false); toast(e.message); });
}
function doReset(btn) {
  var pw = $('#r_pw').value;
  if (pw.length !== 6) { toast('비밀번호를 숫자 6자리로 정해 주세요'); return $('#r_pw').focus(); }
  if (pw !== $('#r_pw2').value) { toast('비밀번호 확인이 달라요'); return $('#r_pw2').focus(); }
  busy(btn, true);
  rawCall('resetPw', { reset: S.resetTok, password: pw }).then(function (r) {
    store.set('lastSid', r.studentId); clearLogin(); clearHash(); stack = []; go('resetDone');
  }).catch(function (e) { busy(btn, false); toast(e.message); });
}
function saveProfile(btn) {
  var email = $('#p_email').value.trim().toLowerCase(), phone = $('#p_phone').value.trim(), code = $('#p_email_code').value.trim();
  var changed = email !== String(S.me.email || '').toLowerCase();
  if (changed && !SCHOOL_MAIL.test(email)) return toast('학교 메일(@kookmin.ac.kr)을 적어 주세요');
  if (changed && code.length !== 6) { toast('새 이메일로 받은 인증번호 6자리를 적어 주세요'); return $('#p_email_code').focus(); }
  if (!/^01\d{8,9}$/.test(phone.replace(/\D/g, ''))) return toast('전화번호를 확인해 주세요');
  busy(btn, true);
  call('updateProfile', { email: email, phone: phone, code: changed ? code : '' }).then(function (u) {
    busy(btn, false); S.me = u; store.set('user', u); toast('저장했어요');
    var pe = $('#p_email'); if (pe) { pe.value = u.email; pe.setAttribute('data-orig', u.email); $('#p_email_code').value = ''; mailChanged(pe); }
  }).catch(function (e) { busy(btn, false); toast(e.message); });
}

/* ── 학교 메일 인증 ──
 * 가입: 이메일 칸 옆 [인증번호 받기] → 메일로 온 6자리를 아래 칸에 적는다.
 * 내 정보: 이메일을 고치면 인증번호 줄이 나타난다. 그대로면 숨긴다. */
var SCHOOL_MAIL = /^[^\s@]+@kookmin\.ac\.kr$/i;
function mailField(id, label, value, purpose) {
  var hide = purpose === 'change' ? ' hide' : '';
  return '<div class="field"><label for="' + id + '"><span>' + label + '</span></label>' +
    '<div class="mail-row"><input id="' + id + '" type="email" inputmode="email" autocomplete="email" placeholder="name@kookmin.ac.kr" value="' + esc(value) + '"' +
    (purpose === 'change' ? ' data-orig="' + esc(value) + '" oninput="mailChanged(this)"' : '') + '>' +
    '<button type="button" class="btn sm soft' + hide + '" id="' + id + '_send" onclick="sendMailCode(this,\'' + id + '\',\'' + purpose + '\')">인증번호 받기</button></div>' +
    '<label class="code-row' + hide + '" id="' + id + '_codeRow"><span>인증번호 6자리 · 10분 동안 쓸 수 있어요</span>' +
    '<input id="' + id + '_code" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" placeholder="메일로 받은 숫자" oninput="digitsOnly(this,6)"></label></div>';
}
function mailChanged(input) {
  var on = input.value.trim().toLowerCase() !== String(input.getAttribute('data-orig') || '').toLowerCase();
  $('#' + input.id + '_send').classList.toggle('hide', !on);
  $('#' + input.id + '_codeRow').classList.toggle('hide', !on);
}
function sendMailCode(btn, id, purpose) {
  var email = $('#' + id).value.trim().toLowerCase();
  if (!SCHOOL_MAIL.test(email)) { toast('학교 메일(@kookmin.ac.kr)을 적어 주세요'); return $('#' + id).focus(); }
  var p = { purpose: purpose, email: email };
  if (purpose === 'signup') {
    p.studentId = $('#s_id').value; p.name = $('#s_name').value.trim();
    if (p.studentId.length !== 8) { toast('학번 8자리를 먼저 적어 주세요'); return $('#s_id').focus(); }
  }
  busy(btn, true);
  (purpose === 'signup' ? rawCall : call)('emailCode', p).then(function (r) {
    busy(btn, false);
    toast(r.email + '로 인증번호를 보냈어요');
    $('#' + id + '_codeRow').classList.remove('hide');
    var c = $('#' + id + '_code'); if (c) c.focus();
    var left = 60; btn.disabled = true;
    var tick = function () {
      if (!document.body.contains(btn)) return;
      if (left <= 0) { btn.disabled = false; btn.textContent = '다시 받기'; return; }
      btn.textContent = '다시 받기 ' + left--; setTimeout(tick, 1000);
    };
    tick();
  }).catch(function (e) { busy(btn, false); toast(e.message); });
}
function pwByMail(btn) {
  busy(btn, true);
  rawCall('forgot', { studentId: S.me.studentId }).then(function (r) { busy(btn, false); toast(r.email + '로 비밀번호 변경 메일을 보냈어요'); })
    .catch(function (e) { busy(btn, false); toast(e.message); });
}
function logout() {
  ask('로그아웃할까요?', '다시 쓰려면 학번과 비밀번호로 로그인해요.', '로그아웃').then(function (y) {
    if (!y) return;
    clearLogin(); leaveThen(function () { stack = []; go('login'); toast('로그아웃했어요'); });
  });
}

/* 재설정 링크(#reset-…)로 들어왔는지 */
function clearHash() { try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { try { location.hash = ''; } catch (x) { } } }
function readResetHash(cb) {
  var pick = function (h) { var m = /^#?reset-([A-Za-z0-9]+)$/.exec(h || ''); cb(m ? m[1] : null); };
  if (window.google && google.script && google.script.url) google.script.url.getLocation(function (loc) { pick(loc.hash); });
  else pick(location.hash);
}
window.addEventListener('hashchange', function () { readResetHash(function (t) { if (t) { S.resetTok = t; stack = []; go('reset'); } }); });

/*
 * 처음 여는 학우를 위한 인트로 (이 휴대폰에서 한 번, 약 3.6초, 누르면 건너뜀)
 * 로고처럼 그린·민트·흰 면이 쌓여 '바탕'이 깔리고 → 그 위에 '바탕화면' 로고가 드러나고 →
 * 타앙이 다섯이 차례로 튀어나오고 → "교육학과 학우를 위한 한 화면" → 그대로 로그인 화면 제자리로 올라간다.
 * 인트로는 로그인 화면 위에서 움직이는 것이라 끝나는 순간이 곧 로그인 화면이다.
 */
function startIntro() {
  if (store.get('intro') || reduceMotion()) return false;
  stack = ['login'];
  noGhost = true;
  document.body.classList.add('intro', 'intro-init'); // 로그인 화면이 한 번 보였다 사라지지 않게, 그리기 전에 인트로 상태로
  $('#app').innerHTML = '<div class="fade">' + VIEWS.login() + '</div>';
  document.body.classList.remove('authed');
  var hero = $('.login-hero'), logo = $('.login-logo');
  if (!hero || !logo) return false;
  hero.insertAdjacentHTML('afterbegin', '<div class="intro-layers" aria-hidden="true"><span class="l1"></span><span class="l2"></span><span class="l3"></span></div>');
  hero.insertAdjacentHTML('beforeend', '<p class="intro-tag" aria-hidden="true">교육학과 학우를 위한 한 화면</p>');
  var layers = $('.intro-layers');
  var place = function () {
    hero.style.setProperty('--dy', '0px');
    var lh = logo.getBoundingClientRect().height || 100;
    layers.style.top = (logo.offsetTop - 16) + 'px'; layers.style.height = (lh + 32) + 'px';
    var r = hero.getBoundingClientRect();
    hero.style.setProperty('--dy', Math.max(0, Math.round(window.innerHeight / 2 - (r.top + r.height / 2) - 24)) + 'px');
  };
  place();
  if (!logo.complete) logo.addEventListener('load', place, { once: true });
  requestAnimationFrame(function () { place(); requestAnimationFrame(function () { document.body.classList.remove('intro-init'); }); });
  var done = false, timers = [];
  var finish = function () {
    if (done) return; done = true;
    timers.forEach(clearTimeout);
    store.set('intro', 1);
    document.body.classList.add('intro-out');
    setTimeout(function () {
      document.body.classList.remove('intro');
      setTimeout(function () {
        document.body.classList.remove('intro-out');
        $$('.intro-layers, .intro-tag').forEach(function (x) { x.remove(); });
      }, 800);
    }, 260);
    document.removeEventListener('pointerdown', skip, true);
  };
  var skip = function (e) { e.preventDefault(); e.stopPropagation(); finish(); };
  document.addEventListener('pointerdown', skip, true);
  timers.push(setTimeout(finish, 3300));
  return true;
}

/* 시작: 재설정 링크 → (처음이면 인트로) → 로그인 / 저장된 정보로 홈을 바로 그리고 뒤에서 확인 */
function boot() {
  installBackTrap(sysBack);
  if (S.token) restoreKept(); // 지난번 저장본부터 보여 준다
  readResetHash(function (t) {
    if (t) { S.resetTok = t; stack = []; return go('reset'); }
    if (!S.token) return window.startIntro && startIntro() ? null : go('login');
    var jump = /^#go-(notices|cal|room|rent)$/.exec(location.hash || '');
    if (jump && S.me && S.me.studentId) { clearHash(); if (jump[1] === 'cal') return openCal(); if (jump[1] === 'notices') return goTab('notices'); stack = ['home']; return go(jump[1]); } // 앱 아이콘 길게 누르기 메뉴
    if (S.me && S.me.studentId) return go('home'); // AFTER.home이 뒤에서 새 정보를 받는다
    $('#app').innerHTML = '<div class="done" style="padding-top:120px">' + taang('loading', 150) + '</div>';
    refreshHome().then(function () { if (S.token) go('home'); });
  });
}

/* ═════════════════════════ V9: 알림함 · 달력 · 내 정보(기록·알림 설정) · 자주 묻는 질문 · 사진 보기 ═════════════════════════ */

/* ── 알림함(종): 홈 정보로 화면에서 만든다. 서버에 따로 저장하지 않는다. 연 뒤에는 이 휴대폰에서 '본 것'으로 친다 ── */
function alerts() {
  var h = S.home || {}, out = [], seen = seenNotices();
  (h.rentMine || []).forEach(function (r) {
    if (r.status !== '대여중') return;
    if (r.overdue) out.push({ k: 'r-late-' + r.rid, tone: 'bad', icon: I.box, t: r.itemName + ' 반납 기한이 지났어요', s: r.daysLate + '일 지남 · 제자리에 돌려놓고 [반납하기]를 눌러 주세요', go: 'openMineFromHome()' });
    else if (r.dueRel === '오늘' || r.dueRel === '내일') out.push({ k: 'r-due-' + r.rid + '-' + r.dueRel, tone: 'warn', icon: I.box, t: r.itemName + ' ' + r.dueRel + '까지 반납', s: r.due + ' 23:59까지', go: 'openMineFromHome()' });
  });
  (h.roomMine || []).forEach(function (r) {
    if (r.status !== '예약확정') return;
    if (r.canCheckout) out.push({ k: 'm-out-' + r.rid, tone: 'warn', icon: I.cam, t: '강의실 퇴실 사진을 올려 주세요', s: r.dateLabel + ' ' + r.time, go: 'openRoomMineFromHome()' });
    else if (r.date === ymdToday() || r.date === ymdToday(1)) out.push({ k: 'm-soon-' + r.rid, tone: '', icon: I.door, t: (r.date === ymdToday() ? '오늘' : '내일') + ' 강의실 예약', s: r.dateLabel + ' ' + r.time, go: 'openRoomMineFromHome()' });
  });
  newAnswers().forEach(function (c) { out.push({ k: 'a-' + c, tone: 'g', icon: I.chat, t: '건의에 답변이 왔어요', s: '접수번호 ' + c, go: "go('sgMine')" }); });
  noticeBrief().filter(function (n) { return seen.indexOf(n.id) < 0 && (n.important || isSoon(n)); }).slice(0, 5).forEach(function (n) {
    out.push({ k: 'n-' + n.id, tone: isSoon(n) && n.daysLeft <= 0 ? 'bad' : '', icon: I.horn, t: n.title, s: (n.important ? '중요 공지' : '곧 마감') + (n.deadline ? ' · ' + dueText(n) + '까지' : ''), go: "openNotice('" + jsq(n.id) + "')" });
  });
  (h.events || []).forEach(function (e) {
    var when = e.date <= ymdToday() ? '오늘' : e.date === ymdToday(1) ? '내일' : '모레';
    out.push({ k: 'e-' + e.id + '-' + when, tone: '', icon: I.cal, t: when + ' · ' + e.title, s: e.category + ' · ' + e.label, go: "openCal('" + jsq(e.date) + "')" });
  });
  return out;
}
function ymdToday(add) { var d = new Date(); d.setDate(d.getDate() + (add || 0)); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function unseenAlerts() { var seen = store.get('alSeen') || []; return alerts().filter(function (a) { return seen.indexOf(a.k) < 0; }); }
function bellBtn() {
  var n = unseenAlerts().length;
  return '<button class="icon-btn bell' + (n ? ' new' : '') + '" id="bellBtn" onclick="openAlerts()" aria-label="알림' + (n ? ' ' + n + '개' : '') + '">' + I.bell + (n ? '<i>' + (n > 9 ? '9+' : n) + '</i>' : '') + '</button>';
}
function openAlerts() {
  var list = alerts(), seen = store.get('alSeen') || [];
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="alT"><div class="row"><b id="alT" class="grow" style="font-size:19px">알림</b>' +
    '<button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    (list.length ? '<div class="quick al-list">' + list.map(function (a) {
      return '<button class="qbar' + (a.tone ? ' ' + a.tone : '') + (seen.indexOf(a.k) < 0 ? ' unread' : '') + '" data-go="' + esc(a.go) + '"><span class="qi">' + a.icon + '</span>' +
        '<span class="qt"><b>' + esc(a.t) + '</b><small>' + esc(a.s) + '</small></span><span class="qc" aria-hidden="true">›</span></button>';
    }).join('') + '</div>'
      : '<div class="done" style="padding:18px 0 6px">' + taang('thanks', 120) + '<p class="lead" style="margin-top:10px">지금 챙길 알림이 없어요</p></div>') +
    '<p class="foot" style="margin-top:14px">반납·예약 하루 전에는 메일로도 알려 드려요. <button class="linkish" style="display:inline" data-prefs>알림 설정</button></p></div>';
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) return closeOverlay(m);
    if (e.target.closest('[data-prefs]')) { closeOverlay(m); S.profileTo = 'prefs'; return goTab('profile'); }
    var b = e.target.closest('[data-go]'); if (!b) return;
    closeOverlay(m); (new Function(b.getAttribute('data-go')))();
  };
  openOverlay(m, function () { store.set('alSeen', list.map(function (a) { return a.k; }).concat(seen).slice(0, 200)); paintBell(); });
}
function paintBell() { var b = $('#bellBtn'); if (b) b.outerHTML = bellBtn(); }

/* ── 이달의 캘린더: 인스타그램 '이달의 캘린더'와 같은 학과 일정(색 막대) + 앱에서만 보이는 것(공지 마감·내 반납일·내 예약, 회색 점) ── */
var CAL_KIND = { notice: '공지 마감', rent: '내 반납일', room: '내 예약' };
function openCal(day) {
  var d = day || ymdToday();
  S.calDay = d; S.calMonth = d.slice(0, 7);
  if (stack.length === 1 && stack[0] === 'cal') return paintCal();
  goTab('cal');
}
function calItems() {
  var h = S.home || {}, list = [];
  ((S.cal && S.cal.events) || []).forEach(function (e) { list.push(Object.assign({}, e)); });
  (h.rentMine || []).forEach(function (r) {
    if (r.dueYmd && r.status === '대여중') list.push({ kind: 'rent', date: r.dueYmd, end: r.dueYmd, title: r.itemName + ' 반납', label: r.due + ' 23:59까지', overdue: r.overdue });
  });
  (h.roomMine || []).forEach(function (r) {
    if (r.status === '예약확정') list.push({ kind: 'room', date: r.date, end: r.date, title: (h.roomName || '강의실') + ' ' + r.time, label: r.dateLabel + ' ' + r.time });
  });
  return list;
}
function calOn(list, ymd) { return list.filter(function (x) { return x.date <= ymd && (x.end || x.date) >= ymd; }); }
function calGrid() { return calMonthGrid(S.calMonth, calItems(), S.calDay, ymdToday()); }
function calRow(x) {
  var mine = x.kind !== 'event';
  var tag = mine ? '<span class="chip mute">' + (x.kind === 'notice' ? '공지' : '나만 보여요') + '</span>' : '<span class="chip ' + catCls(x.category) + '">' + esc(x.category) + '</span>';
  var act = x.kind === 'notice' ? "openNotice('" + jsq(x.id) + "')" : x.kind === 'rent' ? 'openMineFromHome()' : x.kind === 'room' ? 'openRoomMineFromHome()' : '';
  var sub = x.kind === 'notice' ? (x.closed ? '마감됨 · ' : '') + x.label + '까지' : x.kind === 'event' ? x.label : CAL_KIND[x.kind] + ' · ' + x.label;
  var inner = '<span class="qt"><b>' + esc(x.title) + '</b><small>' + esc(sub) + (x.desc ? ' · ' + esc(x.desc) : '') + '</small></span>' + tag;
  var cls = 'qbar cal-row ' + (mine ? 'mine' : catCls(x.category));
  return act ? '<button class="' + cls + '" onclick="' + act + '"><span class="bar"></span>' + inner + '</button>'
    : '<div class="' + cls + '"><span class="bar"></span>' + inner + '</div>';
}
function calPoster() {
  var P = S.cal && S.cal.posters && S.cal.posters[S.calMonth], mo = Number(S.calMonth.slice(5, 7));
  if (!P) return '';
  return '<div class="cal-poster">' + (P.photos.length ? '<button class="qbar" onclick="S.viewPhotos=S.cal.posters[S.calMonth].photos;openPhotos(0)"><span class="qi">' + I.img + '</span>' +
    '<span class="qt"><b>' + mo + '월 캘린더 사진으로 보기</b><small>학생회 인스타 \'이달의 캘린더\'와 같은 일정이에요</small></span><span class="qc" aria-hidden="true">›</span></button>' : '') +
    (P.link ? '<a class="qbar" href="' + esc(P.link) + '" target="_blank" rel="noopener noreferrer"><span class="qi">' + I.ext + '</span><span class="qt"><b>인스타그램에서 보기</b><small>' + mo + '월 게시물</small></span><span class="qc" aria-hidden="true">›</span></a>' : '') + '</div>';
}
function calAgenda() {
  var all = calItems(), day = calOn(all, S.calDay), d = S.calDay;
  var title = Number(d.slice(5, 7)) + '월 ' + Number(d.slice(8)) + '일 (' + '일월화수목금토'.charAt(new Date(d + 'T12:00:00').getDay()) + ')';
  var sortK = function (x) { return (x.kind === 'event' ? '0' : '1') + x.date; };
  day.sort(function (a, b) { return sortK(a).localeCompare(sortK(b)); });
  var html = calPoster() + '<div class="h2" style="margin-top:22px">' + title + (d === ymdToday() ? ' · 오늘' : '') + '</div>';
  html += day.length ? '<div class="quick">' + day.map(calRow).join('') + '</div>' : '<div class="card empty">이날은 일정이 없어요</div>';
  var next = all.filter(function (x) { return x.date > d && !(x.kind === 'notice' && x.closed); }).sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(0, 6);
  if (next.length) html += '<div class="h2" style="margin-top:26px">다가오는 일정</div><div class="quick">' + next.map(function (x) {
    var y = Object.assign({}, x); y.label = Number(x.date.slice(5, 7)) + '/' + Number(x.date.slice(8)) + ' · ' + x.label; return calRow(y);
  }).join('') + '</div>';
  return html;
}
function paintCal() {
  var ym = S.calMonth, g = $('#calGrid'), a = $('#calAgenda'), t = $('#calTitle');
  if (t) t.textContent = Number(ym.slice(0, 4)) + '년 ' + Number(ym.slice(5, 7)) + '월';
  var wait = !S.cal && S.calLoading; // 학과 일정을 처음 받는 동안: 날짜 칸은 그대로 두고 일정 자리만 반짝이는 뼈대로
  if (g) { g.innerHTML = wait ? calMonthGrid(ym, [], S.calDay, ymdToday()) : calGrid(); g.classList.toggle('cal-sk', wait); g.setAttribute('aria-busy', wait ? 'true' : 'false'); }
  if (a) a.innerHTML = wait ? calAgendaSkel() : calAgenda();
}
/* 캘린더를 불러오는 동안 아래 일정 목록 자리 */
function calAgendaSkel() {
  return '<p class="sr">캘린더를 불러오고 있어요</p><div class="sk-h" aria-hidden="true"></div>' +
    '<div class="sk-rows" aria-hidden="true">' + [0, 1, 2].map(function () { return '<div class="sk-row"><i></i><span><b></b><small></small></span><em></em></div>'; }).join('') + '</div>';
}
function calMove(step) {
  var y = Number(S.calMonth.slice(0, 4)), m = Number(S.calMonth.slice(5, 7)) + step;
  if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  S.calMonth = y + '-' + ('0' + m).slice(-2);
  var today = ymdToday();
  S.calDay = today.slice(0, 7) === S.calMonth ? today : S.calMonth + '-01';
  paintCal();
  var g = $('#calGrid'); if (g && !reduceMotion()) { g.classList.remove('slide-l', 'slide-r'); void g.offsetWidth; g.classList.add(step > 0 ? 'slide-l' : 'slide-r'); }
}
function loadCal(force) {
  if (S.cal && !force && Date.now() - S.calAt < 120000) return Promise.resolve(S.cal);
  return once('cal', function () { return call('calendar'); }).then(function (r) { S.cal = r; S.calAt = Date.now(); keepCopy('cal'); return r; });
}

/* ── 자주 묻는 질문 ── */
function faqHtml() {
  var F = S.faq; if (!F) return skel(4);
  var q = (S.faqQ || '').trim().toLowerCase();
  var list = F.items.filter(function (x) { return !q || (x.q + ' ' + x.a + ' ' + x.category).toLowerCase().indexOf(q) >= 0; });
  var groups = [], idx = {};
  list.forEach(function (x) { if (!(x.category in idx)) { idx[x.category] = groups.length; groups.push({ c: x.category, items: [] }); } groups[idx[x.category]].items.push(x); });
  var html = groups.length ? groups.map(function (g) {
    return '<div class="h2">' + esc(g.c) + '</div><div class="faq">' + g.items.map(function (x) {
      return '<details' + (q ? ' open' : '') + '><summary><span class="qmark" aria-hidden="true">Q</span><span class="grow">' + esc(x.q) + '</span><span class="qc" aria-hidden="true">›</span></summary><div class="ans">' + linkify(x.a) + '</div></details>';
    }).join('') + '</div>';
  }).join('') : '<div class="card" style="margin-top:14px">' + oops('"' + S.faqQ.trim() + '"에 맞는 질문이 없어요', 'thinking') + '</div>';
  var contact = F.contact ? (/^https?:\/\//.test(F.contact) ? '<a class="btn soft" href="' + esc(F.contact) + '" target="_blank" rel="noopener noreferrer">학생회에 문의하기 ' + I.ext.replace('<svg', '<svg width="18" height="18"') + '</a>' : '<p class="lead" style="margin:6px 0 0">' + esc(F.contact) + '</p>') : '';
  return html + '<div class="card faq-contact"><b>찾는 답이 없나요?</b><p class="lead" style="margin:6px 0 10px">건의함에 남기거나 학생회에 물어봐 주세요.' + (F.place ? ' 물품 보관 장소: ' + esc(F.place) : '') + '</p>' +
    '<div class="row" style="gap:8px"><button class="btn line" onclick="closeTopOverlay();if(S.token)go(\'suggest\')">건의하기</button>' + contact + '</div></div>';
}

/* 설명서('?') 안의 [자주 묻는 질문] 탭 */
function renderHelpFaq(box) {
  box.innerHTML = '<label class="search" style="margin:12px 0 0">' + I.search + '<input id="faq_q" type="search" placeholder="예: 반납, 비밀번호, 강의실" autocomplete="off" aria-label="질문 찾기" value="' + esc(S.faqQ || '') + '"></label><div id="faqBox">' + faqHtml() + '</div>';
  var q = box.querySelector('#faq_q'), paint = function () { var b = box.querySelector('#faqBox'); if (b) b.innerHTML = faqHtml(); };
  q.addEventListener('input', function () { S.faqQ = q.value; paint(); });
  if (S.faq && Date.now() - S.faqAt < 600000) return;
  call('faq').then(function (r) { S.faq = r; S.faqAt = Date.now(); keepCopy('faq'); paint(); })
    .catch(function (e) { var b = box.querySelector('#faqBox'); if (b && !S.faq) b.innerHTML = '<div class="card">' + oops(e.message) + '</div>'; });
}
/* ── 사진: 묶음 보기(가로로 넘김) · 크게 보기 ── */
function photoStrip(photos, label) {
  if (!photos || !photos.length) return '';
  return '<div class="pstrip" role="list" aria-label="' + esc(label || '사진') + '">' + photos.map(function (p, i) {
    return '<button class="pthumb" role="listitem" onclick="openPhotos(' + i + ')" aria-label="사진 ' + (i + 1) + ' 크게 보기"><img src="' + esc(p.thumb) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>';
  }).join('') + '</div>';
}
var VIEWER = null;
function openPhotos(i, photos) {
  photos = photos || S.viewPhotos || [];
  if (!photos.length) return;
  var at = Math.max(0, Math.min(i || 0, photos.length - 1));
  var m = document.createElement('div'); m.className = 'overlay viewer';
  var paint = function () {
    m.innerHTML = '<div class="vw" role="dialog" aria-modal="true" aria-label="사진 ' + (at + 1) + ' / ' + photos.length + '">' +
      '<div class="vw-top"><span>' + (at + 1) + ' / ' + photos.length + '</span><span class="grow"></span>' +
      '<a class="icon-btn" href="' + esc(photos[at].view) + '" target="_blank" rel="noopener noreferrer" aria-label="원본 열기">' + I.ext + '</a>' +
      '<button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
      '<div class="vw-img"><img src="' + esc(photos[at].thumb) + '" alt="사진 ' + (at + 1) + '" referrerpolicy="no-referrer"></div>' +
      (photos.length > 1 ? '<button class="vw-nav prev" aria-label="이전 사진" data-step="-1"' + (at ? '' : ' disabled') + '>' + I.left + '</button>' +
        '<button class="vw-nav next" aria-label="다음 사진" data-step="1"' + (at < photos.length - 1 ? '' : ' disabled') + '>' + I.right + '</button>' : '') + '</div>';
  };
  paint();
  var step = function (s) { var n = at + s; if (n < 0 || n >= photos.length) return; at = n; paint(); };
  m.onclick = function (e) {
    if (e.target.closest('[data-x]') || e.target.classList.contains('vw-img')) return closeOverlay(m);
    var b = e.target.closest('[data-step]'); if (b) step(Number(b.dataset.step));
  };
  var sx = null;
  m.addEventListener('touchstart', function (e) { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  m.addEventListener('touchend', function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); sx = null; });
  var key = function (e) { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
  document.addEventListener('keydown', key);
  openOverlay(m, function () { document.removeEventListener('keydown', key); });
}

/* ── 혜택: 사진이 있으면 안내 사진 창, 없으면 바로 링크 ── */
function findLink(id) {
  var hit = null; (S.links || []).forEach(function (g) { g.items.forEach(function (l) { if (l.id === id) hit = l; }); }); return hit;
}
function openLink(id) {
  var l = findLink(id); if (!l) return;
  S.viewPhotos = l.photos || [];
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet lk-sheet" role="dialog" aria-modal="true" aria-labelledby="lkT"><div class="row"><b id="lkT" class="grow" style="font-size:19px">' + esc(l.name) + '</b>' +
    '<button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    (l.desc ? '<p class="lead" style="margin:6px 0 0">' + esc(l.desc) + '</p>' : '') +
    '<div class="lk-photos">' + S.viewPhotos.map(function (p, i) {
      return '<button class="lk-ph" data-i="' + i + '" aria-label="안내 사진 ' + (i + 1) + ' 크게 보기"><img src="' + esc(p.thumb) + '" alt="안내 사진 ' + (i + 1) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>';
    }).join('') + '</div>' +
    (l.url ? '<a class="btn primary" style="margin-top:14px" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">바로 가기 ' + I.ext.replace('<svg', '<svg width="20" height="20"') + '</a>' +
      '<p class="foot" style="margin-top:8px">학교 사이트는 로그인 상태에 따라 첫 화면으로 열릴 수 있어요. 그럴 땐 위 사진 순서대로 찾아가 주세요.</p>' : '') + '</div>';
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) return closeOverlay(m);
    var b = e.target.closest('[data-i]'); if (b) openPhotos(Number(b.dataset.i));
  };
  openOverlay(m);
}

/* ── 내 정보: 이용 기록 · 알림 설정 ── */
function historyHtml() {
  var H = S.hist; if (!H) return skel(2);
  var tab = S.histTab === 'rooms' ? 'rooms' : 'rentals', more = S.histMore;
  var su = H.summary;
  var head = '<div class="hist-sum"><div><b>' + su.rentTerm + '</b><small>이번 학기 대여</small></div><div><b>' + su.roomHours + '<span>시간</span></b><small>강의실 사용</small></div><div><b>' + su.lateTerm + '</b><small>이번 학기 연체</small></div></div>' +
    '<div class="seg sm" role="tablist"><button role="tab" aria-selected="' + (tab === 'rentals') + '" class="' + (tab === 'rentals' ? 'on' : '') + '" onclick="histTab(\'rentals\')">물품 ' + H.rentals.length + '</button>' +
    '<button role="tab" aria-selected="' + (tab === 'rooms') + '" class="' + (tab === 'rooms' ? 'on' : '') + '" onclick="histTab(\'rooms\')">강의실 ' + H.rooms.length + '</button></div>';
  var list = H[tab], shown = more ? list : list.slice(0, 5);
  var rows = shown.map(function (r) {
    if (tab === 'rentals') return '<div class="hrow"><div class="grow"><b>' + esc(r.itemName) + '</b><small>' + esc(r.rentedAt) + ' 빌림' + (r.returnedAt ? ' · ' + esc(r.returnedAt) + ' 반납' : ' · 기한 ' + esc(r.due)) + '</small></div>' +
      '<span class="chip ' + (r.late ? 'bad' : r.status === '반납완료' ? 'ok' : r.status === '분실' ? 'bad' : 'warn') + '">' + (r.late && r.status === '반납완료' ? '늦게 반납' : r.late ? '연체' : esc(r.status)) + '</span></div>';
    return '<div class="hrow"><div class="grow"><b>' + esc(r.dateLabel) + ' ' + esc(r.time) + '</b><small>' + esc(r.purpose || '') + '</small></div>' +
      '<span class="chip ' + (r.status === '확인완료' ? 'ok' : r.status === '취소' ? 'mute' : r.status === '원상복구 안 됨' ? 'bad' : 'warn') + '">' + esc(r.statusLabel) + '</span></div>';
  }).join('');
  return head + (list.length ? '<div class="card hist">' + rows + '</div>' + (list.length > 5 && !more ? '<button class="btn line sm" style="margin-top:8px" onclick="S.histMore=true;paintHist()">' + (list.length - 5) + '개 더 보기</button>' : '')
    : '<div class="card empty">' + (tab === 'rentals' ? '아직 빌린 물품이 없어요' : '아직 강의실을 예약한 적이 없어요') + '</div>');
}
function histTab(t) { S.histTab = t; S.histMore = false; paintHist(); }
function paintHist() { var b = $('#histBox'); if (b) b.innerHTML = historyHtml(); }
var PREF_TEXT = { rent: ['반납 알림', '반납 기한 하루 전(당일 반납은 그날 아침) 메일'], room: ['강의실 예약 알림', '예약 전날 아침 메일'] };
function prefsHtml() {
  var P = S.prefs; if (!P) return skel(1);
  return '<div class="card prefs">' + Object.keys(PREF_TEXT).map(function (k) {
    return '<button class="pref" role="switch" aria-checked="' + !!P[k] + '" onclick="togglePref(\'' + k + '\',this)"><span class="grow"><b>' + PREF_TEXT[k][0] + '</b><small>' + PREF_TEXT[k][1] + '</small></span><span class="sw' + (P[k] ? ' on' : '') + '" aria-hidden="true"><i></i></span></button>';
  }).join('') + '</div>';
}
function togglePref(k, btn) {
  if (!S.prefs || btn.disabled) return;
  var next = !S.prefs[k], set = {}; set[k] = next;
  S.prefs[k] = next; btn.setAttribute('aria-checked', next); btn.querySelector('.sw').classList.toggle('on', next); btn.disabled = true;
  call('prefs', { set: set }).then(function (p) { S.prefs = p; btn.disabled = false; toast(PREF_TEXT[k][0] + (next ? '을 켰어요' : '을 껐어요')); })
    .catch(function (e) { S.prefs[k] = !next; btn.disabled = false; btn.setAttribute('aria-checked', !next); btn.querySelector('.sw').classList.toggle('on', !next); toast(e.message); });
}

boot();
