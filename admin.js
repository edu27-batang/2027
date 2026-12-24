/* 바탕화면 관리자 화면 (V9): 물품 · 강의실 · 건의 · 공지 · 일정 · 혜택·질문 · 회원 · 통계
 * 버튼을 누르면 카드가 바로 정리되고, 전체 새로고침은 뒤에서 한다. 쓰던 답변·메모는 자동 새로고침에 지워지지 않는다. */
var A = { token: null, data: null, sec: 'today', tab: { items: 'pending', rooms: 'toCheck', sug: 'open', notices: 'live', guide: 'links' }, drafts: {}, members: null, memberQ: '' };
try { A.token = sessionStorage.getItem('bth_admin'); } catch (e) { }
try { var s0 = sessionStorage.getItem('bth_admin_sec'); if (s0) A.sec = s0; } catch (e) { }
/*
 * 관리자 화면 구역(V9): 매일 보는 [오늘 할 일]을 맨 앞에, 가끔 쓰는 것은 [소식]·[더보기] 안의 작은 탭으로 묶는다.
 * A.sec는 지금 보는 화면(오늘 할 일·물품·강의실·공지·캘린더·건의·혜택·질문·회원·통계), GROUPS는 위쪽 구역 버튼.
 */
var GROUPS = [
  { key: 'today', label: '오늘 할 일', secs: ['today'] },
  { key: 'items', label: '물품', secs: ['items'] },
  { key: 'rooms', label: '강의실', secs: ['rooms'] },
  { key: 'news', label: '소식', secs: ['notices', 'cal'], names: ['공지', '캘린더'] },
  { key: 'more', label: '더보기', secs: ['sug', 'guide', 'members', 'stats'], names: ['건의', '혜택·질문', '회원', '통계'] }
];
function groupOf(sec) { return GROUPS.filter(function (g) { return g.secs.indexOf(sec) >= 0; })[0] || GROUPS[0]; }
A.lastIn = {};

function render() {
  if (!A.token) return renderLogin();
  if (!A.data) { $('#app').innerHTML = adminTop() + '<div class="list" style="margin-top:20px"><div class="skel"></div><div class="skel"></div></div>'; return refresh(); }
  var d = A.data;
  var cnt = { items: d.pending.length + d.overdue.length + d.reports.open.length, rooms: d.rooms.toCheck.length + d.rooms.noPhoto.length, sug: d.suggestions.open.length };
  var total = cnt.items + cnt.rooms + cnt.sug;
  document.title = (total ? '(' + total + ') ' : '') + '바탕화면 관리자';
  var html = adminTop();
  if (!d.webUrlSet) html += note('시트 [설정]의 웹앱 주소가 비어 있어요. GitHub 주소를 적어야 메일 속 링크와 비밀번호 재설정이 돼요.');
  if (!d.adminEmailsSet) html += note('관리자 이메일이 비어 있어 알림 메일을 받을 수 없어요. 시트의 [설정]에 적어 주세요.');
  if (!SECTIONS[A.sec]) A.sec = 'today';
  var grp = groupOf(A.sec), gcnt = { today: total, items: cnt.items, rooms: cnt.rooms };
  html += '<div class="seg groups" style="margin-top:10px">' + GROUPS.map(function (g) { return grpBtn(g, gcnt[g.key]); }).join('') + '</div>';
  if (grp.secs.length > 1) html += '<div class="subsec" role="tablist">' + grp.secs.map(function (k, i) {
    return '<button role="tab" aria-selected="' + (A.sec === k) + '" class="' + (A.sec === k ? 'on' : '') + '" onclick="setSec(\'' + k + '\')">' + grp.names[i] + (k === 'sug' && cnt.sug ? ' <span class="chip bad" style="height:20px;padding:0 6px">' + cnt.sug + '</span>' : '') + '</button>';
  }).join('') + '</div>';
  if (d.mail && d.mail.skipped) html += note('오늘 메일 한도가 모자라 ' + d.mail.skipped + '통을 보내지 못했어요. 한도는 그날 첫 메일을 보낸 때부터 24시간 뒤에 다시 채워져요.');
  else if (d.mail && d.mail.left != null && d.mail.left < 15) html += note('오늘 보낼 수 있는 메일이 ' + d.mail.left + '통 남았어요.');
  html += SECTIONS[A.sec](d);
  html += '<p class="foot">' + (d.mail && d.mail.left != null ? '오늘 남은 메일 ' + d.mail.left + '통 · ' : '') + '관리자 즉시 알림 ' + (d.adminNotify ? '켜짐' : '꺼짐(아침 요약만)') + '</p>';
  $('#app').innerHTML = html;
  restoreDrafts();
  // 탭·구역을 바꿀 때만 내용이 부드럽게 들어온다(자동 새로고침 때는 그대로)
  if (A.anim) {
    (A.anim === 'sec' ? ['.stats', '.tabs', '#pane'] : ['#pane']).forEach(function (q, i) {
      var el = $(q); if (el) { el.classList.add('pane-in'); el.style.animationDelay = (i * 0.04) + 's'; }
    });
    A.anim = null;
  }
  var on = $('.tabs .on'); if (on) on.parentNode.scrollLeft = Math.max(0, on.offsetLeft - 24);
  syncFab();
}
function note(t) { return '<div class="note"><b class="mk">!</b><div>' + t + '</div></div>'; }
function secBtn(k, label, n) { return '<button class="' + (A.sec === k ? 'on' : '') + '" onclick="setSec(\'' + k + '\')">' + label + (n ? ' <span class="chip bad" style="height:20px;padding:0 6px;margin-left:2px">' + n + '</span>' : '') + '</button>'; }
function grpBtn(g, n) {
  return '<button class="' + (groupOf(A.sec).key === g.key ? 'on' : '') + '" onclick="setGroup(\'' + g.key + '\')">' + g.label + (n ? ' <span class="chip bad" style="height:20px;padding:0 6px;margin-left:2px">' + n + '</span>' : '') + '</button>';
}
function setGroup(key) {
  var g = GROUPS.filter(function (x) { return x.key === key; })[0]; if (!g) return;
  setSec(A.lastIn[key] && g.secs.indexOf(A.lastIn[key]) >= 0 ? A.lastIn[key] : g.secs[0]);
}
function setSec(k) { A.sec = k; A.lastIn[groupOf(k).key] = k; A.anim = 'sec'; try { sessionStorage.setItem('bth_admin_sec', k); } catch (e) { } render(); }
function adminTop() {
  var d = A.data || {};
  return '<div class="top"><div class="brand">' + logoHw(132, 'top-logo') + '<span>관리자</span></div><div class="row" style="gap:4px">' +
    (A.token ? '<button class="icon-btn" aria-label="QR 인쇄" title="QR 인쇄" onclick="openQr()">' + I.qr + '</button>' +
      (d.sheetUrl ? '<a class="icon-btn" aria-label="시트 열기" title="시트 열기" href="' + esc(d.sheetUrl) + '" target="_blank" rel="noopener">' + I.sheet + '</a>' : '') +
      '<button class="icon-btn" aria-label="새로고침" title="새로고침" onclick="refresh(true)">' + I.refresh + '</button>' + helpBtn() : '') + '</div></div>';
}
function stats(list) {
  return '<div class="stats' + (list.length === 2 ? ' two' : '') + '">' + list.map(function (s) {
    return '<button class="stat' + (s.hot ? ' hot' : '') + (A.tab[A.sec] === s.key ? ' on' : '') + '" onclick="setTab(\'' + s.key + '\')"><small>' + s.label + '</small><b>' + s.n + '</b></button>';
  }).join('') + '</div>';
}
function tabs(list) {
  return '<div class="tabs">' + list.map(function (t) { return '<button class="' + (A.tab[A.sec] === t[0] ? 'on' : '') + '" onclick="setTab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>';
}
function setTab(t) { A.tab[A.sec] = t; A.anim = 'tab'; render(); }
function empty(t) { return '<div class="card empty" style="margin-top:10px">' + t + '</div>'; }
function who(r) { return esc(r.name) + ' · ' + esc(r.studentId) + ' · <a href="tel:' + esc(r.phone) + '">' + esc(r.phone) + '</a>'; }

var SECTIONS = {
  /* ───────── 오늘 할 일: 처리할 것만 한곳에. 각 카드에서 바로 처리한다 ───────── */
  today: function (d) {
    var R = d.rooms, S2 = d.suggestions;
    var parts = [
      ['반납 확인', d.pending.length, function () { return ITEM_PANES.pending(d); }, '물품이 제자리에 있는지 보고 [확인]'],
      ['물품 신고', d.reports.open.length, function () { return ITEM_PANES.reports(d); }, '빌리기 직전 학우가 알려 온 물품 상태'],
      ['퇴실 확인', R.toCheck.length, function () { return ROOM_PANES.toCheck(R); }, '퇴실 사진을 원본과 비교'],
      ['새 건의', S2.open.length, function () { return SUG_OPEN(S2.open); }, '답변을 적고 [답변 보내기]'],
      ['연체', d.overdue.length, function () { return ITEM_PANES.overdue(d); }, '반납 기한이 지난 물품'],
      ['퇴실 사진 없음', R.noPhoto.length, function () { return ROOM_PANES.noPhoto(R); }, '사용 시간이 끝났는데 사진이 없어요']
    ].filter(function (p) { return p[1] > 0; });
    var sum = parts.reduce(function (a, p) { return a + p[1]; }, 0);
    if (!sum) return '<div id="pane"><div class="done today-done">' + taang('thanks', 120) + '<h2 class="title" style="font-size:22px;margin-top:10px">오늘 처리할 일이 없어요</h2>' +
      '<p class="lead">새로 들어오면 여기에 모여요. 아침 9시 메일로도 알려 드려요.</p></div></div>';
    return '<div class="today-chips">' + parts.map(function (p, i) { return '<a class="chip ' + (i < 4 ? 'bad' : 'warn') + '" href="#td' + i + '">' + p[0] + ' ' + p[1] + '</a>'; }).join('') + '</div>' +
      '<div id="pane">' + parts.map(function (p, i) {
        return '<div class="today-h" id="td' + i + '"><b>' + p[0] + '</b><span class="chip ' + (i < 4 ? 'bad' : 'warn') + '">' + p[1] + '</span><small class="grow">' + p[3] + '</small></div>' + p[2]();
      }).join('') + '</div>';
  },
  /* ───────── 물품 ───────── */
  items: function (d) {
    return stats([{ key: 'pending', label: '반납 확인', n: d.pending.length, hot: d.pending.length > 0 },
      { key: 'reports', label: '물품 신고', n: d.reports.open.length, hot: d.reports.open.length > 0 }, { key: 'overdue', label: '연체', n: d.overdue.length, hot: d.overdue.length > 0 }]) +
      tabs([['pending', '반납 확인'], ['reports', '신고'], ['out', '대여 중'], ['overdue', '연체'], ['rbans', '대여 정지' + (d.rentBans.length ? ' ' + d.rentBans.length : '')], ['items', '물품'], ['recent', '기록']]) +
      '<div id="pane">' + ITEM_PANES[A.tab.items](d) + '</div>';
  },
  /* ───────── 강의실 ───────── */
  rooms: function (d) {
    var R = d.rooms;
    return stats([{ key: 'toCheck', label: '퇴실 확인', n: R.toCheck.length, hot: R.toCheck.length > 0 },
      { key: 'noPhoto', label: '사진 없음', n: R.noPhoto.length, hot: R.noPhoto.length > 0 }, { key: 'upcoming', label: '예정', n: R.upcoming.length }]) +
      tabs([['toCheck', '퇴실 확인'], ['noPhoto', '사진 없음'], ['upcoming', '예정·이용 중'], ['bans', '예약 중지' + (R.bans.length ? ' ' + R.bans.length : '')], ['recent', '기록']]) +
      '<div id="pane">' + ROOM_PANES[A.tab.rooms](R) + '</div>' +
      '<p class="foot">' + esc(d.roomName) + ' · 시간·규칙·안내문·중지 기간(' + R.banDays + '일)은 시트 [설정]에서, 원본 사진은 드라이브 「바탕화면 강의실 사진 › 강의실 원본 사진」에서 바꿔요</p>';
  },
  /* ───────── 건의: [새 건의] [완료] 두 개 ───────── */
  sug: function (d) {
    var S2 = d.suggestions, tab = A.tab.sug === 'done' ? 'done' : 'open';
    return stats([{ key: 'open', label: '새 건의', n: S2.open.length, hot: S2.open.length > 0 }, { key: 'done', label: '완료', n: S2.doneTotal }]) +
      '<div id="pane">' + (tab === 'done' ? SUG_DONE(S2.done) : SUG_OPEN(S2.open)) + '</div>';
  },
  /* ───────── 공지: 쓰기 · 고치기 · 내리기 ───────── */
  notices: function (d) {
    var N = d.notices || { live: [], closed: [], hidden: [] }, tab = N[A.tab.notices] ? A.tab.notices : 'live';
    var soon = N.live.filter(function (n) { return n.deadline && n.daysLeft <= 3; }).length;
    var list = N[tab];
    var emptyMsg = { live: '진행 중인 공지가 없어요. [새 공지 쓰기]로 올려 보세요', closed: '마감된 공지가 없어요', hidden: '내린 공지가 없어요' }[tab];
    return '<button class="btn primary" style="margin-top:14px" onclick="openNoticeForm()">' + I.plus.replace('<svg', '<svg width="20" height="20"') + ' 새 공지 쓰기</button>' +
      stats([{ key: 'live', label: '진행 중', n: N.live.length }, { key: 'closed', label: '마감', n: N.closed.length }, { key: 'hidden', label: '내린 공지', n: N.hidden.length }]) +
      (tab === 'live' && soon ? '<p class="hint" style="margin-top:10px">3일 안에 마감하는 공지가 ' + soon + '개 있어요. 아직 안 읽은 학우에게는 홈의 종(알림)에도 떠요.</p>' : '') +
      '<div id="pane">' + (list.length ? list.map(function (n) { return noticeCard(n, tab); }).join('') : empty(emptyMsg)) + '</div>' +
      '<p class="foot">마감일이 지나면 저절로 [마감]으로 내려가고, 30일 뒤 학우 화면에서 사라져요. 마감일을 비우면 [상시] 공지예요. 시트 [공지]에서 직접 고쳐도 돼요</p>';
  },
  /* ───────── 회원: 찾기 · 로그인 풀기 · 삭제 ───────── */
  members: function () {
    var M = A.members;
    var html = '<div class="field" style="margin-top:12px"><label for="mq"><span>학번이나 이름으로 찾기</span></label><div class="mail-row">' +
      '<input id="mq" inputmode="search" autocomplete="off" maxlength="20" placeholder="예: 2026 또는 김바탕" value="' + esc(A.memberQ) + '" onkeydown="if(event.key===\'Enter\')findMembers($(\'#mqBtn\'))">' +
      '<button class="btn sm primary" id="mqBtn" onclick="findMembers(this)">찾기</button></div></div>';
    if (!M) return html + '<div id="pane"><p class="foot">학번 선점 신고·탈퇴 요청이 오면 여기서 찾아 처리해요. 처리한 일은 시트 [관리기록]에 남아요.</p></div>';
    if (!M.list.length) return html + '<div id="pane">' + empty('"' + esc(M.q) + '"에 맞는 회원이 없어요') + '</div>';
    return html + '<div id="pane">' + M.list.map(function (u) {
      return '<div class="rc"><div class="row"><span class="num">' + esc(u.studentId) + '</span><div class="grow nm">' + esc(u.name) + '</div></div>' +
        '<div class="who">' + esc(u.email) + ' · <a href="tel:' + esc(u.phone) + '">' + esc(u.phone) + '</a></div>' +
        '<div class="who">가입 ' + esc(u.joined || '-') + ' · 마지막 로그인 ' + esc(u.lastLogin || '-') + '</div>' +
        '<div class="row" style="margin-top:10px;gap:8px"><button class="btn sm line" onclick="memberLogout(\'' + jsq(u.studentId) + '\',this)">로그인 풀기</button>' +
        '<button class="btn sm danger" onclick="memberDelete(\'' + jsq(u.studentId) + '\',\'' + jsq(u.name) + '\',this)">회원 삭제</button></div></div>';
    }).join('') + (M.more ? '<p class="foot">' + M.more + '명 더 있어요. 더 자세히 적어 주세요</p>' : '') +
      '<p class="foot">전체 회원 ' + M.total + '명</p></div>';
  }
};

/* 물품 상태 칩 + 메모 버튼 (반납 확인·신고 카드 오른쪽 위) */
var ITEM_CHIP = { '대여가능': 'ok', '대여중': 'mute', '반납확인중': 'warn', '점검중': 'warn', '사용중지': 'bad' };
function itemTools(itemId, status) {
  return (status ? '<span class="chip ' + (ITEM_CHIP[status] || 'mute') + '">' + esc(status) + '</span>' : '') +
    '<button class="memo-btn" onclick="openMemo(\'' + jsq(itemId) + '\')" aria-label="' + esc(itemId) + ' 메모">' + I.memo + '메모</button>';
}
function memoLine(lines) { return lines && lines.length ? '<div class="memo-last">' + I.memo + '<span>' + esc(lines[0]) + '</span></div>' : ''; }
function head(r, right) { return '<div class="row"><span class="num">' + esc(r.itemId) + '</span><div class="grow nm">' + esc(r.itemName) + '</div>' + (right || '') + '</div>'; }
function dueChip(r) { return r.overdue ? '<span class="chip bad">' + r.daysLate + '일 연체</span>' : '<span class="chip mute">' + esc(r.due) + '</span>'; }

var ITEM_PANES = {
  pending: function (d) {
    if (!d.pending.length) return empty('확인할 반납이 없어요');
    var lim = d.lateLimit;
    return (d.pending.length > 1 ? '<div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn sm dark" onclick="confirmAll(this)">모두 확인 ' + d.pending.length + '</button></div>' : '') +
      d.pending.map(function (r) {
        var lateLine = r.late
          ? '<div class="who' + (r.lateNo >= lim ? ' warnline' : '') + '">늦은 반납 · 확인하면 이번 학기 연체 ' + r.lateNo + '회째' +
            (r.lateNo >= lim ? (r.bannedUntil ? ' → 대여 정지 기간이 늘어나요' : ' → ' + d.rentBanDays + '일 대여 정지') : '') + '</div>' : '';
        return '<div class="rc">' + head(r, itemTools(r.itemId, r.itemStatus)) +
          '<div class="who">' + who(r) + (r.lateCount ? ' <span class="chip bad late-chip">이번 학기 연체 ' + r.lateCount + '회</span>' : '') + '</div>' +
          '<div class="who">반납 신청 ' + esc(r.returnReq) + ' · 기한 ' + esc(r.due) + '</div>' + lateLine +
          (r.bannedUntil ? '<div class="who"><span class="chip bad">대여 정지 · ' + esc(r.bannedUntil) + '까지</span></div>' : '') + memoLine(r.itemMemo) +
          '<div class="acts"><button class="btn line" onclick="act(\'adminReject\',{rentalIds:[\'' + r.rid + '\']},this,\'자리에 없다고 알렸어요\')">자리에 없어요</button>' +
          '<button class="btn primary" onclick="act(\'adminConfirm\',{rentalIds:[\'' + r.rid + '\']},this,\'반납 확인했어요\')">확인</button></div></div>';
      }).join('');
  },
  out: function (d) {
    if (!d.out.length) return empty('대여 중인 물품이 없어요');
    return d.out.slice().sort(function (a, b) { return b.daysLate - a.daysLate; }).map(function (r) {
      return '<div class="rc">' + head(r, dueChip(r)) + '<div class="who">' + who(r) + '</div><div class="who">대여 ' + esc(r.rentedAt) + '</div>' +
        '<div class="acts"><button class="btn line" onclick="lost(\'' + r.rid + '\',this)">분실</button>' +
        '<button class="btn line" onclick="act(\'adminConfirm\',{rentalIds:[\'' + r.rid + '\']},this,\'반납 처리했어요\')">직접 반납 처리</button></div></div>';
    }).join('');
  },
  overdue: function (d) {
    if (!d.overdue.length) return empty('연체가 없어요');
    return d.overdue.map(function (r) {
      return '<div class="rc">' + head(r, dueChip(r)) + '<div class="who">' + who(r) + '</div>' +
        '<div class="acts"><a class="btn line" href="tel:' + esc(r.phone) + '">' + I.phone.replace('<svg', '<svg width="18" height="18"') + ' 전화</a>' +
        '<button class="btn primary" onclick="remind(\'' + r.rid + '\',this)">메일 다시 보내기</button></div></div>';
    }).join('');
  },
  reports: function (d) {
    var open = d.reports.open, done = d.reports.done;
    var html = open.length ? open.map(function (x) { return reportCard(x, d, true); }).join('') : empty('처리할 신고가 없어요');
    if (done.length) html += '<div class="h2">처리한 신고</div>' + done.map(function (x) { return reportCard(x, d, false); }).join('');
    return html + '<p class="foot">물품을 직접 보고 골라 주세요. 전체 기록은 시트의 [물품신고]에 있어요</p>';
  },
  rbans: function (d) {
    if (!d.rentBans.length) return empty('대여가 정지된 학우가 없어요');
    return d.rentBans.map(function (b) {
      return '<div class="rc"><div class="row"><div class="grow"><div class="nm">' + esc(b.name || '이름 없음') + ' · ' + esc(b.studentId) + '</div>' +
        '<div class="ds">' + esc(b.start) + ' ~ ' + esc(b.until) + ' · ' + esc(b.reason) + '</div></div><span class="chip bad">' + esc(b.kind) + '</span></div>' +
        '<div class="acts"><button class="btn line" onclick="unbanRent(\'' + jsq(b.studentId) + '\',this)">정지 풀기</button></div></div>';
    }).join('') + '<p class="foot">정지된 동안에는 새로 빌릴 수 없고 반납만 돼요. 기간이 지나면 저절로 풀려요</p>';
  },
  items: function (d) {
    if (!d.items.length) return empty('시트의 [물품]에 물품을 적어 주세요');
    return '<div class="list">' + d.items.map(function (it) {
      var canToggle = it.status === '대여가능' || it.status === '사용중지' || it.status === '점검중';
      return '<div class="item"><span class="num">' + esc(it.id) + '</span><div class="grow"><div class="nm">' + esc(it.name) + '</div>' +
        '<div class="ds">' + esc(it.type) + ' · ' + esc(it.dueLabel) + (it.memo[0] ? ' · ' + esc(it.memo[0]) : '') + '</div></div>' +
        '<button class="memo-btn icon" onclick="openMemo(\'' + jsq(it.id) + '\')" aria-label="' + esc(it.id) + ' 메모">' + I.memo + '</button>' +
        (canToggle ? '<button class="chip ' + ITEM_CHIP[it.status] + '" style="height:32px;padding:0 12px" onclick="toggleItem(\'' + jsq(it.id) + '\',\'' + it.status + '\',this)">' + it.status + '</button>'
          : '<span class="chip ' + (ITEM_CHIP[it.status] || 'mute') + '">' + esc(it.status) + '</span>') + '</div>';
    }).join('') + '</div><p class="foot">물품 추가·이름·반납 기한은 시트의 [물품]에서 바꿔요. 상태를 누르면 대여가능 ↔ 사용중지</p>';
  },
  recent: function (d) {
    if (!d.recent.length) return empty('아직 기록이 없어요');
    return '<div class="list">' + d.recent.map(function (r) {
      return '<div class="item"><span class="num">' + esc(r.itemId) + '</span><div class="grow"><div class="nm">' + esc(r.itemName) + '</div><div class="ds">' + esc(r.name) + ' · ' + esc(r.returnOk) + '</div></div>' +
        '<span class="chip ' + (r.status === '분실' ? 'bad' : 'ok') + '">' + esc(r.status) + '</span></div>';
    }).join('') + '</div><p class="foot">전체 기록은 시트의 [대여기록]에 있어요</p>';
  }
};

var REPORT_CHIP = { '없어요': ['bad', '자리에 없어요'], '파손': ['warn', '파손'] };
function reportCard(x, d, open) {
  var c = REPORT_CHIP[x.kind] || ['mute', x.kind];
  var html = '<div class="rc"><div class="row"><span class="num">' + esc(x.itemId) + '</span><div class="grow nm">' + esc(x.itemName) + '</div>' +
    (open ? itemTools(x.itemId, x.itemStatus) : '') + '</div>' +
    '<div class="who"><span class="chip ' + c[0] + '">' + esc(c[1]) + '</span> 신고 ' + esc(x.name) + ' · ' + esc(x.at) + '</div>' +
    (x.detail ? '<div class="quote">' + esc(x.detail) + '</div>' : '') +
    '<div class="prev"><small>직전 사용자</small>' + (x.prevSid
      ? '<b>' + esc(x.prevName) + ' · ' + esc(x.prevSid) + '</b><span>' + (x.prevPhone ? '<a href="tel:' + esc(x.prevPhone) + '">' + esc(x.prevPhone) + '</a> · ' : '') + '반납 ' + esc(x.prevAt || '-') + '</span>' +
        (x.prevBannedUntil ? '<span class="chip bad" style="margin-top:6px">대여 정지 · ' + esc(x.prevBannedUntil) + '까지</span>' : '')
      : '<b>기록 없음</b><span>이 물품을 빌린 기록이 없어요</span>') + '</div>' + (open ? memoLine(x.itemMemo) : '');
  if (open) {
    html += '<div class="acts acts3"><button class="btn line" onclick="decideReport(\'' + jsq(x.code) + '\',\'사용중지\',this)">사용 중지</button>' +
      '<button class="btn line" onclick="decideReport(\'' + jsq(x.code) + '\',\'대여가능\',this)">대여 가능</button>' +
      (x.prevSid ? '<button class="btn danger" onclick="banReport(\'' + jsq(x.code) + '\',this)">' + d.rentBanDays + '일 대여 정지</button>' : '') + '</div>';
  } else {
    html += '<div class="who">' + esc(x.doneAt) + ' · 물품 ' + esc(x.itemResult || '-') + (x.banResult === '정지함' ? ' · <b class="bad-t">직전 사용자 정지</b>' : '') + '</div>';
  }
  return html + '</div>';
}

function roomHead(r, chip) {
  return '<div class="row"><div class="grow"><div class="nm" style="font-variant-numeric:tabular-nums">' + esc(r.dateLabel) + ' ' + esc(r.time) + '</div>' +
    '<div class="ds">' + (r.people ? r.people + '명' : '인원 미기재') + (r.purpose ? ' · ' + esc(r.purpose) : '') + '</div></div>' +
    (r.warnCount ? '<span class="chip bad">경고 ' + r.warnCount + '</span>' : '') + (chip || '') + '</div>';
}
/* 경고가 쌓인 학우: 예약 중지 버튼 또는 중지 표시 */
function banLine(r) {
  var days = A.data.rooms.banDays;
  if (r.bannedUntil) return '<div class="banline"><span class="chip bad">예약 중지 · ' + esc(r.bannedUntil) + '까지</span></div>';
  return '<div class="banline"><button class="btn sm danger" onclick="banStudent(\'' + jsq(r.studentId) + '\',this)">' + days + '일 예약 중지</button></div>';
}
function photoStrip(r) {
  if (!r.photos || !r.photos.length) return '';
  return '<div class="photos">' + r.photos.map(function (p, i) {
    return '<a class="ph" href="' + esc(p.view) + '" target="_blank" rel="noopener" aria-label="퇴실 사진 ' + (i + 1) + ' 크게 보기">' +
      '<img src="' + esc(p.thumb) + '" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'empty\',textContent:\'사진 ' + (i + 1) + ' 열기\'}))"></a>';
  }).join('') + '</div>';
}
var ROOM_STATUS_CHIP = { '확인완료': 'ok', '원상복구 안 됨': 'bad' };
var ROOM_PANES = {
  toCheck: function (R) {
    if (!R.toCheck.length) return empty('확인할 퇴실이 없어요');
    return R.toCheck.map(function (r) {
      return '<div class="rc">' + roomHead(r) + '<div class="who">' + who(r) + '</div><div class="who">퇴실 ' + esc(r.outAt) + ' · 사진 ' + r.photos.length + '장</div>' +
        photoStrip(r) + reviewActs(r) + (r.warnCount ? banLine(r) : '') + '</div>';
    }).join('');
  },
  noPhoto: function (R) {
    if (!R.noPhoto.length) return empty('사진 없이 끝난 예약이 없어요');
    return '<p class="hint" style="margin-top:4px">시간이 끝났는데 퇴실 사진을 올리지 않은 예약이에요. 강의실을 보고 판단해 주세요.</p>' +
      R.noPhoto.map(function (r) { return '<div class="rc">' + roomHead(r, '<span class="chip bad">사진 없음</span>') + '<div class="who">' + who(r) + '</div>' + reviewActs(r) + banLine(r) + '</div>'; }).join('');
  },
  upcoming: function (R) {
    if (!R.upcoming.length) return empty('예정된 예약이 없어요');
    return R.upcoming.map(function (r) {
      return '<div class="rc">' + roomHead(r, r.started ? '<span class="chip warn">이용 중</span>' : '') + '<div class="who">' + who(r) + '</div>' +
        (r.started ? '' : '<div class="acts"><button class="btn line" onclick="cancelRoom(\'' + r.rid + '\',this)">학생회 사정으로 취소</button></div>') +
        (r.warnCount ? banLine(r) : '') + '</div>';
    }).join('');
  },
  bans: function (R) {
    if (!R.bans.length) return empty('예약이 중지된 학우가 없어요');
    return R.bans.map(function (b) {
      return '<div class="rc"><div class="row"><div class="grow"><div class="nm">' + esc(b.name || '이름 없음') + ' · ' + esc(b.studentId) + '</div>' +
        '<div class="ds">' + esc(b.start) + ' ~ ' + esc(b.until) + (b.reason ? ' · ' + esc(b.reason) : '') + '</div></div>' +
        (b.warnCount ? '<span class="chip bad">경고 ' + b.warnCount + '</span>' : '') + '</div>' +
        '<div class="acts"><button class="btn line" onclick="unbanStudent(\'' + jsq(b.studentId) + '\',this)">중지 풀기</button></div></div>';
    }).join('') + '<p class="foot">중지된 동안에는 새 예약을 할 수 없어요. 기간이 지나면 저절로 풀려요</p>';
  },
  recent: function (R) {
    if (!R.recent.length) return empty('아직 기록이 없어요');
    return R.recent.map(function (r) {
      return '<div class="rc">' + roomHead(r, '<span class="chip ' + (ROOM_STATUS_CHIP[r.status] || 'mute') + '">' + esc(r.status) + '</span>') +
        '<div class="who">' + who(r) + '</div>' + (r.memo ? '<div class="who">메모 ' + esc(r.memo) + '</div>' : '') + photoStrip(r) +
        (r.status === '원상복구 안 됨' ? banLine(r) : '') + '</div>';
    }).join('') + '<p class="foot">전체 기록은 시트의 [예약]에 있어요</p>';
  }
};
function reviewActs(r) {
  return '<div class="acts"><button class="btn line" onclick="reviewRoom(\'' + r.rid + '\',\'warn\',this)">원상복구 안 됨</button>' +
    '<button class="btn primary" onclick="reviewRoom(\'' + r.rid + '\',\'ok\',this)">확인</button></div>';
}

/* ── 건의 ── */
function sgHead(s) {
  var real = !s.anonymous;
  return '<div class="row"><span class="chip mute">' + esc(s.category) + '</span>' +
    '<span class="meta grow">' + esc(s.code) + ' · ' + esc(s.at) + ' · ' + (real ? esc(s.name) : '익명') + '</span></div>' +
    '<div class="txt">' + esc(s.content) + '</div>';
}
function SUG_OPEN(list) {
  if (!list.length) return empty('새 건의가 없어요');
  return list.map(function (s) {
    var mail = !s.anonymous && s.email;
    return '<div class="sg" id="sg_' + s.code + '">' + sgHead(s) +
      '<label class="field" style="margin:12px 0 0"><textarea data-draft="sg_' + s.code + '" maxlength="1000" style="min-height:96px" aria-label="답변" placeholder="답변을 적어 주세요">' + esc(A.drafts['sg_' + s.code] || '') + '</textarea></label>' +
      '<div class="sg-acts"><span class="grow sg-who">' + (mail ? '보내면 ' + esc(s.name) + '님 메일로도 가요' : '접수번호로 답변을 봐요') + '</span>' +
      '<button class="linkish" onclick="closeSug(\'' + s.code + '\',this)">답변 없이 완료</button>' +
      '<button class="btn sm primary" onclick="sendSug(\'' + s.code + '\',this)">답변 보내기</button></div></div>';
  }).join('');
}
function SUG_DONE(list) {
  if (!list.length) return empty('완료한 건의가 없어요');
  return list.map(function (s) {
    return '<div class="sg">' + sgHead(s) +
      (s.answer ? '<div class="answer"><b>보낸 답변 · ' + esc(s.doneAt) + '</b>' + esc(s.answer) + '</div>' : '<div class="who" style="margin-top:8px">' + esc(s.doneAt) + ' · 답변 없이 완료</div>') + '</div>';
  }).join('') + '<p class="foot">최근 20개예요. 전체 기록은 시트의 [건의]에 있어요</p>';
}

/* 쓰던 답변·메모 지키기 */
document.addEventListener('input', function (e) {
  var k = e.target && e.target.getAttribute && e.target.getAttribute('data-draft');
  if (k) A.drafts[k] = e.target.value;
});
function restoreDrafts() {
  $$('[data-draft]').forEach(function (t) { var v = A.drafts[t.getAttribute('data-draft')]; if (v != null && t.value !== v) t.value = v; });
}
/* 지금 화면에 있는 입력칸에 쓰던 글이 있을 때만 새로고침을 미룬다(닫은 창·사라진 건의의 초안은 세지 않는다) */
function hasDraft() { return $$('[data-draft]').some(function (t) { return t.value.trim(); }); }
function pruneDrafts(d) {
  var keep = {};
  d.suggestions.open.forEach(function (x) { keep['sg_' + x.code] = 1; });
  d.items.forEach(function (x) { keep['memo_' + x.id] = 1; });
  Object.keys(A.drafts).forEach(function (k) { if (!keep[k]) delete A.drafts[k]; });
}

/* ── 로그인: 관리자도 자기 바탕화면 계정(학번·비밀번호)으로. 시트 [설정]의 관리자 학번에 있어야 들어온다 ── */
function renderLogin() {
  var last = store.get('adminSid') || '';
  $('#app').innerHTML = '<div class="fade" style="max-width:400px;margin:0 auto;width:100%">' + adminTop() +
    '<div class="done" style="padding-top:20px">' + taang('hello', 168) + '<h1 class="title" style="margin-top:10px">관리자 로그인</h1>' +
    '<p class="lead" style="margin:4px 0 0">바탕화면 학우 계정으로 들어와요</p></div>' +
    '<label class="field"><span>학번</span><input id="a_sid" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="username" placeholder="20261234" value="' + esc(last) + '"></label>' +
    '<label class="field"><span>비밀번호 · 숫자 6자리</span><input id="a_pw" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" placeholder="••••••"></label>' +
    '<button class="btn primary" id="loginBtn" onclick="login(this)">들어가기</button>' +
    '<p class="foot">시트 [설정]의 <b>관리자 학번</b>에 적힌 학우만 들어올 수 있어요</p></div>';
  var f = last ? $('#a_pw') : $('#a_sid'); f.focus();
  $('#a_pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') login($('#loginBtn')); });
}
function login(btn) {
  var sid = $('#a_sid').value.replace(/\D/g, ''), pw = $('#a_pw').value;
  if (sid.length !== 8) { toast('학번 8자리를 적어 주세요'); return $('#a_sid').focus(); }
  if (pw.length !== 6) { toast('비밀번호 6자리를 적어 주세요'); return $('#a_pw').focus(); }
  busy(btn, true);
  call('adminLogin', { studentId: sid, password: pw }).then(function (r) {
    A.token = r.token; store.set('adminSid', sid); try { sessionStorage.setItem('bth_admin', r.token); } catch (e) { }
    A.data = null; A.anim = 'sec'; render(); toast(r.name + '님, 반가워요');
  }).catch(function (e) { busy(btn, false); $('#a_pw').value = ''; toast(e.message); });
}
function onAuthFail(e) {
  if (/로그인/.test(e.message)) { A.token = null; A.data = null; try { sessionStorage.removeItem('bth_admin'); } catch (x) { } render(); }
  toast(e.message);
}

/* ── 데이터 ── */
var refreshing = null;
function refresh(manual) {
  if (refreshing) return refreshing;
  refreshing = call('adminData', { token: A.token }).then(function (d) {
    refreshing = null;
    A.data = d; pruneDrafts(d); var y = window.scrollY; render(); window.scrollTo(0, y); if (manual) toast('새로 불러왔어요');
  }).catch(function (e) { refreshing = null; onAuthFail(e); });
  return refreshing;
}
/* 처리한 카드는 바로 접어 없애고, 새 숫자는 뒤에서 받는다 */
function dropCard(btn) {
  var card = btn && btn.closest('.rc, .sg'); if (!card) return;
  if (reduceMotion()) { card.remove(); return; }
  card.style.height = card.offsetHeight + 'px'; card.getBoundingClientRect();
  card.classList.add('leaving'); card.style.height = '0px';
  setTimeout(function () { card.remove(); }, 260);
}
function act(name, extra, btn, msg) {
  busy(btn, true);
  return call(name, Object.assign({ token: A.token }, extra)).then(function (res) {
    var b = (res && res.banned) || [];
    toast(msg + (b.length ? ' · ' + b.map(function (x) { return x.name + ' ' + x.until + '까지 대여 정지'; }).join(', ') : ''));
    dropCard(btn);
    setTimeout(refresh, 280);
    return res;
  }).catch(function (e) { busy(btn, false); onAuthFail(e); });
}
function confirmAll(btn) {
  busy(btn, true);
  call('adminConfirm', { token: A.token, rentalIds: A.data.pending.map(function (r) { return r.rid; }) }).then(function (res) {
    var b = (res && res.banned) || [];
    toast(res.count + '건 확인했어요' + (b.length ? ' · ' + b.length + '명 대여 정지' : ''));
    $$('#pane .rc').forEach(function (c) { dropCard(c.firstChild); });
    setTimeout(refresh, 280);
  }).catch(function (e) { busy(btn, false); onAuthFail(e); });
}
function lost(rid, btn) {
  ask('분실로 처리할까요?', '물품은 사용중지로 바뀌고, 이 학우는 오늘부터 ' + A.data.rentBanDays + '일 동안 물품 대여가 정지돼요(메일로 알려요).', '분실 처리').then(function (yes) { if (yes) act('adminMarkLost', { rentalIds: [rid] }, btn, '분실 처리했어요'); });
}
function remind(rid, btn) {
  busy(btn, true);
  call('adminRemind', { token: A.token, rentalId: rid }).then(function () { busy(btn, false); btn.textContent = '보냈어요'; btn.disabled = true; toast('메일을 보냈어요'); })
    .catch(function (e) { busy(btn, false); onAuthFail(e); });
}
var ITEM_LABEL = { '사용중지': '사용 중지', '대여가능': '대여 가능' };
/* 신고: [사용 중지] / [대여 가능] — 물품 상태를 바로 바꾸고 신고를 닫는다 */
function decideReport(code, item, btn) {
  act('adminReport', { code: code, item: item }, btn, '물품을 ' + ITEM_LABEL[item] + '으로 바꿨어요');
}
/* 신고: [7일 대여 정지] — 한 창에서 물품 상태도 함께 고른다 */
function banReport(code, btn) {
  var x = A.data.reports.open.filter(function (r) { return r.code === code; })[0]; if (!x) return;
  var days = A.data.rentBanDays, pick = '사용중지';
  var m = document.createElement('div'); m.className = 'overlay';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="banT"><b id="banT" style="font-size:19px;display:block">' + esc(x.prevName) + ' 님을 ' + days + '일 동안 대여 정지할까요?</b>' +
    '<p class="lead" style="margin:8px 0 0">물품을 직접 보고, 이 학우가 쓴 뒤에 생긴 문제일 때만 눌러 주세요. 사유와 함께 메일이 가요.</p>' +
    '<div class="h2" style="margin:18px 4px 8px">' + esc(x.itemName) + '(' + esc(x.itemId) + ')은</div>' +
    '<div class="seg" id="banItem"><button class="on" data-i="사용중지">사용 중지</button><button data-i="대여가능">대여 가능</button></div>' +
    '<div class="row" style="margin-top:20px"><button class="btn soft" data-v="0">아니요</button><button class="btn danger strong" data-v="1">' + days + '일 정지</button></div></div>';
  m.onclick = function (e) {
    var i = e.target.closest('[data-i]');
    if (i) { pick = i.dataset.i; $$('#banItem button', m).forEach(function (b) { b.classList.toggle('on', b === i); }); return; }
    var v = e.target.closest('[data-v]');
    if (e.target === m || (v && v.dataset.v === '0')) return closeOverlay(m);
    if (v && v.dataset.v === '1') {
      closeOverlay(m);
      busy(btn, true);
      call('adminReport', { token: A.token, code: code, item: pick, ban: true }).then(function (r) {
        toast(x.prevName + ' 님 ' + r.ban.until + '까지 정지 · 물품 ' + ITEM_LABEL[pick]);
        dropCard(btn); setTimeout(refresh, 280);
      }).catch(function (e) { busy(btn, false); onAuthFail(e); });
    }
  };
  openOverlay(m);
}
/* 메모: 물품 이력 맨 위에 날짜와 함께 쌓인다 */
function itemMemos(itemId) {
  var it = (A.data.items || []).filter(function (x) { return x.id === itemId; })[0];
  return it ? it.memo : [];
}
function openMemo(itemId) {
  var it = (A.data.items || []).filter(function (x) { return x.id === itemId; })[0] || { id: itemId, name: '' };
  var key = 'memo_' + itemId, lines = itemMemos(itemId);
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="memoT"><div class="row"><span class="num">' + esc(itemId) + '</span><b id="memoT" class="grow" style="font-size:18px">' + esc(it.name) + ' 메모</b>' +
    '<button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    (lines.length ? '<ul class="memo-list">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '<p class="hint" style="margin:12px 4px 0">아직 메모가 없어요</p>') +
    '<label class="field" style="margin:14px 0 0"><textarea data-draft="' + key + '" maxlength="200" style="min-height:84px" placeholder="예: 표지 모서리 테이프로 붙임" aria-label="새 메모">' + esc(A.drafts[key] || '') + '</textarea></label>' +
    '<button class="btn primary" style="margin-top:12px" data-save>오늘 날짜로 남기기</button>' +
    '<p class="foot" style="margin-top:12px">시트 [물품]의 메모 칸에 이력으로 쌓여요</p></div>';
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) return closeOverlay(m);
    var b = e.target.closest('[data-save]'); if (!b) return;
    var text = ($('textarea', m).value || '').trim();
    if (!text) return toast('메모를 적어 주세요');
    busy(b, true);
    call('adminMemo', { token: A.token, itemId: itemId, text: text }).then(function (r) {
      delete A.drafts[key];
      (A.data.items || []).forEach(function (x) { if (x.id === itemId) x.memo = r.memo; });
      A.data.pending.concat(A.data.reports.open).forEach(function (x) { if (x.itemId === itemId) x.itemMemo = r.memo; });
      closeOverlay(m); toast('메모를 남겼어요');
      var y = window.scrollY; render(); window.scrollTo(0, y);
    }).catch(function (e) { busy(b, false); onAuthFail(e); });
  };
  openOverlay(m);
  setTimeout(function () { var t = $('textarea', m); if (t) t.focus(); }, 60);
}
/* ── 공지 ── */
function ntChip(n) {
  if (n.hidden) return '<span class="chip mute">내림</span>';
  if (n.scheduled) return '<span class="chip warn">예약 게시</span>';
  if (n.closed) return '<span class="chip mute">마감</span>';
  if (!n.deadline) return '<span class="chip ok">상시</span>'; // 마감이 없으면 daysLeft가 비어 올 수 있다
  if (n.daysLeft <= 0) return '<span class="chip bad">오늘 ' + (n.dueTime && n.dueTime !== '23:59' ? n.dueTime + ' ' : '') + '마감</span>';
  return '<span class="chip ' + (n.daysLeft <= 3 ? 'warn' : 'mute') + '">D-' + n.daysLeft + '</span>';
}
function noticeCard(n, tab) {
  var id = jsq(n.id);
  var acts = tab === 'hidden'
    ? '<button class="btn line" onclick="deleteNotice(\'' + id + '\',this)">지우기</button><button class="btn primary" onclick="setNoticeStatus(\'' + id + '\',\'게시\',this)">다시 게시</button>'
    : '<button class="btn line" onclick="setNoticeStatus(\'' + id + '\',\'내림\',this)">내리기</button><button class="btn line" onclick="openNoticeForm(\'' + id + '\')">고치기</button>';
  return '<div class="rc"><div class="row"><span class="chip mute">' + esc(n.category) + '</span>' + (n.important ? '<span class="chip g">중요</span>' : '') + '<span class="grow"></span>' + ntChip(n) + '</div>' +
    '<div class="nm" style="white-space:normal;margin-top:8px">' + esc(n.title) + '</div>' +
    '<div class="who">' + (n.deadline ? '마감 ' + esc(n.deadlineLabel) + '까지' : '마감 없음') + ' · 대상 ' + esc(n.target || '교육학과 학우') + '</div>' +
    '<div class="who">' + (n.scheduled ? esc(n.publishLabel) + '에 게시돼요' : n.atLabel ? esc(n.atLabel) + ' 올림' : '시트에서 추가') + (n.author ? ' · ' + esc(n.author) : '') + (n.link ? ' · 링크 있음' : '') +
      (n.photos && n.photos.length ? ' · 사진 ' + n.photos.length + '장' : '') + (n.scheduled || n.hidden ? '' : ' · <b>읽음 ' + (n.reads || 0) + (A.data.memberCount ? '/' + A.data.memberCount : '') + '명</b>') + '</div>' +
    (n.content ? '<div class="quote" style="white-space:pre-wrap;max-height:4.9em;overflow:hidden">' + esc(n.content.slice(0, 160)) + (n.content.length > 160 ? '…' : '') + '</div>' : '') +
    '<div class="acts">' + acts + '</div></div>';
}
function findAdminNotice(id) {
  var N = A.data.notices || {};
  return [].concat(N.live || [], N.closed || [], N.hidden || []).filter(function (n) { return n.id === id; })[0] || null;
}
function applyNotices(r) { if (r && r.notices) { A.data.notices = r.notices; var y = window.scrollY; render(); window.scrollTo(0, y); } }
/* 마감 시각: 30분 단위(00:00~23:30)와 하루 끝(23:59) */
function timeOptions(cur) {
  var out = [], pad = function (x) { return (x < 10 ? '0' : '') + x; };
  for (var h = 0; h < 24; h++) [0, 30].forEach(function (mi) { out.push(pad(h) + ':' + pad(mi)); });
  out.push('23:59');
  if (out.indexOf(cur) < 0) cur = '23:59';
  return out.map(function (t) {
    var h = Number(t.slice(0, 2)), label = t === '23:59' ? '23:59 (그날 끝)' : (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + t.slice(3);
    return '<option value="' + t + '"' + (t === cur ? ' selected' : '') + '>' + label + '</option>';
  }).join('');
}
/* 공지 쓰기·고치기 창. 쓰던 글은 창을 닫아도 이 화면에 있는 동안 남는다(새 공지일 때) */
function openNoticeForm(id) {
  var n = id ? findAdminNotice(id) : null;
  if (id && !n) return toast('공지를 찾을 수 없어요. 새로고침해 주세요');
  var v = n ? { category: n.category, title: n.title, content: n.content || '', target: n.target || '', deadline: n.deadline || '', dueTime: n.dueTime || '23:59', link: n.link || '', important: !!n.important,
    pubDate: n.scheduled ? n.publishAt.slice(0, 10) : '', pubTime: n.scheduled ? n.publishAt.slice(11) : '09:00' }
    : (A.ntDraft || { category: '', title: '', content: '', target: '전체 학우', deadline: '', dueTime: '23:59', link: '', important: false, pubDate: '', pubTime: '09:00' });
  var cats = A.data.noticeCategories || ['학사', '행사', '장학', '모집', '학생회', '기타'];
  var today = new Date(), min = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
  var m = document.createElement('div'); m.className = 'overlay sheet-up nt-form';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="nfT"><div class="row"><b id="nfT" class="grow" style="font-size:19px">' + (n ? '공지 고치기' : '새 공지 쓰기') + '</b>' +
    '<button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    '<div class="field" style="margin-top:14px"><span>분류</span><div class="pick-row" id="nfCat">' + cats.map(function (c) { return '<button type="button" class="' + (v.category === c ? 'on' : '') + '" data-c="' + esc(c) + '" aria-pressed="' + (v.category === c) + '">' + esc(c) + '</button>'; }).join('') + '</div></div>' +
    '<label class="field"><span>제목 · 목록에는 제목만 보여요</span><input id="nfTitle" maxlength="60" placeholder="예: 가을 MT 참가 신청" value="' + esc(v.title) + '"></label>' +
    '<div class="field"><label for="nfDead"><span>마감 날짜와 시각 · 그 시각까지 진행 중으로 보여요</span></label><div class="due-row"><input id="nfDead" type="date" min="' + (n ? '' : min) + '" value="' + esc(v.deadline) + '" aria-label="마감 날짜">' +
    '<select id="nfTime" aria-label="마감 시각">' + timeOptions(v.dueTime) + '</select></div>' +
    '<div class="row" style="margin-top:8px;gap:8px"><p class="hint grow" id="nfDeadHint" style="margin:0 4px"></p><button type="button" class="btn sm soft" id="nfAlways">상시(마감 없음)</button></div></div>' +
    '<label class="field"><span>대상</span><input id="nfTarget" maxlength="40" placeholder="예: 전체 학우, 24학번, 1~2학년" value="' + esc(v.target) + '"></label>' +
    '<label class="field"><span>자세한 내용</span><textarea id="nfBody" maxlength="3000" style="min-height:150px" placeholder="일시·장소·준비물·문의처처럼 학우가 알아야 할 것을 적어 주세요. 주소(https://…)는 누를 수 있게 바뀌어요">' + esc(v.content) + '</textarea></label>' +
    '<label class="field"><span>신청·안내 링크 (선택)</span><input id="nfLink" type="url" inputmode="url" maxlength="300" placeholder="https://forms.gle/…" value="' + esc(v.link) + '"></label>' +
    '<div class="field"><span>사진 (선택) · 포스터·안내문, 6장까지</span><div id="nfPics"></div></div>' +
    '<div class="field"><label for="nfPub"><span>게시 시각 (선택) · 비워 두면 바로 게시돼요</span></label><div class="due-row"><input id="nfPub" type="date" min="' + min + '" value="' + esc(v.pubDate || '') + '" aria-label="게시 날짜">' +
    '<select id="nfPubTime" aria-label="게시 시각">' + timeOptions(v.pubTime || '09:00').replace(/<option value="23:59"[^>]*>[^<]*<\/option>/, '') + '</select></div>' +
    (v.pubDate ? '<button type="button" class="btn sm soft" id="nfPubNow" style="margin-top:8px">바로 게시하기로 바꾸기</button>' : '') + '</div>' +
    '<button type="button" class="agree' + (v.important ? ' on' : '') + '" id="nfImp" aria-pressed="' + !!v.important + '"><span class="check">' + I.check + '</span><div><b>중요 공지로 올리기</b><small>목록 맨 위에 올라가고, 안 읽은 학우의 홈 종(알림)에도 떠요</small></div></button>' +
    '<button class="btn primary" id="nfSave" style="margin-top:16px">' + (n ? '고친 내용 저장하기' : '공지 올리기') + '</button></div>';
  var read = function () {
    var on = m.querySelector('#nfCat .on');
    return { category: on ? on.dataset.c : '', title: $('#nfTitle', m).value.trim(), content: $('#nfBody', m).value.trim(), target: $('#nfTarget', m).value.trim(),
      deadline: $('#nfDead', m).value, dueTime: $('#nfTime', m).value, link: $('#nfLink', m).value.trim(), important: $('#nfImp', m).classList.contains('on'),
      pubDate: $('#nfPub', m).value, pubTime: $('#nfPubTime', m).value };
  };
  var pics = photoPicker($('#nfPics', m), n ? n.photos : [], { max: 6 });
  var hint = function () {
    var d = $('#nfDead', m).value, h = $('#nfDeadHint', m), sel = $('#nfTime', m), tm = sel.value;
    sel.disabled = !d;
    if (!d) { h.textContent = '마감이 없어요 → [상시 공지]로 늘 위쪽에 있어요'; return; }
    var left = Math.round((new Date(d + 'T12:00:00') - new Date(min + 'T12:00:00')) / 86400000);
    var past = new Date(d + 'T' + tm + ':59').getTime() < Date.now();
    var when = left === 0 ? '오늘 ' + tm : left === 1 ? '내일 ' + tm : Number(d.slice(5, 7)) + '월 ' + Number(d.slice(8)) + '일 ' + tm;
    h.textContent = past ? '이미 지난 시각이에요 → 바로 [마감된 공지]로 보여요' : when + '에 마감되고, 저절로 [마감된 공지]로 내려가요';
  };
  hint();
  m.addEventListener('input', function () { hint(); if (!n) A.ntDraft = read(); });
  m.addEventListener('change', function () { hint(); if (!n) A.ntDraft = read(); });
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) return closeOverlay(m);
    var c = e.target.closest('#nfCat button');
    if (c) { $$('#nfCat button', m).forEach(function (b) { b.classList.toggle('on', b === c); b.setAttribute('aria-pressed', b === c); }); if (!n) A.ntDraft = read(); return; }
    if (e.target.closest('#nfAlways')) { $('#nfDead', m).value = ''; hint(); if (!n) A.ntDraft = read(); return; }
    if (e.target.closest('#nfPubNow')) { $('#nfPub', m).value = ''; e.target.closest('#nfPubNow').remove(); return; }
    var imp = e.target.closest('#nfImp');
    if (imp) { imp.classList.toggle('on'); imp.setAttribute('aria-pressed', imp.classList.contains('on')); if (!n) A.ntDraft = read(); return; }
    var save = e.target.closest('#nfSave'); if (!save) return;
    var f = read();
    if (!f.category) { toast('분류를 골라 주세요'); return $('#nfCat', m).scrollIntoView({ block: 'center' }); }
    if (f.title.length < 2) { toast('제목을 적어 주세요'); return $('#nfTitle', m).focus(); }
    if (f.link && !/^https?:\/\/\S+$/i.test(f.link)) { toast('링크는 https:// 로 시작하는 주소를 적어 주세요'); return $('#nfLink', m).focus(); }
    var payload = Object.assign({ token: A.token, id: n ? n.id : '', publishAt: f.pubDate ? f.pubDate + ' ' + f.pubTime : '', photos: pics.fresh() }, f);
    if (n) payload.keepPhotos = pics.keepIds();
    delete payload.pubDate; delete payload.pubTime;
    busy(save, true);
    call('adminNoticeSave', payload).then(function (r) {
      if (!n) A.ntDraft = null;
      closeOverlay(m); toast(f.pubDate ? '공지를 예약했어요' : n ? '공지를 고쳤어요' : '공지를 올렸어요');
      A.tab.notices = 'live'; applyNotices(r);
    }).catch(function (e) { busy(save, false); onAuthFail(e); });
  };
  openOverlay(m);
  if (!n) setTimeout(function () { var t = $('#nfTitle', m); if (t && !v.title) t.focus(); }, 320);
}
function setNoticeStatus(id, status, btn) {
  var n = findAdminNotice(id); if (!n) return;
  var run = function () {
    busy(btn, true);
    call('adminNoticeStatus', { token: A.token, id: id, status: status }).then(function (r) {
      toast(status === '내림' ? '공지를 내렸어요. [내린 공지]에서 다시 게시할 수 있어요' : '공지를 다시 게시했어요'); applyNotices(r);
    }).catch(function (e) { busy(btn, false); onAuthFail(e); });
  };
  if (status !== '내림') return run();
  ask('이 공지를 내릴까요?', '"' + n.title + '" 공지가 학우 화면에서 바로 사라져요. [내린 공지]에서 다시 게시할 수 있어요.', '공지 내리기').then(function (yes) { if (yes) run(); });
}
function deleteNotice(id, btn) {
  var n = findAdminNotice(id); if (!n) return;
  ask('이 공지를 지울까요?', '"' + n.title + '" 공지가 시트에서 지워져요. 되돌릴 수 없어요.', '공지 지우기').then(function (yes) {
    if (!yes) return;
    busy(btn, true);
    call('adminNoticeDelete', { token: A.token, id: id }).then(function (r) { toast('공지를 지웠어요'); applyNotices(r); })
      .catch(function (e) { busy(btn, false); onAuthFail(e); });
  });
}

/* ── 회원 ── */
function findMembers(btn) {
  var q = ($('#mq').value || '').trim();
  if (q.replace(/\s+/g, '').length < 2) { toast('학번이나 이름을 두 글자 이상 적어 주세요'); return $('#mq').focus(); }
  A.memberQ = q; busy(btn, true);
  call('adminMembers', { token: A.token, q: q }).then(function (r) {
    A.members = { q: q, list: r.list, total: r.total, more: r.more }; render();
  }).catch(function (e) { busy(btn, false); onAuthFail(e); });
}
function memberLogout(sid, btn) {
  ask('이 학우를 모든 기기에서 로그아웃시킬까요?', '휴대폰을 잃어버렸을 때처럼 다른 사람이 로그인해 있을 수 있을 때 써요. 학우는 다시 로그인하면 돼요.', '로그인 풀기').then(function (yes) {
    if (!yes) return;
    busy(btn, true);
    call('adminMemberLogout', { token: A.token, studentId: sid }).then(function (r) { busy(btn, false); toast(r.name + ' 님을 모든 기기에서 로그아웃했어요'); })
      .catch(function (e) { busy(btn, false); onAuthFail(e); });
  });
}
/* 회원 삭제: 학번을 똑같이 적어야 지워진다(실수 방지). 대여·예약 기록은 그대로 남는다 */
function memberDelete(sid, name, btn) {
  var m = document.createElement('div'); m.className = 'overlay';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="mdT"><b id="mdT" style="font-size:19px;display:block">' + esc(name) + '(' + esc(sid) + ') 회원을 지울까요?</b>' +
    '<p class="lead" style="margin:8px 0 0">시트 [회원]에서 이 줄이 지워지고 바로 로그아웃돼요. 같은 학번으로 다시 가입할 수 있어요. 대여·예약 기록은 지우지 않아요. 되돌릴 수 없어요.</p>' +
    '<label class="field" style="margin:16px 0 0"><span>확인을 위해 학번을 적어 주세요</span><input id="mdSid" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="' + esc(sid) + '"></label>' +
    '<div class="row" style="margin-top:18px"><button class="btn soft" data-v="0">아니요</button><button class="btn danger strong" data-v="1">회원 삭제</button></div></div>';
  m.onclick = function (e) {
    var v = e.target.closest('[data-v]');
    if (e.target === m || (v && v.dataset.v === '0')) return closeOverlay(m);
    if (!v) return;
    var typed = ($('#mdSid', m).value || '').replace(/\D/g, '');
    if (typed !== sid) { toast('학번을 똑같이 적어 주세요'); return $('#mdSid', m).focus(); }
    busy(v, true);
    call('adminMemberDelete', { token: A.token, studentId: sid, confirm: typed }).then(function (r) {
      closeOverlay(m); toast(r.name + ' 님을 회원에서 지웠어요');
      if (A.members) A.members.list = A.members.list.filter(function (u) { return u.studentId !== sid; });
      if (A.members) A.members.total = Math.max(0, A.members.total - 1);
      render();
    }).catch(function (e) { busy(v, false); onAuthFail(e); });
  };
  openOverlay(m);
  setTimeout(function () { var t = $('#mdSid', m); if (t) t.focus(); }, 60);
}
function unbanRent(sid, btn) { act('adminRentUnban', { studentId: sid }, btn, '대여 정지를 풀었어요'); }
function toggleItem(id, status, btn) {
  var next = status === '대여가능' ? '사용중지' : '대여가능';
  var run = function () {
    btn.disabled = true;
    call('adminItemStatus', { token: A.token, itemId: id, status: next }).then(function () {
      (A.data.items || []).forEach(function (x) { if (x.id === id) x.status = next; });
      btn.className = 'chip ' + ITEM_CHIP[next]; btn.textContent = next; btn.disabled = false;
      btn.setAttribute('onclick', "toggleItem('" + id + "','" + next + "',this)");
      toast(id + ' · ' + next); refresh();
    }).catch(function (e) { btn.disabled = false; onAuthFail(e); });
  };
  if (status === '점검중') return ask(id + ' 점검을 마쳤나요?', '대여가능으로 돌리면 학우들이 다시 빌릴 수 있어요.', '대여가능으로').then(function (yes) { if (yes) run(); });
  run();
}
function reviewRoom(rid, result, btn) {
  if (result === 'ok') return act('adminRoomReview', { rid: rid, result: 'ok' }, btn, '퇴실을 확인했어요');
  ask('원상복구 안 됨으로 표시할까요?', '이 학우가 다음에 예약하면 관리자 화면에 경고가 보여요. 예약을 막지는 않아요.', '표시하기').then(function (yes) {
    if (yes) act('adminRoomReview', { rid: rid, result: 'warn' }, btn, '경고로 표시했어요');
  });
}
function cancelRoom(rid, btn) {
  ask('이 예약을 취소할까요?', '학우에게 취소 안내 메일이 가요.', '취소하기').then(function (yes) {
    if (yes) act('adminRoomCancel', { rid: rid }, btn, '예약을 취소하고 메일을 보냈어요');
  });
}
function banStudent(sid, btn) {
  var days = A.data.rooms.banDays, R = A.data.rooms;
  var hit = [].concat(R.toCheck, R.noPhoto, R.upcoming, R.recent).filter(function (r) { return r.studentId === sid; })[0];
  var name = hit ? hit.name : sid;
  ask(name + ' 님의 강의실 예약을 ' + days + '일 동안 중지할까요?', '오늘부터 ' + days + '일 동안 새 예약을 할 수 없어요. 그 기간에 잡혀 있던 예약은 함께 취소되고, 학우에게 안내 메일이 가요.', days + '일 중지').then(function (yes) {
    if (!yes) return;
    busy(btn, true);
    call('adminRoomBan', { token: A.token, studentId: sid, name: name }).then(function (r) {
      toast(r.until + '까지 중지했어요' + (r.cancelled ? ' · 예약 ' + r.cancelled + '건 취소' : '')); return refresh();
    }).catch(function (e) { busy(btn, false); onAuthFail(e); });
  });
}
function unbanStudent(sid, btn) { act('adminRoomUnban', { studentId: sid }, btn, '중지를 풀었어요'); }
function sendSug(code, btn) {
  var t = $('#sg_' + code + ' textarea'), answer = t.value.trim();
  if (!answer) { toast('답변을 적어 주세요'); return t.focus(); }
  act('adminSuggest', { code: code, answer: answer }, btn, '답변을 보냈어요').then(function (r) {
    if (r) { delete A.drafts['sg_' + code]; if (r.mailed) toast('답변을 보냈어요 · 메일로도 알렸어요'); }
  });
}
function closeSug(code, btn) {
  ask('답변 없이 완료할까요?', '학우에게는 답변 없이 처리 완료로 보여요. 완료한 건의는 다시 바꿀 수 없어요.', '완료').then(function (yes) {
    if (yes) act('adminSuggest', { code: code, close: true }, btn, '완료했어요').then(function (r) { if (r) delete A.drafts['sg_' + code]; });
  });
}

/* ── QR 인쇄 ── */
function pageBase() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
function qrUrl() { return (A.data && A.data.appUrl) || (/^https?:/.test(location.protocol) ? pageBase() : ''); }
function openQr() {
  var url = qrUrl();
  var m = document.createElement('div'); m.className = 'overlay';
  m.innerHTML = '<div class="sheet">' +
    '<div class="row" style="justify-content:space-between;margin-bottom:12px"><b style="font-size:18px">과방·강의실에 붙일 QR</b><button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    '<div class="poster">' + logoCircle(92) + '<h2>바탕화면</h2><p>교육학과 학우를 위한 한 화면</p>' +
    '<div class="qr" id="qrBox"></div>' +
    '<div class="steps"><span>물품대여</span><span>강의실 예약</span><span>건의</span><span>KMU 혜택</span></div></div>' +
    (url ? '<p class="url">' + esc(url) + '</p>' : '<p class="url">배포한 뒤에 QR이 만들어져요</p>') +
    '<div class="row" style="margin-top:14px"><button class="btn soft" data-copy>주소 복사</button>' +
    (window.LocalApi ? '' : '<button class="btn primary" onclick="window.print()">인쇄</button>') + '</div></div>';
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) closeOverlay(m);
    if (e.target.closest('[data-copy]')) copyUrl();
  };
  openOverlay(m);
  if (url && window.QRCode) new QRCode($('#qrBox', m), { text: url, width: 440, height: 440, colorDark: '#213536', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
}
function copyUrl() {
  var url = qrUrl(), fallback = function () { toast('주소를 길게 눌러 복사해 주세요'); };
  try { navigator.clipboard.writeText(url).then(function () { toast('주소를 복사했어요'); }, fallback); } catch (e) { fallback(); }
}

/* ── 관리자 사용 설명서 ── */
function adminHelp() {
  var d = A.data || {}, R = d.rooms || {}, days = R.banDays || 7, bd = d.rentBanDays || 7;
  return [
    { key: 'daily', title: '매일 할 일', html: '<p>관리자 화면은 <b>오늘 할 일 · 물품 · 강의실 · 소식(공지·캘린더) · 더보기(건의·혜택·질문·회원·통계)</b>로 나뉘어요. 매일은 <b>[오늘 할 일]</b>만 보면 돼요. 반납 확인·물품 신고·퇴실 확인·새 건의·연체·퇴실 사진 없음이 한곳에 모이고, 카드에서 바로 처리해요.</p><ol><li>아침 9시에 <b>오늘 확인할 것</b> 메일이 와요.</li><li>과방·강의실에 들를 때 이 화면의 빨간 숫자부터 처리해요.</li><li>물품은 [반납 확인]·[신고], 강의실은 [퇴실 확인]·[사진 없음], 건의는 [새 건의] 순서로 보면 돼요.</li><li>위쪽 표 아이콘을 누르면 시트가 바로 열려요.</li></ol>' },
    { key: 'items', title: '물품', html: '<ul><li><b>확인</b>: 물품이 제자리에 있으면 눌러요. 학우에게 반납 완료 메일이 가요.</li><li><b>자리에 없어요</b>: 다시 대여 중으로 돌리고 학우에게 알려요.</li>' +
      '<li><b>이번 학기 연체 N회</b> 빨간 칩: 이 학우가 이번 학기에 늦게 반납한 횟수예요. ' + (d.lateLimit || 3) + '회가 되면 반납 확인 순간 자동으로 ' + bd + '일 정지돼요.</li>' +
      '<li><b>메모</b>: 물품 상태 옆 [메모]로 적으면 시트 [물품] 메모 칸에 날짜와 함께 쌓여요(물품 이력).</li>' +
      '<li><b>직접 반납 처리</b>: 학우가 앱 없이 손으로 건넨 경우. <b>분실</b>: 끝내 돌아오지 않을 때(학우는 바로 대여 정지).</li></ul>' +
      '<p><b>신고</b> (빌리기 직전 학우가 알려 온 물품 상태)</p><ul><li>물품을 직접 보고 <b>[사용 중지]</b> 또는 <b>[대여 가능]</b>을 누르면 물품 상태가 바로 바뀌고 신고가 닫혀요.</li>' +
      '<li><b>[' + bd + '일 대여 정지]</b>: 직전 사용자가 망가뜨리거나 잃어버린 게 맞을 때만. 창에서 물품 상태도 함께 골라요. 허위 신고일 수 있으니 꼭 물품을 확인해요.</li></ul>' +
      '<p><b>반납 기한</b>은 시트 [물품]의 반납 기한 칸(당일·익일·3일·7일)에서 바꿔요. 언제 빌려도 그날 23:59 기준이에요.</p>' },
    { key: 'rooms', title: '강의실', html: '<ul><li><b>퇴실 확인</b>: 학우가 올린 사진을 원본과 비교해 [확인] 또는 [원상복구 안 됨].</li><li><b>사진 없음</b>: 시간이 끝났는데 사진을 안 올린 예약이에요. 강의실을 보고 판단해요.</li>' +
      '<li><b>인원 규칙</b>: 2명부터 예약할 수 있어요. 2명은 하루 2시간까지, 3명 이상은 한 번에 3시간까지예요.</li><li><b>경고 N</b>: 원상복구 안 됨 + 사진 없음 횟수예요.</li><li><b>' + days + '일 예약 중지</b>: 오늘부터 ' + days + '일 동안 새 예약을 막고, 그 기간의 예약은 취소하며 학우에게 메일을 보내요.</li>' +
      '<li>원본 사진은 드라이브 「바탕화면 강의실 사진 › 강의실 원본 사진」에 올려요. 파일 이름 순서대로 보여요.</li></ul>' },
    { key: 'sug', title: '건의', html: '<ul><li>[새 건의]에서 답변을 적고 <b>[답변 보내기]</b>를 누르면 바로 완료돼요. 실명이고 이메일이 있으면 메일로도 가요.</li><li>답할 필요가 없는 건의(장난·중복)는 <b>[답변 없이 완료]</b>.</li><li>학우는 접수번호로 답변을 봐요. 보낸 답변은 고치지 않아요(학우가 헷갈리지 않도록).</li><li>쓰던 답변은 새로고침해도 지워지지 않아요.</li></ul>' },
    { key: 'mail', title: '메일 한도', html: '<p>Google이 정한 하루 메일 한도는 <b>받는 사람 수</b>로 세요. 학생회 계정(Google Workspace Business Starter)은 <b>하루 1,500명</b>이에요. 한도는 첫 메일을 보낸 때부터 24시간 뒤에 다시 채워져요. 무료 체험 기간에는 더 낮을 수 있어요.</p>' +
      '<ul><li>한도가 모자라면 앱이 멈추지 않고 그 메일만 건너뛰어요. 이 화면 위에 몇 통을 못 보냈는지 나와요.</li>' +
      '<li>아끼려면 시트 [설정]의 <b>관리자 즉시 알림</b>을 <b>사용 안 함</b>으로 바꿔요.</li></ul>' },
    { key: 'notices', title: '공지', html: '<ul><li><b>새 공지 쓰기</b>: 분류·제목·마감일·대상·자세한 내용·링크를 적어 올려요. 학우 목록에는 <b>제목과 마감</b>만 보이고, 누르면 나머지가 보여요.</li>' +
      '<li><b>마감 날짜와 시각</b>(30분 단위, 기본은 그날 23:59)이 지나면 저절로 [마감]으로 내려가요. 30일 뒤에는 학우 화면에서 사라지고 시트에는 남아요.</li>' +
      '<li>마감일을 비우면(<b>상시</b>) 늘 위쪽에 고정돼요. 과방 수칙처럼 계속 보여야 하는 안내에 써요.</li>' +
      '<li><b>중요</b>로 올리면 목록 맨 위에 올라가고, 안 읽은 학우의 홈 종(알림)에도 떠요. 3일 안에 마감하는 공지도 종에 떠요.</li>' +
      '<li><b>내리기</b>는 학우 화면에서만 숨겨요(다시 게시 가능). <b>지우기</b>는 시트에서 줄을 지워요.</li>' +
      '<li>학우 화면 아래 메뉴의 [공지]에는 학우가 아직 안 읽은 공지 수가 떠요.</li>' +
      '<li><b>사진</b>: 포스터·안내문을 6장까지 붙일 수 있어요. 학우는 눌러서 크게 봐요.</li>' +
      '<li><b>게시 시각</b>: 정해 두면 그때까지 학우에게 안 보이고 [예약 게시]로 기다려요(30분 단위).</li>' +
      '<li>공지 카드의 <b>읽음 N/전체명</b>은 앱에서 그 공지를 연 학우 수예요.</li></ul>' },
    { key: 'v9', title: '캘린더 · 혜택 · 질문 · 통계', html: '<ul><li><b>캘린더</b>: 인스타 \'이달의 캘린더\'와 같은 일정을 넣으면 학우 [이달의 캘린더]에 같은 색으로 보여요. 분류는 공약·정기행사·운영·학사·임용/한능검이에요.</li>' +
      '<li>가장 빠른 방법: 포스터를 만들며 정리한 일정을 <b>[여러 개 한 번에]</b>에 한 줄씩 붙여 넣어요(예: <i>12/8-12/13 2학기 기말시험 기간 #학사</i>). 하나씩은 달력에서 날짜를 누르면 그날로 바로 넣을 수 있어요.</li>' +
      '<li>매달 인스타에 올린 포스터 그림도 <b>[포스터 올리기]</b>로 한 장 올려 주세요. 학우 캘린더 위에 [N월 캘린더 사진으로 보기]로 보여요.</li>' +
      '<li>공지 마감일과 학우 본인의 반납일·예약은 학우 캘린더에 회색(앱에서만)으로 저절로 보여요.</li>' +
      '<li><b>혜택</b>: 학교 사이트는 로그인 상태에 따라 링크로 바로 안 들어가질 때가 많아요. 찾아가는 화면을 캡처해 순서대로 올리면, 학우는 혜택을 누를 때 사진부터 보고 [바로 가기]로 들어가요.</li>' +
      '<li><b>자주 묻는 질문</b>: 순서가 작은 것이 위에 보여요. 학우 화면 아래 문의 버튼은 시트 [설정]의 \'문의 연락처\'를 써요.</li>' +
      '<li><b>통계</b>: 기간을 고르고 [보기]. [CSV 내려받기]로 학기 보고서에 붙일 표를 받아요(이름·학번이 들어 있으니 밖으로 보내지 말아요).</li>' +
      '<li>학우는 [내 정보 → 알림 설정]에서 반납·예약 전날 메일을 끌 수 있어요(연체 안내는 못 꺼요). 시트 [알림설정]에 남아요.</li></ul>' },
    { key: 'members', title: '회원', html: '<ul><li><b>찾기</b>: 학번이나 이름 두 글자 이상으로 찾아요.</li><li><b>로그인 풀기</b>: 그 학우의 모든 기기를 로그아웃시켜요(휴대폰 분실 등).</li>' +
      '<li><b>회원 삭제</b>: 탈퇴 요청이나, 다른 사람이 남의 학번으로 먼저 가입한 경우에 써요. 확인 창에 학번을 똑같이 적어야 지워져요. 지우면 같은 학번으로 다시 가입할 수 있어요. 대여·예약 기록은 남아요.</li>' +
      '<li>학번 선점 신고가 오면, 학생증 등으로 본인인지 확인한 뒤 지워 주세요.</li></ul>' },
    { key: 'admins', title: '관리자·관리기록', html: '<ul><li>관리자는 시트 [설정]의 <b>관리자 학번</b>에 적힌 학우예요. 여러 명이면 쉼표로 구분해요. 그 학우의 바탕화면 계정(학번·비밀번호)으로 들어와요.</li>' +
      '<li>임원이 바뀌면 관리자 학번만 고치면 돼요. 빠진 학번은 바로 들어올 수 없어요.</li>' +
      '<li>이 화면에서 처리한 일은 시트 <b>[관리기록]</b>에 누가·언제·무엇을 했는지 한 줄씩 남아요. 대여기록의 처리자 칸에도 이름이 들어가요.</li></ul>' },
    { key: 'sheet', title: '시트에서 바꾸는 것', html: '<ul><li>머리글이 <b>노란 칸</b>은 손으로 고쳐도 되고, <b>회색 칸</b>은 앱이 쓰는 칸이에요. 열 이름만 바꾸지 않으면 열 순서는 옮겨도 돼요.</li><li>[설정]: 대여 기간, 최대 수, 관리자 학번, 관리자 이메일, 강의실 시간·규칙, 안내문</li><li>[물품] [납부자] [혜택]: 학생회가 채우는 시트(초록 탭)</li><li>나머지(회색 탭)는 기록이에요. 가능하면 이 화면에서 처리해요.</li></ul>' }
  ];
}
/* ═════════════════════════ V9: 학과 일정 · 혜택/질문 관리 · 운영 통계 · 사진 올리기 ═════════════════════════ */
function ymdLocal(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function replaceAndKeepScroll() { var y = window.scrollY; render(); window.scrollTo(0, y); }

/* ── 사진 고르기 칸(공지·혜택 공용): 이미 올린 사진(keep)과 새로 고른 사진(fresh) ── */
function photoPicker(box, keep, opts) {
  var st = { keep: (keep || []).slice(), fresh: [], max: (opts && opts.max) || 6, big: !!(opts && opts.big) };
  var paint = function () {
    var n = st.keep.length + st.fresh.length;
    box.innerHTML = '<div class="pp">' + st.keep.map(function (p, i) {
      return '<div class="pp-i"><img src="' + esc(p.thumb) + '" alt="" referrerpolicy="no-referrer"><button type="button" class="x" aria-label="사진 빼기" data-k="' + i + '">' + I.close + '</button></div>';
    }).join('') + st.fresh.map(function (u, i) {
      return '<div class="pp-i new"><img src="' + u + '" alt=""><button type="button" class="x" aria-label="사진 빼기" data-f="' + i + '">' + I.close + '</button></div>';
    }).join('') + (n < st.max ? '<label class="pp-add">' + I.plus + '<span>사진 (' + n + '/' + st.max + ')</span><input type="file" accept="image/*" multiple class="hide"></label>' : '') + '</div>';
  };
  box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-k],[data-f]'); if (!b) return;
    if (b.dataset.k != null) st.keep.splice(Number(b.dataset.k), 1); else st.fresh.splice(Number(b.dataset.f), 1);
    paint();
  });
  box.addEventListener('change', function (e) {
    if (!e.target.files) return;
    var files = Array.prototype.slice.call(e.target.files).slice(0, st.max - st.keep.length - st.fresh.length);
    Promise.all(files.map(function (f) { return shrinkPhoto(f, st.big ? 2000 : 1600); })).then(function (urls) { st.fresh = st.fresh.concat(urls); paint(); })
      .catch(function (err) { toast(err.message); });
  });
  paint();
  return { keepIds: function () { return st.keep.map(function (p) { return p.id; }); }, fresh: function () { return st.fresh.slice(); }, changed: function () { return st.fresh.length || st.keep.length !== (keep || []).length; } };
}

/* ── 이달의 캘린더(관리자): 달력에서 날짜를 눌러 바로 넣기 · 여러 줄 붙여 넣기 · 인스타 포스터 올리기 ── */
function calMonthOf() { if (!A.calMonth) A.calMonth = ymdLocal(new Date()).slice(0, 7); return A.calMonth; }
function calMonthLabel(ym) { return Number(ym.slice(0, 4)) + '년 ' + Number(ym.slice(5, 7)) + '월'; }
function adminCalMove(step) {
  var y = Number(calMonthOf().slice(0, 4)), m = Number(A.calMonth.slice(5, 7)) + step;
  if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
  A.calMonth = y + '-' + ('0' + m).slice(-2); A.anim = 'tab'; render();
}
SECTIONS.cal = function (d) {
  var ym = calMonthOf(), mo = Number(ym.slice(5, 7)), list = (d.events || []).map(function (e) { var x = Object.assign({}, e); x.kind = 'event'; return x; });
  var inMonth = list.filter(function (e) { return e.date.slice(0, 7) <= ym && (e.end || e.date).slice(0, 7) >= ym; });
  var P = (d.posters || {})[ym];
  return '<div class="cal-head"><button class="icon-btn" aria-label="이전 달" onclick="adminCalMove(-1)">' + I.left + '</button><b class="grow">' + calMonthLabel(ym) + '</b>' +
    '<button class="icon-btn" aria-label="다음 달" onclick="adminCalMove(1)">' + I.right + '</button></div>' +
    '<div class="row" style="gap:8px"><button class="btn primary" onclick="openEventForm(null,\'' + ym + '-01\')">' + I.plus.replace('<svg', '<svg width="20" height="20"') + ' 일정 넣기</button>' +
    '<button class="btn soft" onclick="openEventBulk()">여러 개 한 번에</button></div>' +
    '<div id="pane"><div class="card calc" style="margin-top:12px"><div id="admCal">' + calMonthGrid(ym, inMonth, '', ymdLocal(new Date())) + '</div>' + calLegend(false) + '</div>' +
    '<p class="hint" style="margin:8px 4px 0">날짜를 누르면 그날로 바로 넣을 수 있어요</p>' +
    '<div class="rc poster-rc"><div class="row"><b class="grow">' + mo + '월 인스타 포스터</b>' + (P && P.photos.length ? '<span class="chip ok">올림</span>' : '<span class="chip mute">아직 안 올림</span>') + '</div>' +
    (P && P.photos.length ? '<div class="pp mini">' + P.photos.map(function (p) { return '<div class="pp-i"><img src="' + esc(p.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></div>'; }).join('') + '</div>' : '') +
    '<div class="who">학우 캘린더 위에 [' + mo + '월 캘린더 사진으로 보기]로 보여요' + (P && P.link ? ' · 인스타 링크 있음' : '') + '</div>' +
    '<div class="acts"><button class="btn line" onclick="openPosterForm()">' + (P ? '포스터 바꾸기' : '포스터 올리기') + '</button></div></div>' +
    '<div class="h2" style="margin-top:22px">' + mo + '월 일정 ' + inMonth.length + '개</div>' +
    (inMonth.length ? inMonth.map(eventCard).join('') : empty(mo + '월 일정이 아직 없어요. [여러 개 한 번에]로 포스터 일정을 붙여 넣으면 가장 빨라요')) + '</div>' +
    '<p class="foot">공지 마감일과 학우 본인의 반납일·예약은 학우 캘린더에 저절로(회색) 보여요. 시트 [일정]에서 직접 고쳐도 돼요</p>';
};
function eventCard(e) {
  return '<div class="rc' + (e.past ? ' dim' : '') + '"><div class="row"><span class="chip ' + catCls(e.category) + '">' + esc(e.category) + '</span><b class="grow nm" style="white-space:normal">' + esc(e.title) + '</b></div>' +
    '<div class="who">' + esc(e.label) + (e.desc ? ' · ' + esc(e.desc) : '') + '</div>' +
    '<div class="acts"><button class="btn line" onclick="deleteEvent(\'' + jsq(e.id) + '\',this)">지우기</button><button class="btn line" onclick="openEventForm(\'' + jsq(e.id) + '\')">고치기</button></div></div>';
}
function catPick(id, cur) {
  return '<div class="pick-row cat-pick" id="' + id + '">' + CAL_CATS.map(function (c) {
    return '<button type="button" class="' + catCls(c) + (cur === c ? ' on' : '') + '" data-c="' + esc(c) + '" aria-pressed="' + (cur === c) + '"><i></i>' + esc(c) + '</button>';
  }).join('') + '</div>';
}
function pickOn(m, sel, c) { $$(sel + ' button', m).forEach(function (b) { b.classList.toggle('on', b === c); b.setAttribute('aria-pressed', b === c); }); }
function openEventForm(id, day) {
  var e = id ? (A.data.events || []).filter(function (x) { return x.id === id; })[0] : null;
  var v = e || { category: A.lastCat || '학사', title: '', date: day || ymdLocal(new Date()), end: '', desc: '' };
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="evT"><div class="row"><b id="evT" class="grow" style="font-size:19px">' + (e ? '일정 고치기' : '일정 넣기') + '</b><button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    '<div class="field" style="margin-top:14px"><span>분류 · 인스타 포스터와 같은 색으로 보여요</span>' + catPick('evCat', eventCat(v.category)) + '</div>' +
    '<label class="field"><span>일정 이름</span><input id="evTitle" maxlength="50" placeholder="예: 2학기 기말시험 기간" value="' + esc(v.title) + '"></label>' +
    '<div class="field"><span>날짜 · 하루짜리면 끝나는 날은 비워 두세요</span><div class="due-row"><input id="evDate" type="date" aria-label="시작하는 날" value="' + esc(v.date) + '"><input id="evEnd" type="date" aria-label="끝나는 날" value="' + esc(v.end && v.end !== v.date ? v.end : '') + '"></div></div>' +
    '<label class="field"><span>설명 (선택)</span><input id="evDesc" maxlength="300" placeholder="예: 저녁 6시, 북악관 1005호" value="' + esc(v.desc) + '"></label>' +
    '<button class="btn primary" id="evSave" style="margin-top:12px">' + (e ? '고친 내용 저장하기' : '일정 넣기') + '</button>' +
    (e ? '' : '<button class="btn line" id="evMore" style="margin-top:8px">넣고 하나 더 넣기</button>') + '</div>';
  var save = function (btn, again) {
    var on = m.querySelector('#evCat .on'), f = { category: on ? on.dataset.c : '운영', title: $('#evTitle', m).value.trim(), date: $('#evDate', m).value, end: $('#evEnd', m).value, desc: $('#evDesc', m).value.trim() };
    if (f.title.length < 2) { toast('일정 이름을 적어 주세요'); return $('#evTitle', m).focus(); }
    if (!f.date) { toast('날짜를 골라 주세요'); return $('#evDate', m).focus(); }
    if (f.end && f.end < f.date) { toast('끝나는 날은 시작하는 날과 같거나 뒤여야 해요'); return $('#evEnd', m).focus(); }
    A.lastCat = f.category; busy(btn, true);
    call('adminEventSave', Object.assign({ token: A.token, id: e ? e.id : '' }, f)).then(function (r) {
      A.data.events = r.events; toast(e ? '일정을 고쳤어요' : '"' + f.title + '"을(를) 넣었어요');
      if (again) { busy(btn, false); $('#evTitle', m).value = ''; $('#evEnd', m).value = ''; $('#evDesc', m).value = ''; $('#evTitle', m).focus(); var y = window.scrollY; render(); window.scrollTo(0, y); return; }
      closeOverlay(m); replaceAndKeepScroll();
    }).catch(function (err) { busy(btn, false); onAuthFail(err); });
  };
  m.onclick = function (ev) {
    if (ev.target === m || ev.target.closest('[data-x]')) return closeOverlay(m);
    var c = ev.target.closest('#evCat button'); if (c) return pickOn(m, '#evCat', c);
    var b = ev.target.closest('#evSave'); if (b) return save(b, false);
    b = ev.target.closest('#evMore'); if (b) return save(b, true);
  };
  openOverlay(m);
  if (!e) setTimeout(function () { var t = $('#evTitle', m); if (t) t.focus(); }, 320);
}
function eventCat(c) { return CAL_CATS.indexOf(c) >= 0 ? c : '운영'; }
function deleteEvent(id, btn) {
  var e = (A.data.events || []).filter(function (x) { return x.id === id; })[0]; if (!e) return;
  ask('이 일정을 지울까요?', '"' + e.title + '" 일정이 학우 캘린더에서 사라져요.', '일정 지우기').then(function (yes) {
    if (!yes) return; busy(btn, true);
    call('adminEventDelete', { token: A.token, id: id }).then(function (r) { toast('일정을 지웠어요'); A.data.events = r.events; replaceAndKeepScroll(); })
      .catch(function (err) { busy(btn, false); onAuthFail(err); });
  });
}
/*
 * 여러 개 한 번에: 포스터를 만들 때 정리한 일정을 한 줄에 하나씩 붙여 넣는다.
 *   12/1-12/3 바탕 집행부원 서류 모집 #운영      12월 8일 ~ 12월 13일 2학기 기말시험 기간 학사      12/11 종강총회 (정기행사)
 * 날짜: 12/1 · 12.1 · 12월 1일, 기간은 - 또는 ~ (끝 날짜의 '월'은 생략 가능: 12/1~3). 분류는 #운영 · (운영) · 맨 끝 낱말. 없으면 위에서 고른 분류.
 */
var CAT_WORDS = { '공약': '공약', '정기행사': '정기행사', '행사': '정기행사', '운영': '운영', '학사': '학사', '임용/한능검': '임용/한능검', '임용': '임용/한능검', '한능검': '임용/한능검' };
function parseEventLines(text, ym, defCat) {
  var baseY = Number(ym.slice(0, 4)), baseM = Number(ym.slice(5, 7));
  var D = '(\\d{1,2})\\s*(?:[/.]|월)\\s*(\\d{1,2})\\s*일?(?:\\s*\\([^)]*\\))?';
  var re = new RegExp('^' + D + '(?:\\s*[-~–]\\s*(?:(\\d{1,2})\\s*(?:[/.]|월)\\s*)?(\\d{1,2})\\s*일?(?:\\s*\\([^)]*\\))?)?\\s+(.+)$');
  var ymd = function (y, m, d) { var x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 ? ymdOfDate(x) : ''; };
  return text.split(/\n/).map(function (raw) { return raw.trim(); }).filter(String).map(function (line) {
    var m = re.exec(line);
    if (!m) return { line: line, error: '맨 앞에 날짜(예: 12/1 또는 12/1-12/3)를 적어 주세요' };
    var mo = Number(m[1]), y = mo < baseM - 6 ? baseY + 1 : mo > baseM + 6 ? baseY - 1 : baseY;
    var start = ymd(y, mo, Number(m[2]));
    var em = m[3] ? Number(m[3]) : mo, ey = em < mo ? y + 1 : y;
    var end = m[4] ? ymd(ey, em, Number(m[4])) : start;
    var title = m[5].trim(), cat = '';
    var t = /\s*(?:#\s*(\S+)|[(\[]\s*([^)\]]+?)\s*[)\]])\s*$/.exec(title);
    if (t && CAT_WORDS[(t[1] || t[2]).trim()]) { cat = CAT_WORDS[(t[1] || t[2]).trim()]; title = title.slice(0, t.index).trim(); }
    else { var w = title.split(/\s+/), last = w[w.length - 1]; if (w.length > 1 && CAT_WORDS[last]) { cat = CAT_WORDS[last]; title = w.slice(0, -1).join(' '); } }
    if (!start || !end) return { line: line, error: '없는 날짜예요' };
    if (end < start) return { line: line, error: '끝나는 날이 시작하는 날보다 앞이에요' };
    if (title.length < 2) return { line: line, error: '일정 이름이 없어요' };
    return { line: line, date: start, end: end === start ? '' : end, title: title.slice(0, 50), category: cat || defCat };
  });
}
function openEventBulk() {
  var ym = calMonthOf(), mo = Number(ym.slice(5, 7));
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ebT"><div class="row"><b id="ebT" class="grow" style="font-size:19px">일정 여러 개 한 번에</b><button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    '<p class="lead" style="margin:6px 0 0">포스터를 만들며 정리한 일정을 한 줄에 하나씩 붙여 넣어 주세요. 아래에 어떻게 들어갈지 바로 보여요.</p>' +
    '<label class="field" style="margin-top:12px"><span>일정 (한 줄에 하나)</span><textarea id="ebText" style="min-height:150px;font-size:15px" placeholder="' + mo + '/1-' + mo + '/3 바탕 집행부원 서류 모집 #운영\n' + mo + '/8~' + mo + '/13 2학기 기말시험 기간 #학사\n' + mo + '/11 종강총회 #정기행사"></textarea></label>' +
    '<div class="field"><span>분류를 안 적은 줄은</span>' + catPick('ebCat', A.lastCat || '학사') + '</div>' +
    '<div id="ebPrev"></div>' +
    '<button class="btn primary" id="ebSave" style="margin-top:12px" disabled>일정을 적어 주세요</button></div>';
  var parsed = [];
  var paint = function () {
    var on = m.querySelector('#ebCat .on'), def = on ? on.dataset.c : '학사';
    parsed = parseEventLines($('#ebText', m).value, ym, def);
    var bad = parsed.filter(function (x) { return x.error; }).length, b = $('#ebSave', m);
    $('#ebPrev', m).innerHTML = parsed.length ? '<div class="eb-list">' + parsed.map(function (x) {
      if (x.error) return '<div class="eb bad"><b>✕</b><div><small>' + esc(x.line) + '</small><span>' + esc(x.error) + '</span></div></div>';
      var lab = Number(x.date.slice(5, 7)) + '/' + Number(x.date.slice(8)) + (x.end ? ' ~ ' + Number(x.end.slice(5, 7)) + '/' + Number(x.end.slice(8)) : '');
      return '<div class="eb"><span class="chip ' + catCls(x.category) + '">' + esc(x.category) + '</span><div><b>' + esc(x.title) + '</b><small>' + lab + '</small></div></div>';
    }).join('') + '</div>' : '';
    b.disabled = !parsed.length || bad > 0;
    b.textContent = !parsed.length ? '일정을 적어 주세요' : bad ? '빨간 줄 ' + bad + '개를 고쳐 주세요' : parsed.length + '개 넣기';
  };
  m.addEventListener('input', paint);
  m.onclick = function (ev) {
    if (ev.target === m || ev.target.closest('[data-x]')) return closeOverlay(m);
    var c = ev.target.closest('#ebCat button'); if (c) { pickOn(m, '#ebCat', c); A.lastCat = c.dataset.c; return paint(); }
    var b = ev.target.closest('#ebSave'); if (!b || b.disabled) return;
    busy(b, true);
    call('adminEventBulk', { token: A.token, items: parsed.map(function (x) { return { date: x.date, end: x.end, title: x.title, category: x.category }; }) }).then(function (r) {
      closeOverlay(m); toast(r.count + '개 일정을 넣었어요'); A.data.events = r.events; replaceAndKeepScroll();
    }).catch(function (err) { busy(b, false); onAuthFail(err); });
  };
  openOverlay(m);
}
function openPosterForm() {
  var ym = calMonthOf(), mo = Number(ym.slice(5, 7)), P = (A.data.posters || {})[ym] || { photos: [], link: '' };
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="poT"><div class="row"><b id="poT" class="grow" style="font-size:19px">' + mo + '월 인스타 포스터</b><button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    '<p class="lead" style="margin:6px 0 0">인스타에 올린 \'이달의 캘린더\' 그림을 그대로 올려 주세요. 학우가 앱 캘린더와 같은 일정이라는 걸 바로 알 수 있어요.</p>' +
    '<div class="field" style="margin-top:12px"><span>포스터 그림 (4장까지)</span><div id="poPics"></div></div>' +
    '<label class="field"><span>인스타 게시물 링크 (선택)</span><input id="poLink" type="url" inputmode="url" maxlength="300" placeholder="https://www.instagram.com/p/…" value="' + esc(P.link || '') + '"></label>' +
    '<button class="btn primary" id="poSave" style="margin-top:12px">저장하기</button></div>';
  var pick = photoPicker($('#poPics', m), P.photos, { max: 4, big: true });
  m.onclick = function (ev) {
    if (ev.target === m || ev.target.closest('[data-x]')) return closeOverlay(m);
    var b = ev.target.closest('#poSave'); if (!b) return;
    var link = $('#poLink', m).value.trim();
    if (link && !/^https?:\/\/\S+$/i.test(link)) { toast('링크는 https:// 로 시작하는 주소를 적어 주세요'); return $('#poLink', m).focus(); }
    busy(b, true);
    call('adminPosterSave', { token: A.token, month: ym, photos: pick.fresh(), keepPhotos: pick.keepIds(), link: link }).then(function (r) {
      closeOverlay(m); toast(mo + '월 포스터를 저장했어요'); A.data.posters = r.posters; replaceAndKeepScroll();
    }).catch(function (err) { busy(b, false); onAuthFail(err); });
  };
  openOverlay(m);
}
/* 관리자 달력: 날짜를 누르면 그날로 일정 넣기 */
document.addEventListener('click', function (e) {
  var c = e.target.closest && e.target.closest('#admCal [data-d]'); if (c) openEventForm(null, c.dataset.d);
});
/* ── 안내: 혜택(사진) · 자주 묻는 질문 ── */
SECTIONS.guide = function (d) {
  var tab = A.tab.guide === 'faq' ? 'faq' : 'links';
  return '<div class="tabs">' + [['links', '혜택 ' + (d.links || []).length], ['faq', '자주 묻는 질문 ' + (d.faq || []).length]].map(function (t) {
    return '<button class="' + (tab === t[0] ? 'on' : '') + '" onclick="setTab(\'' + t[0] + '\')">' + t[1] + '</button>';
  }).join('') + '</div><div id="pane">' + (tab === 'faq' ? faqPane(d) : linksPane(d)) + '</div>';
};
function linksPane(d) {
  var list = d.links || [];
  return '<button class="btn primary" style="margin-top:12px" onclick="openLinkForm()">' + I.plus.replace('<svg', '<svg width="20" height="20"') + ' 혜택 넣기</button>' +
    (list.length ? list.map(function (l) {
      return '<div class="rc' + (l.on ? '' : ' dim') + '"><div class="row"><span class="chip mute">' + esc(l.group) + '</span><b class="grow nm">' + esc(l.name) + '</b>' + (l.on ? '' : '<span class="chip mute">숨김</span>') + '</div>' +
        (l.desc ? '<div class="who">' + esc(l.desc) + '</div>' : '') +
        '<div class="who">' + (l.url ? '링크 있음' : '링크 없음') + ' · 사진 ' + l.photos.length + '장' + (l.memo ? ' · 메모: ' + esc(l.memo) : '') + '</div>' +
        (l.photos.length ? '<div class="pp mini">' + l.photos.slice(0, 4).map(function (p) { return '<div class="pp-i"><img src="' + esc(p.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></div>'; }).join('') + '</div>' : '') +
        '<div class="acts"><button class="btn line" onclick="deleteLink(\'' + jsq(l.id) + '\',this)">지우기</button><button class="btn line" onclick="openLinkForm(\'' + jsq(l.id) + '\')">고치기</button></div></div>';
    }).join('') : empty('등록된 혜택이 없어요')) +
    '<p class="foot">학교 사이트는 로그인 상태에 따라 링크로 바로 안 들어가질 때가 많아요. 찾아가는 화면을 캡처해 순서대로 올리면 학우가 사진을 보고 따라갈 수 있어요</p>';
}
function findAdminLink(id) { return (A.data.links || []).filter(function (l) { return l.id === id; })[0] || null; }
function openLinkForm(id) {
  var l = id ? findAdminLink(id) : null;
  var groups = []; (A.data.links || []).forEach(function (x) { if (groups.indexOf(x.group) < 0) groups.push(x.group); });
  var v = l || { group: groups[0] || '', name: '', desc: '', url: '', on: true, photos: [] };
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="lfT"><div class="row"><b id="lfT" class="grow" style="font-size:19px">' + (l ? '혜택 고치기' : '혜택 넣기') + '</b><button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    '<label class="field" style="margin-top:14px"><span>묶음 · 같은 묶음끼리 모여 보여요</span><input id="lfGroup" maxlength="16" list="lfGroups" placeholder="예: 도서관, 할인·멤버십" value="' + esc(v.group) + '"><datalist id="lfGroups">' + groups.map(function (g) { return '<option value="' + esc(g) + '">'; }).join('') + '</datalist></label>' +
    '<label class="field"><span>이름</span><input id="lfName" maxlength="40" placeholder="예: 성곡도서관 DB 포털" value="' + esc(v.name) + '"></label>' +
    '<label class="field"><span>한 줄 설명 (선택)</span><input id="lfDesc" maxlength="80" placeholder="예: 카피킬러, 학술 DB, 전자책" value="' + esc(v.desc) + '"></label>' +
    '<label class="field"><span>링크 (선택)</span><input id="lfUrl" type="url" inputmode="url" maxlength="300" placeholder="https://…" value="' + esc(v.url) + '"></label>' +
    '<div class="field"><span>안내 사진 · 찾아가는 순서대로 (최대 6장)</span><div id="lfPics"></div></div>' +
    '<button type="button" class="agree' + (v.on ? ' on' : '') + '" id="lfOn" aria-pressed="' + !!v.on + '"><span class="check">' + I.check + '</span><div><b>학우 화면에 보이기</b><small>끄면 목록에서 숨겨요(지우지 않아요)</small></div></button>' +
    '<button class="btn primary" id="lfSave" style="margin-top:16px">' + (l ? '고친 내용 저장하기' : '혜택 넣기') + '</button></div>';
  var pick = photoPicker($('#lfPics', m), v.photos, { max: 6, big: true });
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) return closeOverlay(m);
    var t = e.target.closest('#lfOn'); if (t) { t.classList.toggle('on'); t.setAttribute('aria-pressed', t.classList.contains('on')); return; }
    var save = e.target.closest('#lfSave'); if (!save) return;
    var f = { group: $('#lfGroup', m).value.trim(), title: $('#lfName', m).value.trim(), desc: $('#lfDesc', m).value.trim(), url: $('#lfUrl', m).value.trim(), on: $('#lfOn', m).classList.contains('on') };
    if (f.title.length < 2) { toast('이름을 적어 주세요'); return $('#lfName', m).focus(); }
    if (f.url && !/^https?:\/\/\S+$/i.test(f.url)) { toast('링크는 https:// 로 시작하는 주소를 적어 주세요'); return $('#lfUrl', m).focus(); }
    if (!f.url && !pick.keepIds().length && !pick.fresh().length) { toast('링크나 사진 중 하나는 넣어 주세요'); return; }
    busy(save, true);
    call('adminLinkSave', Object.assign({ token: A.token, id: l ? l.id : '', name: l ? l.name : '', keepPhotos: pick.keepIds(), photos: pick.fresh() }, f)).then(function (r) {
      closeOverlay(m); toast(l ? '혜택을 고쳤어요' : '혜택을 넣었어요'); A.data.links = r.links; replaceAndKeepScroll();
    }).catch(function (err) { busy(save, false); onAuthFail(err); });
  };
  openOverlay(m);
}
function deleteLink(id, btn) {
  var l = findAdminLink(id); if (!l) return;
  ask('이 혜택을 지울까요?', '"' + l.name + '"이(가) 시트에서 지워지고 사진도 함께 지워져요. 잠깐 숨기려면 [고치기]에서 [학우 화면에 보이기]를 꺼 주세요.', '혜택 지우기').then(function (yes) {
    if (!yes) return; busy(btn, true);
    call('adminLinkDelete', { token: A.token, id: l.id, name: l.name }).then(function (r) { toast('혜택을 지웠어요'); A.data.links = r.links; replaceAndKeepScroll(); })
      .catch(function (err) { busy(btn, false); onAuthFail(err); });
  });
}
function faqPane(d) {
  var list = d.faq || [];
  return '<button class="btn primary" style="margin-top:12px" onclick="openFaqForm()">' + I.plus.replace('<svg', '<svg width="20" height="20"') + ' 질문 넣기</button>' +
    (list.length ? list.map(function (x) {
      return '<div class="rc' + (x.on ? '' : ' dim') + '"><div class="row"><span class="chip mute">' + esc(x.category) + '</span><b class="grow nm" style="white-space:normal">' + esc(x.q) + '</b>' + (x.on ? '' : '<span class="chip mute">숨김</span>') + '</div>' +
        '<div class="quote" style="white-space:pre-wrap">' + esc(x.a) + '</div>' +
        '<div class="acts"><button class="btn line" onclick="deleteFaq(\'' + jsq(x.id) + '\',this)">지우기</button><button class="btn line" onclick="openFaqForm(\'' + jsq(x.id) + '\')">고치기</button></div></div>';
    }).join('') : empty('질문이 없어요')) +
    '<p class="foot">순서가 작은 질문이 위에 보여요. 화면 아래 [찾는 답이 없나요?]에는 시트 [설정]의 \'문의 연락처\'가 보여요</p>';
}
function openFaqForm(id) {
  var x = id ? (A.data.faq || []).filter(function (f) { return f.id === id; })[0] : null;
  var cats = []; (A.data.faq || []).forEach(function (f) { if (cats.indexOf(f.category) < 0) cats.push(f.category); });
  var v = x || { category: cats[0] || '기타', q: '', a: '', order: (A.data.faq || []).length + 1, on: true };
  var m = document.createElement('div'); m.className = 'overlay sheet-up';
  m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="fqT"><div class="row"><b id="fqT" class="grow" style="font-size:19px">' + (x ? '질문 고치기' : '질문 넣기') + '</b><button class="icon-btn" aria-label="닫기" data-x>' + I.close + '</button></div>' +
    '<div class="due-row" style="margin-top:14px"><label class="field" style="margin:0"><span>분류</span><input id="fqCat" maxlength="12" list="fqCats" value="' + esc(v.category) + '"><datalist id="fqCats">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></label>' +
    '<label class="field" style="margin:0"><span>순서</span><input id="fqOrder" inputmode="numeric" maxlength="3" value="' + esc(v.order === 999 ? '' : v.order) + '"></label></div>' +
    '<label class="field" style="margin-top:14px"><span>질문</span><input id="fqQ" maxlength="80" placeholder="예: 과방은 몇 시까지 열려 있나요?" value="' + esc(v.q) + '"></label>' +
    '<label class="field"><span>답변</span><textarea id="fqA" maxlength="1000" style="min-height:120px">' + esc(v.a) + '</textarea></label>' +
    '<button type="button" class="agree' + (v.on ? ' on' : '') + '" id="fqOn" aria-pressed="' + !!v.on + '"><span class="check">' + I.check + '</span><div><b>학우 화면에 보이기</b><small>끄면 숨겨요(지우지 않아요)</small></div></button>' +
    '<button class="btn primary" id="fqSave" style="margin-top:16px">' + (x ? '고친 내용 저장하기' : '질문 넣기') + '</button></div>';
  m.onclick = function (e) {
    if (e.target === m || e.target.closest('[data-x]')) return closeOverlay(m);
    var t = e.target.closest('#fqOn'); if (t) { t.classList.toggle('on'); t.setAttribute('aria-pressed', t.classList.contains('on')); return; }
    var save = e.target.closest('#fqSave'); if (!save) return;
    var f = { category: $('#fqCat', m).value.trim() || '기타', order: $('#fqOrder', m).value.trim(), q: $('#fqQ', m).value.trim(), a: $('#fqA', m).value.trim(), on: $('#fqOn', m).classList.contains('on') };
    if (f.q.length < 4) { toast('질문을 적어 주세요'); return $('#fqQ', m).focus(); }
    if (f.a.length < 2) { toast('답변을 적어 주세요'); return $('#fqA', m).focus(); }
    busy(save, true);
    call('adminFaqSave', Object.assign({ token: A.token, id: x ? x.id : '' }, f)).then(function (r) {
      closeOverlay(m); toast(x ? '질문을 고쳤어요' : '질문을 넣었어요'); A.data.faq = r.faq; replaceAndKeepScroll();
    }).catch(function (err) { busy(save, false); onAuthFail(err); });
  };
  openOverlay(m);
}
function deleteFaq(id, btn) {
  var x = (A.data.faq || []).filter(function (f) { return f.id === id; })[0]; if (!x) return;
  ask('이 질문을 지울까요?', '"' + x.q + '"', '질문 지우기').then(function (yes) {
    if (!yes) return; busy(btn, true);
    call('adminFaqDelete', { token: A.token, id: id }).then(function (r) { toast('질문을 지웠어요'); A.data.faq = r.faq; replaceAndKeepScroll(); })
      .catch(function (err) { busy(btn, false); onAuthFail(err); });
  });
}

/* ── 운영 통계 ── */
SECTIONS.stats = function () {
  var St = A.stats;
  var today = ymdLocal(new Date()), from = (St && St.from) || A.statFrom || '', to = (St && St.to) || today;
  var html = '<div class="field" style="margin-top:12px"><span>기간 · 비워 두면 이번 학기</span><div class="due-row"><input id="stFrom" type="date" aria-label="시작" value="' + esc(from) + '"><input id="stTo" type="date" aria-label="끝" value="' + esc(to) + '"></div>' +
    '<div class="row" style="gap:8px;margin-top:8px"><button class="btn sm soft" onclick="loadStats(this,true)">이번 학기</button><button class="btn sm primary" onclick="loadStats(this)">보기</button></div></div>';
  if (!St) return html + '<div id="pane">' + (A.statsLoading ? '<div class="list"><div class="skel"></div><div class="skel"></div></div>' : '<p class="foot">[보기]를 누르면 기간 안의 대여·강의실·건의·공지 숫자를 모아 보여 줘요</p>') + '</div>';
  var bar = function (list, max) {
    max = max || Math.max.apply(null, list.map(function (x) { return x.n; }).concat([1]));
    return '<div class="bars">' + list.map(function (x) { return '<div class="bar-row"><span class="bl">' + esc(x.name) + '</span><span class="bt"><i style="width:' + Math.max(3, Math.round(x.n / max * 100)) + '%"></i></span><b>' + x.n + '</b></div>'; }).join('') + '</div>';
  };
  var hours = St.room.byHour.map(function (n, h) { return { name: h + '시', n: n }; }).filter(function (x, h) { return h >= 7 && h <= 23; });
  var wnames = ['일', '월', '화', '수', '목', '금', '토'], wd = St.room.byWday.map(function (n, i) { return { name: wnames[i], n: n }; });
  var kpi = function (label, v, sub) { return '<div class="stat"><small>' + label + '</small><b>' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; };
  return html + '<div id="pane"><p class="hint" style="margin:14px 4px 0">' + esc(St.from) + ' ~ ' + esc(St.to) + '</p>' +
    '<div class="h2">물품대여</div><div class="stats">' + kpi('대여', St.rent.total + '건', St.rent.people + '명') + kpi('연체', St.rent.late + '건', St.rent.total ? Math.round(St.rent.late / St.rent.total * 100) + '%' : '') + kpi('분실', St.rent.lost + '건') + '</div>' +
    (St.rent.topItems.length ? '<div class="card stat-card"><b>많이 빌린 물품</b>' + bar(St.rent.topItems) + '</div>' : '') +
    (St.rent.byMonth.length > 1 ? '<div class="card stat-card"><b>달마다</b>' + bar(St.rent.byMonth) + '</div>' : '') +
    '<div class="h2">강의실</div><div class="stats">' + kpi('예약', St.room.total + '건', St.room.people + '명') + kpi('사용', St.room.hours + '시간') + kpi('취소·경고', St.room.cancel + '·' + St.room.warn) + '</div>' +
    (St.room.total ? '<div class="card stat-card"><b>시간대별 사용 (시간)</b>' + bar(hours) + '</div><div class="card stat-card"><b>요일별 사용 (시간)</b>' + bar(wd) + '</div>' : '') +
    '<div class="h2">건의 · 회원 · 공지</div><div class="stats">' + kpi('건의', St.sug.total + '건', '완료 ' + St.sug.done) + kpi('새 회원', St.members.joined + '명', '전체 ' + St.members.total) + kpi('공지', St.notice.total + '개') + '</div>' +
    (St.sug.byCategory.length ? '<div class="card stat-card"><b>건의 종류</b>' + bar(St.sug.byCategory) + '</div>' : '') +
    (St.notice.reads.length ? '<div class="card stat-card"><b>많이 읽은 공지 (읽은 학우 수)</b>' + bar(St.notice.reads.map(function (x) { return { name: x.title, n: x.n }; }), St.members.total || null) + '</div>' : '') +
    '<button class="btn soft" style="margin-top:16px" onclick="downloadStats()">학기 보고서용 CSV 내려받기</button>' +
    '<p class="foot">CSV에는 이름·학번이 들어 있어요. 학생회 밖으로 보내지 말아 주세요. 엑셀·구글 시트에서 열 수 있어요</p></div>';
};
function loadStats(btn, term) {
  var from = term ? '' : ($('#stFrom') && $('#stFrom').value) || '', to = term ? '' : ($('#stTo') && $('#stTo').value) || '';
  busy(btn, true); A.statsLoading = true;
  call('adminStats', { token: A.token, from: from, to: to }).then(function (r) { A.stats = r; A.statsLoading = false; A.anim = 'tab'; render(); })
    .catch(function (err) { A.statsLoading = false; busy(btn, false); onAuthFail(err); });
}
function csvCell(v) { var s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function downloadStats() {
  var St = A.stats; if (!St) return;
  var rows = [['바탕화면 운영 통계', St.from + ' ~ ' + St.to], [],
    ['물품대여', '대여 건수', St.rent.total], ['', '빌린 학우 수', St.rent.people], ['', '연체', St.rent.late], ['', '분실', St.rent.lost],
    ['강의실', '예약 건수', St.room.total], ['', '사용 시간', St.room.hours], ['', '취소', St.room.cancel], ['', '원상복구 안 됨', St.room.warn],
    ['건의', '접수', St.sug.total], ['', '완료', St.sug.done], ['회원', '새 회원', St.members.joined], ['', '전체 회원', St.members.total], ['공지', '올린 공지', St.notice.total], [],
    ['많이 빌린 물품']].concat(St.rent.topItems.map(function (x) { return ['', x.name, x.n]; }))
    .concat([[], ['대여 기록'], ['대여일시', '물품번호', '품목', '구분', '이름', '학번', '상태', '반납기한', '반납일시', '비고']]).concat(St.raw.rentals)
    .concat([[], ['강의실 예약 기록'], ['날짜', '시간', '사용 시간', '인원', '이름', '학번', '상태', '사용 목적']]).concat(St.raw.rooms);
  var csv = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'batang-stats_' + St.from + '_' + St.to + '.csv'; // 브라우저에 따라 한글 파일 이름이 'download'로 바뀌어 영어로 둔다
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('CSV를 내려받았어요');
}

setupHelp(adminHelp, function () { return { today: 'daily', items: 'items', rooms: 'rooms', sug: 'sug', notices: 'notices', members: 'members', cal: 'v9', guide: 'v9', stats: 'v9' }[A.sec] || 'daily'; },
  function () { return '관리자 · ' + ({ today: '오늘 할 일', items: '물품', rooms: '강의실', sug: '건의', notices: '공지', members: '회원', cal: '캘린더', guide: '혜택·질문', stats: '통계' }[A.sec] || '') + ' · ' + (A.tab[A.sec] || ''); });

render();
/* 1분마다 새로 받는다. 창이 열려 있거나, 입력 중이거나, 쓰던 답변·메모가 있으면 미룬다 */
setInterval(function () {
  if (A.token && A.data && !document.hidden && !OVERLAYS.length && !hasDraft() && !document.activeElement.matches('textarea,input')) refresh();
}, 60000);
