/**
 * 바탕화면 V9 — 교육학과 학생회 '바탕'의 학우용 앱
 *   ① 물품대여  ② 강의실 예약(북악관 1005호)  ③ 건의  ④ KMU 혜택  ⑤ 학과 공지  + 관리자 화면
 *
 * 구조
 *  - 이 스크립트는 구글 시트에 붙어 있는(컨테이너 바인딩) Apps Script 프로젝트다.
 *  - 시트 18개: 이름은 아래 SHEET, 탭 순서와 숨기는 시트는 SHEET_ORDER · HIDDEN_SHEETS_ 에 있다.
 *  - 서버는 시트의 '열 이름'(1행)으로 칸을 찾는다. 열 순서를 바꾸거나 열을 끼워 넣어도 된다. 열 이름만 바꾸지 않으면 된다.
 *  - 화면을 띄우는 방법이 두 가지이고, 같은 코드로 둘 다 된다.
 *    (가) Apps Script 웹앱: doGet이 Index·Admin HTML을 보여 주고, 화면은 google.script.run으로 api()를 부른다.
 *    (나) GitHub Pages: 화면은 밖에 있고 fetch(POST) → doPost → api() → JSON.
 *  - 매일 아침 트리거(dailyJob)가 반납 안내, 연체 안내, 관리자 요약 메일을 보낸다.
 */

// ───────────────────────── 상수 ─────────────────────────
var APP_NAME = '바탕화면';
var SHEET = { SETTINGS: '설정', ITEMS: '물품', MEMBERS: '납부자', LINKS: '혜택',
  RENTALS: '대여기록', REPORTS: '물품신고', RBANS: '대여정지', ROOMS: '예약', BANS: '예약중지', SUGGEST: '건의', USERS: '회원', LOG: '관리기록', NOTICES: '공지',
  EVENTS: '일정', FAQ: '자주묻는질문', PREFS: '알림설정', READS: '공지읽음', POSTERS: '월간캘린더' };
/*
 * 탭 순서(V9): ① 학생회가 직접 고치는 시트 → ② 기록 시트 → ③ 앱이 알아서 쓰는 시트(숨김).
 * 숨긴 시트도 지우지 않는다. 관리자 화면에서 다 다룰 수 있고, 시트 메뉴 [숨긴 시트 보기]로 언제든 볼 수 있다.
 */
var SHEET_ORDER = ['설정', '물품', '납부자', '공지', '일정', '혜택', '자주묻는질문',
  '대여기록', '예약', '건의', '회원',
  '물품신고', '대여정지', '예약중지', '관리기록', '알림설정', '공지읽음', '월간캘린더'];
var EDIT_TABS_ = ['설정', '물품', '납부자', '공지', '일정', '혜택', '자주묻는질문'];
var HIDDEN_SHEETS_ = ['물품신고', '대여정지', '예약중지', '관리기록', '알림설정', '공지읽음', '월간캘린더'];
var INPUT_SHEETS = ['설정', '물품', '납부자', '혜택'];

/* 각 시트의 열 이름. 새로 설치할 때 이 순서로 만든다. 사람이 보는 칸을 앞에, 앱만 쓰는 칸을 뒤에 둔다. */
var HEADERS = {};
HEADERS[SHEET.ITEMS] = ['물품번호', '구분', '이름', '설명', '반납 기한', '상태', '메모'];
HEADERS[SHEET.MEMBERS] = ['학번', '이름', '비고'];
HEADERS[SHEET.LINKS] = ['묶음', '이름', '설명', '링크', '사용', '메모', '사진'];
HEADERS[SHEET.RENTALS] = ['상태', '물품번호', '품목', '이름', '학번', '대여일시', '반납기한', '반납신청일시', '반납확인일시', '전화번호', '이메일', '메모',
  '구분', '대여ID', '처리자', '마감알림', '연체알림'];
HEADERS[SHEET.REPORTS] = ['상태', '신고일시', '물품번호', '품목', '신고 내용', '자세히', '신고자 이름', '신고자 학번',
  '직전 사용자 이름', '직전 사용자 학번', '직전 사용자 전화번호', '직전 반납일시', '물품 처리', '직전 사용자 정지', '처리일시', '메모', '신고번호', '직전 대여ID'];
HEADERS[SHEET.RBANS] = ['상태', '학번', '이름', '시작일', '종료일', '구분', '사유', '처리일시'];
HEADERS[SHEET.ROOMS] = ['상태', '날짜', '시작', '끝', '시간', '인원', '이름', '학번', '사용 목적', '전화번호', '이메일', '퇴실일시', '퇴실사진', '확인일시', '메모',
  '예약ID', '예약일시', '전날알림'];
HEADERS[SHEET.BANS] = ['상태', '학번', '이름', '시작일', '종료일', '사유', '처리일시'];
HEADERS[SHEET.SUGGEST] = ['상태', '접수일시', '범주', '내용', '답변', '처리일시', '공개', '이름', '이메일', '접수번호'];
HEADERS[SHEET.USERS] = ['학번', '이름', '이메일', '전화번호', '가입일시', '마지막로그인', '메모', '세션버전', '비밀번호(암호화)', '솔트'];
/* 관리자 화면에서 한 일을 한 줄씩 남긴다(누가·언제·무엇을). 처음 기록할 때 시트가 생긴다 */
HEADERS[SHEET.LOG] = ['일시', '처리자', '처리자 학번', '작업', '대상', '내용'];
/* V9 새 시트 */
HEADERS[SHEET.EVENTS] = ['날짜', '끝날짜', '제목', '분류', '설명', '사용', '등록일시', '작성자', '일정ID'];
HEADERS[SHEET.FAQ] = ['분류', '질문', '답변', '순서', '사용', '질문ID'];
HEADERS[SHEET.PREFS] = ['학번', '반납 알림', '예약 알림', '수정일시'];
HEADERS[SHEET.READS] = ['공지ID', '학번', '일시'];
/* 매달 인스타그램에 올리는 '이달의 캘린더' 포스터. 월(yyyy-MM)마다 한 줄 */
HEADERS[SHEET.POSTERS] = ['월', '사진', '링크', '등록일시'];
/*
 * V9에서 원래 있던 시트 끝에 붙인 열. 운영 시트에 이 열이 없으면 처음 읽을 때 맨 오른쪽에 저절로 붙인다.
 * (다른 열이 없으면 예전처럼 "열이 없어요"라고 알린다. 열 이름을 바꾸지 마세요)
 */
var ADDED_COLS_ = {};
ADDED_COLS_[SHEET.NOTICES] = ['게시시작', '사진'];
ADDED_COLS_[SHEET.LINKS] = ['사진'];
ADDED_COLS_[SHEET.ROOMS] = ['전날알림'];
/* 학생회가 손으로 고쳐도 되는 칸(머리글 노랑). 나머지는 앱이 쓰는 칸(머리글 회색) */
var EDITABLE = {};
EDITABLE[SHEET.ITEMS] = ['물품번호', '구분', '이름', '설명', '반납 기한', '상태', '메모'];
EDITABLE[SHEET.MEMBERS] = ['학번', '이름', '비고'];
EDITABLE[SHEET.LINKS] = ['묶음', '이름', '설명', '링크', '사용', '메모'];
EDITABLE[SHEET.RENTALS] = ['메모'];
EDITABLE[SHEET.REPORTS] = ['메모'];
EDITABLE[SHEET.RBANS] = ['상태'];
EDITABLE[SHEET.ROOMS] = ['메모'];
EDITABLE[SHEET.BANS] = ['상태'];
EDITABLE[SHEET.SUGGEST] = [];
EDITABLE[SHEET.USERS] = ['이름', '이메일', '전화번호', '메모', '세션버전'];
EDITABLE[SHEET.LOG] = [];
/* 학과 공지. 관리자 화면 [공지]에서 쓰고, 시트에서 직접 고쳐도 된다. 마감일이 비어 있으면 '상시' 공지 */
HEADERS[SHEET.NOTICES] = ['상태', '분류', '제목', '내용', '대상', '마감일', '링크', '중요', '등록일시', '수정일시', '작성자', '공지ID', '게시시작', '사진'];
EDITABLE[SHEET.NOTICES] = ['상태', '분류', '제목', '내용', '대상', '마감일', '링크', '중요', '게시시작'];
EDITABLE[SHEET.EVENTS] = ['날짜', '끝날짜', '제목', '분류', '설명', '사용'];
EDITABLE[SHEET.FAQ] = ['분류', '질문', '답변', '순서', '사용'];
EDITABLE[SHEET.PREFS] = ['반납 알림', '예약 알림'];
EDITABLE[SHEET.READS] = [];
EDITABLE[SHEET.POSTERS] = ['링크'];

var ITEM_STATUS = { OK: '대여가능', OUT: '대여중', CHECK: '반납확인중', FIX: '점검중', OFF: '사용중지' };
var RENT_STATUS = { OUT: '대여중', CHECK: '반납확인중', DONE: '반납완료', LOST: '분실' };
var ROOM_STATUS = { OK: '예약확정', OUT: '퇴실확인중', DONE: '확인완료', WARN: '원상복구 안 됨', CANCEL: '취소' };
var REPORT_STATUS = { OPEN: '확인 대기', DONE: '처리함' };
var SUGGEST_STATUS = { NEW: '접수', DONE: '완료' };
var SUGGEST_CATEGORIES = ['해 주세요', '불편해요', '기능 추가', '버그 신고', '기타'];
var TYPES = ['전공서적', '복지물품'];
var DUE_RULES = ['당일', '익일', '3일', '7일'];
var REPORT_KIND_ = { missing: '없어요', damaged: '파손' };
var NOTICE_STATUS = { ON: '게시', OFF: '내림' };
var NOTICE_CATEGORIES = ['학사', '행사', '장학', '모집', '학생회', '기타'];
var NOTICE_KEEP_DAYS_ = 30; // 마감된 공지를 학우 화면 '마감된 공지'에 남겨 두는 날 수

/* [설정] 기본값. 값이 null인 줄은 구역 제목(■)이다. */
var SETTING_DEFAULTS = [
  ['■ 기본', null, ''],
  ['학생회 이름', "교육학과 제45대 학생회 '바탕'", '메일 보낸 사람 이름과 화면 아래에 쓰여요'],
  ['웹앱 주소', '', '학우용 주소(GitHub 주소, 끝의 / 까지). 메일 속 링크와 비밀번호 재설정에 꼭 필요해요'],
  ['문의 연락처', '', '예: 학생회 카카오톡 채널 주소. 메일 끝에 붙어요'],
  ['■ 물품대여', null, ''],
  ['대여 기간(일)', 7, '[물품] 시트의 반납 기한 칸이 비어 있는 물품의 대여 기간'],
  ['1인 최대 대여 수', 3, '한 사람이 동시에 빌릴 수 있는 수'],
  ['보관 장소', '과방 나눔 책장', '대여·반납 화면과 메일에 나와요'],
  ['납부자 확인', '사용', '사용 / 사용 안 함. 사용이면 복지물품은 [납부자] 시트에 있는 학우만 빌릴 수 있어요(전공서적은 누구나)'],
  ['연체 중 대여 막기', '사용', '사용 / 사용 안 함. 연체 물품이 있으면 새로 못 빌려요'],
  ['연체 정지 기준(회)', 3, '이번 학기(3월 1일·9월 1일부터) 연체 횟수가 이 수가 되면 대여 정지. 연체로 정지된 뒤 0회부터 다시 세요'],
  ['대여 정지 기간(일)', 7, '연체 기준 횟수·분실·파손 확인 때 오늘부터 이 날 수만큼 새 대여를 막아요(반납은 돼요)'],
  ['■ 강의실 예약', null, ''],
  ['강의실 이름', '북악관 1005호', '화면과 메일에 쓰여요'],
  ['예약 시작 시각', 9, '0~23. 9면 오전 9시부터'],
  ['예약 종료 시각', 22, '1~24. 22면 마지막 예약이 밤 10시에 끝나요'],
  ['최소 사용 인원', 2, '팀 활동용. 이 인원보다 적으면 예약할 수 없어요'],
  ['2인 최대 예약(시간)', 2, '2명이 쓸 때 하루에 예약할 수 있는 시간의 합'],
  ['1회 최대 예약(시간)', 3, '3명 이상일 때 한 번에 이어서 예약할 수 있는 시간'],
  ['1인 하루 최대(시간)', 3, '같은 학번이 하루에 예약할 수 있는 시간의 합'],
  ['강의실 정원', 30, '예약할 때 적는 인원의 최대값'],
  ['주말 예약', '사용', '사용 / 사용 안 함'],
  ['다음 달 예약 오픈일', 1, '매달 이 날 0시에 다음 달 예약이 열려요'],
  ['예약 중지 기간(일)', 7, '관리자 화면 [N일 예약 중지]의 N'],
  ['출입 안내', '강의실은 열려 있어요. 예약한 시간에 바로 들어가면 돼요.', '예약 완료 화면과 메일에 나와요'],
  ['퇴실 안내', '아래 사진이 강의실의 원래 모습이에요. 이대로 정리하고 퇴실해 주세요. 기자재가 파손되거나 원상복구가 안 되면 다음 예약이 제한될 수 있어요.', '퇴실 화면의 원본 사진 위에 나와요'],
  ['■ 관리자', null, ''],
  ['관리자 학번', '', '관리자 화면에 들어올 수 있는 학우의 학번. 여러 명이면 쉼표로 구분. 그 학우의 바탕화면 계정(학번·비밀번호)으로 들어와요'],
  ['관리자 이메일', '', '알림과 아침 요약을 받을 주소. 여러 명이면 쉼표로 구분(한 명마다 메일 한도 1통)'],
  ['물품대여 열기', '사용 안 함', '3월 정식 오픈 전 가림막. "사용"으로 바꾸면 학우에게 물품대여가 바로 열려요(관리자 화면은 늘 열림)'],
  ['강의실 예약 열기', '사용 안 함', '3월 정식 오픈 전 가림막. "사용"으로 바꾸면 학우에게 강의실 예약이 바로 열려요(관리자 화면은 늘 열림)'],
  ['관리자 즉시 알림', '사용', '사용 안 함이면 반납·신고·퇴실·건의 알림을 아침 요약 한 통으로만 받아요'],
  ['■ 건드리지 않는 값', null, '초기 설정이 채워요'],
  ['원본 사진 폴더 ID', '', '이 폴더에 강의실 원본 사진을 올리면 퇴실 화면에 보여요'],
  ['퇴실 사진 폴더 ID', '', '학우가 올린 퇴실 사진이 쌓여요'],
  ['백업 폴더 ID', '', '일주일에 한 번 이 시트의 사본이 쌓여요(최근 8개). 사본에도 개인정보가 있으니 공유하지 마세요']
];

/** [혜택] 시트의 처음 내용. 메모에 '확인 필요'가 있는 링크는 학생회가 한번 눌러 보고 지우면 된다. */
var LINK_DEFAULTS = [
  ['강의실·시설', 'on국민 열린캠퍼스 · 강의실 대여', '학교 강의실을 공식으로 대여 신청해요', 'https://kep.kookmin.ac.kr/nx/portal.html?menuId=M104551&locale=ko', '사용', ''],
  ['식당', '오늘의 학식 메뉴', '교내 식당별 오늘 메뉴', 'https://www.kookmin.ac.kr/user/unLvlh/lvlhSpor/todayMenu/index.do', '사용', ''],
  ['상담', '학생상담센터 · 심리검사(MBTI)', '유료 MBTI 등 개인 심리검사 신청', 'https://k-startrack.kookmin.ac.kr/ko/counsel/study/personal/intro', '사용', ''],
  ['할인·멤버십', '에브리타임 학생복지스토어', '대학생 인증으로 노트북·전자기기 할인', 'https://everytime.kr/', '사용', '확인 필요: 스토어 바로가기 주소로 바꿔 주세요'],
  ['할인·멤버십', '삼성 갤럭시 캠퍼스', '대학생 전용 삼성 기기 할인', 'https://www.samsung.com/sec/galaxycampus/', '사용', '확인 필요'],
  ['할인·멤버십', '애플 교육 할인', 'Mac·iPad 교육 할인가', 'https://www.apple.com/kr/shop/go/education', '사용', '확인 필요'],
  ['할인·멤버십', '네이버플러스 스튜던트 멤버십', '대학생 인증 시 멤버십 할인', 'https://nid.naver.com/membership/join', '사용', '확인 필요'],
  ['교통', '학교 셔틀', '셔틀 노선과 시간표', 'https://www.kookmin.ac.kr/comm/menu/user/640df1d2662a8972d4b32237c68f9e42/content/index.do', '사용', ''],
  ['AI·도구', '온국민 AI 포털', '학교가 제공하는 AI 서비스 모음', 'https://portal.kookmin.ac.kr/por/mn', '사용', ''],
  ['AI·도구', 'Gemini 대학생 혜택', '대학생 인증으로 Google AI 요금제 혜택', 'https://gemini.google/students/', '사용', '확인 필요'],
  ['AI·도구', 'Figma 교육용', '학생 인증으로 Figma 교육 플랜 무료', 'https://www.figma.com/education/', '사용', '확인 필요'],
  ['도서관', '성곡도서관 DB 포털', '카피킬러, 학술 DB, 전자책', 'https://lib.kookmin.ac.kr/search/database', '사용', '']
];

// ───────────────────────── 웹앱 진입 ─────────────────────────
function doGet(e) {
  var p = (e && e.parameter) || {};
  settingsCache_ = null;
  if (p.ping != null || typeof HtmlService.createTemplateFromFile !== 'function') {
    return json_({ ok: true, app: APP_NAME + ' API', web: webUrl_(), time: Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss') });
  }
  var page = p.page === 'admin' ? 'Admin' : 'Index';
  return HtmlService.createTemplateFromFile(page).evaluate()
    .setTitle(page === 'Admin' ? APP_NAME + ' 관리자' : APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT); // 다른 사이트가 이 화면을 몰래 감싸 보이지 못하게 한다
}

/** Apps Script HTML 안에서 다른 HTML 파일을 끼워 넣을 때 쓴다: <?!= include('Styles') ?> */
function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }

/** 본문: {"name":"catalog","payload":{...}} — Content-Type은 text/plain으로 와야 한다(브라우저 사전 확인 요청을 피하려고). */
function doPost(e) {
  var body = null;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, error: '요청 형식이 잘못됐어요.' }); }
  return json_(api(String(body.name || ''), body.payload || {}));
}

function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

/*
 * 3월 정식 오픈 전 가림막(V9): [설정]의 '물품대여 열기'·'강의실 예약 열기'가 "사용"이 아니면
 * 학우의 물품대여·강의실 예약 요청을 모두 거절한다(화면을 우회해도 막힘). 관리자 요청은 막지 않는다.
 * 3월에 시트 칸을 "사용"으로 바꾸면 바로 열린다. 가림막을 아예 없애려면 이 블록과 api()의 gate 두 줄, app.js의 '가림막' 표시 부분을 지운다.
 */
var GATED_ = { '물품대여 열기': ['catalog', 'rent', 'mine', 'requestReturn'], '강의실 예약 열기': ['roomInfo', 'roomBook', 'roomMine', 'roomCancel', 'roomCheckout'] };
function featureOpen_(key) { return String(getSetting_(key) || '').trim() === '사용'; }
function closedGate_(name) {
  try {
    for (var k in GATED_) if (GATED_[k].indexOf(name) >= 0 && !featureOpen_(k)) return (k === '물품대여 열기' ? '물품대여는' : '강의실 예약은') + ' 3월에 열려요. 조금만 기다려 주세요!';
  } catch (e) { }
  return '';
}

/*
 * 서버 캐시(V9 속도): 여러 학우가 똑같이 받는 것(공지·캘린더·혜택·자주 묻는 질문)은 시트를 매번 읽지 않고 잠깐 기억해 둔다.
 * 관리자 화면·앱으로 해당 시트를 고치면 판(dver)이 바뀌어 바로 새로 읽는다. 시트를 손으로 고친 것은 몇 분(TTL) 안에 반영된다.
 */
var CACHE_SHEETS_ = ['공지', '일정', '혜택', '자주묻는질문', '월간캘린더', '설정'];
function dataVer_() {
  var c = CacheService.getScriptCache(), v = c.get('dver');
  if (!v) { v = String(Date.now()); c.put('dver', v, 21600); }
  return v;
}
function bumpData_() { try { CacheService.getScriptCache().put('dver', Date.now() + '.' + Math.floor(Math.random() * 1e6), 21600); } catch (e) { } } // 같은 순간에 두 번 고쳐도 판이 바뀌게
function cached_(key, ttl, fn) {
  var c = CacheService.getScriptCache(), k = 'pc:' + key + ':' + dataVer_(), hit = c.get(k);
  if (hit) { try { return JSON.parse(hit); } catch (e) { } }
  var v = fn(), j = JSON.stringify(v);
  if (j.length < 95000) { try { c.put(k, j, ttl); } catch (e) { } } // 한 칸에 100KB까지라 넘으면 기억하지 않는다
  return v;
}

/**
 * payload: {token, want:['notices','calendar','links','faq']} — 홈을 연 뒤 화면이 뒤에서 한 번에 미리 받는다(누를 때 기다리지 않게).
 * 하나가 실패해도 나머지는 보낸다.
 */
function apiBundle_(p) {
  authUser_(p);
  var want = (p.want || ['notices', 'calendar', 'links', 'faq']).map(String), out = {};
  var jobs = { notices: function () { return apiNotices_(p); }, calendar: function () { return apiCalendar_(p); }, links: apiLinks_, faq: apiFaq_,
    // 3월 가림막이 닫혀 있으면 묶음으로도 주지 않는다
    catalog: function () { return closedGate_('catalog') ? undefined : apiCatalog_(p); }, room: function () { return closedGate_('roomInfo') ? undefined : apiRoomInfo_(); } };
  want.forEach(function (k) { if (jobs[k]) { try { out[k] = jobs[k](); } catch (e) { if (e && e.auth) throw e; } } });
  return out;
}

/** 화면에서 부르는 단 하나의 입구. 허용한 함수만 실행하고 결과를 {ok, data|error}로 감싼다. */
function api(name, payload) {
  var routes = {
    home: apiHome_, signup: apiSignup_, login: apiLogin_, me: apiMe_, updateProfile: apiUpdateProfile_,
    forgot: apiForgot_, resetPw: apiResetPw_, withdraw: apiWithdraw_,
    catalog: apiCatalog_, rent: apiRent_, mine: apiMine_, requestReturn: apiRequestReturn_,
    roomInfo: apiRoomInfo_, roomBook: apiRoomBook_, roomMine: apiRoomMine_, roomCancel: apiRoomCancel_, roomCheckout: apiRoomCheckout_,
    suggest: apiSuggest_, suggestStatus: apiSuggestStatus_, links: apiLinks_, notices: apiNotices_,
    prefs: apiPrefs_, calendar: apiCalendar_, bundle: apiBundle_, history: apiHistory_, faq: apiFaq_, noticeRead: apiNoticeRead_,
    emailCode: apiEmailCode_,
    adminLogin: apiAdminLogin_, adminData: apiAdminData_,
    adminMembers: apiAdminMembers_, adminMemberLogout: apiAdminMemberLogout_, adminMemberDelete: apiAdminMemberDelete_, adminConfirm: apiAdminConfirm_, adminReject: apiAdminReject_,
    adminItemStatus: apiAdminItemStatus_, adminRemind: apiAdminRemind_, adminMarkLost: apiAdminMarkLost_,
    adminReport: apiAdminReport_, adminMemo: apiAdminMemo_, adminRentUnban: apiAdminRentUnban_,
    adminRoomReview: apiAdminRoomReview_, adminRoomCancel: apiAdminRoomCancel_, adminRoomBan: apiAdminRoomBan_, adminRoomUnban: apiAdminRoomUnban_,
    adminSuggest: apiAdminSuggest_,
    adminNoticeSave: apiAdminNoticeSave_, adminNoticeStatus: apiAdminNoticeStatus_, adminNoticeDelete: apiAdminNoticeDelete_,
    adminEventSave: apiAdminEventSave_, adminEventDelete: apiAdminEventDelete_, adminEventBulk: apiAdminEventBulk_, adminPosterSave: apiAdminPosterSave_, adminFaqSave: apiAdminFaqSave_, adminFaqDelete: apiAdminFaqDelete_,
    adminLinkSave: apiAdminLinkSave_, adminLinkDelete: apiAdminLinkDelete_, adminStats: apiAdminStats_
  };
  settingsCache_ = null; // 요청마다 [설정]을 새로 읽는다
  tableMemo_ = {};
  var gate = closedGate_(name);      // 시트도 요청마다 새로 읽는다(한 요청 안에서는 한 번만)
  currentAdmin_ = null;
  try {
    if (!Object.prototype.hasOwnProperty.call(routes, name)) throw userError_('알 수 없는 요청입니다.');
    if (gate) throw userError_(gate);
    var data = routes[name](payload || {});
    if (currentAdmin_ && ADMIN_LOG_LABEL[name]) logAdmin_(name, payload || {}, data);
    return { ok: true, data: data };
  } catch (err) {
    if (err && err.userFacing) return err.auth ? { ok: false, error: err.message, auth: true } : { ok: false, error: err.message };
    console.error(err && err.stack ? err.stack : err);
    return { ok: false, error: '잠시 문제가 생겼어요. 다시 시도해 주세요.' };
  }
}

// ───────────────────────── 시트 읽고 쓰기 (열 이름 기준) ─────────────────────────
/**
 * 시트 전체를 한 번에 읽고, 1행의 열 이름으로 칸 위치를 찾는다.
 * rows: [{row: 시트 줄 번호, '열 이름': 값, ...}], set(줄, 열 이름, 값), append([{열 이름: 값}])
 */
var tableMemo_ = {};
/**
 * 한 번에 한 사람만 고치게 잠근다. 기다리는 동안 다른 사람이 줄을 지우면 줄 번호가 밀리므로,
 * 잠금을 잡은 뒤에는 앞서 읽어 둔 표를 버린다. 고칠 줄은 반드시 잠금을 잡은 뒤에 다시 찾는다.
 */
function lock_(ms, msg) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(ms)) throw userError_(msg || '지금 사용하는 사람이 많아요. 잠시 뒤 다시 눌러 주세요.');
  SpreadsheetApp.flush();
  tableMemo_ = {};
  return lock;
}
function table_(name) {
  if (tableMemo_[name]) return tableMemo_[name];
  var t = readTable_(name);
  tableMemo_[name] = t;
  return t;
}
function readTable_(name) {
  var sh = sheet_(name), headers = HEADERS[name];
  var last = sh.getLastRow(), width = Math.max(sh.getLastColumn(), 1);
  var vals = last ? sh.getRange(1, 1, last, width).getValues() : [];
  var head = (vals[0] || []).map(function (v) { return String(v).trim(); });
  var add = headers.filter(function (h) { return head.indexOf(h) < 0 && (ADDED_COLS_[name] || []).indexOf(h) >= 0; });
  if (add.length && last) { // V9 새 열을 맨 오른쪽에 붙인다
    while (head.length && !head[head.length - 1]) head.pop();
    sh.getRange(1, head.length + 1, 1, add.length).setValues([add]);
    head = head.concat(add); width = Math.max(width, head.length);
  }
  var col = {};
  headers.forEach(function (h) {
    var i = head.indexOf(h);
    if (i < 0) throw userError_('[' + name + '] 시트 1행에 "' + h + '" 열이 없어요. 열 이름을 원래대로 고쳐 주세요.');
    col[h] = i + 1;
  });
  var W = Math.max(width, headers.length);
  return {
    sh: sh, col: col,
    rows: vals.slice(1).map(function (r, i) {
      var o = { row: i + 2 };
      headers.forEach(function (h) { o[h] = r[col[h] - 1]; });
      return o;
    }),
    deleteRow: function (row) { delete tableMemo_[name]; if (CACHE_SHEETS_.indexOf(name) >= 0) bumpData_(); sh.deleteRow(row); },
    set: function (row, h, v) { delete tableMemo_[name]; if (CACHE_SHEETS_.indexOf(name) >= 0) bumpData_(); sh.getRange(row, col[h]).setValue(safeCell_(v)); },
    append: function (objs) {
      if (!objs.length) return;
      delete tableMemo_[name]; if (CACHE_SHEETS_.indexOf(name) >= 0) bumpData_();
      var arr = objs.map(function (o) {
        var a = []; for (var k = 0; k < W; k++) a.push('');
        Object.keys(o).forEach(function (h) { if (!col[h]) throw new Error('없는 열: ' + h); a[col[h] - 1] = safeCell_(o[h]); });
        return a;
      });
      sh.getRange(sh.getLastRow() + 1, 1, arr.length, W).setValues(arr);
    }
  };
}

/**
 * 학우가 적은 글이 = + - @ 로 시작하면 시트가 수식으로 읽는다(건의 내용에 "=…"를 적으면 수식이 실행되거나 #NAME? 오류).
 * 맨 앞에 작은따옴표를 붙여 항상 글자로 넣는다. 작은따옴표는 칸에 보이지 않고, 읽을 때도 붙어 나오지 않는다.
 */
function safeCell_(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }

function ss_() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (!ss) {
    var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (!id) throw new Error('SPREADSHEET_ID 없음: 시트 메뉴에서 [초기 설정]을 먼저 실행하세요.');
    ss = SpreadsheetApp.openById(id);
  }
  return ss;
}

/** 기록 시트는 없으면 처음 쓸 때 만든다. 학생회가 채우는 시트가 없으면 알려 준다. */
function sheet_(name) {
  var ss = ss_(), sh = ss.getSheetByName(name);
  if (!sh && HEADERS[name] && INPUT_SHEETS.indexOf(name) < 0) sh = ensureSheet_(ss, name);
  if (!sh) throw userError_('[' + name + '] 시트가 없어요. 관리자에게 알려 주세요.');
  return sh;
}

function ensureSheet_(ss, name) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var headers = HEADERS[name] || ['항목', '값', '설명'];
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    if (HIDDEN_SHEETS_.indexOf(name) >= 0) { try { sh.hideSheet(); } catch (e) { } } // 앱이 알아서 쓰는 시트는 처음부터 숨긴다
  }
  return sh;
}

var settingsCache_ = null;
function getSetting_(key) {
  if (!settingsCache_) {
    settingsCache_ = {};
    var sh = ss_().getSheetByName(SHEET.SETTINGS);
    if (sh && sh.getLastRow() >= 2) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
        settingsCache_[String(r[0]).trim()] = r[1];
      });
    }
    SETTING_DEFAULTS.forEach(function (d) { if (d[1] !== null && !(d[0] in settingsCache_)) settingsCache_[d[0]] = d[1]; });
  }
  return settingsCache_[key];
}
function setSetting_(key, value) {
  bumpData_();
  var sh = sheet_(SHEET.SETTINGS);
  var keys = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), 1).getValues();
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i][0]).trim() === key) { sh.getRange(i + 2, 2).setValue(value); settingsCache_ = null; return; }
  }
  sh.getRange(sh.getLastRow() + 1, 1, 1, 3).setValues([[key, value, '앱이 채운 값이에요']]); // 없던 항목이면 맨 아래에 붙인다
  settingsCache_ = null;
}
function isOn_(key) { return String(getSetting_(key)).trim() !== '사용 안 함'; }
function num_(key, d) { var v = Number(getSetting_(key)); return isFinite(v) && String(getSetting_(key)).trim() !== '' ? v : d; }
function adminEmails_() {
  return String(getSetting_('관리자 이메일') || '').split(/[,;\s]+/).map(function (s) { return s.trim(); })
    .filter(function (s) { return /@/.test(s); });
}
function rentDays_() { var n = Math.floor(num_('대여 기간(일)', 7)); return n >= 0 ? n : 7; }
function maxPerPerson_() { return Math.max(1, Math.floor(num_('1인 최대 대여 수', 3))); }
function location_() { return String(getSetting_('보관 장소') || ''); }
function orgName_() { return String(getSetting_('학생회 이름') || '바탕'); }

// ───────────────────────── 기록 읽기 ─────────────────────────
function readItems_(t) {
  t = t || table_(SHEET.ITEMS);
  return t.rows.map(function (o) {
    return {
      row: o.row, id: String(o['물품번호']).trim().toUpperCase(), type: String(o['구분']).trim() || '복지물품',
      name: String(o['이름']).trim(), desc: String(o['설명']).trim(), due: String(o['반납 기한']).trim(),
      status: String(o['상태']).trim() || ITEM_STATUS.OK, memo: String(o['메모'] || '')
    };
  }).filter(function (x) { return x.id && x.name; });
}

function readRentals_(t) {
  t = t || table_(SHEET.RENTALS);
  return t.rows.map(function (o) {
    return {
      row: o.row, rid: String(o['대여ID']), itemId: String(o['물품번호']).toUpperCase(), type: String(o['구분']), itemName: String(o['품목']),
      studentId: String(o['학번']).trim(), name: String(o['이름']).trim(), phone: String(o['전화번호']), email: String(o['이메일']),
      rentedAt: toDate_(o['대여일시']), due: toDate_(o['반납기한']), returnReq: toDate_(o['반납신청일시']), returnOk: toDate_(o['반납확인일시']),
      status: String(o['상태']).trim(), handler: String(o['처리자']), dueNotice: toDate_(o['마감알림']), overdueNotice: toDate_(o['연체알림']),
      memo: String(o['메모'] || '')
    };
  }).filter(function (x) { return x.rid; });
}

function readUsers_(t) {
  var sh = ss_().getSheetByName(SHEET.USERS);
  if (!t && (!sh || sh.getLastRow() < 2)) return [];
  t = t || table_(SHEET.USERS);
  return t.rows.map(function (o) {
    return { row: o.row, studentId: String(o['학번']).replace(/\D/g, ''), name: String(o['이름']).trim(), email: String(o['이메일']).trim(),
      phone: String(o['전화번호']).trim(), hash: String(o['비밀번호(암호화)']), salt: String(o['솔트']), ver: Number(o['세션버전']) || 1,
      joined: o['가입일시'], lastLogin: o['마지막로그인'] };
  }).filter(function (u) { return u.studentId; });
}
function findUser_(sid) { return readUsers_().filter(function (u) { return u.studentId === sid; })[0] || null; }

function ymdOf_(v) { return Object.prototype.toString.call(v) === '[object Date]' ? ymd_(v) : String(v).trim(); }
function readRentBans_() {
  var sh = ss_().getSheetByName(SHEET.RBANS);
  if (!sh || sh.getLastRow() < 2) return [];
  return table_(SHEET.RBANS).rows.map(function (o) {
    return { row: o.row, studentId: String(o['학번']).replace(/\D/g, ''), name: String(o['이름']).trim(), start: ymdOf_(o['시작일']), end: ymdOf_(o['종료일']),
      kind: String(o['구분']).trim(), reason: String(o['사유'] || ''), status: String(o['상태']).trim(), at: toDate_(o['처리일시']) };
  }).filter(function (b) { return b.studentId && /^\d{4}-\d{2}-\d{2}$/.test(b.end); });
}

function readReports_(t) {
  var sh = ss_().getSheetByName(SHEET.REPORTS);
  if (!t && (!sh || sh.getLastRow() < 2)) return [];
  t = t || table_(SHEET.REPORTS);
  return t.rows.map(function (o) {
    return { row: o.row, code: String(o['신고번호']), at: toDate_(o['신고일시']), itemId: String(o['물품번호']).toUpperCase(), itemName: String(o['품목']),
      kind: String(o['신고 내용']), detail: String(o['자세히'] || ''), sid: String(o['신고자 학번']).replace(/\D/g, ''), name: String(o['신고자 이름']),
      prevRid: String(o['직전 대여ID'] || ''), prevSid: String(o['직전 사용자 학번'] || '').replace(/\D/g, ''), prevName: String(o['직전 사용자 이름'] || ''),
      prevPhone: String(o['직전 사용자 전화번호'] || ''), prevAt: toDate_(o['직전 반납일시']), status: String(o['상태']).trim(),
      itemResult: String(o['물품 처리'] || ''), banResult: String(o['직전 사용자 정지'] || ''), doneAt: toDate_(o['처리일시']), memo: String(o['메모'] || '') };
  }).filter(function (x) { return x.code; });
}

function readRooms_(t) {
  t = t || table_(SHEET.ROOMS);
  return t.rows.map(function (o) {
    return {
      row: o.row, rid: String(o['예약ID']), date: ymdOf_(o['날짜']), start: Number(o['시작']), end: Number(o['끝']),
      studentId: String(o['학번']).trim(), name: String(o['이름']).trim(), phone: String(o['전화번호']), email: String(o['이메일']),
      purpose: String(o['사용 목적']), status: String(o['상태']).trim(), bookedAt: toDate_(o['예약일시']), outAt: toDate_(o['퇴실일시']),
      photos: String(o['퇴실사진'] || '').split(/\s+/).filter(String), checkedAt: toDate_(o['확인일시']), memo: String(o['메모'] || ''),
      people: Number(o['인원']) || 0
    };
  }).filter(function (x) { return x.rid && /^\d{4}-\d{2}-\d{2}$/.test(x.date); });
}

function readBans_() {
  var sh = ss_().getSheetByName(SHEET.BANS);
  if (!sh || sh.getLastRow() < 2) return [];
  return table_(SHEET.BANS).rows.map(function (o) {
    return { row: o.row, studentId: String(o['학번']).replace(/\D/g, ''), name: String(o['이름']).trim(), start: ymdOf_(o['시작일']), end: ymdOf_(o['종료일']),
      reason: String(o['사유'] || ''), status: String(o['상태']).trim() };
  }).filter(function (b) { return b.studentId && /^\d{4}-\d{2}-\d{2}$/.test(b.end); });
}

function readSuggestions_(t) {
  t = t || table_(SHEET.SUGGEST);
  return t.rows.map(function (o) {
    return {
      row: o.row, code: String(o['접수번호']).trim().toUpperCase(), at: toDate_(o['접수일시']), category: String(o['범주']), content: String(o['내용']),
      anonymous: String(o['공개']) !== '실명', name: String(o['이름']), email: String(o['이메일']),
      status: String(o['상태']).trim() === SUGGEST_STATUS.DONE ? SUGGEST_STATUS.DONE : SUGGEST_STATUS.NEW, answer: String(o['답변'] || ''), doneAt: toDate_(o['처리일시'])
    };
  }).filter(function (x) { return x.code; });
}

function readLinks_() {
  return readLinksAll_().filter(function (x) { return x.on && (x.url || x.photos.length); });
}

// ───────────────────────── 홈 ─────────────────────────
/**
 * 앱을 열 때 한 번에: 내 정보·메뉴 상태·내 대여·내 예약·답변 온 건의.
 * payload: {token, codes:[내 건의 접수번호]} — 토큰이 없으면 메뉴 상태만.
 */
function apiHome_(p) {
  var me = p && p.token ? authUser_(p) : null;
  var items = readItems_();
  var info = roomConfig_();
  var rooms = readRooms_();
  var out = {
    appName: APP_NAME, orgName: orgName_(),
    itemsAvailable: items.filter(function (it) { return it.status === ITEM_STATUS.OK; }).length,
    roomName: info.room, roomFreeToday: freeHours_(ymd_(new Date()), rooms, info),
    rentDays: rentDays_(), maxPerPerson: maxPerPerson_(), location: location_(),
    roomStart: info.start, roomEnd: info.end, roomMaxPer: info.maxPer, roomMaxDay: info.maxDay, openDay: info.openDay, roomCap: info.cap,
    rentOpen: featureOpen_('물품대여 열기'), roomOpen: featureOpen_('강의실 예약 열기'),
    roomMinPeople: info.minPeople, roomMaxTwo: Math.min(info.maxTwo, info.maxPer), lateLimit: lateLimit_(), banDays: rentBanDays_()
  };
  if (me) {
    out.me = profile_(me);
    if (tokenAge_(p) > TOKEN_REFRESH_DAYS_) out.token = makeToken_(me); // 로그인 유지 기간 연장
    out.rentMine = mineOf_(me.studentId, readRentals_());
    out.roomMine = roomMineOf_(me.studentId, rooms);
    var want = (p.codes || []).slice(0, 20).map(function (c) { return String(c).replace(/[^A-Za-z0-9]/g, '').toUpperCase(); });
    out.notices = noticeBrief_();
    try { // 알림함: 오늘·내일·모레의 학과 일정
      var t0 = ymd_(new Date()), t2 = ymd_(addDays_(new Date(), 2));
      out.events = readEvents_().filter(function (e) { return e.on && e.end >= t0 && e.date <= t2; }).map(publicEvent_);
    } catch (e) { out.events = []; }
    out.answered = want.length ? readSuggestions_().filter(function (s) { return want.indexOf(s.code) >= 0 && s.status === SUGGEST_STATUS.DONE && s.answer; })
      .map(function (s) { return s.code; }) : [];
  }
  return out;
}

// ───────────────────────── 회원 · 로그인 ─────────────────────────
/*
 * [회원] 시트에 학번·이름·이메일·전화번호와 비밀번호 해시를 둔다(비밀번호 자체는 저장하지 않는다).
 * 로그인하면 서명된 토큰을 돌려준다: "학번.세션버전.서명". 서버에 따로 저장하지 않고 서명으로 확인한다.
 * 비밀번호를 바꾸면 세션버전이 올라가 예전 토큰은 모두 못 쓰게 된다.
 */
var PW_RE = /^\d{6}$/;
var SID_RE = /^\d{8}$/;

function bytesToB64_(b) { return Utilities.base64EncodeWebSafe(b).replace(/=+$/, ''); }
function legacyHash_(pw, salt) {
  var h = salt + ':' + pw;
  for (var i = 0; i < 300; i++) h = bytesToB64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + ':' + salt, Utilities.Charset.UTF_8));
  return h;
}
/*
 * V9: 비밀번호는 숫자 6자리라 시트가 통째로 새면 해시만으로도 금방 풀린다.
 * 그래서 시트에 없는 비밀 값(스크립트 속성 PW_PEPPER)을 한 번 더 섞어 'v2$…'로 저장한다. 시트만 새어서는 풀 수 없다.
 * 예전 형식(앞에 v2$ 없음)은 로그인에 성공하는 순간 새 형식으로 바꿔 둔다. PW_PEPPER를 지우면 모든 비밀번호가 안 맞게 되니 지우지 않는다.
 */
function pepper_() {
  var p = PropertiesService.getScriptProperties();
  var s = p.getProperty('PW_PEPPER');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('PW_PEPPER', s); }
  return s;
}
function pepperHash_(legacy) { return 'v2$' + bytesToB64_(Utilities.computeHmacSha256Signature(legacy, pepper_())); }
function hashPw_(pw, salt) { return pepperHash_(legacyHash_(pw, salt)); }
/** 저장된 해시와 맞는지. 예전 형식이면 upgraded에 새 해시를 담아 돌려준다 */
function verifyPw_(pw, u) {
  var legacy = legacyHash_(String(pw || ''), u.salt);
  if (u.hash.indexOf('v2$') === 0) return { ok: pepperHash_(legacy) === u.hash };
  return legacy === u.hash ? { ok: true, upgraded: pepperHash_(legacy) } : { ok: false };
}
function sessionSecret_() {
  var p = PropertiesService.getScriptProperties();
  var s = p.getProperty('SESSION_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SESSION_SECRET', s); }
  return s;
}
function sign_(text) { return bytesToB64_(Utilities.computeHmacSha256Signature(text, sessionSecret_())); }
/*
 * 토큰: "학번.세션버전.발급일(일 단위 숫자).서명". 발급 뒤 TOKEN_DAYS_일이 지나면 다시 로그인해야 한다.
 * 앱을 열 때(home) 7일 넘은 토큰은 새로 바꿔 주므로, 자주 쓰는 학우는 로그인이 풀리지 않는다.
 * V8까지의 토큰(발급일 없음)도 받아 주되, 다음에 앱을 열 때 새 토큰으로 바꾼다.
 */
var TOKEN_DAYS_ = 180, TOKEN_REFRESH_DAYS_ = 7;
function dayNo_(d) { return Math.floor((d || new Date()).getTime() / 86400000); }
function makeToken_(u) { var b = u.studentId + '.' + u.ver + '.' + dayNo_(); return b + '.' + sign_(b); }
function tokenAge_(p) {
  var t = String((p && p.token) || '').split('.');
  return t.length === 4 ? dayNo_() - Number(t[2]) : Infinity;
}

/** 토큰으로 회원을 찾는다. 안 맞으면 '다시 로그인해 주세요.' */
function authUser_(p) {
  var t = String((p && p.token) || '').split('.');
  var fail = function () { var e = userError_('다시 로그인해 주세요.'); e.auth = true; return e; };
  if ((t.length !== 3 && t.length !== 4) || !SID_RE.test(t[0])) throw fail();
  var body = t.slice(0, -1).join('.');
  if (sign_(body) !== t[t.length - 1]) throw fail();
  if (t.length === 4 && !(dayNo_() - Number(t[2]) <= TOKEN_DAYS_)) throw fail();
  var u = findUser_(t[0]);
  if (!u || String(u.ver) !== t[1]) throw fail();
  return u;
}
function isPayer_(sid, name) {
  if (!isOn_('납부자 확인')) return true;
  var sh = ss_().getSheetByName(SHEET.MEMBERS);
  if (!sh || sh.getLastRow() < 2) return false;
  return table_(SHEET.MEMBERS).rows.some(function (o) { return String(o['학번']).replace(/\D/g, '') === sid && normName_(o['이름']) === normName_(name); });
}
function profile_(u) { return { studentId: u.studentId, name: u.name, email: u.email, phone: u.phone, member: isPayer_(u.studentId, u.name) }; }
function maskEmail_(e) { var m = /^([^@]{1,2})[^@]*(@.*)$/.exec(e || ''); return m ? m[1] + '***' + m[2] : ''; }
function cleanPhone_(v) {
  var d = String(v || '').replace(/\D/g, '');
  if (!/^01\d{8,9}$/.test(d)) throw userError_('전화번호를 확인해 주세요.');
  return d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
}
function cleanEmail_(v) {
  var e = String(v || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw userError_('이메일을 확인해 주세요. 비밀번호를 잊었을 때 이 주소로 메일이 가요.');
  return e;
}
/* 가입·이메일 변경은 학교 메일(@kookmin.ac.kr)만 받는다 */
var SCHOOL_MAIL_RE = /^[^\s@]+@kookmin\.ac\.kr$/i;
function cleanSchoolEmail_(v) {
  var e = cleanEmail_(v).toLowerCase();
  if (!SCHOOL_MAIL_RE.test(e)) throw userError_('학교 메일(@kookmin.ac.kr)만 쓸 수 있어요.');
  return e;
}
function sameEmail_(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }

/**
 * 이메일 인증번호. 6자리 숫자를 메일로 보내고 10분 동안 캐시에만 둔다(시트에는 남기지 않는다).
 * purpose: 'signup'(가입, studentId 필요) | 'change'(내 정보에서 이메일 바꾸기, token 필요)
 */
var CODE_TTL_ = 600, CODE_TRIES_ = 5;
function codeKey_(purpose, sid, email) { return 'evc_' + purpose + '_' + sid + '_' + Utilities.base64EncodeWebSafe(email.toLowerCase()); }
function newCode_6_() {
  var hex = Utilities.getUuid().replace(/-/g, '');
  return String(parseInt(hex.slice(0, 12), 16) % 1000000 + 1000000).slice(1);
}
function apiEmailCode_(p) {
  var purpose = p.purpose === 'change' ? 'change' : 'signup', sid, name;
  var email = cleanSchoolEmail_(p.email);
  if (purpose === 'signup') {
    sid = String(p.studentId || '').replace(/\D/g, '');
    if (!SID_RE.test(sid)) throw userError_('학번 8자리를 확인해 주세요.');
    if (findUser_(sid)) throw userError_(ALREADY_JOINED_);
    name = String(p.name || '').trim() || '학우';
  } else {
    var u = authUser_(p);
    if (sameEmail_(u.email, email)) throw userError_('지금 쓰는 이메일과 같아요.');
    sid = u.studentId; name = u.name;
  }
  var cache = CacheService.getScriptCache(), wait = 'evw_' + sid;
  if (cache.get(wait)) throw userError_('인증번호를 방금 보냈어요. 1분 뒤 다시 받을 수 있어요.');
  var code = newCode_6_();
  cache.put(codeKey_(purpose, sid, email), JSON.stringify({ code: code, tries: 0, exp: Date.now() + CODE_TTL_ * 1000 }), CODE_TTL_);
  cache.put(wait, '1', 60);
  var sent = safeMail_(email, '[' + APP_NAME + '] 이메일 인증번호 ' + code,
    mailBody_(name + '님, 바탕화면 이메일 인증번호예요.', [{ html: '<b style="font-size:24px;letter-spacing:4px">' + code + '</b>' }],
      '10분 안에 화면에 입력해 주세요. 내가 요청하지 않았다면 이 메일은 무시해 주세요.'));
  if (!sent) throw userError_('메일을 보내지 못했어요. 잠시 뒤 다시 시도하거나 학생회에 문의해 주세요.');
  return { email: email, ttl: CODE_TTL_ };
}
/** 맞으면 지우고 통과, 틀리면 횟수를 센다 */
function checkCode_(purpose, sid, email, code) {
  var cache = CacheService.getScriptCache(), key = codeKey_(purpose, sid, email);
  var raw = cache.get(key), rec = null;
  try { rec = raw ? JSON.parse(raw) : null; } catch (e) { rec = null; }
  if (!rec || rec.exp < Date.now()) throw userError_('인증번호가 없거나 만료됐어요. 인증번호를 다시 받아 주세요.');
  if (rec.tries >= CODE_TRIES_) throw userError_('인증번호를 여러 번 틀렸어요. 인증번호를 다시 받아 주세요.');
  if (String(code || '').replace(/\D/g, '') !== rec.code) {
    rec.tries++;
    cache.put(key, JSON.stringify(rec), Math.max(1, Math.round((rec.exp - Date.now()) / 1000)));
    throw userError_('인증번호가 맞지 않아요. (' + rec.tries + '/' + CODE_TRIES_ + ')');
  }
  cache.remove(key);
}
var ALREADY_JOINED_ = '이미 가입한 학번이에요. 로그인해 주세요. 본인이 가입하지 않았다면 학생회에 문의해 주세요.';

/** payload: {studentId, name, password, email, phone, agree} → {token, user} */
function apiSignup_(p) {
  var sid = String(p.studentId || '').replace(/\D/g, '');
  var name = String(p.name || '').trim();
  if (!SID_RE.test(sid)) throw userError_('학번 8자리를 확인해 주세요.');
  if (name.length < 2 || name.length > 20) throw userError_('이름을 확인해 주세요.');
  if (!PW_RE.test(String(p.password || ''))) throw userError_('비밀번호는 숫자 6자리로 정해 주세요.');
  var email = cleanSchoolEmail_(p.email), phone = cleanPhone_(p.phone);
  if (!p.agree) throw userError_('개인정보 수집·이용에 동의해야 가입할 수 있어요.');
  if (!String(p.code || '').trim()) throw userError_('이메일 인증번호를 입력해 주세요.');
  var lock = lock_(15000);
  try {
    if (findUser_(sid)) throw userError_(ALREADY_JOINED_);
    checkCode_('signup', sid, email, p.code);
    var salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
    var now = new Date();
    table_(SHEET.USERS).append([{ '학번': sid, '이름': name, '이메일': email, '전화번호': phone, '비밀번호(암호화)': hashPw_(String(p.password), salt),
      '솔트': salt, '세션버전': 1, '가입일시': now, '마지막로그인': now }]);
    SpreadsheetApp.flush();
    var u = findUser_(sid);
    return { token: makeToken_(u), user: profile_(u) };
  } finally { lock.releaseLock(); }
}

/**
 * [회원] 한 줄 고치기: 잠근 뒤 학번으로 줄을 다시 찾아 쓴다. 회원이 없으면 null.
 * fill(u) → {열 이름: 값}. 찾은 회원의 지금 값을 보고 정한다.
 */
function updateUser_(sid, fill, ms) {
  var lock = lock_(ms || 15000);
  try {
    var t = table_(SHEET.USERS), u = readUsers_(t).filter(function (x) { return x.studentId === sid; })[0];
    if (!u) return null;
    var v = fill(u);
    Object.keys(v).forEach(function (h) { t.set(u.row, h, v[h]); });
    SpreadsheetApp.flush();
    return findUser_(sid);
  } finally { lock.releaseLock(); }
}

/** payload: {studentId, password} → {token, user}. 5번 틀리면 10분 잠금 */
function apiLogin_(p) {
  var r = checkPassword_(p);
  // 마지막 로그인 기록은 곁다리라, 사람이 몰려 잠금을 못 잡아도 로그인은 그대로 된다
  try { updateUser_(r.u.studentId, function () { return { '마지막로그인': new Date() }; }, 3000); } catch (e) { console.warn('마지막 로그인 기록 못 함: ' + e); }
  return { token: makeToken_(r.u), user: profile_(r.u) };
}
/** 학번·비밀번호 확인(5번 틀리면 10분 잠금). 맞으면 {u} */
function checkPassword_(p) {
  var sid = String(p.studentId || '').replace(/\D/g, '');
  if (!SID_RE.test(sid)) throw userError_('학번 8자리를 확인해 주세요.');
  var cache = CacheService.getScriptCache(), key = 'lgf_' + sid;
  var fails = Number(cache.get(key) || 0);
  if (fails >= 5) throw userError_('비밀번호를 5번 틀렸어요. 10분 뒤 다시 시도하거나 비밀번호를 재설정해 주세요.');
  var t = table_(SHEET.USERS);
  var u = readUsers_(t).filter(function (x) { return x.studentId === sid; })[0];
  if (!u) throw userError_('가입하지 않은 학번이에요. 처음이라면 회원가입을 해 주세요.');
  var v = verifyPw_(p.password, u);
  if (!v.ok) {
    cache.put(key, String(fails + 1), 600);
    throw userError_('비밀번호가 맞지 않아요. (' + (fails + 1) + '/5)');
  }
  cache.put(key, '0', 1);
  if (v.upgraded) { // 그 사이 비밀번호를 바꿨으면 덮어쓰지 않는다. 못 바꿔도 다음 로그인 때 다시 한다
    var old = u.hash;
    try { updateUser_(sid, function (now) { return now.hash === old ? { '비밀번호(암호화)': v.upgraded } : {}; }, 3000); } catch (e) { console.warn('비밀번호 형식 바꾸기 미룸: ' + e); }
  }
  return { u: u };
}

/** payload: {token} → 내 정보와 납부자 여부 */
function apiMe_(p) { return profile_(authUser_(p)); }

/** payload: {token, email, phone} → 연락처 바꾸기 */
function apiUpdateProfile_(p) {
  var u = authUser_(p);
  var phone = cleanPhone_(p.phone), email = u.email;
  if (!sameEmail_(p.email, u.email)) {
    email = cleanSchoolEmail_(p.email);
    if (!String(p.code || '').trim()) throw userError_('새 이메일로 받은 인증번호를 입력해 주세요.');
    checkCode_('change', u.studentId, email, p.code);
  }
  var done = updateUser_(u.studentId, function () { return { '이메일': email, '전화번호': phone }; });
  if (!done) throw userError_('회원 정보를 찾을 수 없어요.');
  return profile_(done);
}

/**
 * payload: {token, password} → 본인 탈퇴. [회원] 줄을 지운다(대여·예약 기록은 학생회 물품 관리를 위해 남는다).
 * 빌린 물품을 아직 돌려주지 않았으면 탈퇴할 수 없다(연락이 끊기지 않게).
 */
function apiWithdraw_(p) {
  var me = authUser_(p);
  var r = checkPassword_({ studentId: me.studentId, password: p.password });
  var open = readRentals_().filter(function (x) { return x.studentId === me.studentId && (x.status === RENT_STATUS.OUT || x.status === RENT_STATUS.CHECK); });
  if (open.length) throw userError_('아직 돌려주지 않은 물품이 있어요. 반납을 마친 뒤 탈퇴할 수 있어요.');
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.USERS), u = readUsers_(t).filter(function (x) { return x.studentId === me.studentId; })[0];
    if (u) t.deleteRow(u.row);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().removeAll(['lgf_' + me.studentId, 'evw_' + me.studentId]);
    return { studentId: me.studentId };
  } finally { lock.releaseLock(); }
}

/** payload: {studentId} → 가입한 이메일로 재설정 링크(30분) */
function apiForgot_(p) {
  var sid = String(p.studentId || '').replace(/\D/g, '');
  if (!SID_RE.test(sid)) throw userError_('학번 8자리를 확인해 주세요.');
  var u = findUser_(sid);
  if (!u) throw userError_('가입하지 않은 학번이에요.');
  if (!u.email) throw userError_('등록된 이메일이 없어요. 학생회에 문의해 주세요.');
  var cache = CacheService.getScriptCache();
  if (cache.get('rsw_' + sid)) throw userError_('방금 메일을 보냈어요. 1분 뒤 다시 시도해 주세요.');
  var tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  cache.put('rst_' + tok, sid, 1800);
  cache.put('rsw_' + sid, '1', 60);
  var web = webUrl_();
  var link = web ? web + '#reset-' + tok : '';
  var sent = safeMail_(u.email, '[' + APP_NAME + '] 비밀번호 재설정',
    mailBody_(u.name + '님, 비밀번호를 다시 정할 수 있는 링크예요.', [],
      (link ? '<a href="' + link + '" style="display:inline-block;background:#668485;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:700">비밀번호 다시 정하기</a><br><br>' : '') +
      '30분 동안만 열려요. 내가 요청하지 않았다면 이 메일은 무시해 주세요.'));
  if (!sent) throw userError_('메일을 보내지 못했어요. 잠시 뒤 다시 시도하거나 학생회에 문의해 주세요.');
  return { email: maskEmail_(u.email) };
}

/** payload: {reset, password} → 새 비밀번호. 예전 로그인은 모두 풀린다 */
function apiResetPw_(p) {
  var cache = CacheService.getScriptCache();
  var sid = cache.get('rst_' + String(p.reset || ''));
  if (!sid) throw userError_('링크가 만료됐어요. 비밀번호 찾기를 다시 해 주세요.');
  if (!PW_RE.test(String(p.password || ''))) throw userError_('비밀번호는 숫자 6자리로 정해 주세요.');
  var salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16), hash = hashPw_(String(p.password), salt);
  var done = updateUser_(sid, function (u) { return { '비밀번호(암호화)': hash, '솔트': salt, '세션버전': u.ver + 1 }; });
  if (!done) throw userError_('회원 정보를 찾을 수 없어요.');
  cache.put('rst_' + String(p.reset), '', 1);
  cache.put('lgf_' + sid, '0', 1);
  return { studentId: sid };
}

/**
 * 로그인한 학우 확인(토큰). anyone이 아니면 학생회비 납부자인지도 본다(물품대여).
 * 이름·전화·이메일은 [회원] 시트의 값을 쓴다.
 */
function checkPerson_(p, full, anyone) {
  var u = authUser_(p);
  if (!anyone && !isPayer_(u.studentId, u.name)) throw userError_('복지물품은 학생회비 납부자만 빌릴 수 있어요. 학생회비 납부자 명단을 확인해 주세요.');
  return { studentId: u.studentId, name: u.name, phone: u.phone, email: u.email };
}

// ───────────────────────── 물품대여 ─────────────────────────
/** 물품의 반납 기한 규칙: '당일' 0일, '익일' 1일, 'N일' N일, 비어 있으면 [설정] 대여 기간 */
function dueDays_(rule) {
  rule = String(rule || '').replace(/\s/g, '');
  if (rule === '당일') return 0;
  if (rule === '익일') return 1;
  var m = /^(\d{1,3})일?$/.exec(rule);
  return m ? Number(m[1]) : rentDays_();
}
function dueOf_(rule, now) { return endOfDay_(addDays_(now, dueDays_(rule))); }
/** 화면에 보이는 짧은 이름: 당일 반납 · 익일 반납 · 3일 대여 */
function dueLabel_(rule) {
  var n = dueDays_(rule);
  return n === 0 ? '당일 반납' : n === 1 ? '익일 반납' : n + '일 대여';
}
/** 오늘·내일이면 그렇게, 아니면 'M월 d일 (요일)' */
function dueRel_(d) {
  if (!d) return '';
  var diff = Math.round((startOfDay_(d) - startOfDay_(new Date())) / 86400000);
  return diff === 0 ? '오늘' : diff === 1 ? '내일' : '';
}

function publicRental_(r) {
  return {
    rid: r.rid, itemId: r.itemId, itemName: r.itemName, type: r.type,
    rentedAt: fmtDate_(r.rentedAt), due: fmtDate_(r.due), dueYmd: r.due ? ymd_(r.due) : '', dueRel: dueRel_(r.due), status: r.status,
    overdue: r.status === RENT_STATUS.OUT && isOverdue_(r.due), daysLate: daysLate_(r.due)
  };
}
function mineOf_(sid, rentals) {
  return rentals.filter(function (r) { return r.studentId === sid && (r.status === RENT_STATUS.OUT || r.status === RENT_STATUS.CHECK); })
    .sort(function (a, b) { return ((a.due && a.due.getTime()) || 0) - ((b.due && b.due.getTime()) || 0); })
    .map(publicRental_);
}

/** 물품 목록 + (로그인했으면) 내 대여·대여 정지·이번 학기 연체 횟수. 물품대여 화면은 이 요청 하나로 그린다. */
function apiCatalog_(p) {
  var items = readItems_();
  var rentals = readRentals_();
  var me = null;
  try { me = p && p.token ? authUser_(p) : null; } catch (e) { if (e.auth) throw e; me = null; }
  var bans = me ? readRentBans_() : [];
  var ban = me ? activeRentBan_(me.studentId, bans) : null;
  var dueById = {};
  rentals.forEach(function (r) { if (r.status === RENT_STATUS.OUT || r.status === RENT_STATUS.CHECK) dueById[r.itemId] = r.due; });
  return {
    orgName: orgName_(), location: location_(), days: rentDays_(), maxPerPerson: maxPerPerson_(),
    ban: ban ? { until: fmtYmd_(ban.end), reason: ban.reason, kind: ban.kind } : null,
    lateCount: me ? lateCount_(me.studentId, rentals, bans) : 0,
    lateLimit: lateLimit_(), banDays: rentBanDays_(),
    member: me ? isPayer_(me.studentId, me.name) : false, memberOnly: MEMBER_ONLY_TYPES_,
    mine: me ? mineOf_(me.studentId, rentals) : [],
    items: items.filter(function (it) { return it.status !== ITEM_STATUS.OFF; }).map(function (it) {
      return {
        id: it.id, type: it.type, name: it.name, desc: it.desc, dueLabel: dueLabel_(it.due),
        available: it.status === ITEM_STATUS.OK, status: it.status,
        due: dueById[it.id] ? fmtDate_(dueById[it.id]) : ''
      };
    })
  };
}

/**
 * payload: {token, itemIds:[], reports:[{itemId, kind:'missing'|'damaged', detail}]}
 * 빌리기 직전 '물품 상태가 어떤가요?' 창에서 신고한 물품은 이번 대여에서 빠지고 '점검중'이 된다.
 * 신고마다 직전 사용자를 함께 적어 두고, 학생회가 관리자 화면에서 처리한다.
 */
/* 학생회비 납부자만 빌릴 수 있는 구분. 전공서적은 교육학과 학우 누구나 빌린다 */
var MEMBER_ONLY_TYPES_ = ['복지물품'];
function apiRent_(p) {
  var who = checkPerson_(p, true, true);
  var payer = isPayer_(who.studentId, who.name);
  var itemIds = (p.itemIds || []).map(function (s) { return String(s).trim().toUpperCase(); }).filter(String);
  if (!itemIds.length) throw userError_('빌릴 물품을 골라 주세요.');
  itemIds = itemIds.filter(function (v, i, a) { return a.indexOf(v) === i; });
  var reports = cleanReports_(p.reports, itemIds);
  var rentIds = itemIds.filter(function (id) { return !reports[id]; });

  var lock = lock_(15000, '지금 사용하는 사람이 많아요. 잠시 뒤 다시 눌러 주세요.');
  try {
    var bans = readRentBans_();
    var ban = activeRentBan_(who.studentId, bans);
    if (ban) throw userError_(fmtYmd_(ban.end) + '까지 물품 대여가 정지돼 있어요. 빌린 물품 반납은 할 수 있어요.');
    var rt = table_(SHEET.RENTALS), rentals = readRentals_(rt);
    var mine = rentals.filter(function (r) {
      return r.studentId === who.studentId && (r.status === RENT_STATUS.OUT || r.status === RENT_STATUS.CHECK);
    });
    if (rentIds.length) {
      if (isOn_('연체 중 대여 막기') && mine.some(function (r) { return r.status === RENT_STATUS.OUT && isOverdue_(r.due); })) {
        throw userError_('반납 기한이 지난 물품이 있어요. 먼저 반납해 주세요.');
      }
      var max = maxPerPerson_();
      if (mine.length + rentIds.length > max) {
        throw userError_('한 사람이 동시에 ' + max + '개까지 빌릴 수 있어요. 지금 ' + mine.length + '개를 빌린 상태예요.');
      }
    }

    var it = table_(SHEET.ITEMS), items = readItems_(it), byId = {};
    items.forEach(function (x) { byId[x.id] = x; });
    itemIds.forEach(function (id) {
      var x = byId[id];
      if (!x || x.status === ITEM_STATUS.OFF) throw userError_(id + ' 물품을 찾을 수 없어요.');
      if (x.status !== ITEM_STATUS.OK) throw userError_('방금 다른 사람이 ' + x.name + '(' + id + ')을 빌렸어요.');
      if (!payer && MEMBER_ONLY_TYPES_.indexOf(x.type) >= 0) throw userError_('복지물품은 학생회비 납부자만 빌릴 수 있어요. 납부했다면 학생회에 문의해 주세요.');
    });

    var now = new Date();
    var list = rentIds.map(function (id) { var x = byId[id]; return { id: id, name: x.name, type: x.type, dueAt: dueOf_(x.due, now) }; });
    rt.append(list.map(function (x) {
      return { '대여ID': newRentalId_(now), '물품번호': x.id, '구분': x.type, '품목': x.name, '학번': who.studentId, '이름': who.name,
        '전화번호': who.phone, '이메일': who.email, '대여일시': now, '반납기한': x.dueAt, '상태': RENT_STATUS.OUT };
    }));
    list.forEach(function (x) { it.set(byId[x.id].row, '상태', ITEM_STATUS.OUT); });

    // 신고 기록 + 빠진 물품은 점검중으로
    var reported = [], rp = Object.keys(reports).length ? table_(SHEET.REPORTS) : null;
    Object.keys(reports).forEach(function (id) {
      var rep = reports[id], x = byId[id], prev = prevRental_(rentals, id);
      it.set(x.row, '상태', ITEM_STATUS.FIX);
      rp.append([{
        '신고번호': 'P' + Utilities.formatDate(now, 'Asia/Seoul', 'yyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 900 + 100),
        '신고일시': now, '물품번호': id, '품목': x.name, '신고 내용': REPORT_KIND_[rep.kind], '자세히': rep.detail,
        '신고자 학번': who.studentId, '신고자 이름': who.name,
        '직전 대여ID': prev ? prev.rid : '', '직전 사용자 학번': prev ? prev.studentId : '', '직전 사용자 이름': prev ? prev.name : '',
        '직전 사용자 전화번호': prev ? prev.phone : '', '직전 반납일시': prev ? (prev.returnOk || prev.returnReq || '') : '',
        '상태': REPORT_STATUS.OPEN }]);
      reported.push({ id: id, name: x.name, kind: rep.kind });
    });
    SpreadsheetApp.flush();

    var limit = lateLimit_(), late = lateCount_(who.studentId, rentals, bans);
    var earliest = list.length ? list.reduce(function (a, b) { return a.dueAt <= b.dueAt ? a : b; }).dueAt : null;
    if (list.length) {
      safeMail_(who.email, '[' + APP_NAME + '] ' + list.length + '개를 빌렸어요 · ' + dueText_(earliest) + '까지',
        mailBody_(who.name + '님, ' + list.length + '개를 빌렸어요.',
          list.map(function (x) { return { html: esc_(x.name) + ' (' + esc_(x.id) + ') · <b>' + dueText_(x.dueAt) + ' 23:59</b>까지' }; })
            .concat(reported.map(function (x) { return '학생회에 알린 물품: ' + x.name + ' (' + x.id + ') · ' + REPORT_KIND_[x.kind]; })),
          (location_() || '제자리') + '에 돌려놓고, 바탕화면에서 [반납하기]를 눌러 주세요.' + ruleBox_(late) + userLink_()));
    }
    if (reported.length) {
      adminNotify_('[' + APP_NAME + '] 물품 신고 ' + reported.length + '건',
        mailBody_(who.name + '(' + who.studentId + ') 님이 빌리기 전에 물품 상태를 알려 왔어요.',
          reported.map(function (x) { return x.name + ' (' + x.id + ') · ' + REPORT_KIND_[x.kind]; }),
          '관리자 화면 [물품 → 신고]에서 처리해 주세요.<br>' + adminLink_()));
    }
    return {
      items: list.map(function (x) { return { id: x.id, name: x.name, type: x.type, due: fmtDate_(x.dueAt), dueRel: dueRel_(x.dueAt) }; }),
      due: earliest ? fmtDate_(earliest) : '', dueRel: earliest ? dueRel_(earliest) : '',
      reported: reported, location: location_(), lateCount: late, lateLimit: limit, banDays: rentBanDays_()
    };
  } finally { lock.releaseLock(); }
}

/** 화면에서 온 신고를 정리한다. 고른 물품에 대한 것만 받는다. 파손은 어디가 어떻게인지 4자 이상. */
function cleanReports_(list, itemIds) {
  var out = {};
  (list || []).forEach(function (x) {
    var id = String((x && x.itemId) || '').trim().toUpperCase();
    if (itemIds.indexOf(id) < 0) return;
    var kind = x.kind === 'missing' || x.kind === 'damaged' ? x.kind : '';
    if (!kind) return;
    var detail = String(x.detail || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (kind === 'damaged' && detail.length < 4) throw userError_('어느 부분이 어떻게 파손됐는지 알려 주세요.');
    out[id] = { kind: kind, detail: detail };
  });
  return out;
}

/** 이 물품을 바로 전에 빌렸던 기록(반납이 끝난 것 중 가장 최근) */
function prevRental_(rentals, itemId) {
  return rentals.filter(function (r) {
    return r.itemId === itemId && (r.status === RENT_STATUS.DONE || r.status === RENT_STATUS.CHECK);
  }).sort(function (a, b) {
    return ((b.rentedAt && b.rentedAt.getTime()) || 0) - ((a.rentedAt && a.rentedAt.getTime()) || 0);
  })[0] || null;
}

/** payload: {token} → 반납 안 한 대여 목록 */
function apiMine_(p) {
  var who = checkPerson_(p, false, true);
  return mineOf_(who.studentId, readRentals_());
}

/** payload: {token, rentalIds:[]} → 반납 신청. 물품은 '반납확인중'이 된다. */
function apiRequestReturn_(p) {
  var who = checkPerson_(p, false, true);
  var ids = (p.rentalIds || []).map(String);
  if (!ids.length) throw userError_('반납할 물품을 골라 주세요.');
  var lock = lock_(15000, '잠시 뒤 다시 눌러 주세요.');
  try {
    var rt = table_(SHEET.RENTALS), rentals = readRentals_(rt);
    var it = table_(SHEET.ITEMS), items = readItems_(it);
    var now = new Date(), done = [];
    ids.forEach(function (rid) {
      var r = rentals.filter(function (x) { return x.rid === rid; })[0];
      if (!r || r.studentId !== who.studentId) throw userError_('본인이 빌린 물품만 반납할 수 있어요.');
      if (r.status !== RENT_STATUS.OUT) return;
      rt.set(r.row, '반납신청일시', now);
      rt.set(r.row, '상태', RENT_STATUS.CHECK);
      r.status = RENT_STATUS.CHECK; r.returnReq = now;
      var x = items.filter(function (y) { return y.id === r.itemId; })[0];
      if (x && x.status !== ITEM_STATUS.OFF) it.set(x.row, '상태', ITEM_STATUS.CHECK);
      done.push(r);
    });
    SpreadsheetApp.flush();
    if (done.length) {
      adminNotify_('[' + APP_NAME + '] 반납 확인 요청 ' + done.length + '건',
        mailBody_(who.name + '(' + who.studentId + ') 님이 반납했다고 알려 왔어요.',
          done.map(function (r) { return r.itemName + ' (' + r.itemId + ')' + (isOverdue_(r.due) ? ' · 연체' : ''); }),
          '물품이 제자리에 있는지 보고 관리자 화면에서 [확인]을 눌러 주세요.<br>' + adminLink_()));
    }
    return { count: done.length, mine: mineOf_(who.studentId, rentals) };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── 관리자 ─────────────────────────
/* 관리자 = [설정]의 '관리자 학번'에 적힌 학우. 자기 바탕화면 계정(학번·비밀번호)으로 들어온다 */
function adminSids_() {
  return String(getSetting_('관리자 학번') || '').split(/[^0-9]+/).filter(function (s) { return SID_RE.test(s); });
}
function apiAdminLogin_(p) {
  if (!adminSids_().length) throw userError_('시트 [설정]의 관리자 학번이 비어 있어요. 시트에서 먼저 적어 주세요.');
  var r = checkPassword_(p);
  if (adminSids_().indexOf(r.u.studentId) < 0) throw userError_('관리자로 등록된 학번이 아니에요. 시트 [설정]의 관리자 학번을 확인해 주세요.');
  var token = Utilities.getUuid();
  CacheService.getScriptCache().put('adm_' + token, JSON.stringify({ sid: r.u.studentId, name: r.u.name }), 6 * 60 * 60);
  return { token: token, name: r.u.name };
}

/** 관리자 토큰 확인. 관리자 학번에서 빠지면 바로 막힌다. 처리자 기록을 위해 currentAdmin_에 둔다 */
var currentAdmin_ = null;
function requireAdmin_(p) {
  var raw = p && p.token && CacheService.getScriptCache().get('adm_' + p.token), a = null;
  try { a = raw ? JSON.parse(raw) : null; } catch (e) { a = null; }
  if (!a || !a.sid || adminSids_().indexOf(a.sid) < 0) throw userError_('다시 로그인해 주세요.');
  currentAdmin_ = a;
  return a;
}
function adminLabel_() { return currentAdmin_ ? currentAdmin_.name : '관리자'; }

/* 관리기록에 남길 작업 이름 */
var ADMIN_LOG_LABEL = {
  adminConfirm: '반납 확인', adminReject: '자리에 없음', adminMarkLost: '분실 처리', adminItemStatus: '물품 상태 변경',
  adminMemo: '물품 메모', adminRemind: '반납 안내 메일', adminReport: '신고 처리', adminRentUnban: '대여 정지 해제',
  adminRoomReview: '퇴실 확인', adminRoomCancel: '예약 취소', adminRoomBan: '예약 중지', adminRoomUnban: '예약 중지 해제',
  adminSuggest: '건의 답변', adminMemberLogout: '회원 로그인 풀기', adminMemberDelete: '회원 삭제',
  adminNoticeSave: '공지 저장', adminNoticeStatus: '공지 게시·내림', adminNoticeDelete: '공지 삭제',
  adminEventSave: '일정 저장', adminEventDelete: '일정 삭제', adminEventBulk: '일정 여러 개 넣기', adminPosterSave: '이달의 캘린더 포스터', adminFaqSave: '자주 묻는 질문 저장', adminFaqDelete: '자주 묻는 질문 삭제',
  adminLinkSave: '혜택 저장', adminLinkDelete: '혜택 삭제'
};
function logAdmin_(name, p, data) {
  try {
    var target = [].concat(p.rentalIds || [], p.rentalId || [], p.rid || [], p.code || [], p.itemId || [], p.studentId || [], (data && data.id) || p.id || []).join(', ');
    var bits = [];
    if (p.status) bits.push(p.status);
    if (p.item) bits.push('물품 ' + p.item);
    if (p.ban) bits.push('직전 사용자 정지');
    if (p.result) bits.push(p.result === 'ok' ? '확인' : '원상복구 안 됨');
    if (p.text) bits.push(String(p.text).slice(0, 100));
    if (p.answer) bits.push('답변: ' + String(p.answer).slice(0, 100));
    if (p.close) bits.push('답변 없이 완료');
    if (data && data.name && name === 'adminMemberDelete') bits.push(data.name);
    if (data && data.title) bits.push((data.isNew ? '새 공지: ' : '') + String(data.title).slice(0, 60));
    if (data && data.q) bits.push(String(data.q).slice(0, 60));
    table_(SHEET.LOG).append([{ '일시': new Date(), '처리자': currentAdmin_.name, '처리자 학번': currentAdmin_.sid,
      '작업': ADMIN_LOG_LABEL[name], '대상': target, '내용': bits.join(' · ') }]);
  } catch (e) { console.error('관리기록 실패: ' + e); } // 기록이 실패해도 처리는 그대로
}

/* ── 회원 관리: 찾기 · 로그인 풀기 · 삭제(학번 선점·탈퇴 요청 처리) ── */
function adminMember_(u) {
  return { studentId: u.studentId, name: u.name, email: u.email, phone: u.phone,
    joined: fmtFullTime_(u.joined), lastLogin: fmtFullTime_(u.lastLogin) };
}
function fmtFullTime_(d) { var x = toDate_(d); return x ? Utilities.formatDate(x, 'Asia/Seoul', 'yyyy-MM-dd HH:mm') : ''; }
function apiAdminMembers_(p) {
  requireAdmin_(p);
  var q = String(p.q || '').replace(/\s+/g, '');
  if (q.length < 2) throw userError_('학번이나 이름을 두 글자 이상 적어 주세요.');
  var users = readUsers_();
  var hit = users.filter(function (u) { return u.studentId.indexOf(q) >= 0 || normName_(u.name).indexOf(q) >= 0; });
  return { total: users.length, list: hit.slice(0, 30).map(adminMember_), more: Math.max(0, hit.length - 30) };
}
function apiAdminMemberLogout_(p) {
  requireAdmin_(p);
  var sid = String(p.studentId || '');
  var u = updateUser_(sid, function (x) { return { '세션버전': x.ver + 1 }; });
  if (!u) throw userError_('회원을 찾을 수 없어요.');
  return { studentId: sid, name: u.name };
}
function apiAdminMemberDelete_(p) {
  requireAdmin_(p);
  var sid = String(p.studentId || '');
  if (String(p.confirm || '').replace(/\D/g, '') !== sid) throw userError_('지울 학번을 똑같이 적어 주세요.');
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.USERS), u = readUsers_(t).filter(function (x) { return x.studentId === sid; })[0];
    if (!u) throw userError_('회원을 찾을 수 없어요. 이미 지웠을 수 있어요.');
    t.deleteRow(u.row);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().removeAll(['lgf_' + sid, 'evw_' + sid]);
    return { studentId: sid, name: u.name };
  } finally { lock.releaseLock(); }
}

/** 물품 메모 이력: 맨 위가 최신. 줄마다 "M/d 내용" */
function memoLines_(memo) { return String(memo || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(String); }

function apiAdminData_(p) {
  requireAdmin_(p);
  var rentals = readRentals_();
  var items = readItems_(), itemById = {};
  items.forEach(function (it) { itemById[it.id] = it; });
  var open = rentals.filter(function (r) { return r.status === RENT_STATUS.OUT || r.status === RENT_STATUS.CHECK; });
  var pending = open.filter(function (r) { return r.status === RENT_STATUS.CHECK; });
  var out = open.filter(function (r) { return r.status === RENT_STATUS.OUT; });
  var overdue = out.filter(function (r) { return isOverdue_(r.due); });
  var rbans = readRentBans_(), rbanMap = {};
  rbans.filter(isActiveRentBan_).forEach(function (b) { if (!rbanMap[b.studentId] || rbanMap[b.studentId].end < b.end) rbanMap[b.studentId] = b; });
  var limit = lateLimit_();
  var withItem = function (x, itemId) {
    var it = itemById[itemId];
    x.itemStatus = it ? it.status : '';
    x.itemMemo = it ? memoLines_(it.memo).slice(0, 3) : [];
    return x;
  };
  var reports = readReports_().reverse();
  var sugs = readSuggestions_().map(adminSuggest_).reverse();
  var ssUrl = '';
  try { ssUrl = ss_().getUrl(); } catch (e) { ssUrl = ''; }
  return {
    pending: pending.map(function (r) {
      var x = withItem(adminRental_(r), r.itemId);
      var isLate = function (y) { return !!(y.due && y.returnReq && y.returnReq.getTime() > y.due.getTime()); };
      x.lateCount = lateCount_(r.studentId, rentals, rbans);
      x.late = isLate(r);
      // 확인하면 이번 학기 몇 번째 연체인지: 같은 학우의 늦은 반납이 여러 개면 신청 순서대로 1회씩 더한다
      if (x.late) x.lateNo = x.lateCount + pending.filter(function (y) { return y.studentId === r.studentId && isLate(y) && y.returnReq <= r.returnReq; }).length;
      x.bannedUntil = rbanMap[r.studentId] ? fmtYmd_(rbanMap[r.studentId].end) : '';
      return x;
    }),
    reports: {
      open: reports.filter(function (x) { return x.status !== REPORT_STATUS.DONE; }).map(function (x) { return withItem(adminReport_(x, rbanMap), x.itemId); }),
      done: reports.filter(function (x) { return x.status === REPORT_STATUS.DONE; }).slice(0, 15).map(function (x) { return adminReport_(x, rbanMap); })
    },
    rentBans: Object.keys(rbanMap).map(function (sid) {
      var b = rbanMap[sid];
      return { studentId: sid, name: b.name, start: fmtYmd_(b.start), until: fmtYmd_(b.end), kind: b.kind, reason: b.reason };
    }),
    lateLimit: limit, rentBanDays: rentBanDays_(),
    out: out.map(adminRental_),
    overdue: overdue.map(adminRental_),
    recent: rentals.filter(function (r) { return r.status === RENT_STATUS.DONE || r.status === RENT_STATUS.LOST; })
      .slice(-15).reverse().map(adminRental_),
    items: items.map(function (it) {
      return { id: it.id, type: it.type, name: it.name, status: it.status, dueLabel: dueLabel_(it.due), memo: memoLines_(it.memo).slice(0, 3) };
    }),
    rooms: adminRoomsData_(),
    suggestions: {
      open: sugs.filter(function (x) { return x.status !== SUGGEST_STATUS.DONE; }),
      done: sugs.filter(function (x) { return x.status === SUGGEST_STATUS.DONE; }).slice(0, 20),
      doneTotal: sugs.filter(function (x) { return x.status === SUGGEST_STATUS.DONE; }).length
    },
    notices: adminNotices_(),
    events: adminEvents_(), eventCategories: EVENT_CATEGORIES, posters: postersOut_(), links: adminLinks_(), faq: readFaq_(),
    memberCount: readUsers_().length,
    noticeCategories: NOTICE_CATEGORIES,
    roomName: roomConfig_().room,
    mail: mailStatus_(),
    adminNotify: isOn_('관리자 즉시 알림'),
    appUrl: webUrl_(), sheetUrl: ssUrl,
    webUrlSet: !!String(getSetting_('웹앱 주소') || '').trim(),
    adminEmailsSet: adminEmails_().length > 0,
    adminName: adminLabel_(), adminSidsSet: adminSids_().length > 0
  };
}

function adminRental_(r) {
  var x = publicRental_(r);
  x.name = r.name; x.studentId = r.studentId; x.phone = r.phone; x.email = r.email;
  x.returnReq = r.returnReq ? fmtDateTime_(r.returnReq) : '';
  x.returnOk = r.returnOk ? fmtDateTime_(r.returnOk) : '';
  x.memo = r.memo;
  return x;
}

/** 반납 확인: 물품이 제자리에 있다 */
function apiAdminConfirm_(p) {
  requireAdmin_(p);
  return closeRentals_(p.rentalIds || [], RENT_STATUS.DONE, ITEM_STATUS.OK, p.memo || '');
}

/** 반납 신청이 왔는데 물품이 없다 → 다시 대여중으로 돌리고 학우에게 알림 */
function apiAdminReject_(p) {
  requireAdmin_(p);
  var lock = lock_(15000);
  try {
    var rt = table_(SHEET.RENTALS), rentals = readRentals_(rt);
    var it = table_(SHEET.ITEMS), items = readItems_(it);
    var n = 0;
    (p.rentalIds || []).forEach(function (rid) {
      var r = rentals.filter(function (x) { return x.rid === String(rid); })[0];
      if (!r || r.status !== RENT_STATUS.CHECK) return;
      rt.set(r.row, '상태', RENT_STATUS.OUT);
      rt.set(r.row, '반납신청일시', '');
      rt.set(r.row, '메모', appendMemo_(r.memo, '반납 신청했으나 물품 확인 안 됨'));
      var x = items.filter(function (y) { return y.id === r.itemId; })[0];
      if (x && x.status !== ITEM_STATUS.OFF) it.set(x.row, '상태', ITEM_STATUS.OUT);
      safeMail_(r.email, '[' + APP_NAME + '] 반납이 확인되지 않았어요',
        mailBody_(r.name + '님, ' + r.itemName + '(' + r.itemId + ')이 제자리에 없어 반납이 확인되지 않았어요.',
          [], '물품을 ' + (location_() || '제자리') + '에 두고 바탕화면에서 다시 [반납하기]를 눌러 주세요.' + userLink_()));
      n++;
    });
    SpreadsheetApp.flush();
    return { count: n };
  } finally { lock.releaseLock(); }
}

function apiAdminMarkLost_(p) {
  requireAdmin_(p);
  return closeRentals_(p.rentalIds || [], RENT_STATUS.LOST, ITEM_STATUS.OFF, '분실 처리');
}

function apiAdminItemStatus_(p) {
  requireAdmin_(p);
  var allowed = [ITEM_STATUS.OK, ITEM_STATUS.OFF];
  if (allowed.indexOf(p.status) < 0) throw userError_('바꿀 수 없는 상태예요.');
  var lock = lock_(15000);
  try {
  var t = table_(SHEET.ITEMS);
  var it = readItems_(t).filter(function (x) { return x.id === String(p.itemId); })[0];
  if (!it) throw userError_('물품을 찾을 수 없어요.');
  if (it.status === ITEM_STATUS.OUT || it.status === ITEM_STATUS.CHECK) throw userError_('대여 중인 물품은 반납 처리 뒤에 바꿔 주세요.');
  t.set(it.row, '상태', p.status);
  SpreadsheetApp.flush();
  return { id: it.id, status: p.status };
  } finally { lock.releaseLock(); }
}

/** payload: {token, itemId, text} — 물품 메모 이력 맨 위에 "M/d 내용"을 더한다 */
function apiAdminMemo_(p) {
  requireAdmin_(p);
  var text = String(p.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!text) throw userError_('메모를 적어 주세요.');
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.ITEMS);
    var it = readItems_(t).filter(function (x) { return x.id === String(p.itemId || '').toUpperCase(); })[0];
    if (!it) throw userError_('물품을 찾을 수 없어요.');
    var memo = addItemMemo_(t, it, text);
    SpreadsheetApp.flush();
    return { itemId: it.id, memo: memoLines_(memo).slice(0, 3) };
  } finally { lock.releaseLock(); }
}
function addItemMemo_(t, it, text) {
  var memo = [Utilities.formatDate(new Date(), 'Asia/Seoul', 'M/d') + ' ' + text].concat(memoLines_(it.memo)).join('\n').slice(0, 3000);
  t.set(it.row, '메모', memo);
  it.memo = memo;
  return memo;
}

function apiAdminRemind_(p) {
  requireAdmin_(p);
  var t = table_(SHEET.RENTALS);
  var r = readRentals_(t).filter(function (x) { return x.rid === String(p.rentalId); })[0];
  if (!r) throw userError_('대여 기록을 찾을 수 없어요.');
  if (!r.email) throw userError_('이 학우는 이메일이 없어요. 전화로 연락해 주세요: ' + r.phone);
  sendOverdueMail_(r);
  t.set(r.row, '연체알림', new Date());
  return { sent: true };
}

function closeRentals_(ids, rentStatus, itemStatus, memo) {
  var lock = lock_(15000);
  try {
    var rt = table_(SHEET.RENTALS), rentals = readRentals_(rt);
    var it = table_(SHEET.ITEMS), items = readItems_(it);
    var now = new Date(), n = 0, late = {}, lostList = [];
    ids.forEach(function (rid) {
      var r = rentals.filter(function (x) { return x.rid === String(rid); })[0];
      if (!r || (r.status !== RENT_STATUS.OUT && r.status !== RENT_STATUS.CHECK)) return;
      rt.set(r.row, '상태', rentStatus);
      rt.set(r.row, '반납확인일시', now);
      rt.set(r.row, '처리자', adminLabel_());
      if (memo) rt.set(r.row, '메모', appendMemo_(r.memo, memo));
      r.status = rentStatus; r.returnOk = now;
      var x = items.filter(function (y) { return y.id === r.itemId; })[0];
      // 대여 중에 시트에서 '사용중지'로 바꿔 둔 물품은 반납을 확인해도 그대로 둔다
      if (x && !(rentStatus === RENT_STATUS.DONE && x.status === ITEM_STATUS.OFF)) it.set(x.row, '상태', itemStatus);
      if (rentStatus === RENT_STATUS.DONE) {
        safeMail_(r.email, '[' + APP_NAME + '] 반납이 끝났어요',
          mailBody_(r.name + '님, ' + r.itemName + '(' + r.itemId + ') 반납이 확인됐어요. 고마워요!', [], ''));
        var at = r.returnReq || now; // 학우가 [반납하기]를 누른 때 기준. 직접 반납 처리면 지금
        if (r.due && at.getTime() > r.due.getTime()) late[r.studentId] = r;
      }
      if (rentStatus === RENT_STATUS.LOST) lostList.push(r);
      n++;
    });
    SpreadsheetApp.flush();
    // 패널티: 이번 학기 연체 반납이 기준 횟수가 되면 정지, 분실은 바로 정지
    var banned = [], limit = lateLimit_();
    Object.keys(late).forEach(function (sid) {
      var c = lateCount_(sid, rentals, readRentBans_());
      if (c >= limit) banned.push(addRentBan_(personOf_(late[sid]), '연체', '이번 학기 연체 ' + c + '회'));
    });
    lostList.forEach(function (r) { banned.push(addRentBan_(personOf_(r), '분실', r.itemName + '(' + r.itemId + ') 분실')); });
    SpreadsheetApp.flush();
    return { count: n, banned: banned };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── 물품 신고 · 대여 정지 ─────────────────────────
function rentBanDays_() { var n = Math.floor(num_('대여 정지 기간(일)', 7)); return n >= 1 ? Math.min(n, 365) : 7; }
function lateLimit_() { var n = Math.floor(num_('연체 정지 기준(회)', 3)); return n >= 1 ? n : 3; }

function isActiveRentBan_(b) { return b.status === '정지' && b.end >= ymd_(new Date()); }
function activeRentBan_(sid, bans) {
  return (bans || readRentBans_()).filter(function (b) { return b.studentId === sid && isActiveRentBan_(b); })
    .sort(function (a, b) { return b.end.localeCompare(a.end); })[0] || null;
}

/** 이번 학기 시작: 3월 1일 또는 9월 1일 (1·2월은 지난해 2학기) */
function semesterStart_(now) {
  var y = now.getFullYear(), m = now.getMonth() + 1;
  if (m >= 9) return new Date(y, 8, 1);
  if (m >= 3) return new Date(y, 2, 1);
  return new Date(y - 1, 8, 1);
}
/** 반납 신청(없으면 반납 확인) 시각이 기한을 넘긴 반납 */
function returnedLate_(r) {
  var at = r.returnReq || r.returnOk;
  return r.status === RENT_STATUS.DONE && !!r.due && !!at && at.getTime() > r.due.getTime();
}
/** 이번 학기 연체 반납 횟수. 연체로 정지된 적이 있으면 그 뒤부터 센다. */
function lateCount_(sid, rentals, bans) {
  var since = semesterStart_(new Date()).getTime();
  bans.forEach(function (b) {
    if (b.studentId === sid && b.kind === '연체' && b.at && b.at.getTime() > since) since = b.at.getTime();
  });
  return rentals.filter(function (r) {
    return r.studentId === sid && returnedLate_(r) && r.returnOk && r.returnOk.getTime() > since;
  }).length;
}

function personOf_(r) {
  var u = findUser_(r.studentId);
  return { studentId: r.studentId, name: (u && u.name) || r.name, email: (u && u.email) || r.email || '' };
}

/** 대여 정지를 건다. 이미 정지 중이면 더 늦은 날까지로 늘린다. 학우에게 메일. */
function addRentBan_(who, kind, reason) {
  var days = rentBanDays_(), now = new Date();
  var start = ymd_(now), end = ymd_(addDays_(now, days - 1));
  var cur = activeRentBan_(who.studentId);
  if (cur && cur.end > end) end = cur.end;
  table_(SHEET.RBANS).append([{ '학번': who.studentId, '이름': who.name, '시작일': start, '종료일': end, '구분': kind, '사유': reason, '상태': '정지', '처리일시': now }]);
  SpreadsheetApp.flush();
  safeMail_(who.email, '[' + APP_NAME + '] 물품 대여가 ' + fmtYmd_(end) + '까지 정지됐어요',
    mailBody_((who.name || '학우') + '님, 물품 대여가 ' + fmtYmd_(end) + '까지 정지됐어요.', ['사유: ' + reason],
      '정지 기간에도 빌린 물품 반납은 할 수 있어요. 궁금한 점은 학생회에 문의해 주세요.' + userLink_()));
  return { studentId: who.studentId, name: who.name, kind: kind, until: fmtYmd_(end) };
}

function adminReport_(x, banMap) {
  return { code: x.code, at: fmtDateTime_(x.at), itemId: x.itemId, itemName: x.itemName, kind: x.kind, detail: x.detail,
    studentId: x.sid, name: x.name, prevSid: x.prevSid, prevName: x.prevName, prevPhone: x.prevPhone, prevAt: x.prevAt ? fmtDateTime_(x.prevAt) : '',
    prevBannedUntil: banMap[x.prevSid] ? fmtYmd_(banMap[x.prevSid].end) : '',
    status: x.status, itemResult: x.itemResult, banResult: x.banResult, doneAt: x.doneAt ? fmtDateTime_(x.doneAt) : '', memo: x.memo };
}

/**
 * payload: {token, code, item:'대여가능'|'사용중지', ban:true|false, memo}
 * 신고 카드 한 장으로 끝낸다: 물품 상태를 바꾸고, 필요하면 직전 사용자를 정지한다.
 */
function apiAdminReport_(p) {
  requireAdmin_(p);
  var itemStatus = p.item === ITEM_STATUS.OFF ? ITEM_STATUS.OFF : p.item === ITEM_STATUS.OK ? ITEM_STATUS.OK : '';
  if (!itemStatus) throw userError_('물품을 사용 중지할지, 대여 가능으로 돌릴지 골라 주세요.');
  var lock = lock_(15000);
  try {
    var rp = table_(SHEET.REPORTS);
    var x = readReports_(rp).filter(function (r) { return r.code === String(p.code || ''); })[0];
    if (!x) throw userError_('신고를 찾을 수 없어요.');
    if (x.status === REPORT_STATUS.DONE) throw userError_('이미 처리한 신고예요.');
    var ban = p.ban === true, res = { code: x.code, item: itemStatus };
    if (ban && !x.prevSid) throw userError_('직전 사용자 기록이 없어 정지할 수 없어요.');

    var it = table_(SHEET.ITEMS), item = readItems_(it).filter(function (y) { return y.id === x.itemId; })[0];
    if (item) {
      if (item.status === ITEM_STATUS.OUT || item.status === ITEM_STATUS.CHECK) throw userError_('지금 대여 중인 물품이에요. 반납 처리 뒤에 바꿔 주세요.');
      it.set(item.row, '상태', itemStatus);
      addItemMemo_(it, item, (x.kind === '없어요' ? '없어요' : '파손') + ' 신고 확인 → ' + itemStatus + (ban ? ' · 직전 사용자 정지' : ''));
    }
    if (ban) {
      var prev = readRentals_().filter(function (r) { return r.rid === x.prevRid; })[0];
      var who = personOf_(prev || { studentId: x.prevSid, name: x.prevName, email: '' });
      var what = x.kind === '없어요' ? '분실' : '파손';
      res.ban = addRentBan_(who, what, x.itemName + '(' + x.itemId + ') ' + what + ' 확인');
    }
    rp.set(x.row, '상태', REPORT_STATUS.DONE);
    rp.set(x.row, '물품 처리', itemStatus === ITEM_STATUS.OK ? '대여 가능' : '사용 중지');
    rp.set(x.row, '직전 사용자 정지', ban ? '정지함' : (x.prevSid ? '정지 안 함' : '기록 없음'));
    rp.set(x.row, '처리일시', new Date());
    var memo = String(p.memo || '').trim().slice(0, 100);
    if (memo) rp.set(x.row, '메모', appendMemo_(x.memo, memo));
    SpreadsheetApp.flush();
    return res;
  } finally { lock.releaseLock(); }
}

/** payload: {token, studentId} — 대여 정지를 푼다 */
function apiAdminRentUnban_(p) {
  requireAdmin_(p);
  var sid = String(p.studentId || '').replace(/\D/g, '');
  var lock = lock_(15000);
  try {
  var t = table_(SHEET.RBANS), n = 0;
  readRentBans_().forEach(function (b) {
    if (b.studentId === sid && isActiveRentBan_(b)) { t.set(b.row, '상태', '해제'); t.set(b.row, '처리일시', new Date()); n++; }
  });
  if (!n) throw userError_('대여가 정지된 학우가 아니에요.');
  SpreadsheetApp.flush();
  return { studentId: sid };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── 강의실 예약 ─────────────────────────
function roomConfig_() {
  var start = Math.max(0, Math.min(23, Math.floor(num_('예약 시작 시각', 9))));
  var end = Math.max(start + 1, Math.min(24, Math.floor(num_('예약 종료 시각', 22))));
  return {
    room: String(getSetting_('강의실 이름') || '강의실'), start: start, end: end,
    maxPer: Math.max(1, Math.floor(num_('1회 최대 예약(시간)', 3))),
    maxDay: Math.max(1, Math.floor(num_('1인 하루 최대(시간)', 3))),
    minPeople: Math.max(1, Math.floor(num_('최소 사용 인원', 2))),
    maxTwo: Math.max(1, Math.floor(num_('2인 최대 예약(시간)', 2))),
    cap: Math.max(1, Math.floor(num_('강의실 정원', 30))),
    weekend: isOn_('주말 예약'),
    openDay: Math.max(1, Math.min(28, Math.floor(num_('다음 달 예약 오픈일', 1)))),
    entry: String(getSetting_('출입 안내') || ''), exit: String(getSetting_('퇴실 안내') || '')
  };
}

/** 예약할 수 있는 마지막 날짜(yyyy-MM-dd)와 다음 오픈 안내 문구 */
function roomWindow_(cfg, now) {
  var t = ymd_(now).split('-').map(Number); // [y, m, d]
  var open = t[2] >= cfg.openDay;            // 이번 달 오픈일이 지났으면 다음 달까지 열림
  var last = open ? new Date(t[0], t[1] + 1, 0) : new Date(t[0], t[1], 0);
  var mm = function (k) { return ((k - 1) % 12 + 12) % 12 + 1; };
  var note = open
    ? mm(t[1] + 2) + '월 예약은 ' + mm(t[1] + 1) + '월 ' + cfg.openDay + '일에 열려요'
    : mm(t[1] + 1) + '월 예약은 ' + t[1] + '월 ' + cfg.openDay + '일에 열려요';
  return { from: ymd_(now), to: ymd_(last), note: note };
}

function isLiveRoom_(r) { return r.status !== ROOM_STATUS.CANCEL; }
function roomStartAt_(r) { return dateAt_(r.date, r.start); }
function roomEndAt_(r) { return dateAt_(r.date, r.end); }
/** 사진을 내지 않은 채 끝난 예약 */
function isNoPhoto_(r) { return r.status === ROOM_STATUS.OK && new Date().getTime() >= roomEndAt_(r).getTime(); }

/** date 하루 중 지금 예약 가능한 빈 시간 수 */
function freeHours_(date, rooms, cfg) {
  if (!cfg.weekend && isWeekend_(date)) return 0;
  var taken = {};
  rooms.forEach(function (r) { if (r.date === date && isLiveRoom_(r)) for (var h = r.start; h < r.end; h++) taken[h] = true; });
  var now = new Date().getTime(), n = 0;
  for (var h = cfg.start; h < cfg.end; h++) if (!taken[h] && dateAt_(date, h + 1).getTime() > now) n++;
  return n;
}

function apiRoomInfo_() {
  var cfg = roomConfig_();
  var now = new Date();
  var win = roomWindow_(cfg, now);
  var booked = readRooms_().filter(function (r) { return isLiveRoom_(r) && r.date >= win.from && r.date <= win.to; })
    .map(function (r) { return { date: r.date, start: r.start, end: r.end }; });
  return {
    room: cfg.room, start: cfg.start, end: cfg.end, maxPer: cfg.maxPer, maxDay: cfg.maxDay, weekend: cfg.weekend, cap: cfg.cap,
    minPeople: cfg.minPeople, maxTwo: Math.min(cfg.maxTwo, cfg.maxPer),
    today: win.from, until: win.to, openNote: win.note, nowHour: Number(Utilities.formatDate(now, 'Asia/Seoul', 'H')),
    nowMin: Number(Utilities.formatDate(now, 'Asia/Seoul', 'm')),
    entry: cfg.entry, exit: cfg.exit, booked: booked, originals: originalPhotos_()
  };
}

/** payload: {token, date:'2026-11-03', start:10, end:12, people:4, purpose} */
function apiRoomBook_(p) {
  var who = checkPerson_(p, true, true);
  var ban = activeBan_(who.studentId);
  if (ban) throw userError_(fmtYmd_(ban.end) + '까지 강의실 예약이 중지돼 있어요. 궁금한 점은 학생회에 문의해 주세요.');
  var cfg = roomConfig_();
  var date = String(p.date || '');
  var start = Number(p.start), end = Number(p.end);
  var purpose = String(p.purpose || '').trim().slice(0, 60);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw userError_('날짜를 골라 주세요.');
  if (!(start % 1 === 0 && end % 1 === 0 && start < end)) throw userError_('시간을 골라 주세요.');
  if (start < cfg.start || end > cfg.end) throw userError_(pad2_(cfg.start) + ':00~' + pad2_(cfg.end) + ':00 사이로 골라 주세요.');
  var people = Number(p.people);
  if (!(people % 1 === 0 && people >= 1)) throw userError_('사용 인원을 적어 주세요.');
  if (people < cfg.minPeople) throw userError_('강의실은 팀 활동용이라 ' + cfg.minPeople + '명부터 예약할 수 있어요.');
  if (people > cfg.cap) throw userError_('이 강의실은 ' + cfg.cap + '명까지 쓸 수 있어요.');
  // 2명이면 하루 2시간까지, 3명 이상이면 한 번에 3시간까지
  var small = people <= 2, maxTwo = Math.min(cfg.maxTwo, cfg.maxPer);
  if (small && end - start > maxTwo) throw userError_('2명이면 ' + maxTwo + '시간까지 예약할 수 있어요. 3명 이상이면 ' + cfg.maxPer + '시간까지 돼요.');
  if (end - start > cfg.maxPer) throw userError_('한 번에 ' + cfg.maxPer + '시간까지 예약할 수 있어요.');

  var lock = lock_(15000, '지금 예약하는 사람이 많아요. 잠시 뒤 다시 눌러 주세요.');
  try {
    var now = new Date();
    var win = roomWindow_(cfg, now);
    if (date < win.from) throw userError_('지난 날짜는 예약할 수 없어요.');
    if (date > win.to) throw userError_('아직 열리지 않은 날짜예요. ' + win.note + '.');
    if (!cfg.weekend && isWeekend_(date)) throw userError_('주말에는 예약할 수 없어요.');
    if (dateAt_(date, start + 1).getTime() <= now.getTime()) throw userError_('이미 지난 시간이에요. 다른 시간을 골라 주세요.');

    var t = table_(SHEET.ROOMS), rooms = readRooms_(t);
    var clash = rooms.filter(function (r) { return isLiveRoom_(r) && r.date === date && r.start < end && start < r.end; })[0];
    if (clash) throw userError_('방금 다른 사람이 ' + pad2_(clash.start) + ':00~' + pad2_(clash.end) + ':00을 예약했어요. 다른 시간을 골라 주세요.');
    var mineToday = rooms.filter(function (r) { return isLiveRoom_(r) && r.date === date && r.studentId === who.studentId; });
    var used = mineToday.reduce(function (s, r) { return s + (r.end - r.start); }, 0);
    if (used + (end - start) > cfg.maxDay) {
      throw userError_('한 사람이 하루에 ' + cfg.maxDay + '시간까지 예약할 수 있어요. 이 날 이미 ' + used + '시간을 예약했어요.');
    }
    if (small) {
      var usedSmall = mineToday.filter(function (r) { return r.people <= 2; }).reduce(function (s, r) { return s + (r.end - r.start); }, 0);
      if (usedSmall + (end - start) > maxTwo) {
        throw userError_('2명 예약은 하루 ' + maxTwo + '시간까지예요. 이 날 이미 2명으로 ' + usedSmall + '시간을 예약했어요.');
      }
    }

    var rid = 'K' + Utilities.formatDate(now, 'Asia/Seoul', 'yyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 900 + 100);
    t.append([{ '예약ID': rid, '날짜': date, '시작': start, '끝': end, '시간': end - start, '학번': who.studentId, '이름': who.name,
      '전화번호': who.phone, '이메일': who.email, '사용 목적': purpose, '상태': ROOM_STATUS.OK, '예약일시': now, '인원': people }]);
    SpreadsheetApp.flush();

    var when = fmtYmd_(date) + ' ' + timeRange_(start, end);
    safeMail_(who.email, '[' + APP_NAME + '] ' + cfg.room + ' 예약이 확정됐어요',
      mailBody_(who.name + '님, ' + cfg.room + ' 예약이 확정됐어요.', [{ html: '<b>' + esc_(when) + '</b> · ' + people + '명' + (purpose ? ' · ' + esc_(purpose) : '') }],
        esc_(cfg.entry) + '<br>쓰고 난 뒤에는 원래 상태로 정리하고, 바탕화면의 [내 예약]에서 강의실 사진을 올려 주세요.' + userLink_()));
    return { rid: rid, room: cfg.room, date: date, dateLabel: fmtYmd_(date), time: timeRange_(start, end), people: people, entry: cfg.entry };
  } finally { lock.releaseLock(); }
}

function roomMineOf_(sid, rooms) {
  var since = ymd_(addDays_(new Date(), -14));
  return rooms.filter(function (r) { return r.studentId === sid && isLiveRoom_(r) && r.date >= since; })
    .sort(function (a, b) { return (a.date + pad2_(a.start)).localeCompare(b.date + pad2_(b.start)); })
    .map(publicRoom_);
}
/** payload: {token} → 최근 2주와 앞으로의 예약 */
function apiRoomMine_(p) {
  var who = checkPerson_(p, false, true);
  return roomMineOf_(who.studentId, readRooms_());
}

function publicRoom_(r) {
  var now = new Date().getTime();
  var started = now >= roomStartAt_(r).getTime(), ended = now >= roomEndAt_(r).getTime();
  return {
    rid: r.rid, date: r.date, dateLabel: fmtYmd_(r.date), start: r.start, end: r.end, time: timeRange_(r.start, r.end),
    status: r.status, purpose: r.purpose, people: r.people, started: started, ended: ended,
    canCancel: r.status === ROOM_STATUS.OK && !started,
    canCheckout: r.status === ROOM_STATUS.OK && started,
    noPhoto: isNoPhoto_(r), photoCount: r.photos.length
  };
}

function ownRoom_(p, t) {
  var who = checkPerson_(p, false, true);
  var r = readRooms_(t).filter(function (x) { return x.rid === String(p.rid || ''); })[0];
  if (!r || r.studentId !== who.studentId) throw userError_('본인 예약만 바꿀 수 있어요.');
  return r;
}

/** payload: {token, rid} */
function apiRoomCancel_(p) {
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.ROOMS), r = ownRoom_(p, t);
    if (r.status !== ROOM_STATUS.OK) throw userError_('취소할 수 없는 예약이에요.');
    if (new Date().getTime() >= roomStartAt_(r).getTime()) throw userError_('이미 시작한 예약은 취소할 수 없어요.');
    t.set(r.row, '상태', ROOM_STATUS.CANCEL);
    t.set(r.row, '메모', appendMemo_(r.memo, '본인 취소'));
    SpreadsheetApp.flush();
    return { rid: r.rid, roomMine: roomMineOf_(r.studentId, readRooms_()) };
  } finally { lock.releaseLock(); }
}

/** payload: {token, rid, photos:['data:image/jpeg;base64,...', ...]} — 1~3장 */
function apiRoomCheckout_(p) {
  var photos = (p.photos || []).filter(String);
  if (photos.length < 1) throw userError_('강의실 사진을 1장 이상 올려 주세요.');
  if (photos.length > 3) throw userError_('사진은 3장까지 올릴 수 있어요.');
  var blobs = photos.map(function (d, i) {
    var m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(d));
    if (!m) throw userError_('사진 파일을 읽을 수 없어요. 다시 골라 주세요.');
    if (m[3].length > 7000000) throw userError_('사진이 너무 커요. 다시 골라 주세요.');
    return { mime: m[1], ext: m[2] === 'jpeg' ? 'jpg' : m[2], data: m[3], i: i };
  });
  var lock = lock_(20000);
  try {
    var t = table_(SHEET.ROOMS), r = ownRoom_(p, t);
    if (r.status !== ROOM_STATUS.OK) throw userError_('이미 퇴실 사진을 올렸어요.');
    if (new Date().getTime() < roomStartAt_(r).getTime()) throw userError_('예약 시간이 시작된 뒤에 올려 주세요.');
    var folder = photoFolder_('퇴실 사진 폴더 ID');
    var ids = blobs.map(function (b) {
      var name = r.date + ' ' + pad2_(r.start) + '시 ' + r.name + ' ' + (b.i + 1) + '.' + b.ext;
      return folder.createFile(Utilities.newBlob(Utilities.base64Decode(b.data), b.mime, name)).getId();
    });
    t.set(r.row, '상태', ROOM_STATUS.OUT);
    t.set(r.row, '퇴실일시', new Date());
    t.set(r.row, '퇴실사진', ids.join('\n'));
    SpreadsheetApp.flush();
    adminNotify_('[' + APP_NAME + '] 퇴실 확인 요청 · ' + fmtYmd_(r.date) + ' ' + timeRange_(r.start, r.end),
      mailBody_(r.name + '(' + r.studentId + ') 님이 ' + roomConfig_().room + '에서 퇴실했어요.',
        ids.map(function (id, i) { return '사진 ' + (i + 1) + ': ' + driveView_(id); }),
        '사진과 강의실 상태를 보고 관리자 화면에서 [확인]을 눌러 주세요.<br>' + adminLink_()));
    return { rid: r.rid, count: ids.length };
  } finally { lock.releaseLock(); }
}

/** [설정]의 폴더 ID로 드라이브 폴더를 연다 */
function photoFolder_(key) {
  var id = String(getSetting_(key) || '').trim();
  if (!id) throw userError_('사진 폴더가 아직 준비되지 않았어요. 학생회에 알려 주세요.');
  try { return DriveApp.getFolderById(id); } catch (e) { throw userError_('사진 폴더를 열 수 없어요. 학생회에 알려 주세요.'); }
}

/** 원본 사진 폴더의 이미지 목록. 10분 동안 기억해 둔다. */
function originalPhotos_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('orig_photos');
  if (hit) { try { return JSON.parse(hit); } catch (e) { } }
  var out = [];
  try {
    var it = photoFolder_('원본 사진 폴더 ID').getFiles();
    var files = [];
    while (it.hasNext()) files.push(it.next());
    files.filter(function (f) { return /^image\//.test(f.getMimeType()); })
      .sort(function (a, b) { return a.getName().localeCompare(b.getName()); })
      .slice(0, 12).forEach(function (f) {
        // 학우 화면에서 보이도록 '링크가 있는 사람 보기'로 연다(원본 사진만)
        try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
        out.push({ name: f.getName().replace(/\.[^.]+$/, ''), url: driveThumb_(f.getId()) });
      });
  } catch (e) { out = []; }
  cache.put('orig_photos', JSON.stringify(out), 600);
  return out;
}

function driveThumb_(id) { return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1600'; }
function driveView_(id) { return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view'; }

function adminRoom_(r, warns, bans) {
  var x = publicRoom_(r);
  var b = bans && bans[r.studentId];
  x.bannedUntil = b ? fmtYmd_(b.end) : '';
  x.name = r.name; x.studentId = r.studentId; x.phone = r.phone; x.email = r.email; x.memo = r.memo;
  x.outAt = r.outAt ? fmtDateTime_(r.outAt) : '';
  x.photos = r.photos.map(function (id) { return { view: driveView_(id), thumb: driveThumb_(id) }; });
  x.warnCount = warns[r.studentId] || 0;
  return x;
}

/** 학번별 경고 수: '원상복구 안 됨' + 사진 없이 끝난 예약 */
function roomWarnCounts_(rooms) {
  var w = {};
  rooms.forEach(function (r) { if (r.status === ROOM_STATUS.WARN || isNoPhoto_(r)) w[r.studentId] = (w[r.studentId] || 0) + 1; });
  return w;
}

function adminRoomsData_() {
  var rooms = readRooms_();
  var warns = roomWarnCounts_(rooms);
  var now = new Date().getTime();
  var key = function (r) { return r.date + pad2_(r.start); };
  var active = readBans_().filter(isActiveBan_);
  var banMap = {};
  active.forEach(function (b) { banMap[b.studentId] = b; });
  var map = function (list) { return list.map(function (r) { return adminRoom_(r, warns, banMap); }); };
  return {
    upcoming: map(rooms.filter(function (r) { return r.status === ROOM_STATUS.OK && roomEndAt_(r).getTime() > now; })
      .sort(function (a, b) { return key(a).localeCompare(key(b)); })),
    toCheck: map(rooms.filter(function (r) { return r.status === ROOM_STATUS.OUT; })),
    noPhoto: map(rooms.filter(isNoPhoto_).sort(function (a, b) { return key(b).localeCompare(key(a)); })),
    recent: map(rooms.filter(function (r) { return r.status === ROOM_STATUS.DONE || r.status === ROOM_STATUS.WARN; })
      .sort(function (a, b) { return key(b).localeCompare(key(a)); }).slice(0, 20)),
    bans: active.map(function (b) {
      return { studentId: b.studentId, name: b.name, start: fmtYmd_(b.start), until: fmtYmd_(b.end), reason: b.reason, warnCount: warns[b.studentId] || 0 };
    }),
    banDays: banDays_()
  };
}

/** payload: {token, rid, result:'ok'|'warn', memo} — 퇴실 확인. 사진 없이 끝난 예약에도 쓸 수 있다. */
function apiAdminRoomReview_(p) {
  requireAdmin_(p);
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.ROOMS);
    var r = readRooms_(t).filter(function (x) { return x.rid === String(p.rid || ''); })[0];
    if (!r) throw userError_('예약을 찾을 수 없어요.');
    if (!(r.status === ROOM_STATUS.OUT || isNoPhoto_(r) || r.status === ROOM_STATUS.DONE || r.status === ROOM_STATUS.WARN)) {
      throw userError_('아직 끝나지 않은 예약이에요.');
    }
    var warn = p.result === 'warn';
    t.set(r.row, '상태', warn ? ROOM_STATUS.WARN : ROOM_STATUS.DONE);
    t.set(r.row, '확인일시', new Date());
    var note = warn ? '원상복구 안 됨' : (r.photos.length ? '' : '사진 없이 확인');
    var memo = [note, String(p.memo || '').trim()].filter(String).join(' · ');
    if (memo) t.set(r.row, '메모', appendMemo_(r.memo, memo));
    SpreadsheetApp.flush();
    return { rid: r.rid, status: warn ? ROOM_STATUS.WARN : ROOM_STATUS.DONE };
  } finally { lock.releaseLock(); }
}

/** payload: {token, rid, memo} — 학생회 사정으로 예약 취소. 학우에게 메일이 간다. */
function apiAdminRoomCancel_(p) {
  requireAdmin_(p);
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.ROOMS);
    var r = readRooms_(t).filter(function (x) { return x.rid === String(p.rid || ''); })[0];
    if (!r || r.status !== ROOM_STATUS.OK) throw userError_('취소할 수 없는 예약이에요.');
    t.set(r.row, '상태', ROOM_STATUS.CANCEL);
    t.set(r.row, '메모', appendMemo_(r.memo, '관리자 취소' + (p.memo ? ' · ' + p.memo : '')));
    SpreadsheetApp.flush();
    safeMail_(r.email, '[' + APP_NAME + '] 강의실 예약이 취소됐어요',
      mailBody_(r.name + '님, ' + fmtYmd_(r.date) + ' ' + timeRange_(r.start, r.end) + ' 예약이 학생회 사정으로 취소됐어요.',
        p.memo ? ['사유: ' + p.memo] : [], '불편을 드려 죄송해요. 다른 시간으로 다시 예약해 주세요.' + userLink_()));
    return { rid: r.rid };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── 강의실 예약 중지 ─────────────────────────
function banDays_() { var n = Math.floor(num_('예약 중지 기간(일)', 7)); return n >= 1 ? Math.min(n, 365) : 7; }
function isActiveBan_(b) { return b.status === '중지' && b.end >= ymd_(new Date()); }
function activeBan_(studentId) {
  return readBans_().filter(function (b) { return b.studentId === studentId && isActiveBan_(b); })
    .sort(function (a, b) { return b.end.localeCompare(a.end); })[0] || null;
}

/**
 * payload: {token, studentId, name, reason} — 오늘부터 [예약 중지 기간(일)]만큼 새 예약을 막는다.
 * 그 기간에 이미 잡힌(아직 시작 안 한) 예약은 함께 취소하고 학우에게 메일로 알린다.
 */
function apiAdminRoomBan_(p) {
  requireAdmin_(p);
  var sid = String(p.studentId || '').replace(/\D/g, '');
  if (!/^\d{8,10}$/.test(sid)) throw userError_('학번을 확인해 주세요.');
  var days = banDays_();
  var now = new Date();
  var start = ymd_(now), end = ymd_(addDays_(now, days - 1));
  var reason = String(p.reason || '').trim().slice(0, 100);
  var lock = lock_(15000);
  try {
    var rt = table_(SHEET.ROOMS), rooms = readRooms_(rt);
    var mine = rooms.filter(function (r) { return r.studentId === sid; });
    var u = findUser_(sid);
    var name = String(p.name || (u && u.name) || (mine[0] && mine[0].name) || '').trim();
    var email = (u && u.email) || (mine.filter(function (r) { return r.email; }).slice(-1)[0] || {}).email || '';
    var bt = table_(SHEET.BANS);
    var cur = activeBan_(sid);
    if (cur && cur.end >= end) end = cur.end;
    if (cur) { bt.set(cur.row, '종료일', end); bt.set(cur.row, '사유', reason || cur.reason); bt.set(cur.row, '상태', '중지'); bt.set(cur.row, '처리일시', now); }
    else bt.append([{ '학번': sid, '이름': name, '시작일': start, '종료일': end, '사유': reason, '상태': '중지', '처리일시': now }]);
    var cancelled = [];
    mine.forEach(function (r) {
      if (r.status === ROOM_STATUS.OK && r.date <= end && roomStartAt_(r).getTime() > now.getTime()) {
        rt.set(r.row, '상태', ROOM_STATUS.CANCEL);
        rt.set(r.row, '메모', appendMemo_(r.memo, '예약 중지로 취소'));
        cancelled.push(fmtYmd_(r.date) + ' ' + timeRange_(r.start, r.end));
      }
    });
    SpreadsheetApp.flush();
    if (email) {
      safeMail_(email, '[' + APP_NAME + '] 강의실 예약이 ' + fmtYmd_(end) + '까지 중지됐어요',
        mailBody_((name || '학우') + '님, ' + roomConfig_().room + ' 예약이 ' + fmtYmd_(end) + '까지 중지됐어요.',
          (reason ? ['사유: ' + reason] : []).concat(cancelled.map(function (c) { return '취소된 예약: ' + c; })),
          '강의실을 쓴 뒤 원래 상태로 정리하고 퇴실 사진을 올려 주세요. 궁금한 점은 학생회에 문의해 주세요.'));
    }
    return { studentId: sid, until: fmtYmd_(end), cancelled: cancelled.length };
  } finally { lock.releaseLock(); }
}

/** payload: {token, studentId} — 예약 중지를 푼다 */
function apiAdminRoomUnban_(p) {
  requireAdmin_(p);
  var sid = String(p.studentId || '').replace(/\D/g, '');
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.BANS), n = 0;
    readBans_().forEach(function (b) {
      if (b.studentId === sid && isActiveBan_(b)) { t.set(b.row, '상태', '해제'); t.set(b.row, '처리일시', new Date()); n++; }
    });
    if (!n) throw userError_('중지된 학우가 아니에요.');
    SpreadsheetApp.flush();
    return { studentId: sid };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── 건의 ─────────────────────────
/** payload: {category, content, anonymous:true|false, token} → {code} */
function apiSuggest_(p) {
  var category = String(p.category || '');
  if (SUGGEST_CATEGORIES.indexOf(category) < 0) throw userError_('어떤 건의인지 골라 주세요.');
  var content = String(p.content || '').replace(/\r/g, '').trim();
  if (content.length < 5) throw userError_('내용을 5자 이상 적어 주세요.');
  if (content.length > 1000) throw userError_('1000자까지 적을 수 있어요.');
  var anonymous = p.anonymous !== false;
  var name = '', email = '';
  if (!anonymous) { // 실명: 로그인한 회원의 이름·이메일
    var me = authUser_(p);
    name = me.name; email = p.noMail ? '' : me.email;
  }
  // 장난 방지: 로그인한 학우는 한 사람당 10분에 5건, 로그인 없이(로그인 화면의 버그 신고)는 모두 합쳐 10분에 10건.
  // 한도를 나눠 두어, 누가 마구 보내도 다른 학우의 건의는 막히지 않는다. 익명 건의의 학번은 한도를 세는 데만 쓰고 저장하지 않는다.
  var cache = CacheService.getScriptCache();
  var sender = null;
  try { sender = p.token ? authUser_(p) : null; } catch (e) { sender = null; }
  // 응답이 늦어 같은 건의를 다시 누른 경우: 새로 접수하지 않고 앞의 접수번호를 돌려준다
  var dupKey = 'sg_dup_' + bytesToB64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    (sender ? sender.studentId : 'anon') + '|' + category + '|' + content, Utilities.Charset.UTF_8)).slice(0, 40);
  var dup = cache.get(dupKey);
  if (dup) { try { return JSON.parse(dup); } catch (e) { } }
  var bucket = sender ? 'sg_u_' + sender.studentId : 'sg_cnt', cap = sender ? 5 : 10;
  var cnt = Number(cache.get(bucket) || 0);
  if (cnt >= cap) throw userError_(sender ? '건의를 연달아 많이 보냈어요. 10분 뒤 다시 보내 주세요.' : '지금 건의가 많이 들어오고 있어요. 잠시 뒤 다시 보내 주세요.');
  cache.put(bucket, String(cnt + 1), 600);

  var lock = lock_(15000);
  try {
    var t = table_(SHEET.SUGGEST), have = {};
    readSuggestions_(t).forEach(function (s) { have[s.code] = true; });
    var code;
    do { code = newCode_(); } while (have[code]);
    var now = new Date();
    t.append([{ '접수번호': code, '접수일시': now, '범주': category, '내용': content, '공개': anonymous ? '익명' : '실명', '이름': name, '이메일': email, '상태': SUGGEST_STATUS.NEW }]);
    SpreadsheetApp.flush();
    adminNotify_('[' + APP_NAME + '] 새 건의 · ' + category,
      mailBody_((anonymous ? '익명' : name) + ' 님의 건의가 들어왔어요. (' + code + ')', [content.slice(0, 300)],
        '관리자 화면의 [건의]에서 답변을 보낼 수 있어요.<br>' + adminLink_()));
    var res = { code: code, at: fmtDateTime_(now) };
    cache.put(dupKey, JSON.stringify(res), 600);
    return res;
  } finally { lock.releaseLock(); }
}

/** payload: {codes:['A7K2QM', ...]} → 각 건의의 처리 상태와 답변 */
function apiSuggestStatus_(p) {
  var want = (p.codes || []).slice(0, 20).map(function (c) { return String(c).replace(/[^A-Za-z0-9]/g, '').toUpperCase(); });
  var map = {};
  readSuggestions_().forEach(function (s) { map[s.code] = s; });
  return want.filter(function (c) { return map[c]; }).map(function (c) {
    var s = map[c];
    return { code: s.code, at: s.at ? fmtDateTime_(s.at) : '', category: s.category, content: s.content,
      status: s.status, answer: s.answer, doneAt: s.doneAt ? fmtDateTime_(s.doneAt) : '' };
  });
}

function adminSuggest_(s) {
  return { code: s.code, at: s.at ? fmtDateTime_(s.at) : '', category: s.category, content: s.content,
    anonymous: s.anonymous, name: s.name, email: s.email, status: s.status, answer: s.answer,
    doneAt: s.doneAt ? fmtDateTime_(s.doneAt) : '' };
}

/**
 * payload: {token, code, answer, close}
 *  - 답변이 있으면 '답변 보내기': 완료로 바꾸고, 실명이면서 이메일이 있으면 메일로 보낸다.
 *  - close:true이고 답변이 없으면 '답변 없이 완료'.
 *  - 이미 완료한 건의는 다시 바꾸지 않는다(학우에게 혼란을 주지 않도록).
 */
function apiAdminSuggest_(p) {
  requireAdmin_(p);
  var answer = String(p.answer || '').trim().slice(0, 1000);
  if (!answer && p.close !== true) throw userError_('답변을 적어 주세요.');
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.SUGGEST);
    var s = readSuggestions_(t).filter(function (x) { return x.code === String(p.code || '').toUpperCase(); })[0];
    if (!s) throw userError_('건의를 찾을 수 없어요.');
    if (s.status === SUGGEST_STATUS.DONE) throw userError_('이미 완료한 건의예요.');
    t.set(s.row, '상태', SUGGEST_STATUS.DONE);
    t.set(s.row, '답변', answer);
    t.set(s.row, '처리일시', new Date());
    SpreadsheetApp.flush();
    var mailed = false;
    if (answer && !s.anonymous && s.email) {
      mailed = safeMail_(s.email, '[' + APP_NAME + '] 건의에 답변이 왔어요',
        mailBody_(s.name + '님이 보낸 건의(' + s.code + ')에 학생회가 답변했어요.', [s.content.slice(0, 200)],
          '<b>학생회 답변</b><br>' + esc_(answer).replace(/\n/g, '<br>') + userLink_()));
    }
    return { code: s.code, status: SUGGEST_STATUS.DONE, mailed: mailed };
  } finally { lock.releaseLock(); }
}

function newCode_() {
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 I, O, 0, 1은 뺐다
  var s = '';
  var hex = Utilities.getUuid().replace(/-/g, ''); // Math.random보다 예측하기 어려운 난수
  for (var i = 0; i < 6; i++) s += abc.charAt(parseInt(hex.substr(i * 2, 2), 16) % abc.length);
  return s;
}

// ───────────────────────── 학과 공지 ─────────────────────────
/*
 * 마감일(yyyy-MM-dd)이 있으면 그날 23:59까지 '진행 중', 지나면 저절로 '마감된 공지'로 내려간다(30일 뒤 화면에서 사라짐, 시트에는 남음).
 * 마감일이 비어 있으면 '상시' 공지로 위쪽에 고정된다. 상태가 '내림'이면 학우 화면에 보이지 않는다.
 */
function readNotices_(t) {
  var sh = ss_().getSheetByName(SHEET.NOTICES);
  if (!t && (!sh || sh.getLastRow() < 2)) return [];
  t = t || table_(SHEET.NOTICES);
  return t.rows.map(function (o) {
    var dl = parseDeadline_(o['마감일']);
    return { row: o.row, id: String(o['공지ID']).trim(), status: String(o['상태']).trim() === NOTICE_STATUS.OFF ? NOTICE_STATUS.OFF : NOTICE_STATUS.ON,
      category: NOTICE_CATEGORIES.indexOf(String(o['분류']).trim()) >= 0 ? String(o['분류']).trim() : '기타',
      title: String(o['제목']).trim(), content: String(o['내용'] || '').replace(/\r/g, ''), target: String(o['대상'] || '').trim(),
      deadline: dl.date, dueTime: dl.time, link: safeUrl_(o['링크']),
      important: /^(중요|예|y|yes|true|1|o)$/i.test(String(o['중요']).trim()),
      at: toDate_(o['등록일시']), editedAt: toDate_(o['수정일시']), author: String(o['작성자'] || ''),
      startAt: parseStart_(o['게시시작']), photos: photoIds_(o['사진']) };
  }).filter(function (n) { return n.title; }).map(function (n) {
    if (!n.id) n.id = 'ROW' + n.row; // 시트에서 손으로 추가한 줄: 줄 번호로 구분(관리자 화면에서 한 번 저장하면 공지ID가 붙는다)
    return n;
  });
}
/**
 * [공지] 마감일 칸: '2026-11-30'(그날 23:59) 또는 '2026-11-30 18:00'(그 시각). 시트가 날짜로 바꿔 둔 값도 읽는다.
 * → {date:'yyyy-MM-dd'|'', time:'HH:mm'}
 */
var NOTICE_DEFAULT_TIME_ = '23:59';
function parseDeadline_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) {
    var hm = Utilities.formatDate(v, 'Asia/Seoul', 'HH:mm');
    return { date: ymd_(v), time: hm === '00:00' ? NOTICE_DEFAULT_TIME_ : hm }; // 날짜만 적은 칸은 자정(00:00)으로 읽힌다 → 그날 끝까지
  }
  var m = /^(\d{4}-\d{2}-\d{2})(?:[ T]+(\d{1,2}):(\d{2}))?$/.exec(String(v || '').trim());
  if (!m) return { date: '', time: '' };
  var h = m[2] == null ? null : Number(m[2]), mi = m[3] == null ? null : Number(m[3]);
  var time = h === null || h > 23 || mi > 59 ? NOTICE_DEFAULT_TIME_ : pad2_(h) + ':' + pad2_(mi);
  return { date: m[1], time: time };
}
/** [공지] 게시시작 칸('2026-12-01 09:00' 또는 날짜) → Date. 비어 있으면 null(바로 게시) */
function parseStart_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) return v;
  var m = /^(\d{4}-\d{2}-\d{2})(?:[ T]+(\d{1,2}):(\d{2}))?$/.exec(String(v || '').trim());
  if (!m) return null;
  var d = dateAt_(m[1], 0); d.setHours(m[2] == null ? 0 : Number(m[2]), m[3] == null ? 0 : Number(m[3]), 0, 0);
  return d;
}
function isScheduled_(n) { return !!n.startAt && n.startAt.getTime() > new Date().getTime(); }
/** 마감 시각(Date). 그 '분'이 끝날 때까지는 진행 중으로 본다 */
function deadlineAt_(n) {
  if (!n.deadline) return null;
  var t = n.dueTime.split(':').map(Number), d = dateAt_(n.deadline, 0);
  d.setHours(t[0], t[1], 59, 999);
  return d;
}
function safeUrl_(v) { var u = String(v || '').trim(); return /^https?:\/\/[^\s<>"']+$/i.test(u) ? u : ''; }
function noticeDaysLeft_(n, today) {
  if (!n.deadline) return null;
  return Math.round((dateAt_(n.deadline, 12).getTime() - dateAt_(today, 12).getTime()) / 86400000);
}
function publicNotice_(n, today, full) {
  var left = noticeDaysLeft_(n, today);
  var at = deadlineAt_(n);
  // 마감이 없으면 daysLeft는 -1이 아니라 '없음'이다. 화면은 deadline(빈 글자)로 상시를 가린다(google.script.run은 null 칸을 빼고 보낸다)
  var x = { id: n.id, category: n.category, title: n.title, target: n.target, deadline: n.deadline, dueTime: n.dueTime || '',
    deadlineLabel: n.deadline ? fmtYmd_(n.deadline) + ' ' + n.dueTime : '', dateLabel: n.deadline ? fmtYmd_(n.deadline) : '',
    dueAt: at ? at.getTime() : 0, daysLeft: left === null ? -9999 : left, closed: !!at && new Date().getTime() > at.getTime(),
    important: n.important, at: n.at ? Utilities.formatDate(n.at, 'Asia/Seoul', 'yyyy-MM-dd') : '', atLabel: n.at ? fmtDate_(n.at) : '' };
  x.photoCount = n.photos.length;
  if (n.startAt) x.at = Utilities.formatDate(n.startAt, 'Asia/Seoul', 'yyyy-MM-dd'), x.atLabel = fmtDate_(n.startAt); // 예약 게시: 올린 날 = 게시된 날
  if (full) { x.content = n.content; x.link = n.link; x.photos = photoOut_(n.photos); x.edited = !!(n.editedAt && n.at && n.editedAt.getTime() - Math.max(n.at.getTime(), n.startAt ? n.startAt.getTime() : 0) > 60000); }
  return x;
}
/** 학우 화면 순서: 중요 → 상시(마감 없음) → 마감 가까운 순. 마감된 것은 최근에 마감된 순 */
function sortNotices_(list) {
  return list.sort(function (a, b) {
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    if (a.closed) return b.dueAt - a.dueAt;
    if (a.important !== b.important) return a.important ? -1 : 1;
    if (!a.deadline !== !b.deadline) return a.deadline ? 1 : -1;
    if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt;
    return String(b.at).localeCompare(String(a.at));
  });
}
function visibleNotices_(full) {
  return cached_('nt' + (full ? 1 : 0), 60, function () { return visibleNoticesNow_(full); }); // 마감 여부가 시간에 따라 바뀌어 1분만 기억
}
function visibleNoticesNow_(full) {
  var today = ymd_(new Date());
  return sortNotices_(readNotices_().filter(function (n) { return n.status === NOTICE_STATUS.ON && !isScheduled_(n); })
    .map(function (n) { return publicNotice_(n, today, full); })
    .filter(function (x) { return !x.closed || !x.deadline || x.daysLeft >= -NOTICE_KEEP_DAYS_; }));
}
/** 홈에 싣는 요약: 진행 중인 공지의 제목·마감만(읽지 않은 수와 '곧 마감' 표시용) */
function noticeBrief_() {
  try { return visibleNotices_(false).filter(function (x) { return !x.closed; }).slice(0, 40); } catch (e) { console.error(e); return []; }
}
/** payload: {token} → {list:[진행 중 + 마감(30일)], categories} — 내용까지 한 번에 받아 화면은 기다리지 않고 넘긴다 */
function apiNotices_(p) {
  authUser_(p);
  return { list: visibleNotices_(true), categories: NOTICE_CATEGORIES, keepDays: NOTICE_KEEP_DAYS_ };
}

function adminNotices_() {
  var today = ymd_(new Date()), reads = readReads_();
  var all = readNotices_().map(function (n) {
    var x = publicNotice_(n, today, true);
    x.status = n.status; x.author = n.author; x.hidden = n.status === NOTICE_STATUS.OFF;
    x.scheduled = isScheduled_(n);
    x.publishAt = n.startAt ? Utilities.formatDate(n.startAt, 'Asia/Seoul', 'yyyy-MM-dd HH:mm') : '';
    x.publishLabel = n.startAt ? fmtYmd_(ymd_(n.startAt)) + ' ' + Utilities.formatDate(n.startAt, 'Asia/Seoul', 'HH:mm') : '';
    x.reads = Object.keys(reads[n.id] || {}).length;
    return x;
  });
  return {
    live: sortNotices_(all.filter(function (x) { return !x.hidden && !x.closed; })),
    closed: sortNotices_(all.filter(function (x) { return !x.hidden && x.closed; })).slice(0, 30),
    hidden: all.filter(function (x) { return x.hidden; }).reverse().slice(0, 30)
  };
}
function cleanNotice_(p) {
  var title = String(p.title || '').replace(/\s+/g, ' ').trim();
  if (title.length < 2) throw userError_('제목을 적어 주세요.');
  if (title.length > 60) throw userError_('제목은 60자까지 적을 수 있어요.');
  var content = String(p.content || '').replace(/\r/g, '').trim();
  if (content.length > 3000) throw userError_('내용은 3000자까지 적을 수 있어요.');
  var category = String(p.category || '');
  if (NOTICE_CATEGORIES.indexOf(category) < 0) throw userError_('분류를 골라 주세요.');
  var deadline = String(p.deadline || '').trim();
  if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) throw userError_('마감일을 다시 골라 주세요.');
  if (deadline && ymd_(dateAt_(deadline, 12)) !== deadline) throw userError_('없는 날짜예요. 마감일을 다시 골라 주세요.');
  var time = String(p.dueTime || NOTICE_DEFAULT_TIME_).trim();
  if (deadline && !/^(?:[01]\d|2[0-3]):(?:00|30)$|^23:59$/.test(time)) throw userError_('마감 시각을 다시 골라 주세요(30분 단위).');
  var link = String(p.link || '').trim();
  if (link && !safeUrl_(link)) throw userError_('링크는 https:// 로 시작하는 주소를 적어 주세요.');
  var pub = String(p.publishAt || '').trim();
  if (pub && !/^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):(?:00|30)$/.test(pub)) throw userError_('게시 시각을 다시 골라 주세요(30분 단위).');
  if (pub && parseStart_(pub).getTime() <= new Date().getTime()) pub = ''; // 이미 지난 시각이면 바로 게시
  if (pub && deadline && parseStart_(pub).getTime() >= deadlineAt_({ deadline: deadline, dueTime: time }).getTime()) throw userError_('게시 시각이 마감보다 늦어요. 다시 골라 주세요.');
  return { '분류': category, '제목': title, '내용': content, '대상': String(p.target || '').replace(/\s+/g, ' ').trim().slice(0, 40),
    '마감일': deadline ? deadline + ' ' + time : '', '링크': link, '중요': p.important ? '중요' : '', '게시시작': pub };
}
/** payload: {token, id?, category, title, content, target, deadline, link, important} — id가 없으면 새 공지 */
function apiAdminNoticeSave_(p) {
  var admin = requireAdmin_(p);
  var v = cleanNotice_(p);
  var lock = lock_(20000);
  try {
    var t = table_(SHEET.NOTICES), now = new Date(), id = String(p.id || '');
    if (id) {
      var n = readNotices_(t).filter(function (x) { return x.id === id; })[0];
      if (!n) throw userError_('공지를 찾을 수 없어요. 이미 지웠을 수 있어요.');
      checkPhotoCount_(p, n.photos.length);
      v['사진'] = mergePhotos_(n.photos, p.keepPhotos || n.photos, savePhotos_(p.photos, '공지 사진 폴더 ID', '공지 사진', v['제목'])).join('\n');
      t = table_(SHEET.NOTICES);
      Object.keys(v).forEach(function (h) { t.set(n.row, h, v[h]); });
      t.set(n.row, '수정일시', now);
      if (/^ROW\d+$/.test(id)) { id = newNoticeId_(now); t.set(n.row, '공지ID', id); if (!n.at) t.set(n.row, '등록일시', now); }
    } else {
      checkPhotoCount_(p, 0);
      v['사진'] = savePhotos_(p.photos, '공지 사진 폴더 ID', '공지 사진', v['제목']).join('\n');
      id = newNoticeId_(now);
      v['상태'] = NOTICE_STATUS.ON; v['등록일시'] = now; v['수정일시'] = now; v['작성자'] = admin.name; v['공지ID'] = id;
      table_(SHEET.NOTICES).append([v]);
    }
    SpreadsheetApp.flush();
    return { id: id, title: v['제목'], isNew: !p.id, notices: adminNotices_() };
  } finally { lock.releaseLock(); }
}
function newNoticeId_(now) { return 'N' + Utilities.formatDate(now, 'Asia/Seoul', 'yyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 900 + 100); }
function findNotice_(t, id) {
  var n = readNotices_(t).filter(function (x) { return x.id === String(id || ''); })[0];
  if (!n) throw userError_('공지를 찾을 수 없어요. 이미 지웠을 수 있어요.');
  return n;
}
/** payload: {token, id, status:'게시'|'내림'} — 내리면 학우 화면에서 사라지고, 다시 게시할 수 있다 */
function apiAdminNoticeStatus_(p) {
  requireAdmin_(p);
  var status = p.status === NOTICE_STATUS.OFF ? NOTICE_STATUS.OFF : NOTICE_STATUS.ON;
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.NOTICES), n = findNotice_(t, p.id);
    t.set(n.row, '상태', status); t.set(n.row, '수정일시', new Date());
    SpreadsheetApp.flush();
    return { id: n.id, title: n.title, status: status, notices: adminNotices_() };
  } finally { lock.releaseLock(); }
}
/** payload: {token, id} — 시트에서 줄을 지운다(되돌릴 수 없음) */
function apiAdminNoticeDelete_(p) {
  requireAdmin_(p);
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.NOTICES), n = findNotice_(t, p.id);
    t.deleteRow(n.row);
    SpreadsheetApp.flush();
    return { id: n.id, title: n.title, notices: adminNotices_() };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── KMU 혜택 ─────────────────────────
function apiLinks_() { return cached_('links', 300, linksNow_); }
function linksNow_() {
  var groups = [], idx = {};
  readLinks_().forEach(function (l) {
    if (!(l.group in idx)) { idx[l.group] = groups.length; groups.push({ group: l.group, items: [] }); }
    groups[idx[l.group]].items.push({ id: l.id, name: l.name, desc: l.desc, url: l.url, photos: photoOut_(l.photos) });
  });
  return groups;
}

// ───────────────────────── V9: 사진 보관 ─────────────────────────
/*
 * 공지·혜택 사진은 [설정]의 폴더 ID 폴더(없으면 처음 올릴 때 만든다)에 저장하고, 학우 화면에서 보이도록 '링크가 있는 사람 보기'로 연다.
 * 폰에서 줄여서 올리므로(긴 변 1600~2000px) 한 장에 수백 KB다.
 */
var PHOTO_MAX_ = 6;
function assetFolder_(key, folderName) {
  var id = String(getSetting_(key) || '').trim();
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = DriveApp.createFolder(APP_NAME + ' ' + folderName);
  setSetting_(key, f.getId());
  return f;
}
function photoIds_(v) { return String(v || '').split(/[\s,]+/).filter(function (x) { return /^[A-Za-z0-9_-]{10,}$/.test(x) || /^f\d+$/.test(x); }); }
function photoOut_(ids) { return ids.map(function (id) { return { id: id, thumb: driveThumb_(id), view: driveView_(id) }; }); }
/** 그림 주소(data:image/…;base64) 목록 → 드라이브에 저장한 파일 ID 목록 */
function savePhotos_(list, key, folderName, prefix) {
  var blobs = (list || []).filter(String).map(function (d, i) {
    var m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(d));
    if (!m) throw userError_('사진 파일을 읽을 수 없어요. 다시 골라 주세요.');
    if (m[3].length > 7000000) throw userError_('사진이 너무 커요. 다시 골라 주세요.');
    return { mime: m[1], ext: m[2] === 'jpeg' ? 'jpg' : m[2], data: m[3], i: i };
  });
  if (!blobs.length) return [];
  var folder = assetFolder_(key, folderName), stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMdd-HHmmss');
  return blobs.map(function (b) {
    var f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b.data), b.mime, prefix + ' ' + stamp + ' ' + (b.i + 1) + '.' + b.ext));
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
    return f.getId();
  });
}
/** 남길 사진(keep, 기존 것 중에서만) + 새 사진. 빠진 기존 사진은 휴지통으로 */
function mergePhotos_(old, keep, fresh) {
  keep = (keep || []).map(String).filter(function (id) { return old.indexOf(id) >= 0; });
  old.filter(function (id) { return keep.indexOf(id) < 0; }).forEach(function (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { } });
  var all = keep.concat(fresh);
  if (all.length > PHOTO_MAX_) throw userError_('사진은 ' + PHOTO_MAX_ + '장까지 올릴 수 있어요.');
  return all;
}
function checkPhotoCount_(p, oldCount) {
  var n = (p.keepPhotos ? p.keepPhotos.length : oldCount || 0) + (p.photos || []).filter(String).length;
  if (n > PHOTO_MAX_) throw userError_('사진은 ' + PHOTO_MAX_ + '장까지 올릴 수 있어요.');
}

// ───────────────────────── V9: 알림 설정 · 알림 메일 ─────────────────────────
/*
 * 학우마다 [알림설정] 한 줄: 반납 알림(반납 하루 전 메일), 예약 알림(강의실 예약 전날 메일).
 * 줄이 없으면 모두 켬. 연체 안내 메일은 끌 수 없다(다음 학우를 위해).
 */
var PREF_KEYS_ = { rent: '반납 알림', room: '예약 알림' };
function readPrefs_() {
  var sh = ss_().getSheetByName(SHEET.PREFS), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  table_(SHEET.PREFS).rows.forEach(function (o) {
    var sid = String(o['학번']).replace(/\D/g, ''); if (!sid) return;
    var x = { row: o.row };
    Object.keys(PREF_KEYS_).forEach(function (k) { x[k] = String(o[PREF_KEYS_[k]]).trim() !== '끔'; });
    out[sid] = x;
  });
  return out;
}
function prefOf_(prefs, sid) { var p = prefs[sid]; return p ? { rent: p.rent, room: p.room } : { rent: true, room: true }; }
/** payload: {token, set?:{rent,room,notice}} → 내 알림 설정 */
function apiPrefs_(p) {
  var me = authUser_(p);
  var prefs = readPrefs_(), cur = prefOf_(prefs, me.studentId);
  if (p.set && typeof p.set === 'object') {
    Object.keys(PREF_KEYS_).forEach(function (k) { if (typeof p.set[k] === 'boolean') cur[k] = p.set[k]; });
    var lock = lock_(15000);
    try {
      var t = table_(SHEET.PREFS), row = (readPrefs_()[me.studentId] || {}).row;
      var vals = { '반납 알림': cur.rent ? '켬' : '끔', '예약 알림': cur.room ? '켬' : '끔', '수정일시': new Date() };
      if (row) Object.keys(vals).forEach(function (h) { t.set(row, h, vals[h]); });
      else { vals['학번'] = me.studentId; t.append([vals]); }
      SpreadsheetApp.flush();
    } finally { lock.releaseLock(); }
  }
  return cur;
}
/** 강의실 예약 전날 알림(매일 아침): 내일 예약이 있는 학우에게 한 번 */
function roomReminders_() {
  var t = table_(SHEET.ROOMS), rooms = readRooms_(t), prefs = readPrefs_(), tomorrow = ymd_(addDays_(new Date(), 1)), info = roomConfig_(), sent = 0;
  rooms.forEach(function (r) {
    if (r.date !== tomorrow || r.status !== ROOM_STATUS.OK || !r.email) return;
    if (t.rows[r.row - 2] && t.rows[r.row - 2]['전날알림']) return;
    if (!prefOf_(prefs, r.studentId).room) return;
    var ok = safeMail_(r.email, '[' + APP_NAME + '] 내일 ' + info.room + ' 예약이 있어요',
      mailBody_(r.name + '님, 내일(' + fmtYmd_(r.date) + ') ' + timeRange_(r.start, r.end) + '에 ' + info.room + ' 예약이 있어요.', [],
        '못 쓰게 되면 바탕화면에서 미리 취소해 주세요. 다른 학우가 쓸 수 있어요.<br>쓰고 나면 강의실 사진을 올려 퇴실해 주세요.' + userLink_()));
    if (ok) { t.set(r.row, '전날알림', new Date()); sent++; }
  });
  return sent;
}

// ───────────────────────── V9: 공지 읽음 ─────────────────────────
/** payload: {token, id} — 학우가 공지를 처음 열었을 때 한 번 남긴다(관리자 화면의 '읽음 N명') */
function apiNoticeRead_(p) {
  var me = authUser_(p), id = String(p.id || '').slice(0, 40);
  if (!/^N[\w-]+$/.test(id)) return { ok: true };
  var cache = CacheService.getScriptCache(), key = 'nr_' + id + '_' + me.studentId;
  if (cache.get(key)) return { ok: true };
  var have = readReads_()[id];
  if (!have || !have[me.studentId]) table_(SHEET.READS).append([{ '공지ID': id, '학번': me.studentId, '일시': new Date() }]);
  cache.put(key, '1', 21600);
  return { ok: true };
}
function readReads_() {
  var sh = ss_().getSheetByName(SHEET.READS), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  table_(SHEET.READS).rows.forEach(function (o) {
    var id = String(o['공지ID']).trim(), sid = String(o['학번']).trim(); if (!id || !sid) return;
    (out[id] = out[id] || {})[sid] = true;
  });
  return out;
}

// ───────────────────────── V9: 학과 일정 · 달력 ─────────────────────────
/* 인스타그램 '이달의 캘린더' 범례와 같은 분류(색도 같게). V9 처음 분류로 적힌 줄은 가까운 것으로 읽는다 */
var EVENT_CATEGORIES = ['공약', '정기행사', '운영', '학사', '임용/한능검'];
var EVENT_CAT_OLD_ = { '행사': '정기행사', '시험': '학사', '방학': '학사', '학생회': '운영', '기타': '운영', '임용': '임용/한능검', '한능검': '임용/한능검' };
function eventCat_(v) {
  v = String(v || '').trim();
  return EVENT_CATEGORIES.indexOf(v) >= 0 ? v : EVENT_CAT_OLD_[v] || '운영';
}
function readEvents_(t) {
  var sh = ss_().getSheetByName(SHEET.EVENTS);
  if (!t && (!sh || sh.getLastRow() < 2)) return [];
  t = t || table_(SHEET.EVENTS);
  return t.rows.map(function (o) {
    var date = ymdOf_(o['날짜']), end = ymdOf_(o['끝날짜']);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || end < date) end = date;
    return { row: o.row, id: String(o['일정ID']).trim() || 'ROW' + o.row, date: date, end: end, title: String(o['제목']).trim(),
      category: eventCat_(o['분류']),
      desc: String(o['설명'] || '').trim(), on: String(o['사용']).trim() !== '사용 안 함', author: String(o['작성자'] || '') };
  }).filter(function (e) { return e.title && /^\d{4}-\d{2}-\d{2}$/.test(e.date); });
}
function publicEvent_(e) {
  return { id: e.id, kind: 'event', date: e.date, end: e.end, title: e.title, category: e.category, desc: e.desc,
    label: fmtYmd_(e.date) + (e.end !== e.date ? ' ~ ' + fmtYmd_(e.end) : '') };
}
/** payload: {token} → 지난 한 달 ~ 앞으로 반년의 학과 일정 + 마감 있는 공지. 내 반납일·예약은 화면이 홈 정보로 더한다 */
function apiCalendar_(p) {
  authUser_(p);
  return cached_('cal' + ymd_(new Date()), 120, calendarNow_);
}
function calendarNow_() {
  var from = ymd_(addDays_(new Date(), -40)), to = ymd_(addDays_(new Date(), 200));
  var events = readEvents_().filter(function (e) { return e.on && e.end >= from && e.date <= to; }).map(publicEvent_);
  visibleNotices_(false).forEach(function (n) {
    if (!n.deadline || n.deadline < from || n.deadline > to) return;
    events.push({ id: n.id, kind: 'notice', date: n.deadline, end: n.deadline, title: n.title, category: n.category, time: n.dueTime, closed: n.closed, label: n.deadlineLabel });
  });
  events.sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
  return { events: events, from: from, to: to, today: ymd_(new Date()), categories: EVENT_CATEGORIES, posters: postersOut_() };
}
function adminEvents_() {
  var since = ymd_(addDays_(new Date(), -70));
  return readEvents_().filter(function (e) { return e.end >= since; })
    .sort(function (a, b) { return a.date.localeCompare(b.date); })
    .map(function (e) { var x = publicEvent_(e); x.on = e.on; x.past = e.end < ymd_(new Date()); return x; });
}
/** payload: {token, id?, date, end?, title, category, desc} */
function apiAdminEventSave_(p) {
  var admin = requireAdmin_(p);
  var date = String(p.date || ''), end = String(p.end || '') || date, title = String(p.title || '').replace(/\s+/g, ' ').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || ymd_(dateAt_(date, 12)) !== date) throw userError_('날짜를 골라 주세요.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || end < date) throw userError_('끝나는 날은 시작하는 날과 같거나 뒤여야 해요.');
  if (title.length < 2 || title.length > 50) throw userError_('일정 이름을 2~50자로 적어 주세요.');
  var category = eventCat_(p.category);
  var v = { '날짜': date, '끝날짜': end === date ? '' : end, '제목': title, '분류': category, '설명': String(p.desc || '').trim().slice(0, 300), '사용': '사용' };
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.EVENTS), id = String(p.id || '');
    if (id) {
      var e = readEvents_(t).filter(function (x) { return x.id === id; })[0];
      if (!e) throw userError_('일정을 찾을 수 없어요. 새로고침해 주세요.');
      Object.keys(v).forEach(function (h) { t.set(e.row, h, v[h]); });
      if (/^ROW/.test(id)) { id = 'E' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss') + newCode_().slice(0, 3); t.set(e.row, '일정ID', id); }
    } else {
      id = 'E' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss') + newCode_().slice(0, 3);
      v['일정ID'] = id; v['등록일시'] = new Date(); v['작성자'] = admin.name;
      t.append([v]);
    }
    SpreadsheetApp.flush();
    return { id: id, title: title, events: adminEvents_() };
  } finally { lock.releaseLock(); }
}
/** 한 줄 일정 검사 → 시트에 넣을 값 */
function cleanEvent_(x, i) {
  var where = i == null ? '' : (i + 1) + '번째 줄: ';
  var date = String(x.date || ''), end = String(x.end || '') || date, title = String(x.title || '').replace(/\s+/g, ' ').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || ymd_(dateAt_(date, 12)) !== date) throw userError_(where + '날짜를 읽을 수 없어요.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || ymd_(dateAt_(end, 12)) !== end || end < date) throw userError_(where + '끝나는 날은 시작하는 날과 같거나 뒤여야 해요.');
  if (title.length < 2 || title.length > 50) throw userError_(where + '일정 이름을 2~50자로 적어 주세요.');
  return { '날짜': date, '끝날짜': end === date ? '' : end, '제목': title, '분류': eventCat_(x.category), '설명': String(x.desc || '').trim().slice(0, 300), '사용': '사용' };
}
/** payload: {token, items:[{date, end, title, category}]} — 여러 일정을 한 번에(최대 60개) */
function apiAdminEventBulk_(p) {
  var admin = requireAdmin_(p);
  var items = (p.items || []).slice(0, 61);
  if (!items.length) throw userError_('넣을 일정이 없어요.');
  if (items.length > 60) throw userError_('한 번에 60개까지 넣을 수 있어요.');
  var rows = items.map(cleanEvent_), now = new Date(), stamp = Utilities.formatDate(now, 'Asia/Seoul', 'yyMMddHHmmss');
  rows.forEach(function (v, i) { v['일정ID'] = 'E' + stamp + (i < 10 ? '0' : '') + i + newCode_().slice(0, 2); v['등록일시'] = now; v['작성자'] = admin.name; });
  var lock = lock_(15000);
  try {
    table_(SHEET.EVENTS).append(rows);
    SpreadsheetApp.flush();
    return { count: rows.length, title: rows.length + '개 일정', events: adminEvents_() };
  } finally { lock.releaseLock(); }
}

/* ── 이달의 캘린더 포스터(인스타그램에 올린 그림) ── */
function readPosters_() {
  var sh = ss_().getSheetByName(SHEET.POSTERS), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  table_(SHEET.POSTERS).rows.forEach(function (o) {
    var m = o['월'];
    m = Object.prototype.toString.call(m) === '[object Date]' ? Utilities.formatDate(m, 'Asia/Seoul', 'yyyy-MM') : String(m).trim();
    if (/^\d{4}-\d{2}$/.test(m)) out[m] = { row: o.row, photos: photoIds_(o['사진']), link: safeUrl_(o['링크']) };
  });
  return out;
}
function postersOut_() {
  var P = readPosters_(), out = {};
  Object.keys(P).forEach(function (m) { if (P[m].photos.length || P[m].link) out[m] = { photos: photoOut_(P[m].photos), link: P[m].link }; });
  return out;
}
/** payload: {token, month:'2026-12', photos:[data…], keepPhotos:[id…], link} */
function apiAdminPosterSave_(p) {
  requireAdmin_(p);
  var month = String(p.month || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw userError_('몇 월 포스터인지 골라 주세요.');
  var link = String(p.link || '').trim();
  if (link && !safeUrl_(link)) throw userError_('링크는 https:// 로 시작하는 주소를 적어 주세요.');
  var lock = lock_(20000);
  try {
    var cur = readPosters_()[month];
    var fresh = savePhotos_(p.photos, '캘린더 사진 폴더 ID', '이달의 캘린더', month);
    var photos = mergePhotos_(cur ? cur.photos : [], p.keepPhotos || (cur ? cur.photos : []), fresh);
    if (photos.length > 4) throw userError_('포스터는 4장까지 올릴 수 있어요.');
    var t = table_(SHEET.POSTERS), v = { '월': "'" + month, '사진': photos.join('\n'), '링크': link, '등록일시': new Date() };
    if (cur) Object.keys(v).forEach(function (h) { t.set(cur.row, h, v[h]); });
    else t.append([v]);
    SpreadsheetApp.flush();
    return { title: month + ' 포스터', posters: postersOut_() };
  } finally { lock.releaseLock(); }
}
function apiAdminEventDelete_(p) {
  requireAdmin_(p);
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.EVENTS), e = readEvents_(t).filter(function (x) { return x.id === String(p.id || ''); })[0];
    if (!e) throw userError_('일정을 찾을 수 없어요. 이미 지웠을 수 있어요.');
    t.deleteRow(e.row);
    SpreadsheetApp.flush();
    return { id: e.id, title: e.title, events: adminEvents_() };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── V9: 내 지난 기록 ─────────────────────────
var ROOM_STATUS_LABEL_ = { '예약확정': '예약', '퇴실확인중': '퇴실 확인 중', '확인완료': '사용 완료', '원상복구 안 됨': '원상복구 안 됨', '취소': '취소' };
/** payload: {token} → 내 대여·예약 전체 기록(최근 60개씩)과 요약 */
function apiHistory_(p) {
  var me = authUser_(p);
  var rentals = readRentals_().filter(function (r) { return r.studentId === me.studentId; })
    .sort(function (a, b) { return ((b.rentedAt && b.rentedAt.getTime()) || 0) - ((a.rentedAt && a.rentedAt.getTime()) || 0); });
  var rooms = readRooms_().filter(function (r) { return r.studentId === me.studentId; })
    .sort(function (a, b) { return (b.date + pad2_(b.start)).localeCompare(a.date + pad2_(a.start)); });
  var since = semesterStart_(new Date()).getTime();
  return {
    rentals: rentals.slice(0, 60).map(function (r) {
      var back = r.returnOk || r.returnReq;
      return { itemId: r.itemId, itemName: r.itemName, status: r.status, rentedAt: r.rentedAt ? fmtDate_(r.rentedAt) : '', due: r.due ? fmtDate_(r.due) : '',
        returnedAt: back ? fmtDate_(back) : '', late: returnedLate_(r) || (r.status === RENT_STATUS.OUT && isOverdue_(r.due)) };
    }),
    rooms: rooms.slice(0, 60).map(function (r) {
      return { date: r.date, dateLabel: fmtYmd_(r.date), time: timeRange_(r.start, r.end), hours: r.end - r.start, status: r.status,
        statusLabel: ROOM_STATUS_LABEL_[r.status] || r.status, purpose: r.purpose };
    }),
    summary: {
      rentTotal: rentals.length,
      rentTerm: rentals.filter(function (r) { return r.rentedAt && r.rentedAt.getTime() >= since; }).length,
      lateTerm: rentals.filter(function (r) { return r.rentedAt && r.rentedAt.getTime() >= since && returnedLate_(r); }).length,
      roomTotal: rooms.filter(function (r) { return r.status !== ROOM_STATUS.CANCEL; }).length,
      roomHours: rooms.filter(function (r) { return r.status !== ROOM_STATUS.CANCEL; }).reduce(function (a, r) { return a + (r.end - r.start); }, 0)
    }
  };
}

// ───────────────────────── V9: 자주 묻는 질문 ─────────────────────────
var FAQ_DEFAULTS = [
  ['물품대여', '물품은 누가 빌릴 수 있나요?', '전공서적은 교육학과 학우 누구나, 복지물품은 학생회비 납부자만 빌릴 수 있어요. 학생회비를 냈는데 복지물품이 잠겨 있으면 학생회에 알려 주세요.'],
  ['물품대여', '반납은 어떻게 하나요?', '물품을 제자리에 돌려놓고 바탕화면 [물품대여 → 반납하기]를 눌러 주세요. 학생회가 확인하면 반납이 끝나요.'],
  ['물품대여', '반납 기한을 넘기면 어떻게 되나요?', '연체 안내 메일이 가요. 이번 학기에 연체가 여러 번 쌓이면 일정 기간 대여가 정지돼요.'],
  ['강의실', '강의실은 몇 시간까지 예약할 수 있나요?', '[강의실 예약] 화면 위쪽에 하루·한 번에 쓸 수 있는 시간이 나와요. 인원에 따라 달라요.'],
  ['강의실', '퇴실 사진은 왜 올려야 하나요?', '다음 학우가 깨끗한 강의실을 쓸 수 있도록 원래 모습으로 돌려놓았는지 확인하려고요. 사진을 올리지 않으면 경고가 쌓여요.'],
  ['계정', '비밀번호를 잊어버렸어요', '로그인 화면의 [비밀번호를 잊었어요]를 누르면 가입한 학교 메일로 다시 정하는 링크가 가요.'],
  ['계정', '탈퇴하고 싶어요', '[내 정보] 맨 아래 [회원 탈퇴]에서 바로 할 수 있어요. 빌린 물품을 반납한 뒤에 탈퇴할 수 있어요.'],
  ['기타', '건의는 익명인가요?', '기본은 익명이에요. 답변을 메일로 받고 싶으면 실명으로 보내 주세요.']
];
/* 규칙이 바뀌기 전의 기본 답변이 시트에 그대로 남아 있으면 새 답변으로 보여 준다(학생회가 고친 답변은 건드리지 않는다) */
var FAQ_OLD_ANSWER_ = '학생회비를 낸 교육학과 학우라면 누구나 빌릴 수 있어요. 납부했는데 [미납부]로 보이면 학생회에 알려 주세요.';
function readFaq_() {
  var sh = ss_().getSheetByName(SHEET.FAQ);
  if (!sh) return FAQ_DEFAULTS.map(function (r, i) { return { id: 'D' + i, category: r[0], q: r[1], a: r[2], order: i + 1, on: true, row: 0 }; });
  if (sh.getLastRow() < 2) return [];
  return table_(SHEET.FAQ).rows.map(function (o) {
    return { row: o.row, id: String(o['질문ID']).trim() || 'ROW' + o.row, category: String(o['분류']).trim() || '기타', q: String(o['질문']).trim(),
      a: String(o['답변'] || '').trim() === FAQ_OLD_ANSWER_ ? FAQ_DEFAULTS[0][2] : String(o['답변'] || '').trim(), order: String(o['순서']).trim() === '' || isNaN(Number(o['순서'])) ? 999 : Number(o['순서']), on: String(o['사용']).trim() !== '사용 안 함' };
  }).filter(function (x) { return x.q; }).sort(function (a, b) { return a.order - b.order || a.row - b.row; });
}
function seedFaq_() {
  var ss = ss_();
  if (ss.getSheetByName(SHEET.FAQ)) return;
  ensureSheet_(ss, SHEET.FAQ);
  table_(SHEET.FAQ).append(FAQ_DEFAULTS.map(function (r, i) {
    return { '분류': r[0], '질문': r[1], '답변': r[2], '순서': i + 1, '사용': '사용', '질문ID': 'Q' + (i + 1) };
  }));
}
/** 로그인 없이도 볼 수 있다(로그인 화면의 도움말에서도 쓴다) */
function apiFaq_() { return cached_('faq', 300, faqNow_); }
function faqNow_() {
  return { items: readFaq_().filter(function (x) { return x.on; }).map(function (x) { return { id: x.id, category: x.category, q: x.q, a: x.a }; }),
    contact: String(getSetting_('문의 연락처') || ''), place: location_(), org: orgName_() };
}
/** payload: {token, id?, category, q, a, order, on} */
function apiAdminFaqSave_(p) {
  requireAdmin_(p);
  var q = String(p.q || '').replace(/\s+/g, ' ').trim(), a = String(p.a || '').replace(/\r/g, '').trim();
  if (q.length < 4 || q.length > 80) throw userError_('질문을 4~80자로 적어 주세요.');
  if (a.length < 2 || a.length > 1000) throw userError_('답변을 적어 주세요(1000자까지).');
  var v = { '분류': String(p.category || '기타').trim().slice(0, 12) || '기타', '질문': q, '답변': a, '순서': p.order === '' || p.order == null || isNaN(Number(p.order)) ? 99 : Number(p.order), '사용': p.on === false ? '사용 안 함' : '사용' };
  var lock = lock_(15000);
  try {
    seedFaq_();
    var t = table_(SHEET.FAQ), id = String(p.id || '');
    if (id && !/^D\d+$/.test(id)) {
      var x = readFaq_().filter(function (f) { return f.id === id; })[0];
      if (!x) throw userError_('질문을 찾을 수 없어요. 새로고침해 주세요.');
      Object.keys(v).forEach(function (h) { t.set(x.row, h, v[h]); });
      if (/^ROW/.test(id)) { id = 'Q' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss'); t.set(x.row, '질문ID', id); }
    } else {
      id = 'Q' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss') + newCode_().slice(0, 2);
      v['질문ID'] = id; t.append([v]);
    }
    SpreadsheetApp.flush();
    return { id: id, faq: readFaq_() };
  } finally { lock.releaseLock(); }
}
function apiAdminFaqDelete_(p) {
  requireAdmin_(p);
  var lock = lock_(15000);
  try {
    seedFaq_();
    var t = table_(SHEET.FAQ), x = readFaq_().filter(function (f) { return f.id === String(p.id || ''); })[0];
    if (!x || !x.row) throw userError_('질문을 찾을 수 없어요. 새로고침해 주세요.');
    t.deleteRow(x.row);
    SpreadsheetApp.flush();
    return { id: x.id, q: x.q, faq: readFaq_() };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── V9: 혜택 관리(사진) ─────────────────────────
/** [혜택] 모든 줄(관리자용). id는 줄 번호(L+줄). 고칠 때는 이름까지 맞는지 보고 고친다(그 사이 시트를 손으로 고쳤을 때를 대비) */
function readLinksAll_() {
  var sh = ss_().getSheetByName(SHEET.LINKS);
  if (!sh || sh.getLastRow() < 2) return [];
  return table_(SHEET.LINKS).rows.map(function (o) {
    return { row: o.row, id: 'L' + o.row, group: String(o['묶음']).trim() || '기타', name: String(o['이름']).trim(), desc: String(o['설명']).trim(),
      url: safeUrl_(o['링크']), on: String(o['사용']).trim() !== '사용 안 함', memo: String(o['메모'] || ''), photos: photoIds_(o['사진']) };
  }).filter(function (x) { return x.name; });
}
function adminLinks_() {
  return readLinksAll_().map(function (l) {
    return { id: l.id, group: l.group, name: l.name, desc: l.desc, url: l.url, on: l.on, memo: l.memo, photos: photoOut_(l.photos) };
  });
}
/** payload: {token, id?, name(원래 이름, 고칠 때), group, title, desc, url, on, photos:[data…], keepPhotos:[id…]} */
function apiAdminLinkSave_(p) {
  requireAdmin_(p);
  var name = String(p.title || '').replace(/\s+/g, ' ').trim(), url = String(p.url || '').trim();
  if (name.length < 2 || name.length > 40) throw userError_('이름을 2~40자로 적어 주세요.');
  if (url && !safeUrl_(url)) throw userError_('링크는 https:// 로 시작하는 주소를 적어 주세요.');
  var lock = lock_(20000);
  try {
    var t = table_(SHEET.LINKS), id = String(p.id || ''), cur = null;
    if (id) {
      cur = readLinksAll_().filter(function (l) { return l.id === id && l.name === String(p.name || ''); })[0];
      if (!cur) throw userError_('혜택을 찾을 수 없어요. 시트가 바뀌었을 수 있으니 새로고침해 주세요.');
    }
    checkPhotoCount_(p, cur ? cur.photos.length : 0);
    var fresh = savePhotos_(p.photos, '혜택 사진 폴더 ID', '혜택 사진', name);
    var photos = cur ? mergePhotos_(cur.photos, p.keepPhotos || cur.photos, fresh) : fresh;
    if (!url && !photos.length) throw userError_('링크나 사진 중 하나는 있어야 해요.');
    var v = { '묶음': String(p.group || '기타').trim().slice(0, 16) || '기타', '이름': name, '설명': String(p.desc || '').trim().slice(0, 80),
      '링크': url, '사용': p.on === false ? '사용 안 함' : '사용', '사진': photos.join('\n') };
    if (cur) Object.keys(v).forEach(function (h) { t.set(cur.row, h, v[h]); });
    else t.append([v]);
    SpreadsheetApp.flush();
    return { title: name, links: adminLinks_() };
  } finally { lock.releaseLock(); }
}
function apiAdminLinkDelete_(p) {
  requireAdmin_(p);
  var lock = lock_(15000);
  try {
    var t = table_(SHEET.LINKS), cur = readLinksAll_().filter(function (l) { return l.id === String(p.id || '') && l.name === String(p.name || ''); })[0];
    if (!cur) throw userError_('혜택을 찾을 수 없어요. 새로고침해 주세요.');
    mergePhotos_(cur.photos, [], []);
    t.deleteRow(cur.row);
    SpreadsheetApp.flush();
    return { title: cur.name, links: adminLinks_() };
  } finally { lock.releaseLock(); }
}

// ───────────────────────── V9: 운영 통계 ─────────────────────────
/** payload: {token, from?, to?} (yyyy-MM-dd, 기본: 이번 학기 시작 ~ 오늘) → 요약과 CSV로 내려받을 원자료 */
function apiAdminStats_(p) {
  requireAdmin_(p);
  var today = ymd_(new Date());
  var from = /^\d{4}-\d{2}-\d{2}$/.test(p.from || '') ? p.from : ymd_(semesterStart_(new Date()));
  var to = /^\d{4}-\d{2}-\d{2}$/.test(p.to || '') ? p.to : today;
  if (to < from) throw userError_('끝 날짜가 시작 날짜보다 앞이에요.');
  var inR = function (d) { var y = d ? ymd_(d) : ''; return y && y >= from && y <= to; };
  var count = function (list, key) { var m = {}; list.forEach(function (x) { var k = key(x); m[k] = (m[k] || 0) + 1; }); return m; };
  var top = function (m, n) { return Object.keys(m).map(function (k) { return { name: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, n || 10); };

  var rentals = readRentals_().filter(function (r) { return inR(r.rentedAt); });
  var rooms = readRooms_().filter(function (r) { return r.date >= from && r.date <= to; });
  var used = rooms.filter(function (r) { return r.status !== ROOM_STATUS.CANCEL; });
  var byHour = []; for (var h = 0; h < 24; h++) byHour.push(0);
  var byWday = [0, 0, 0, 0, 0, 0, 0];
  used.forEach(function (r) { for (var x = r.start; x < r.end; x++) byHour[x] = (byHour[x] || 0) + 1; byWday[dateAt_(r.date, 12).getDay()] += r.end - r.start; });
  var sugs = readSuggestions_().filter(function (s) { return inR(s.at); });
  var users = readUsers_();
  var reads = readReads_();
  var notices = readNotices_().filter(function (n) { return inR(n.at); });
  var month = function (d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM'); };
  return {
    from: from, to: to,
    rent: { total: rentals.length, people: Object.keys(count(rentals, function (r) { return r.studentId; })).length,
      late: rentals.filter(function (r) { return returnedLate_(r) || (r.status === RENT_STATUS.OUT && isOverdue_(r.due)); }).length,
      lost: rentals.filter(function (r) { return r.status === RENT_STATUS.LOST; }).length,
      topItems: top(count(rentals, function (r) { return r.itemName + ' (' + r.itemId + ')'; }), 10),
      byType: top(count(rentals, function (r) { return r.type || '기타'; }), 5),
      byMonth: top(count(rentals, function (r) { return month(r.rentedAt); }), 24).sort(function (a, b) { return a.name.localeCompare(b.name); }) },
    room: { total: used.length, hours: used.reduce(function (a, r) { return a + (r.end - r.start); }, 0),
      people: Object.keys(count(used, function (r) { return r.studentId; })).length,
      cancel: rooms.length - used.length, warn: used.filter(function (r) { return r.status === ROOM_STATUS.WARN; }).length,
      noPhoto: used.filter(isNoPhoto_).length, byHour: byHour, byWday: byWday },
    sug: { total: sugs.length, done: sugs.filter(function (s) { return s.status === SUGGEST_STATUS.DONE; }).length,
      byCategory: top(count(sugs, function (s) { return s.category; }), 10) },
    members: { total: users.length, joined: users.filter(function (u) { return inR(toDate_(u.joined)); }).length },
    notice: { total: notices.length, reads: notices.map(function (n) { return { title: n.title, n: Object.keys(reads[n.id] || {}).length }; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 10) },
    raw: {
      rentals: rentals.map(function (r) {
        var back = r.returnOk || r.returnReq;
        return [Utilities.formatDate(r.rentedAt, 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), r.itemId, r.itemName, r.type, r.name, r.studentId, r.status,
          r.due ? ymd_(r.due) : '', back ? Utilities.formatDate(back, 'Asia/Seoul', 'yyyy-MM-dd HH:mm') : '', returnedLate_(r) ? '연체 반납' : ''];
      }),
      rooms: rooms.map(function (r) { return [r.date, timeRange_(r.start, r.end), r.end - r.start, r.people, r.name, r.studentId, r.status, r.purpose]; })
    }
  };
}

// ───────────────────────── 매일 알림 ─────────────────────────
/** 매일 아침 9시 트리거. 반납 안내(내일까지·오늘까지) → 연체 안내 → 관리자 요약 */
function dailyJob() {
  settingsCache_ = null; tableMemo_ = {};
  var rt = table_(SHEET.RENTALS), rentals = readRentals_(rt), prefs = readPrefs_();
  var today = startOfDay_(new Date());
  var tomorrow = addDays_(today, 1);
  var overdue = [], pending = [];

  rentals.forEach(function (r) {
    if (r.status === RENT_STATUS.CHECK) pending.push(r);
    if (r.status !== RENT_STATUS.OUT || !r.due) return;
    var dueDay = startOfDay_(r.due).getTime();
    // 내일이 기한이면 '내일까지', 오늘이 기한인데 어제 이전에 빌렸으면(익일 반납 등) '오늘까지'
    var when = dueDay === tomorrow.getTime() ? '내일' : (dueDay === today.getTime() && r.rentedAt && r.rentedAt < today ? '오늘' : '');
    if (when && !r.dueNotice && prefOf_(prefs, r.studentId).rent) {
      safeMail_(r.email, '[' + APP_NAME + '] ' + when + '까지 반납해 주세요',
        mailBody_(r.name + '님, ' + r.itemName + '(' + r.itemId + ') 반납 기한이 ' + when + '(' + fmtDate_(r.due) + ') 23:59예요.', [],
          (location_() || '제자리') + '에 돌려놓고 바탕화면에서 [반납하기]를 눌러 주세요.' + userLink_()));
      rt.set(r.row, '마감알림', new Date());
    }
    if (isOverdue_(r.due)) {
      overdue.push(r);
      var last = r.overdueNotice ? startOfDay_(r.overdueNotice).getTime() : 0;
      // 연체 첫날, 그 뒤로는 3일마다 다시 보낸다
      var daysLate = Math.round((today - startOfDay_(r.due)) / 86400000);
      if (!last || (daysLate % 3 === 1 && last !== today.getTime())) {
        sendOverdueMail_(r);
        rt.set(r.row, '연체알림', new Date());
      }
    }
  });

  var rooms = readRooms_();
  var roomCheck = rooms.filter(function (r) { return r.status === ROOM_STATUS.OUT; });
  var roomNoPhoto = rooms.filter(function (r) { return isNoPhoto_(r) && r.date >= ymd_(addDays_(today, -1)); });
  var newSug = readSuggestions_().filter(function (x) { return x.status !== SUGGEST_STATUS.DONE; });
  var openRep = readReports_().filter(function (x) { return x.status !== REPORT_STATUS.DONE; });
  if (overdue.length || pending.length || roomCheck.length || roomNoPhoto.length || newSug.length || openRep.length) {
    var lines = [];
    openRep.forEach(function (x) { lines.push('물품 신고 · ' + x.itemName + ' (' + x.itemId + ') ' + x.kind + ' · 직전 ' + (x.prevName || '기록 없음')); });
    pending.forEach(function (r) { lines.push('반납 확인 대기 · ' + r.itemName + ' (' + r.itemId + ') · ' + r.name); });
    overdue.forEach(function (r) { lines.push('연체 ' + daysLate_(r.due) + '일 · ' + r.itemName + ' (' + r.itemId + ') · ' + r.name + ' ' + r.phone); });
    roomCheck.forEach(function (r) { lines.push('퇴실 확인 대기 · ' + fmtYmd_(r.date) + ' ' + timeRange_(r.start, r.end) + ' · ' + r.name); });
    roomNoPhoto.forEach(function (r) { lines.push('퇴실 사진 없음 · ' + fmtYmd_(r.date) + ' ' + timeRange_(r.start, r.end) + ' · ' + r.name + ' ' + r.phone); });
    if (newSug.length) lines.push('새 건의 ' + newSug.length + '건');
    safeMail_(adminEmails_().join(','), '[' + APP_NAME + '] 오늘 확인할 것 ' + lines.length + '건',
      mailBody_('물품 반납 확인 ' + pending.length + '건, 물품 신고 ' + openRep.length + '건, 연체 ' + overdue.length + '건, 강의실 퇴실 확인 ' + roomCheck.length + '건, 새 건의 ' + newSug.length + '건이 있어요.', lines, adminLink_()));
  }
  SpreadsheetApp.flush();
  cleanMailSkips_();
  try { roomReminders_(); } catch (e) { console.error('예약 전날 알림 실패: ' + e); }
  try { weeklyBackup_(); } catch (e) { console.error('백업 실패: ' + e); }
}

/*
 * 운영 시트 자동 백업: 일주일에 한 번 시트 사본을 드라이브 '바탕화면 백업' 폴더에 만든다. 최근 BACKUP_KEEP_개만 남긴다.
 * 사본에도 개인정보가 있으니 폴더는 공유하지 않는다(만들 때 비공개). 사본에 함께 복사되는 스크립트는 트리거가 없어 저절로 돌지 않는다.
 * 되살릴 때: 백업 폴더의 사본을 열어 필요한 시트를 복사해 운영 시트에 붙인다(docs/운영안내.md 참고).
 */
var BACKUP_KEEP_ = 8, BACKUP_EVERY_DAYS_ = 7;
function backupFolder_() {
  var id = String(getSetting_('백업 폴더 ID') || '').trim();
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = DriveApp.createFolder(APP_NAME + ' 백업');
  setSetting_('백업 폴더 ID', f.getId());
  return f;
}
function weeklyBackup_(force) {
  var props = PropertiesService.getScriptProperties();
  var last = Number(props.getProperty('last_backup') || 0);
  if (!force && Date.now() - last < (BACKUP_EVERY_DAYS_ - 0.5) * 86400000) return null;
  var folder = backupFolder_();
  var copy = DriveApp.getFileById(ss_().getId()).makeCopy(APP_NAME + ' 백업 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), folder);
  props.setProperty('last_backup', String(Date.now()));
  var files = [], it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated().getTime() - a.getDateCreated().getTime(); })
    .slice(BACKUP_KEEP_).forEach(function (f) { try { f.setTrashed(true); } catch (e) { } });
  return copy.getId();
}
/** 시트 메뉴에서: 지금 바로 백업 */
function backupNow() {
  var id = weeklyBackup_(true);
  try { SpreadsheetApp.getUi().alert('백업했어요. 드라이브의 "' + APP_NAME + ' 백업" 폴더를 확인해 주세요.'); } catch (e) { }
  return id;
}
/** '못 보낸 메일 수'는 날짜마다 속성 하나를 쓴다. 일주일 지난 것은 지운다(속성이 끝없이 쌓이지 않게). */
function cleanMailSkips_() {
  try {
    var p = PropertiesService.getScriptProperties(), keep = ymd_(addDays_(new Date(), -7));
    p.getKeys().forEach(function (k) { if (/^mail_skip_\d{4}-\d{2}-\d{2}$/.test(k) && k.slice(10) < keep) p.deleteProperty(k); });
  } catch (e) { }
}

function sendOverdueMail_(r) {
  safeMail_(r.email, '[' + APP_NAME + '] 반납 기한이 지났어요',
    mailBody_(r.name + '님, ' + r.itemName + '(' + r.itemId + ') 반납 기한(' + fmtDate_(r.due) + ')이 ' + daysLate_(r.due) + '일 지났어요.', [],
      '다음 학우가 기다리고 있어요. ' + (location_() || '제자리') + '에 돌려놓고 바탕화면에서 [반납하기]를 눌러 주세요.' +
      (isOn_('연체 중 대여 막기') ? '<br>반납 전까지는 새로 빌릴 수 없어요.' : '') + ruleBox_(-1) + userLink_()));
}

// ───────────────────────── 시트 메뉴 · 초기 설정 ─────────────────────────
function onOpen() {
  SpreadsheetApp.getUi().createMenu(APP_NAME)
    .addItem('① 초기 설정 (시트 만들기)', 'setup')
    .addItem('② 매일 알림 켜기 (아침 9시)', 'installDailyTrigger')
    .addSeparator()
    .addItem('주소 보기 (API · 웹앱)', 'showAppUrl')
    .addItem('지금 알림 보내기 (테스트)', 'dailyJob')
    .addItem('지금 백업하기', 'backupNow')
    .addSeparator()
    .addItem('시트 정리 (순서·숨기기)', 'arrangeSheets')
    .addItem('숨긴 시트 보기', 'showHiddenSheets')
    .addToUi();
}

function colLetter_(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
/** 시트 1행에서 열 이름의 실제 위치(1부터). 없으면 0. 학생회가 열을 옮겨도 그 자리를 찾는다. */
function colIdx_(sh, h) {
  var n = sh.getLastColumn(); if (!n) return 0;
  return sh.getRange(1, 1, 1, n).getValues()[0].map(function (v) { return String(v).trim(); }).indexOf(h) + 1;
}
/** 열 이름 → 2행부터 끝까지 범위 (그 열이 없으면 null) */
function colRange_(sh, h) { var c = colIdx_(sh, h); if (!c) return null; var L = colLetter_(c); return sh.getRange(L + '2:' + L); }

var COLOR_ = { input: '#668485', record: '#B7C4C4', edit: '#FFF2CC', app: '#E6ECEC', section: '#E2EFEE',
  good: ['#E1F0EA', '#2F6B57'], warn: ['#FBEBD0', '#8A5A12'], bad: ['#F8E1DF', '#A23F3A'], mute: ['#EEF1F1', '#6B7D7E'] };
/* 초기 설정이 만드는 상태 칸 색 규칙. 시트마다 모아 두었다가 마지막에 한 번에 바꿔 끼운다(다시 실행해도 쌓이지 않게). */
var CF_ = {};
/** 상태 칸 자동 색. map: {값: 'good'|'warn'|'bad'|'mute'} */
function statusColors_(sh, h, map) {
  var range = colRange_(sh, h); if (!range) return;
  var list = CF_[sh.getName()] = CF_[sh.getName()] || [];
  Object.keys(map).forEach(function (v) {
    var c = COLOR_[map[v]];
    list.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(v).setBackground(c[0]).setFontColor(c[1]).setRanges([range]).build());
  });
}
function listRule_(sh, h, list) {
  var r = colRange_(sh, h);
  if (r) r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build());
}
function textCols_(sh, cols) { cols.forEach(function (h) { var r = colRange_(sh, h); if (r) r.setNumberFormat('@'); }); }
function timeCols_(sh, cols) { cols.forEach(function (h) { var r = colRange_(sh, h); if (r) r.setNumberFormat('yyyy-mm-dd hh:mm'); }); }
function width_(sh, h, w) { var c = colIdx_(sh, h); if (c) sh.setColumnWidth(c, w); }
function note_(sh, h, text) { var c = colIdx_(sh, h); if (c) sh.getRange(1, c).setNote(text); }

/** 머리글 색(손으로 고치는 칸 노랑 / 앱 칸 회색)과 탭 색, 첫 줄 고정. 머리글 글자는 새 시트일 때만 ensureSheet_가 쓴다. */
function dressSheet_(sh, name) {
  var edit = EDITABLE[name] || [];
  HEADERS[name].forEach(function (h) {
    var c = colIdx_(sh, h);
    if (c) sh.getRange(1, c).setFontWeight('bold').setBackground(edit.indexOf(h) >= 0 ? COLOR_.edit : COLOR_.app);
  });
  sh.setFrozenRows(1);
  sh.setTabColor(EDIT_TABS_.indexOf(name) >= 0 ? COLOR_.input : COLOR_.record);
}

/** 탭 순서·색을 정리하고, 앱이 알아서 쓰는 시트는 숨긴다(지우지 않는다) */
function arrangeSheets_(ss) {
  ss = ss || ss_();
  SHEET_ORDER.forEach(function (name, i) {
    var sh = ss.getSheetByName(name); if (!sh) return;
    try { if (sh.isSheetHidden && sh.isSheetHidden()) sh.showSheet(); } catch (e) { }
    if (ss.moveActiveSheet) { ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1); }
    try { sh.setTabColor(EDIT_TABS_.indexOf(name) >= 0 ? COLOR_.input : COLOR_.record); } catch (e) { }
  });
  var first = ss.getSheetByName(SHEET.SETTINGS); if (first) ss.setActiveSheet(first);
  HIDDEN_SHEETS_.forEach(function (name) { var sh = ss.getSheetByName(name); if (sh) { try { sh.hideSheet(); } catch (e) { } } });
}
/** 시트 메뉴: 시트 정리(순서·색·숨기기) */
function arrangeSheets() {
  arrangeSheets_();
  try { SpreadsheetApp.getUi().alert('시트를 정리했어요.\n\n앞쪽(진한 색): 학생회가 직접 고치는 시트\n뒤쪽(연한 색): 앱이 쌓는 기록\n앱이 알아서 쓰는 시트 ' + HIDDEN_SHEETS_.length + '개는 숨겼어요. [숨긴 시트 보기]로 다시 볼 수 있어요.'); } catch (e) { }
}
/** 시트 메뉴: 숨긴 시트 보기 */
function showHiddenSheets() {
  var ss = ss_();
  HIDDEN_SHEETS_.forEach(function (name) { var sh = ss.getSheetByName(name); if (sh) { try { sh.showSheet(); } catch (e) { } } });
  try { SpreadsheetApp.getUi().alert('숨긴 시트 ' + HIDDEN_SHEETS_.length + '개를 보이게 했어요(' + HIDDEN_SHEETS_.join(', ') + ').\n다 보면 [시트 정리]로 다시 숨길 수 있어요.'); } catch (e) { }
}

/** 새로 설치할 때 한 번. 이미 있는 시트와 데이터는 지우지 않는다. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  try { ss.setSpreadsheetTimeZone('Asia/Seoul'); } catch (e) { }
  CF_ = {};

  // [설정]: 구역 제목 줄(■)로 나눈다
  var st = ensureSheet_(ss, SHEET.SETTINGS);
  if (st.getLastRow() < 2) {
    st.getRange(2, 1, SETTING_DEFAULTS.length, 3).setValues(SETTING_DEFAULTS.map(function (d) { return [d[0], d[1] === null ? '' : d[1], d[2]]; }));
    SETTING_DEFAULTS.forEach(function (d, i) {
      if (d[1] === null) st.getRange(i + 2, 1, 1, 3).setFontWeight('bold').setBackground(COLOR_.section);
    });
    st.setColumnWidth(1, 160); st.setColumnWidth(2, 240); st.setColumnWidth(3, 520);
  } else {
    var have = st.getRange(2, 1, st.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]).trim(); });
    var missing = SETTING_DEFAULTS.filter(function (d) { return d[1] !== null && have.indexOf(d[0]) < 0; });
    if (missing.length) st.getRange(st.getLastRow() + 1, 1, missing.length, 3).setValues(missing);
  }
  st.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground(COLOR_.app);
  st.getRange('B2:B').setBackground(COLOR_.edit);
  st.setFrozenRows(1); st.setTabColor(COLOR_.input);
  settingsCache_ = null;

  seedFaq_(); // [자주묻는질문]이 없으면 기본 질문을 채워 만든다
  SHEET_ORDER.slice(1).forEach(function (name) { var sh = ensureSheet_(ss, name); dressSheet_(sh, name); });

  // [물품]
  var it = ss.getSheetByName(SHEET.ITEMS);
  if (it.getLastRow() < 2) {
    var cols = ['물품번호', '구분', '이름', '설명', '반납 기한', '상태'];
    table_(SHEET.ITEMS).append([
      ['B-001', '전공서적', '교육학개론', '예시 · 저자/판 정보를 적어 주세요', '7일'], ['B-002', '전공서적', '교육심리학', '예시', '7일'],
      ['B-003', '전공서적', '교육사회학', '예시', '7일'], ['W-001', '복지물품', '보조배터리', '예시 · C타입', '당일'],
      ['W-002', '복지물품', '우산', '예시 · 장우산', '익일'], ['W-003', '복지물품', '발표용 프레젠터', '예시', '3일']
    ].map(function (r) { var o = {}; cols.forEach(function (c, i) { o[c] = c === '상태' ? ITEM_STATUS.OK : r[i]; }); return o; }));
  }
  listRule_(it, '구분', TYPES);
  listRule_(it, '반납 기한', DUE_RULES);
  listRule_(it, '상태', [ITEM_STATUS.OK, ITEM_STATUS.OUT, ITEM_STATUS.CHECK, ITEM_STATUS.FIX, ITEM_STATUS.OFF]);
  statusColors_(it, '상태', { '대여가능': 'good', '대여중': 'mute', '반납확인중': 'warn', '점검중': 'warn', '사용중지': 'bad' });
  note_(it, '반납 기한', '당일 / 익일 / 3일 / 7일. 언제 빌려도 그날 23:59가 기준이에요. 비워 두면 [설정]의 대여 기간(일).');
  note_(it, '메모', '물품 이력. 관리자 화면의 [메모]로 적으면 맨 위에 날짜와 함께 쌓여요.');
  width_(it, '이름', 200); width_(it, '설명', 240); width_(it, '메모', 320);

  var mb = ss.getSheetByName(SHEET.MEMBERS);
  if (mb.getLastRow() < 2) table_(SHEET.MEMBERS).append([{ '학번': '20260000', '이름': '홍길동', '비고': '예시 · 지우고 납부자 명단을 붙여 넣으세요' }]);
  textCols_(mb, ['학번']);

  var lk = ss.getSheetByName(SHEET.LINKS);
  if (lk.getLastRow() < 2) table_(SHEET.LINKS).append(LINK_DEFAULTS.map(function (r) { var o = {}; HEADERS[SHEET.LINKS].forEach(function (h, i) { o[h] = r[i]; }); return o; }));
  listRule_(lk, '사용', ['사용', '사용 안 함']);
  width_(lk, '이름', 220); width_(lk, '설명', 280); width_(lk, '링크', 340);

  var rt = ss.getSheetByName(SHEET.RENTALS);
  textCols_(rt, ['학번', '전화번호']);
  timeCols_(rt, ['대여일시', '반납기한', '반납신청일시', '반납확인일시', '마감알림', '연체알림']);
  statusColors_(rt, '상태', { '대여중': 'mute', '반납확인중': 'warn', '반납완료': 'good', '분실': 'bad' });

  var rp = ss.getSheetByName(SHEET.REPORTS);
  textCols_(rp, ['신고자 학번', '직전 사용자 학번', '직전 사용자 전화번호']);
  timeCols_(rp, ['신고일시', '직전 반납일시', '처리일시']);
  statusColors_(rp, '상태', { '확인 대기': 'bad', '처리함': 'good' });
  statusColors_(rp, '직전 사용자 정지', { '정지함': 'bad' });
  width_(rp, '자세히', 280);

  var rb = ss.getSheetByName(SHEET.RBANS);
  textCols_(rb, ['학번', '시작일', '종료일']);
  timeCols_(rb, ['처리일시']);
  listRule_(rb, '상태', ['정지', '해제']);
  statusColors_(rb, '상태', { '정지': 'bad', '해제': 'mute' });

  var rm = ss.getSheetByName(SHEET.ROOMS);
  textCols_(rm, ['날짜', '학번', '전화번호']);
  timeCols_(rm, ['퇴실일시', '확인일시', '예약일시']);
  statusColors_(rm, '상태', { '예약확정': 'mute', '퇴실확인중': 'warn', '확인완료': 'good', '원상복구 안 됨': 'bad', '취소': 'mute' });

  var bn = ss.getSheetByName(SHEET.BANS);
  textCols_(bn, ['학번', '시작일', '종료일']);
  timeCols_(bn, ['처리일시']);
  listRule_(bn, '상태', ['중지', '해제']);
  statusColors_(bn, '상태', { '중지': 'bad', '해제': 'mute' });

  var sg = ss.getSheetByName(SHEET.SUGGEST);
  timeCols_(sg, ['접수일시', '처리일시']);
  statusColors_(sg, '상태', { '접수': 'bad', '완료': 'good' });
  width_(sg, '내용', 360); width_(sg, '답변', 280);

  var us = ss.getSheetByName(SHEET.USERS);
  textCols_(us, ['학번', '전화번호']);
  timeCols_(us, ['가입일시', '마지막로그인']);
  note_(us, '세션버전', '숫자를 1 올리면 그 학우의 모든 기기가 로그아웃돼요(휴대폰 분실 등).');

  var nt = ss.getSheetByName(SHEET.NOTICES);
  textCols_(nt, ['마감일']);
  timeCols_(nt, ['등록일시', '수정일시']);
  listRule_(nt, '상태', [NOTICE_STATUS.ON, NOTICE_STATUS.OFF]);
  listRule_(nt, '분류', NOTICE_CATEGORIES);
  statusColors_(nt, '상태', { '게시': 'good', '내림': 'mute' });
  note_(nt, '마감일', '2026-11-30 18:00처럼 적어요(시각을 빼면 그날 23:59). 그 시각까지 진행 중으로 보이고, 지나면 저절로 [마감된 공지]로 내려가요. 비워 두면 [상시] 공지로 위쪽에 고정돼요.');
  note_(nt, '중요', '「중요」라고 적으면 목록 맨 위에 올라가고 홈에도 보여요.');
  note_(nt, '링크', 'https:// 로 시작하는 신청 폼·안내 주소(선택).');
  width_(nt, '제목', 260); width_(nt, '내용', 420); width_(nt, '링크', 240);

  var lg = ss.getSheetByName(SHEET.LOG);
  textCols_(lg, ['처리자 학번']);
  timeCols_(lg, ['일시']);
  width_(lg, '대상', 200); width_(lg, '내용', 360);

  Object.keys(CF_).forEach(function (n) { ss.getSheetByName(n).setConditionalFormatRules(CF_[n]); });

  arrangeSheets_(ss);

  ensurePhotoFolders_();

  var def = ss.getSheetByName('시트1') || ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  ss.setActiveSheet(st);
  try {
    SpreadsheetApp.getUi().alert('초기 설정이 끝났어요.\n\n[설정] 시트의 노란 칸(관리자 학번·이메일·웹앱 주소)을 채우고, [물품]·[납부자] 시트를 채워 주세요.\n' +
      '강의실 원본 사진은 내 드라이브의 「' + APP_NAME + ' 강의실 사진 › 강의실 원본 사진」 폴더에 올리면 돼요.');
  } catch (e) { /* 편집기에서 실행하면 UI가 없다 */ }
}

/** 드라이브에 사진 폴더 두 개를 만들고 ID를 [설정]에 적는다. 이미 있으면 그대로 둔다. */
function ensurePhotoFolders_() {
  var need = ['원본 사진 폴더 ID', '퇴실 사진 폴더 ID'].filter(function (k) {
    var id = String(getSetting_(k) || '').trim();
    if (!id) return true;
    try { DriveApp.getFolderById(id); return false; } catch (e) { return true; }
  });
  if (!need.length) return;
  var parent = DriveApp.createFolder(APP_NAME + ' 강의실 사진');
  need.forEach(function (k) {
    var f = parent.createFolder(k === '원본 사진 폴더 ID' ? '강의실 원본 사진' : '강의실 퇴실 사진');
    setSetting_(k, f.getId());
  });
}

function installDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyJob').timeBased().atHour(9).everyDays(1).inTimezone('Asia/Seoul').create();
  try { SpreadsheetApp.getUi().alert('매일 아침 9시에 알림을 보내도록 설정했어요.'); } catch (e) { }
}

function showAppUrl() {
  settingsCache_ = null;
  var apiUrl = ScriptApp.getService().getUrl();
  var web = webUrl_(), adm = adminUrl_();
  var s = 'font-family:sans-serif;font-size:14px;line-height:1.6';
  var html = '<div style="' + s + '">' +
    '<b>① 학우용 주소</b> (QR로 만드는 주소)<br>' +
    (web ? '<a target="_blank" href="' + web + '">' + web + '</a>' : '아직 배포하지 않았어요. [배포] → [새 배포] → 유형 [웹 앱]으로 배포해 주세요.') +
    '<br><br><b>② 관리자 주소</b><br>' + (adm ? '<a target="_blank" href="' + adm + '">' + adm + '</a>' : '-') +
    '<br><br><b>③ Apps Script 주소</b> (GitHub의 config.js에 넣는 주소)<br>' +
    (apiUrl ? '<code style="word-break:break-all">' + apiUrl + '</code>' : '-') +
    '</div>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(560).setHeight(320), APP_NAME + ' 주소');
}

// ───────────────────────── 날짜·변환 도우미 ─────────────────────────
function ymd_(d) { return Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd'); }
/** 'yyyy-MM-dd' + 시(0~24) → Date (스크립트 시간대 = 서울) */
function dateAt_(ymd, h) { var t = ymd.split('-').map(Number); return new Date(t[0], t[1] - 1, t[2], h, 0, 0, 0); }
function isWeekend_(ymd) { var w = dateAt_(ymd, 12).getDay(); return w === 0 || w === 6; }
function fmtYmd_(ymd) { return fmtDate_(dateAt_(ymd, 12)); }
function pad2_(n) { return (n < 10 ? '0' : '') + n; }
function timeRange_(s, e) { return pad2_(s) + ':00~' + pad2_(e) + ':00'; }

function normName_(s) { return String(s || '').replace(/\s+/g, ''); }
function userError_(msg) { var e = new Error(msg); e.userFacing = true; return e; }
function appendMemo_(old, add) {
  var stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'M/d');
  return (old ? old + ' / ' : '') + stamp + ' ' + add;
}
function newRentalId_(now) { return 'R' + Utilities.formatDate(now, 'Asia/Seoul', 'yyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 900 + 100); }
function toDate_(v) {
  if (!v) return null;
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? null : v;
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
function addDays_(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function startOfDay_(d) { var x = new Date(d.getTime()); x.setHours(0, 0, 0, 0); return x; }
function endOfDay_(d) { var x = new Date(d.getTime()); x.setHours(23, 59, 59, 999); return x; } // 23:59:59까지 기한 안
function isOverdue_(due) { return !!due && new Date().getTime() > due.getTime(); }
function daysLate_(due) {
  if (!due || !isOverdue_(due)) return 0;
  return Math.max(1, Math.round((startOfDay_(new Date()) - startOfDay_(due)) / 86400000));
}
var WEEK_ = ['일', '월', '화', '수', '목', '금', '토'];
function fmtDate_(d) {
  if (!d) return '';
  return Utilities.formatDate(d, 'Asia/Seoul', 'M월 d일') + ' (' + WEEK_[Number(Utilities.formatDate(d, 'Asia/Seoul', 'u')) % 7] + ')';
}
function fmtDateTime_(d) { return d ? Utilities.formatDate(d, 'Asia/Seoul', 'M/d HH:mm') : ''; }
/** 메일용: '오늘(11월 1일)' · '내일(11월 2일)' · '11월 8일 (일)' */
function dueText_(d) {
  var rel = dueRel_(d);
  return rel ? rel + '(' + Utilities.formatDate(d, 'Asia/Seoul', 'M월 d일') + ')' : fmtDate_(d);
}

// ───────────────────────── 주소 · 메일 ─────────────────────────
/**
 * 학우용 주소. [설정]의 웹앱 주소를 쓰고, 비어 있으면 지금 배포된 Apps Script 주소를 쓴다.
 * GitHub Pages 주소는 'https://…/' 꼴(끝에 /), Apps Script 주소는 '…/exec' 꼴로 돌려준다.
 */
function webUrl_() {
  var u = String(getSetting_('웹앱 주소') || '').trim();
  if (!/^https?:\/\//i.test(u)) {
    try { u = ScriptApp.getService().getUrl() || ''; } catch (e) { u = ''; }
  }
  if (!u) return '';
  if (/script\.google\.com/.test(u)) return u.replace(/[?#].*$/, '');
  return u.replace(/(index|admin)\.html?$/i, '').replace(/\/*$/, '/');
}
function adminUrl_() {
  var web = webUrl_();
  if (!web) return '';
  return /script\.google\.com/.test(web) ? web + '?page=admin' : web + 'admin.html';
}
function userLink_() { var web = webUrl_(); return web ? '<br><a href="' + web + '">' + APP_NAME + ' 열기</a>' : ''; }
function adminLink_() { var a = adminUrl_(); return a ? '<a href="' + a + '">관리자 화면 열기</a>' : ''; }

/** 대여 정지 규칙 안내(주황 박스). late ≥ 1이면 '지금 이번 학기 연체 N회'를 먼저 적는다. */
function ruleBox_(late) {
  return '<div style="background:#FFF3DF;border-radius:12px;padding:12px 14px;color:#6E4A12;margin:14px 0;line-height:1.6">' +
    (late > 0 ? '지금 이번 학기 연체 <b>' + late + '회</b>예요.<br>' : '') +
    '이번 학기에 연체 횟수가 <b>' + lateLimit_() + '회</b>가 되거나 <b>분실·파손</b>이 확인되면 <b>' + rentBanDays_() + '일</b> 동안 대여가 정지돼요.</div>';
}

/** lines: 문자열(그대로 이스케이프) 또는 {html: '...'}(굵게 등 서식) */
function mailBody_(lead, lines, tail) {
  var contact = String(getSetting_('문의 연락처') || '');
  var list = (lines && lines.length)
    ? '<ul style="padding-left:18px;margin:12px 0">' + lines.map(function (l) {
      return '<li style="margin:4px 0">' + (l && typeof l === 'object' ? l.html : esc_(l)) + '</li>';
    }).join('') + '</ul>'
    : '';
  return '<div style="font-family:Pretendard,Apple SD Gothic Neo,sans-serif;font-size:15px;line-height:1.6;color:#213536;max-width:480px">' +
    '<p style="font-size:17px;font-weight:700;margin:0 0 8px">' + esc_(lead) + '</p>' + list +
    (tail ? '<div style="margin:12px 0">' + tail + '</div>' : '') +
    '<p style="color:#7A8B8C;font-size:13px;margin-top:20px">' + esc_(orgName_()) + ' · ' + APP_NAME + (contact ? '<br>문의 ' + esc_(contact) : '') + '</p></div>';
}

function esc_(s) {
  return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
}

/**
 * 메일 보내기. 하루 한도(받는 사람 수 기준)가 모자라면 보내지 않고 '못 보낸 메일' 수를 센다.
 * 학생회 계정은 Google Workspace(Business Starter): 하루 1,500명(같은 도메인 안은 2,000명). 무료 체험 기간에는 더 낮을 수 있다.
 */
function safeMail_(to, subject, html) {
  var list = String(to || '').split(',').map(function (x) { return x.trim(); }).filter(String);
  if (!list.length) return false;
  try {
    var left = MailApp.getRemainingDailyQuota();
    if (left < list.length) { countSkipped_(); console.warn('메일 한도 부족: ' + subject); return false; }
    MailApp.sendEmail({ to: list.join(','), subject: subject, htmlBody: html, name: orgName_() || APP_NAME });
    return true;
  } catch (e) {
    console.error('메일 실패: ' + to + ' ' + e);
    countSkipped_();
    return false;
  }
}

/** 관리자에게 바로 보내는 알림. [설정] '관리자 즉시 알림'이 꺼져 있으면 보내지 않는다(아침 요약에는 들어간다). */
function adminNotify_(subject, html) {
  if (!isOn_('관리자 즉시 알림')) return false;
  return safeMail_(adminEmails_().join(','), subject, html);
}

function countSkipped_() {
  try {
    var p = PropertiesService.getScriptProperties(), k = 'mail_skip_' + ymd_(new Date());
    p.setProperty(k, String(Number(p.getProperty(k) || 0) + 1));
  } catch (e) { }
}

function mailStatus_() {
  var left = null, skipped = 0;
  try { left = MailApp.getRemainingDailyQuota(); } catch (e) { left = null; }
  try { skipped = Number(PropertiesService.getScriptProperties().getProperty('mail_skip_' + ymd_(new Date())) || 0); } catch (e) { }
  return { left: left, skipped: skipped };
}
