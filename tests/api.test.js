/*
 * 서버(apps-script/Code.gs) 자동 테스트.  실행:  node tests/api.test.js
 * 가짜 구글 서비스(tests/gas-fake.js) 위에서 돌기 때문에 인터넷도, 구글 계정도 필요 없다.
 */
const { createEnv } = require('./gas-fake');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  통과  ' + name); } catch (e) { fail++; console.log('  실패  ' + name + '\n        ' + e.message); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' 기대 ' + JSON.stringify(b) + ' / 실제 ' + JSON.stringify(a)); }
function yes(v, m) { if (!v) throw new Error(m || '참이어야 해요'); }
function err(r, re) { if (r.ok) throw new Error('거절돼야 하는데 통과했어요'); if (re && !re.test(r.error)) throw new Error('오류 문구가 달라요: ' + r.error); }

console.log('\n■ 가입 · 로그인 · 이메일 인증');
{
  const e = createEnv({ quiet: true });
  t('학교 메일이 아니면 인증번호를 보내지 않는다', () => err(e.api('emailCode', { purpose: 'signup', studentId: '20260001', email: 'a@gmail.com' }), /학교 메일/));
  let tok;
  t('인증번호로 가입한다', () => { tok = e.signup('20260001', '김관리', 'admin@kookmin.ac.kr'); yes(tok); });
  t('인증번호 없이는 가입할 수 없다', () => err(e.api('signup', { studentId: '20260002', name: '이학우', password: '123456', email: 'b@kookmin.ac.kr', phone: '01012345678', agree: true }), /인증번호/));
  t('이미 가입한 학번이면 학생회 문의 안내가 붙는다', () => err(e.api('emailCode', { purpose: 'signup', studentId: '20260001', email: 'x@kookmin.ac.kr' }), /학생회에 문의/));
  t('비밀번호를 5번 틀리면 잠긴다', () => {
    for (let i = 0; i < 5; i++) e.api('login', { studentId: '20260001', password: '000000' });
    err(e.api('login', { studentId: '20260001', password: '123456' }), /5번 틀렸/);
    delete e.cache['lgf_20260001'];
    yes(e.ok('login', { studentId: '20260001', password: '123456' }).token);
  });
  t('이메일을 바꾸려면 새 주소 인증번호가 필요하다', () => {
    err(e.api('updateProfile', { token: tok, email: 'new@kookmin.ac.kr', phone: '01011112222' }), /인증번호/);
    delete e.cache['evw_20260001'];
    e.ok('emailCode', { purpose: 'change', token: tok, email: 'new@kookmin.ac.kr' });
    eq(e.ok('updateProfile', { token: tok, email: 'new@kookmin.ac.kr', phone: '01011112222', code: e.lastCode() }).email, 'new@kookmin.ac.kr');
  });
}

console.log('\n■ 동시에 고칠 때 다른 학우 줄을 건드리지 않는다');
{
  // 잠금을 기다리는 동안 맨 위 학우(20260001)가 탈퇴해 줄이 하나씩 밀린 상황
  const mk = () => {
    const e = createEnv({ quiet: true, settings: { '관리자 학번': '20260004' } }), tok = {};
    [['20260001', '가학우'], ['20260002', '나학우'], ['20260003', '다학우'], ['20260004', '라관리']].forEach(([s, n]) => { tok[s] = e.signup(s, n, 's' + s + '@kookmin.ac.kr'); });
    return { e, tok };
  };
  const race = e => { let once = false; const gone = () => { if (!once) { once = true; e.sheets['회원'].data.splice(1, 1); } return true; }; e.ctx.LockService = { getScriptLock: () => ({ waitLock: gone, tryLock: gone, releaseLock() { } }) }; };
  const names = e => e.rows('회원').map(r => r['이름']);
  const row = (e, sid) => e.rows('회원').filter(r => String(r['학번']) === sid)[0];
  t('탈퇴: 본인 줄만 지운다', () => { const { e, tok } = mk(); race(e); e.ok('withdraw', { token: tok['20260002'], password: '123456' }); eq(names(e), ['다학우', '라관리']); });
  t('비밀번호 재설정: 본인 비밀번호만 바뀐다', () => {
    const { e } = mk(); e.cache['rst_abc'] = '20260002'; race(e); e.ok('resetPw', { reset: 'abc', password: '654321' });
    yes(e.ok('login', { studentId: '20260002', password: '654321' }).token); yes(e.ok('login', { studentId: '20260003', password: '123456' }).token);
  });
  t('연락처 바꾸기: 본인 전화번호만 바뀐다', () => {
    const { e, tok } = mk(), was = row(e, '20260003')['전화번호']; race(e);
    e.ok('updateProfile', { token: tok['20260002'], email: 's20260002@kookmin.ac.kr', phone: '01099998888' });
    yes(/99998888|9999-8888/.test(row(e, '20260002')['전화번호'])); eq(row(e, '20260003')['전화번호'], was);
  });
  t('관리자의 로그인 풀기: 고른 학우만 풀린다', () => {
    const { e, tok } = mk(), at = e.ok('adminLogin', { studentId: '20260004', password: '123456' }).token; race(e);
    e.ok('adminMemberLogout', { token: at, studentId: '20260002' }); err(e.api('me', { token: tok['20260002'] }), /로그인/); yes(e.ok('me', { token: tok['20260003'] }));
  });
  t('로그인: 마지막 로그인도 본인 줄에만 남는다', () => {
    const { e } = mk(); e.sheets['회원'].data.forEach((r, i) => { if (i) r[e.sheets['회원'].data[0].indexOf('마지막로그인')] = ''; });
    race(e); e.ok('login', { studentId: '20260002', password: '123456' }); yes(row(e, '20260002')['마지막로그인']); yes(!row(e, '20260003')['마지막로그인']);
  });
  t('사람이 몰려 잠금을 못 잡아도 로그인은 된다', () => { const { e } = mk(); e.ctx.LockService = { getScriptLock: () => ({ tryLock: () => false, releaseLock() { } }) }; yes(e.ok('login', { studentId: '20260002', password: '123456' }).token); });
}

console.log('\n■ 안내 문구가 지금 규칙과 맞는다');
{
  const e = createEnv({ quiet: true, settings: { '물품대여 열기': '', '강의실 예약 열기': '' } }), tok = e.signup('20260001', '김관리', 'admin@kookmin.ac.kr');
  t('가림막 문구의 조사가 맞다', () => { err(e.api('catalog', { token: tok }), /물품대여는 3월/); err(e.api('roomInfo', { token: tok }), /강의실 예약은 3월/); });
  t('시트에 남은 옛 기본 답변은 새 규칙으로 보인다', () => {
    e.ctx.seedFaq_(); e.ctx.table_('자주묻는질문').set(2, '답변', e.ctx.FAQ_OLD_ANSWER_);
    const a = e.ok('faq', { token: tok }).items.filter(x => /누가 빌릴/.test(x.q))[0].a; yes(/전공서적은 교육학과 학우 누구나/.test(a), a);
  });
}

console.log('\n■ 시트 수식 주입 막기');
{
  const e = createEnv({ quiet: true });
  const tok = e.signup('20260001', '김관리', 'admin@kookmin.ac.kr');
  t('= 로 시작하는 건의도 글자로 저장된다', () => {
    const r = e.ok('suggest', { category: '기타', content: '=IMPORTXML("http://x","//a")', anonymous: true });
    const row = e.rows('건의').filter(x => x['접수번호'] === r.code)[0];
    eq(row['내용'], '=IMPORTXML("http://x","//a")');
    eq(e.ok('suggestStatus', { codes: [r.code] })[0].content, '=IMPORTXML("http://x","//a")');
  });
  t('- + @ 로 시작하는 글도 그대로 읽힌다', () => {
    ['-해 주세요 과방 정리', '+82 번호로 연락 주세요', '@학생회 확인 부탁'].forEach(c => {
      const r = e.ok('suggest', { category: '기타', content: c, token: tok, anonymous: true });
      eq(e.ok('suggestStatus', { codes: [r.code] })[0].content, c);
    });
  });
  t('강의실 사용 목적에 수식을 적어도 글자로 저장된다', () => {
    const day = e.ymd(1);
    e.sheets['설정'].data.push(['주말 예약', '사용', '']);
    e.ok('roomBook', { token: tok, date: day, start: 10, end: 11, people: 3, purpose: '=1+1' });
    eq(e.rows('예약')[0]['사용 목적'], '=1+1');
  });
}

console.log('\n■ 건의 장난 방지 한도');
{
  const e = createEnv({ quiet: true });
  const a = e.signup('20260001', '김관리', 'admin@kookmin.ac.kr'), b = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  t('한 사람이 6번째 보내면 막히고, 다른 학우는 보낼 수 있다', () => {
    for (let i = 0; i < 5; i++) e.ok('suggest', { category: '기타', content: '건의 내용 ' + i, token: a, anonymous: true });
    err(e.api('suggest', { category: '기타', content: '여섯 번째 건의', token: a, anonymous: true }), /연달아/);
    yes(e.ok('suggest', { category: '기타', content: '다른 학우의 건의', token: b, anonymous: true }).code);
  });
  t('익명 건의에는 이름·이메일이 저장되지 않는다', () => {
    yes(e.rows('건의').every(r => r['이름'] === '' && r['이메일'] === ''));
  });
}

console.log('\n■ 물품 대여 · 반납');
{
  const e = createEnv({ quiet: true });
  const admin = e.signup('20260001', '김관리', 'admin@kookmin.ac.kr'), stu = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  e.add('납부자', { '학번': '20260002', '이름': '이학우' });
  e.add('물품', { '물품번호': 'B-001', '구분': '전공서적', '이름': '교육학개론', '반납 기한': '7일', '상태': '대여가능' });
  e.add('물품', { '물품번호': 'W-001', '구분': '복지물품', '이름': '우산', '반납 기한': '당일', '상태': '대여가능' });
  const at = e.ok('adminLogin', { studentId: '20260001', password: '123456' }).token;
  let rid;
  t('학생회비 미납부자도 전공서적은 빌리고 반납할 수 있다', () => {
    e.ok('rent', { token: admin, itemIds: ['B-001'] });
    const r0 = e.rows('대여기록')[0]['대여ID'];
    e.ok('requestReturn', { token: admin, rentalIds: [r0] }); e.ok('adminConfirm', { token: at, rentalIds: [r0] });
    eq(e.rows('물품')[0]['상태'], '대여가능');
    e.sheets['대여기록'].data.splice(1, 1);
  });
  t('미납부자는 복지물품을 빌릴 수 없고, 목록에는 잠김 정보가 온다', () => {
    err(e.api('rent', { token: admin, itemIds: ['W-001'] }), /복지물품은 학생회비 납부자만/);
    eq(e.rows('물품')[1]['상태'], '대여가능', '물품 상태는 그대로');
    const c = e.ok('catalog', { token: admin }); eq([c.member, c.memberOnly], [false, ['복지물품']]);
    eq(e.ok('catalog', { token: stu }).member, true);
    yes(Array.isArray(e.ok('home', { token: admin }).rentMine), '미납부자도 홈에 내 대여가 온다');
  });
  t('빌리면 물품이 대여중이 된다', () => {
    e.ok('rent', { token: stu, itemIds: ['B-001'] });
    eq(e.rows('물품')[0]['상태'], '대여중'); rid = e.rows('대여기록')[0]['대여ID'];
  });
  t('같은 물품을 다시 빌릴 수 없다', () => err(e.api('rent', { token: stu, itemIds: ['B-001'] }), /방금 다른 사람/));
  t('반납 신청 → 관리자 확인 → 대여가능, 처리자에 관리자 이름', () => {
    e.ok('requestReturn', { token: stu, rentalIds: [rid] });
    e.ok('adminConfirm', { token: at, rentalIds: [rid] });
    eq(e.rows('물품')[0]['상태'], '대여가능'); eq(e.rows('대여기록')[0]['처리자'], '김관리');
  });
  t('대여 중에 사용중지로 바꾼 물품은 반납을 확인해도 사용중지로 남는다', () => {
    e.ok('rent', { token: stu, itemIds: ['W-001'] });
    const r2 = e.rows('대여기록')[1]['대여ID'];
    e.sheets['물품'].data[2][e.H['물품'].indexOf('상태')] = '사용중지';
    e.ok('adminConfirm', { token: at, rentalIds: [r2] });
    eq(e.rows('물품')[1]['상태'], '사용중지');
  });
}

console.log('\n■ 강의실 예약');
{
  const e = createEnv({ quiet: true, settings: { '주말 예약': '사용' } });
  const a = e.signup('20260001', '김관리', 'admin@kookmin.ac.kr'), b = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  const day = e.ymd(1);
  t('예약하면 같은 시간은 다른 학우가 잡을 수 없다', () => {
    e.ok('roomBook', { token: a, date: day, start: 13, end: 15, people: 3 });
    err(e.api('roomBook', { token: b, date: day, start: 14, end: 16, people: 3 }), /방금 다른 사람/);
  });
  t('2명은 하루 2시간까지', () => err(e.api('roomBook', { token: b, date: day, start: 9, end: 12, people: 2 }), /2명이면/));
  t('취소하면 그 시간이 다시 열린다', () => {
    const rid = e.ok('roomMine', { token: a })[0].rid;
    e.ok('roomCancel', { token: a, rid });
    yes(e.ok('roomBook', { token: b, date: day, start: 14, end: 16, people: 3 }).rid);
  });
}

console.log('\n■ 학과 공지');
{
  const e = createEnv({ quiet: true });
  const admin = e.signup('20260001', '김관리', 'admin@kookmin.ac.kr'), stu = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  const at = e.ok('adminLogin', { studentId: '20260001', password: '123456' }).token;
  const save = o => e.ok('adminNoticeSave', Object.assign({ token: at, category: '학사', content: '내용이에요', target: '전체 학우' }, o));
  t('공지 시트가 없어도 학우 화면은 빈 목록을 받는다', () => { eq(e.ok('notices', { token: stu }).list, []); yes(!e.sheets['공지']); });
  t('관리자가 아니면 공지를 올릴 수 없다', () => err(e.api('adminNoticeSave', { token: stu, category: '학사', title: '제목' }), /로그인/));
  t('로그인하지 않으면 공지를 볼 수 없다', () => err(e.api('notices', {}), /로그인/));
  let ids = {};
  t('공지를 올리면 시트에 한 줄이 생기고 작성자가 남는다', () => {
    ids.soon = save({ title: '수강 정정 안내', deadline: e.ymd(2) }).id;
    ids.later = save({ title: '교육학과 MT 참가 신청', category: '행사', deadline: e.ymd(10), link: 'https://forms.gle/abc' }).id;
    ids.always = save({ title: '과방 이용 수칙', category: '학생회', deadline: '' }).id;
    ids.today = save({ title: '장학금 서류 제출', category: '장학', deadline: e.ymd(0) }).id;
    ids.past = save({ title: '지난 특강 신청', category: '행사', deadline: e.ymd(-3) }).id;
    ids.old = save({ title: '오래전 공지', deadline: e.ymd(-40) }).id;
    eq(e.rows('공지').length, 6); eq(e.rows('공지')[0]['작성자'], '김관리');
  });
  t('순서: 상시 고정 → 마감 가까운 순 → 마감된 공지는 아래로', () => {
    const list = e.ok('notices', { token: stu }).list;
    eq(list.map(n => n.title), ['과방 이용 수칙', '장학금 서류 제출', '수강 정정 안내', '교육학과 MT 참가 신청', '지난 특강 신청']);
    eq(list.map(n => n.closed), [false, false, false, false, true]);
    eq(list.map(n => n.daysLeft), [-9999, 0, 2, 10, -3]);
    eq(list.map(n => n.deadline === ''), [true, false, false, false, false], '상시는 deadline이 빈 글자');
  });
  t('마감한 지 30일이 넘은 공지는 학우 화면에서 사라진다(시트에는 남는다)', () => {
    yes(!e.ok('notices', { token: stu }).list.some(n => n.title === '오래전 공지'));
    yes(e.rows('공지').some(r => r['제목'] === '오래전 공지'));
  });
  t('중요 공지는 맨 위로 올라간다', () => {
    save({ id: ids.later, title: '교육학과 MT 참가 신청', category: '행사', deadline: e.ymd(10), important: true });
    eq(e.ok('notices', { token: stu }).list[0].title, '교육학과 MT 참가 신청');
  });
  t('홈 요약에는 진행 중인 공지만, 내용 없이 실린다', () => {
    const h = e.ok('home', { token: stu });
    eq(h.notices.length, 4); yes(h.notices.every(n => n.content === undefined && !n.closed));
  });
  t('내리면 학우 화면에서 사라지고, 다시 게시하면 돌아온다', () => {
    e.ok('adminNoticeStatus', { token: at, id: ids.soon, status: '내림' });
    yes(!e.ok('notices', { token: stu }).list.some(n => n.id === ids.soon));
    e.ok('adminNoticeStatus', { token: at, id: ids.soon, status: '게시' });
    yes(e.ok('notices', { token: stu }).list.some(n => n.id === ids.soon));
  });
  t('지우면 시트에서 줄이 사라진다', () => { e.ok('adminNoticeDelete', { token: at, id: ids.old }); eq(e.rows('공지').length, 5); });
  t('잘못된 입력은 거절한다(제목 없음·없는 날짜·이상한 링크·없는 분류)', () => {
    err(e.api('adminNoticeSave', { token: at, category: '학사', title: '' }), /제목/);
    err(e.api('adminNoticeSave', { token: at, category: '학사', title: '제목이에요', deadline: '2026-02-31' }), /없는 날짜/);
    err(e.api('adminNoticeSave', { token: at, category: '학사', title: '제목이에요', link: 'javascript:alert(1)' }), /https/);
    err(e.api('adminNoticeSave', { token: at, category: '없는분류', title: '제목이에요' }), /분류/);
  });
  t('시트에서 손으로 추가한 줄(공지ID 없음)도 보이고, 관리자 화면에서 고치면 ID가 붙는다', () => {
    e.add('공지', { '상태': '게시', '분류': '기타', '제목': '시트에서 쓴 공지', '마감일': e.ymd(5) });
    const n = e.ok('notices', { token: stu }).list.filter(x => x.title === '시트에서 쓴 공지')[0];
    yes(/^ROW\d+$/.test(n.id));
    const r = e.ok('adminNoticeSave', { token: at, id: n.id, category: '기타', title: '시트에서 쓴 공지(수정)', deadline: e.ymd(5) });
    yes(/^N\d{6}-/.test(r.id));
  });
  t('공지 작업이 관리기록에 남는다', () => {
    const log = e.rows('관리기록').map(r => r['작업']);
    yes(log.includes('공지 저장') && log.includes('공지 게시·내림') && log.includes('공지 삭제'));
    yes(e.rows('관리기록').every(r => r['처리자'] === '김관리'));
  });
  t('상시 공지도 daysLeft가 숫자다(google.script.run은 null 칸을 빼고 보내서 화면에 D-undefined가 떴다)', () => {
    yes(e.ok('notices', { token: stu }).list.every(n => typeof n.daysLeft === 'number'));
    yes(e.ok('home', { token: stu }).notices.every(n => typeof n.daysLeft === 'number'));
  });
  t('마감 시각을 30분 단위로 정한다: 시트에는 "날짜 시각"으로, 화면에는 시각까지', () => {
    const id = save({ title: '시각 있는 공지', deadline: e.ymd(3), dueTime: '18:30' }).id;
    eq(e.rows('공지').filter(r => r['공지ID'] === id)[0]['마감일'], e.ymd(3) + ' 18:30');
    const n = e.ok('notices', { token: stu }).list.filter(x => x.id === id)[0];
    eq(n.dueTime, '18:30'); yes(/ 18:30$/.test(n.deadlineLabel), n.deadlineLabel);
  });
  t('시각을 안 고르면 그날 23:59', () => {
    const id = save({ title: '시각 없는 공지', deadline: e.ymd(4) }).id;
    eq(e.ok('notices', { token: stu }).list.filter(x => x.id === id)[0].dueTime, '23:59');
  });
  t('30분 단위가 아닌 시각은 거절한다', () => {
    err(e.api('adminNoticeSave', { token: at, category: '학사', title: '이상한 시각', deadline: e.ymd(2), dueTime: '18:15' }), /30분/);
    err(e.api('adminNoticeSave', { token: at, category: '학사', title: '이상한 시각', deadline: e.ymd(2), dueTime: '24:00' }), /30분/);
  });
  t('오늘 이미 지난 시각이면 바로 마감, 아직이면 진행 중', () => {
    const now = new Date(), pad = x => String(x).padStart(2, '0');
    const past = new Date(now.getTime() - 3600000), fut = new Date(now.getTime() + 3600000);
    if (past.getDate() !== now.getDate() || fut.getDate() !== now.getDate()) return; // 자정 무렵에는 건너뛴다
    e.add('공지', { '상태': '게시', '분류': '기타', '제목': '한 시간 전 마감', '마감일': e.ymd(0) + ' ' + pad(past.getHours()) + ':' + pad(past.getMinutes()) });
    e.add('공지', { '상태': '게시', '분류': '기타', '제목': '한 시간 뒤 마감', '마감일': e.ymd(0) + ' ' + pad(fut.getHours()) + ':' + pad(fut.getMinutes()) });
    const l = e.ok('notices', { token: stu }).list;
    eq(l.filter(x => x.title === '한 시간 전 마감')[0].closed, true); eq(l.filter(x => x.title === '한 시간 뒤 마감')[0].closed, false);
  });
  t('시트가 날짜로 바꿔 둔 칸도 읽는다(날짜만이면 23:59, 시각이 있으면 그 시각)', () => {
    const d1 = new Date(); d1.setDate(d1.getDate() + 6); d1.setHours(0, 0, 0, 0);
    const d2 = new Date(d1.getTime()); d2.setHours(14, 30);
    e.add('공지', { '상태': '게시', '분류': '기타', '제목': '날짜 칸', '마감일': d1 });
    e.add('공지', { '상태': '게시', '분류': '기타', '제목': '날짜시각 칸', '마감일': d2 });
    const l = e.ok('notices', { token: stu }).list;
    eq(l.filter(x => x.title === '날짜 칸')[0].dueTime, '23:59'); eq(l.filter(x => x.title === '날짜시각 칸')[0].dueTime, '14:30');
  });
  t('제목에 수식을 적어도 글자로 저장된다', () => {
    save({ title: '=HYPERLINK("http://x")', deadline: '' });
    yes(e.ok('notices', { token: stu }).list.some(n => n.title === '=HYPERLINK("http://x")'));
  });
}

console.log('\n■ 회원 관리 · 관리자 권한');
{
  const e = createEnv({ quiet: true });
  e.signup('20260001', '김관리', 'admin@kookmin.ac.kr'); const stu = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  t('관리자 학번이 아니면 관리자 로그인이 거절된다', () => err(e.api('adminLogin', { studentId: '20260002', password: '123456' }), /관리자로 등록된/));
  const at = e.ok('adminLogin', { studentId: '20260001', password: '123456' }).token;
  t('회원 찾기에 가입일이 연-월-일 시:분으로 나온다', () => yes(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(e.ok('adminMembers', { token: at, q: '이학' }).list[0].joined)));
  t('로그인 풀기 뒤에는 예전 토큰이 무효가 된다', () => { e.ok('adminMemberLogout', { token: at, studentId: '20260002' }); err(e.api('me', { token: stu }), /로그인/); });
  t('회원 삭제는 학번을 똑같이 적어야 한다', () => {
    err(e.api('adminMemberDelete', { token: at, studentId: '20260002', confirm: '20260009' }));
    e.ok('adminMemberDelete', { token: at, studentId: '20260002', confirm: '20260002' }); eq(e.rows('회원').length, 1);
  });
  t('관리자 학번에서 빠지면 바로 막힌다', () => { e.sheets['설정'].data.find(r => r[0] === '관리자 학번')[1] = '20269999'; err(e.api('adminData', { token: at }), /로그인/); });
}

console.log('\n■ 매일 알림');
{
  const e = createEnv({ quiet: true });
  e.props['mail_skip_2020-01-01'] = '3';
  t('dailyJob이 오류 없이 돌고, 오래된 "못 보낸 메일" 기록을 지운다', () => { e.ctx.dailyJob(); yes(!('mail_skip_2020-01-01' in e.props)); });
}

console.log('\n■ V9 보안: 비밀번호 · 로그인 유지 · 탈퇴 · 중복 건의 · 백업');
{
  const e = createEnv({ quiet: true });
  const tok = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  const userRow = () => e.rows('회원').find(r => String(r['학번']) === '20260002');
  t('새 비밀번호는 시트에 없는 비밀 값을 섞은 v2 형식으로 저장된다', () => yes(/^v2\$/.test(userRow()['비밀번호(암호화)'])));
  t('V8 형식 비밀번호도 로그인되고, 로그인하면 v2로 바뀐다', () => {
    const row = e.sheets['회원'].data.find(r => String(r[0]) === '20260002'), hc = e.H['회원'].indexOf('비밀번호(암호화)'), sc = e.H['회원'].indexOf('솔트');
    row[hc] = e.ctx.legacyHash_('123456', row[sc]);
    yes(e.ok('login', { studentId: '20260002', password: '123456' }).token);
    yes(/^v2\$/.test(userRow()['비밀번호(암호화)']));
    err(e.api('login', { studentId: '20260002', password: '654321' }), /맞지 않아요/);
  });
  t('토큰에 발급일이 들어가고, 180일이 지난 토큰은 거절된다', () => {
    eq(tok.split('.').length, 4);
    const p = tok.split('.'), body = p[0] + '.' + p[1] + '.' + (Number(p[2]) - 181);
    err(e.api('me', { token: body + '.' + e.ctx.sign_(body) }), /로그인/);
  });
  t('V8 토큰(발급일 없음)도 받고, 앱을 열면 새 토큰을 준다', () => {
    const u = e.ctx.findUser_('20260002'), b = u.studentId + '.' + u.ver, old = b + '.' + e.ctx.sign_(b);
    yes(e.ok('me', { token: old }).studentId);
    eq(e.ok('home', { token: old }).token.split('.').length, 4);
    eq(e.ok('home', { token: tok }).token, undefined, '막 받은 토큰은 바꾸지 않는다');
  });
  t('같은 건의를 연달아 보내면 한 번만 접수된다', () => {
    const a = e.ok('suggest', { token: tok, category: '기타', content: '복사기가 고장났어요', anonymous: true });
    const b = e.ok('suggest', { token: tok, category: '기타', content: '복사기가 고장났어요', anonymous: true });
    eq(a.code, b.code); eq(e.rows('건의').length, 1);
  });
  t('빌린 물품이 있으면 탈퇴할 수 없고, 비밀번호가 틀려도 안 된다', () => {
    err(e.api('withdraw', { token: tok, password: '000000' }), /맞지 않아요/);
    e.add('대여기록', { '상태': '대여중', '물품번호': 'B-1', '품목': '책', '이름': '이학우', '학번': '20260002', '대여ID': 'R1' });
    err(e.api('withdraw', { token: tok, password: '123456' }), /반납/);
    e.sheets['대여기록'].data.pop();
  });
  t('탈퇴하면 회원 줄이 지워지고 토큰도 무효가 된다', () => {
    delete e.cache['lgf_20260002'];
    e.ok('withdraw', { token: tok, password: '123456' });
    eq(e.rows('회원').length, 0); err(e.api('me', { token: tok }), /로그인/);
  });
  t('백업은 일주일에 한 번 만들고, 8개까지만 남긴다', () => {
    yes(e.ctx.weeklyBackup_());
    eq(e.ctx.weeklyBackup_(), null, '일주일 안에는 다시 만들지 않는다');
    for (let i = 0; i < 10; i++) e.ctx.weeklyBackup_(true);
    const fid = e.ctx.getSetting_('백업 폴더 ID'); yes(fid, '백업 폴더 ID가 [설정]에 남는다');
    eq(Object.values(e.files).filter(f => f.folderId === fid && !f.trashed).length, 8);
  });
  t('화면을 다른 사이트에 넣지 못하게 한다(ALLOWALL을 쓰지 않는다)', () => yes(!/XFrameOptionsMode\.ALLOWALL/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'))));
}

console.log('\n■ V9 기능: 열 자동 추가 · 공지 사진/예약 게시/읽음/메일 · 일정 · 기록 · 질문 · 혜택 사진 · 통계 · 알림');
{
  const e = createEnv({ quiet: true });
  const tok = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  e.signup('20260001', '김관리', 'admin@kookmin.ac.kr');
  const at = e.ok('adminLogin', { studentId: '20260001', password: '123456' }).token;
  const PX = 'data:image/png;base64,iVBORw0KGgo=';
  // 운영 시트처럼: V8 머리글만 있는 [공지]·[혜택]·[예약]
  const oldN = e.H['공지'].filter(h => h !== '게시시작' && h !== '사진'), oldL = e.H['혜택'].filter(h => h !== '사진');
  e.mkSheet('공지', [oldN, oldN.map(h => ({ '상태': '게시', '분류': '학사', '제목': '시트에서 쓴 공지' })[h] || '')]);
  e.sheets['혜택'].data = [oldL, oldL.map(h => ({ '묶음': '식당', '이름': '학식', '링크': 'https://example.com', '사용': '사용' })[h] || '')];
  e.sheets['예약'].data = [e.H['예약'].filter(h => h !== '전날알림')];
  t('V8 시트에 없는 새 열(게시시작·사진·전날알림)은 처음 읽을 때 맨 끝에 붙는다', () => {
    eq(e.ok('notices', { token: tok }).list[0].title, '시트에서 쓴 공지'); eq(e.ok('links', {})[0].items[0].name, '학식'); e.ok('roomInfo', {});
    yes(e.sheets['공지'].data[0].slice(-2).join() === '게시시작,사진');
    yes(e.sheets['혜택'].data[0].slice(-1)[0] === '사진');
    yes(e.sheets['예약'].data[0].slice(-1)[0] === '전날알림');
  });
  let nid;
  t('공지에 사진을 붙이면 학우 화면에 사진 주소가 온다', () => {
    nid = e.ok('adminNoticeSave', { token: at, category: '행사', title: '사진 공지', content: '내용', photos: [PX, PX] }).id;
    const n = e.ok('notices', { token: tok }).list.find(x => x.id === nid);
    eq(n.photos.length, 2); yes(/thumbnail\?id=/.test(n.photos[0].thumb));
    yes(Object.values(e.files).filter(f => !f.trashed && /사진 공지/.test(f.name)).every(f => f.shared), '링크가 있는 사람 보기로 연다');
  });
  t('고칠 때 뺀 사진은 휴지통으로 가고, 남긴 사진은 그대로다', () => {
    const n = e.ok('notices', { token: tok }).list.find(x => x.id === nid);
    e.ok('adminNoticeSave', { token: at, id: nid, category: '행사', title: '사진 공지', content: '내용', keepPhotos: [n.photos[0].id], photos: [] });
    eq(e.ok('notices', { token: tok }).list.find(x => x.id === nid).photos.map(p => p.id), [n.photos[0].id]);
    yes(e.files[n.photos[1].id].trashed);
  });
  t('사진은 6장까지', () => err(e.api('adminNoticeSave', { token: at, category: '행사', title: '많은 사진', photos: [PX, PX, PX, PX, PX, PX, PX] }), /6장/));
  t('예약 게시: 게시 시각 전에는 학우에게 안 보이고, 관리자에게는 [예약]으로 보인다', () => {
    const d = new Date(Date.now() + 3 * 86400000), ymd = e.ctx.ymd_(d);
    const r = e.ok('adminNoticeSave', { token: at, category: '학사', title: '나중 공지', publishAt: ymd + ' 09:00' });
    yes(!e.ok('notices', { token: tok }).list.some(x => x.id === r.id));
    const a = r.notices.live.find(x => x.id === r.id); yes(a.scheduled && a.publishAt === ymd + ' 09:00');
    const row = e.sheets['공지'].data.find(x => x.includes(r.id)), c = e.sheets['공지'].data[0].indexOf('게시시작');
    row[c] = e.ymd(-1) + ' 09:00';
    e.handEdit(); yes(e.ok('notices', { token: tok }).list.some(x => x.id === r.id), '게시 시각이 지나면 보인다');
  });
  t('게시 시각이 30분 단위가 아니거나 마감보다 늦으면 거절', () => {
    err(e.api('adminNoticeSave', { token: at, category: '학사', title: '이상한 시각', publishAt: e.ymd(2) + ' 09:10' }), /30분/);
    err(e.api('adminNoticeSave', { token: at, category: '학사', title: '거꾸로', deadline: e.ymd(2), dueTime: '10:00', publishAt: e.ymd(3) + ' 09:00' }), /마감보다/);
  });
  t('공지를 열면 읽음이 한 번만 남고, 관리자에게 읽은 사람 수가 보인다', () => {
    e.ok('noticeRead', { token: tok, id: nid }); delete e.cache['nr_' + nid + '_20260002']; e.ok('noticeRead', { token: tok, id: nid });
    eq(e.rows('공지읽음').length, 1);
    eq(e.ok('adminData', { token: at }).notices.live.find(x => x.id === nid).reads, 1);
  });
  t('공지를 메일로 보내는 기능은 없다(저장해도 학우에게 메일이 가지 않는다)', () => {
    const before = e.mails.length;
    e.ok('adminNoticeSave', { token: at, category: '학생회', title: '메일 없는 공지', content: '안녕', mail: true });
    eq(e.mails.length, before);
  });
  t('알림 설정: 기본은 모두 켬, 끄면 [알림설정]에 남는다', () => {
    eq(e.ok('prefs', { token: tok }), { rent: true, room: true });
    eq(e.ok('prefs', { token: tok, set: { rent: false } }).rent, false);
    eq(e.rows('알림설정')[0]['반납 알림'], '끔');
  });
  t('반납 알림을 끄면 하루 전 메일이 안 가고, 연체 메일은 그대로 간다', () => {
    const tomorrow = new Date(Date.now() + 86400000); tomorrow.setHours(23, 59, 0, 0);
    e.add('대여기록', { '상태': '대여중', '물품번호': 'B-1', '품목': '책', '이름': '이학우', '학번': '20260002', '이메일': 'b@kookmin.ac.kr', '대여ID': 'R1', '대여일시': new Date(), '반납기한': tomorrow });
    e.add('대여기록', { '상태': '대여중', '물품번호': 'B-2', '품목': '책2', '이름': '이학우', '학번': '20260002', '이메일': 'b@kookmin.ac.kr', '대여ID': 'R2', '대여일시': new Date(Date.now() - 9 * 86400000), '반납기한': new Date(Date.now() - 2 * 86400000) });
    e.ctx.dailyJob();
    const mine = e.mails.filter(m => m.to === 'b@kookmin.ac.kr');
    yes(!mine.some(m => /반납해 주세요/.test(m.subject)) && mine.some(m => /기한이 지났어요/.test(m.subject)));
    e.ok('prefs', { token: tok, set: { rent: true } });
  });
  t('강의실 예약 전날 아침에 한 번 알린다', () => {
    e.add('예약', { '상태': '예약확정', '날짜': e.ymd(1), '시작': 10, '끝': 12, '이름': '이학우', '학번': '20260002', '이메일': 'b@kookmin.ac.kr', '예약ID': 'K1', '예약일시': new Date() });
    eq(e.ctx.roomReminders_(), 1); eq(e.ctx.roomReminders_(), 0, '두 번 보내지 않는다');
  });
  t('학과 일정: 관리자가 넣으면 달력에 공지 마감과 함께 나온다', () => {
    const r = e.ok('adminEventSave', { token: at, date: e.ymd(5), end: e.ymd(7), title: '중간고사', category: '시험' });
    e.ok('adminNoticeSave', { token: at, category: '학사', title: '마감 공지', deadline: e.ymd(3) });
    const c = e.ok('calendar', { token: tok });
    yes(c.events.some(x => x.kind === 'event' && x.title === '중간고사' && x.end === e.ymd(7)));
    yes(c.events.some(x => x.kind === 'notice' && x.title === '마감 공지'));
    err(e.api('adminEventSave', { token: at, date: e.ymd(5), end: e.ymd(4), title: '거꾸로' }), /끝나는 날/);
    eq(e.ok('adminEventDelete', { token: at, id: r.id }).events.length, 0);
  });
  t('이달의 캘린더: 분류는 인스타 범례 5가지, V9 처음 분류(시험·학생회 등)는 가까운 것으로 읽는다', () => {
    eq(e.ok('calendar', { token: tok }).categories, ['공약', '정기행사', '운영', '학사', '임용/한능검']);
    e.add('일정', { '날짜': e.ymd(2), '제목': '옛 분류 일정', '분류': '시험', '사용': '사용' });
    eq(e.ok('calendar', { token: tok }).events.find(x => x.title === '옛 분류 일정').category, '학사');
  });
  t('일정 여러 개를 한 번에 넣고, 한 줄이라도 틀리면 몇 번째 줄인지 알려 준다', () => {
    const r = e.ok('adminEventBulk', { token: at, items: [
      { date: e.ymd(1), end: e.ymd(3), title: '바탕 집행부원 서류 모집', category: '운영' },
      { date: e.ymd(4), title: '종강총회', category: '정기행사' }, { date: e.ymd(5), title: '임용 1차 발표', category: '임용/한능검' }] });
    eq(r.count, 3); yes(r.events.some(x => x.title === '종강총회' && x.category === '정기행사'));
    err(e.api('adminEventBulk', { token: at, items: [{ date: e.ymd(1), title: '좋은 줄' }, { date: e.ymd(3), end: e.ymd(1), title: '거꾸로 줄' }] }), /2번째 줄/);
  });
  t('이달의 캘린더 포스터: 달마다 사진과 인스타 링크를 올리면 달력에 함께 온다', () => {
    const PX2 = 'data:image/png;base64,iVBORw0KGgo=';
    e.ok('adminPosterSave', { token: at, month: '2026-12', photos: [PX2], link: 'https://www.instagram.com/p/abc/' });
    const P = e.ok('calendar', { token: tok }).posters['2026-12'];
    eq(P.photos.length, 1); eq(P.link, 'https://www.instagram.com/p/abc/');
    e.ok('adminPosterSave', { token: at, month: '2026-12', keepPhotos: [], photos: [PX2, PX2], link: '' });
    eq(e.ok('calendar', { token: tok }).posters['2026-12'].photos.length, 2, '다시 올리면 바꾼다');
    eq(e.rows('월간캘린더').length, 1);
    err(e.api('adminPosterSave', { token: at, month: '2026-13' }), /몇 월/);
  });
  t('내 지난 기록: 대여·예약을 최근 순으로, 요약과 함께', () => {
    const h = e.ok('history', { token: tok });
    eq(h.rentals.length, 2); eq(h.rooms.length, 1); eq(h.summary.roomHours, 2); yes(h.rentals.some(r => r.late));
  });
  t('자주 묻는 질문: 시트가 없으면 기본 질문, 관리자가 고치면 시트가 생긴다', () => {
    yes(e.ok('faq', {}).items.length >= 5);
    const r = e.ok('adminFaqSave', { token: at, category: '기타', q: '과방은 어디인가요?', a: '북악관 1층이에요', order: 0 });
    yes(e.rows('자주묻는질문').length === 9 && e.ok('faq', {}).items[0].q === '과방은 어디인가요?');
    e.ok('adminFaqDelete', { token: at, id: r.id }); eq(e.rows('자주묻는질문').length, 8);
  });
  t('혜택: 링크 없이 사진만 있어도 학우 화면에 보이고, 둘 다 없으면 거절', () => {
    err(e.api('adminLinkSave', { token: at, title: '빈 혜택', group: '할인' }), /링크나 사진/);
    e.ok('adminLinkSave', { token: at, title: '도서관 이용 안내', group: '도서관', desc: '로그인 후 화면 정리', photos: [PX, PX, PX] });
    const g = e.ok('links', {}).find(x => x.group === '도서관');
    eq(g.items[0].photos.length, 3); eq(g.items[0].url, '');
  });
  t('혜택 고치기·지우기는 이름까지 맞아야 한다(그 사이 시트가 바뀐 경우 대비)', () => {
    const L = e.ok('adminData', { token: at }).links.find(x => x.name === '도서관 이용 안내');
    err(e.api('adminLinkSave', { token: at, id: L.id, name: '다른 이름', title: '도서관 이용 안내', url: 'https://lib.kookmin.ac.kr' }), /찾을 수 없어요/);
    const r = e.ok('adminLinkSave', { token: at, id: L.id, name: L.name, title: '도서관 이용 안내', url: 'https://lib.kookmin.ac.kr', keepPhotos: [L.photos[0].id] });
    eq(r.links.find(x => x.name === '도서관 이용 안내').photos.length, 1);
    e.ok('adminLinkDelete', { token: at, id: L.id, name: L.name }); yes(!e.ok('links', {}).some(x => x.group === '도서관'));
  });
  t('운영 통계: 이번 학기 대여·예약·건의 수와 CSV 원자료', () => {
    const st = e.ok('adminStats', { token: at, from: e.ymd(-30), to: e.ymd(30) });
    eq(st.rent.total, 2); eq(st.room.total, 1); eq(st.room.byHour[10] + st.room.byHour[11], 2); eq(st.raw.rentals.length, 2); yes(st.notice.total >= 3);
    err(e.api('adminStats', { token: at, from: e.ymd(1), to: e.ymd(-1) }), /앞이에요/);
    err(e.api('adminStats', { token: tok }), /로그인/);
  });
}

console.log('\n■ V9 시트 정리');
{
  const e = createEnv({ quiet: true });
  t('앱이 알아서 쓰는 시트는 처음 만들 때부터 숨기고, 학생회가 고치는 시트는 그대로 보인다', () => {
    const tok = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
    e.ok('prefs', { token: tok, set: { rent: false } });
    yes(e.sheets['알림설정'].hidden, '[알림설정]은 숨김');
    e.signup('20260001', '김관리', 'admin@kookmin.ac.kr');
    const at = e.ok('adminLogin', { studentId: '20260001', password: '123456' }).token;
    e.ok('adminEventSave', { token: at, date: e.ymd(1), title: '보이는 일정', category: '학사' });
    yes(!e.sheets['일정'].hidden, '[일정]은 보임');
  });
  t('시트 정리: 숨길 시트 7개를 숨기고, [숨긴 시트 보기]로 다시 보인다', () => {
    ['물품신고', '대여정지', '예약중지', '관리기록', '공지읽음', '월간캘린더'].forEach(n => e.sheets[n] || e.mkSheet(n, [e.H[n]]));
    e.ctx.arrangeSheets_();
    eq(Object.values(e.sheets).filter(x => x.hidden).length, 7);
    yes(!e.sheets['회원'].hidden && !e.sheets['설정'].hidden);
    e.ctx.showHiddenSheets(); eq(Object.values(e.sheets).filter(x => x.hidden).length, 0);
  });
}

console.log('\n■ 3월 오픈 전 가림막');
{
  const e = createEnv({ quiet: true, settings: { '물품대여 열기': '사용 안 함', '강의실 예약 열기': '사용 안 함' } });
  const tok = e.signup('20260002', '이학우', 'b@kookmin.ac.kr');
  t('닫혀 있으면 학우의 물품대여·강의실 요청을 모두 거절하고, 홈에 닫힘을 알린다', () => {
    ['catalog', 'rent', 'mine', 'requestReturn'].forEach(n => err(e.api(n, { token: tok }), /3월에 열려요/));
    ['roomInfo', 'roomBook', 'roomMine', 'roomCancel', 'roomCheckout'].forEach(n => err(e.api(n, { token: tok }), /3월에 열려요/));
    const h = e.ok('home', { token: tok }); eq([h.rentOpen, h.roomOpen], [false, false]);
    yes(e.ok('links', {}) && e.ok('calendar', { token: tok }) && e.ok('suggest', { token: tok, category: '기타', content: '건의는 열려 있어요' }), '건의·혜택·캘린더는 열림');
  });
  t('시트에서 "사용"으로 바꾸면 바로 열린다', () => {
    e.sheets['설정'].data.find(r => r[0] === '물품대여 열기')[1] = '사용';
    yes(e.ok('catalog', { token: tok })); eq(e.ok('home', { token: tok }).rentOpen, true);
    err(e.api('roomInfo', {}), /3월에 열려요/);
  });
  t('설정 줄이 아예 없어도(운영 시트) 기본은 닫힘', () => {
    const e2 = createEnv({ quiet: true }); e2.sheets['설정'].data = e2.sheets['설정'].data.filter(r => !/열기$/.test(r[0]));
    err(e2.api('roomInfo', {}), /3월에 열려요/);
  });
}

console.log('\n■ 속도: 서버 캐시 · 묶음 요청');
{
  const e = createEnv({ quiet: true });
  const tok = e.signup('20260002', '이학우', 'b@kookmin.ac.kr'); e.signup('20260001', '김관리', 'admin@kookmin.ac.kr');
  const at = e.ok('adminLogin', { studentId: '20260001', password: '123456' }).token;
  e.ok('adminNoticeSave', { token: at, category: '학사', title: '첫 공지' });
  t('같은 공지 목록은 두 번째부터 시트를 다시 읽지 않는다', () => {
    e.ok('notices', { token: tok });
    let reads = 0; const orig = e.ctx.readNotices_; e.ctx.readNotices_ = function () { reads++; return orig.apply(this, arguments); };
    e.ok('notices', { token: tok }); e.ok('notices', { token: tok }); e.ctx.readNotices_ = orig;
    eq(reads, 0);
  });
  t('관리자가 공지를 고치면 바로 새로 읽는다', () => {
    e.ok('adminNoticeSave', { token: at, category: '행사', title: '둘째 공지' });
    yes(e.ok('notices', { token: tok }).list.some(x => x.title === '둘째 공지'));
  });
  t('묶음 요청: 공지·캘린더·혜택·자주 묻는 질문을 한 번에 준다', () => {
    const b = e.ok('bundle', { token: tok });
    yes(b.notices.list.length === 2 && Array.isArray(b.calendar.events) && Array.isArray(b.links) && b.faq.items.length > 0);
    eq(Object.keys(e.ok('bundle', { token: tok, want: ['faq'] })), ['faq']);
    err(e.api('bundle', {}), /로그인/);
    const u = e.ok('bundle', { token: tok, want: ['catalog', 'room'] });
    yes(Array.isArray(u.catalog.items) && u.room.room && Array.isArray(u.room.booked), '물품·강의실도 미리 받는다');
  });
  t('가림막이 닫혀 있으면 묶음으로도 물품·강의실을 주지 않는다', () => {
    const x = createEnv({ quiet: true, settings: { '물품대여 열기': '', '강의실 예약 열기': '' } }), k = x.signup('20260001', '김관리', 'admin@kookmin.ac.kr');
    const u = x.ok('bundle', { token: k, want: ['catalog', 'room'] }); yes(!u.catalog && !u.room);
  });
}

console.log('\n■ 화면 파일 짝 맞춤');
{
  const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
  const inner = (file, open, close) => { const s = fs.readFileSync(path.join(R, 'apps-script', file), 'utf8'); const b = s.lastIndexOf('\n' + close); const a = s.lastIndexOf(open + '\n', b); return s.slice(a + open.length + 1, b); };
  [['Index.html', 'app.js', '<script>', '</script>'], ['Admin.html', 'admin.js', '<script>', '</script>'], ['Common.html', 'common.js', '<script>', '</script>'], ['Styles.html', 'styles.css', '<style>', '</style>']].forEach(j => {
    t('apps-script/' + j[0] + ' 안의 내용이 ' + j[1] + '와 같다', () => yes(inner(j[0], j[2], j[3]) === fs.readFileSync(path.join(R, j[1]), 'utf8').replace(/\n+$/, ''), '다르면 node tests/sync-apps-script.js 를 돌려 주세요'));
  });
  t('sw.js의 화면 파일 지문이 지금 파일과 같다(다르면 학우에게 옛 화면이 남는다)', () => { try { require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'sync-apps-script.js'), '--check'], { stdio: 'pipe' }); } catch (e) { throw new Error('node tests/sync-apps-script.js 를 돌려 주세요'); } });
  t('루트 화면 스크립트에 문법 오류가 없다', () => ['app.js', 'admin.js', 'common.js', 'sw.js'].forEach(f => new Function(fs.readFileSync(path.join(R, f), 'utf8'))));
}

console.log('\n결과: 통과 ' + pass + ' · 실패 ' + fail + '\n');
process.exit(fail ? 1 : 0);
