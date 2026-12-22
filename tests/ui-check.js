/*
 * 화면 자동 점검(선택).  실행:  node tests/ui-check.js [스크린샷 폴더]
 * 연습용 서버(tests/dev-server.js)를 띄우고 실제 브라우저(Playwright)로 눌러 본다. Playwright가 없으면 건너뛴다.
 */
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('Playwright가 없어 화면 점검을 건너뛰어요.'); process.exit(0); }
const { spawn } = require('child_process'), path = require('path'), fs = require('fs');
const OUT = process.argv[2] || path.join(require('os').tmpdir(), 'batang-shots'); fs.mkdirSync(OUT, { recursive: true });
const PORT = 8791, BASE = 'http://localhost:' + PORT;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  통과  ' + m); } else { fail++; console.log('  실패  ' + m); } };
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'dev-server.js')], { env: Object.assign({}, process.env, { PORT, API_DELAY: 60 }), stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 900));
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, acceptDownloads: true });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); // 글꼴 등 바깥 주소가 막힌 환경은 넘어간다
    await pg.addInitScript(() => { try { localStorage.setItem('bth_intro', '1'); localStorage.setItem('bth_a2hs', '1'); } catch (e) { } });
    const shot = n => pg.screenshot({ path: path.join(OUT, n + '.png') });
    const view = () => pg.evaluate(() => stack[stack.length - 1]);
    const settle = () => pg.waitForFunction(() => !document.querySelector('.nav-push') && !document.getElementById('navGhost'), null, { timeout: 3000 });

    console.log('\n■ 학우 화면');
    await pg.goto(BASE + '/index.html'); await pg.waitForSelector('#l_id');
    ok(await pg.evaluate(() => !!document.querySelector('.login .login-card')), '로그인 카드가 로그인 화면 안에 있다');
    await shot('01-login');
    await pg.fill('#l_id', '20260002'); await pg.fill('#l_pw', '123456'); await pg.click('#loginBtn');
    await pg.waitForSelector('#tiles'); await pg.waitForTimeout(1300);
    ok(await pg.textContent('#tabs .tb-i i') === '6', '아래 메뉴 [공지]에 안 읽은 공지 6개');
    ok(!/놓치지 마세요/.test(await pg.textContent('#app')), '홈에 공지를 따로 늘어놓지 않는다(아래 메뉴 [공지]와 종에서 본다)');
    await shot('02-home');

    ok((await pg.$$eval('#tabs button', els => els.map(e => e.dataset.tab))).join() === 'home,notices,cal,profile' && await pg.isVisible('#tabs'), '아래 메뉴는 홈·공지·캘린더·내 정보 네 칸');
    ok(await pg.evaluate(() => document.querySelector('#myBox').compareDocumentPosition(document.querySelector('#tiles')) & 4) > 0, '홈 순서: 내 대여·예약 → 네 가지 메뉴');
    // 넘김 도중: 새 화면이 고정된 한 장으로 들어오고, 이전 화면 복사본이 아래에 있다
    await pg.click('.tile >> nth=3');
    await pg.waitForTimeout(110);
    const mid = await pg.evaluate(() => { const l = document.querySelector('.fade.nav-push'), g = document.querySelector('#navGhost.push'); return { layer: !!l, ghost: !!g, x: l ? l.getBoundingClientRect().left : null, op: l ? getComputedStyle(l).opacity : null }; });
    ok(mid.layer && mid.ghost && mid.x > 0 && mid.op === '1', '앞으로 넘길 때 새 화면이 불투명한 채 오른쪽에서 들어온다 (x=' + Math.round(mid.x) + ')');
    await shot('03-push-mid');
    await settle();
    ok(await view() === 'links' && await pg.evaluate(() => getComputedStyle(document.querySelector('#app > .fade')).position === 'static'), '넘김이 끝나면 보통 화면으로 돌아온다');
    await pg.click('#tabs [data-tab=notices]');
    ok(await view() === 'notices' && await pg.evaluate(() => !document.getElementById('navGhost') && !document.querySelector('.top [aria-label="뒤로"]')), '아래 메뉴는 넘김 효과 없이 바로 바뀌고, 뒤로 화살표가 없다');
    await pg.waitForSelector('.nt');
    const titles = await pg.$$eval('.nt .nt-t', els => els.map(e => e.textContent.replace(' (안 읽음)', '').trim()));
    ok(titles[0] === '교육학과 가을 MT 참가 신청', '중요 공지가 맨 위');
    ok((await pg.$$eval('.nt-h', els => els.map(e => e.firstChild.textContent))).join('|') === '중요 공지|상시 공지|진행 중', '중요 → 상시 → 진행 중 순서로 묶인다');
    ok(titles.slice(3).join('|') === '2학기 교육학과 성적우수 장학금 서류 제출|2027학년도 1학기 복수전공·부전공 신청 안내|교육봉사 동아리 겨울 활동 참가자 모집', '진행 중은 마감이 가까운 순');
    ok(await pg.locator('.nt.closed').count() === 0 && await pg.locator('.nt-more').count() === 1, '마감된 공지는 접혀 있다');
    await shot('04-notices');
    await pg.click('.nt-more'); ok(await pg.locator('.nt.closed').count() === 1, '눌러서 마감된 공지를 펼친다');
    // 테스트용(Apps Script) 화면은 google.script.run으로 받는데, 이때 값이 null인 칸은 빠져서 온다 → 같은 상황을 만들어 본다
    const undef = await pg.evaluate(() => { S.notices.list.forEach(n => { if (!n.deadline) delete n.daysLeft; }); renderNotices(); return /undefined|NaN/.test(document.querySelector('#ntList').textContent); });
    ok(!undef, '마감 없는 공지에 D-undefined가 뜨지 않는다(칸이 빠져 와도 "상시")');
    await pg.fill('#nt_q', '장학'); ok(await pg.locator('.nt').count() === 1 && await pg.evaluate(() => document.activeElement.id === 'nt_q'), '찾기: 글자를 쳐도 입력칸이 유지되고 결과만 바뀐다');
    await pg.fill('#nt_q', '없는말'); ok(/맞는 공지가 없어요/.test(await pg.textContent('#ntList')), '찾는 공지가 없으면 안내와 [전체 공지 보기]');
    await shot('05-search-empty');
    await pg.click('text=전체 공지 보기');
    await pg.click('.chips button:has-text("행사")'); ok(await pg.locator('.nt:not(.closed)').count() === 1, '분류 칩으로 거른다');
    await pg.click('.chips button:has-text("전체")');
    await pg.click('.nt-more'); await pg.evaluate(() => window.scrollTo(0, 200)); const y0 = await pg.evaluate(() => window.scrollY);
    await pg.click('.nt:has-text("장학금 서류 제출")'); await settle();
    ok(await view() === 'notice' && /23:59까지/.test(await pg.textContent('.nt-meta')), '공지를 누르면 마감 기한·대상·내용이 보인다');
    ok(await pg.locator('.bottom a.btn').count() === 1 && await pg.locator('.nt-body').count() === 1, '링크가 있으면 아래에 [신청·안내 페이지 열기]');
    await shot('06-notice');
    await pg.click('.top .icon-btn[aria-label="뒤로"]'); await pg.waitForTimeout(120);
    const pop = await pg.evaluate(() => { const g = document.querySelector('#navGhost.pop .nav-mover'); return { ghost: !!g, x: g ? g.getBoundingClientRect().left : 0, under: getComputedStyle(document.querySelector('#app > .fade')).position }; });
    ok(pop.ghost && pop.x > 0 && pop.under === 'static', '뒤로 갈 때 지금 화면이 오른쪽으로 빠지고 이전 화면이 아래에 그대로 있다 (x=' + Math.round(pop.x) + ')');
    await shot('07-pop-mid'); await settle();
    ok(y0 > 50 && Math.abs(await pg.evaluate(() => window.scrollY) - y0) < 4, '뒤로 오면 보던 스크롤 자리로 돌아온다');
    ok(await pg.locator('.nt.unread').count() === 5, '읽은 공지는 안 읽음 표시가 사라진다');
    await pg.click('#tabs [data-tab=home]'); await pg.waitForTimeout(200);
    ok(await pg.textContent('#tabs .tb-i i') === '5', '아래 메뉴 숫자가 5로 줄었다');
    await pg.click('#bellBtn'); await pg.click('.al-list [data-go^=openNotice] >> nth=0'); await settle();
    ok(await view() === 'notice', '홈의 종에서 곧 마감 공지로 바로 간다');
    await pg.click('.top .icon-btn[aria-label="뒤로"]'); await settle();
    ok(await view() === 'home', '거기서 뒤로 가면 홈');

    // 하단 버튼이 있는 화면: 넘김 도중에도 버튼이 화면 바닥에 붙어 있다
    await pg.click('.tile >> nth=1'); await pg.waitForTimeout(140);
    const bb = await pg.evaluate(() => { const el = document.querySelector('#app .bottom'); const r = el.getBoundingClientRect(); return Math.round(window.innerHeight - r.bottom); });
    ok(bb === 0, '넘김 도중에도 하단 버튼이 바닥에 붙어 있다'); await settle();
    await pg.evaluate(() => home()); await settle();
    // 기존 흐름: 빌리기
    await pg.click('.tile >> nth=0'); await settle(); await pg.waitForSelector('.item');
    ok(await view() === 'pick' && await pg.locator('#rentTabs button').count() === 2 && !(await pg.isVisible('#tabs')), '물품대여를 누르면 바로 목록이 열리고, 위에 [빌리기 | 내 대여], 아래 메뉴는 숨는다');
    await shot('02b-rent');

    await pg.click('.item >> nth=0'); await pg.click('#pickBtn'); await pg.click('#rentBtn'); await pg.waitForSelector('.due'); await settle();
    ok(await view() === 'rented', '물품 빌리기가 끝까지 된다');
    await pg.click('.bottom .btn'); await settle(); ok(await view() === 'home', '확인을 누르면 홈으로');
    await pg.waitForTimeout(2800); await shot('02e-home-mine');
    await pg.click('#myBox .qbar:has-text("반납하기")'); await settle(); await pg.waitForSelector('#retBtn');
    ok(await view() === 'mine' && /내 대여 1/.test(await pg.textContent('#rentTabs')), '홈 맨 위 [반납하기]로 [내 대여]가 열린다'); await shot('02c-mine');
    await pg.click('#rentTabs button:has-text("빌리기")'); ok(await view() === 'pick', '탭으로 빌리기와 내 대여를 오간다');
    await pg.click('.top [aria-label="뒤로"]'); await settle(); ok(await view() === 'home', '탭을 오간 뒤에도 뒤로 한 번이면 홈');
    // 버튼은 누르는 즉시 바뀌고, 완료는 서버가 답한 뒤에만
    await pg.evaluate(() => { stack = ['home']; go('mine'); }); await settle(); if (await pg.isDisabled('#retBtn')) await pg.click('.item');
    const inst = await pg.evaluate(() => { const b = document.querySelector('#retBtn'); b.click(); return b.textContent + '/' + stack[stack.length - 1]; });
    ok(inst === '반납하고 있어요/mine', '반납 버튼은 누르는 즉시 "반납하고 있어요"로 바뀌고, 완료 화면은 서버가 답한 뒤에 뜬다');
    await pg.waitForFunction(() => stack[stack.length - 1] === 'returned'); await settle(); await pg.click('.bottom .btn'); await settle();
    // 미리 받기
    await pg.evaluate(() => { S.room = null; S.roomAt = 0; S.cat = null; S.catAt = 0; prefetchAt = 0; prefetch(); }); await pg.waitForFunction(() => S.room && S.cat);
    ok(await pg.evaluate(() => { go('room'); return !!document.querySelector('#cal .days'); }), '홈을 보는 동안 물품·강의실을 미리 받아, 누르면 기다림 없이 달력이 보인다'); await settle(); await pg.waitForTimeout(200); await shot('02d-room');
    await pg.evaluate(() => home()); await settle();

    await pg.evaluate(() => call('rent', { itemIds: [S.cat.items.filter(i => i.available)[0].id], reports: [] }).then(() => refreshHome())); // 아래 알림·캘린더 점검용으로 하나 빌려 둔다
    console.log('\n■ V9 학우 화면: 알림함 · 달력 · 자주 묻는 질문 · 내 정보 · 혜택 사진');
    await pg.evaluate(() => { localStorage.removeItem('bth_alSeen'); home(); }); await settle(); await pg.waitForTimeout(300);
    ok(await pg.locator('#bellBtn i').count() === 1, '홈 종에 빨간 숫자(볼 알림)가 있다');
    await pg.click('#bellBtn'); await pg.waitForSelector('.al-list');
    const al = await pg.$$eval('.al-list .qbar b', els => els.map(e => e.textContent));
    ok(al.some(t => /내일 · 교육학과 종강 총회/.test(t)), '알림함에 내일 학과 일정이 보인다 (' + al.length + '개)');
    await shot('10-alerts');
    const went = [], seenWas = await pg.evaluate(() => { const v = localStorage.getItem('bth_ntSeen'); localStorage.removeItem('bth_ntSeen'); noGhost = true; home(); openAlerts(); return v; });
    for (const k of await pg.$$eval('.al-list [data-go]', els => [...new Set(els.map(e => e.dataset.go.split('(')[0]))])) {
      await pg.evaluate(() => { noGhost = true; home(); openAlerts(); }); await pg.click('.al-list [data-go^=' + k + '] >> nth=0'); await settle(); went.push(k + '→' + await view());
    }
    await pg.evaluate(v => localStorage.setItem('bth_ntSeen', v), seenWas);
    ok(went.length >= 2 && went.every(x => !/→home$/.test(x)), '알림을 누르면 그 화면으로 간다 (' + went.join(', ') + ')');
    await pg.evaluate(() => { noGhost = true; home(); openAlerts(); }); await pg.waitForSelector('.al-list');
    await pg.click('.overlay [data-x]'); await pg.waitForTimeout(300);
    ok(await pg.locator('#bellBtn i').count() === 0, '알림함을 한 번 열면 숫자가 사라진다');
    await pg.click('#tabs [data-tab=cal]'); await pg.waitForSelector('.cgrid .cd');
    await pg.waitForFunction(() => document.querySelectorAll('.cd .dots i').length > 0);
    ok(await pg.locator('.cd.today.on').count() === 1, '달력은 오늘이 골라진 채 열린다');
    const sk = await pg.evaluate(() => { const keep = S.cal; S.cal = null; S.calLoading = true; paintCal(); const r = { grid: !!document.querySelector('#calGrid.cal-sk[aria-busy="true"]'), rows: document.querySelectorAll('#calAgenda .sk-row').length };
      S.cal = keep; S.calLoading = false; paintCal(); r.after = !document.querySelector('.cal-sk'); return r; });
    ok(sk.grid && sk.rows === 3 && sk.after, '캘린더를 불러오는 동안 일정 자리와 목록에 스켈레톤이 보이고, 다 받으면 사라진다');
    const barsIn = async () => { await pg.evaluate(() => { const ev = S.cal.events.find(x => x.kind === 'event' && x.end > x.date); S.calDay = ev.date; S.calMonth = ev.date.slice(0, 7); paintCal(); }); const n = await pg.locator('.cd .bars .bar').count(); await pg.evaluate(() => { S.calDay = ymdToday(); S.calMonth = S.calDay.slice(0, 7); paintCal(); }); return n; };
    ok(await barsIn() >= 6 && await pg.locator('.cd .dots i.mine').count() >= 1 && /종강 총회/.test(await pg.textContent('#calAgenda')) && /반납/.test(await pg.textContent('#calAgenda')), '학과 일정은 색 막대, 내 반납일·공지 마감은 회색 점, 다가오는 일정에 둘 다 보인다');
    await shot('11-calendar');
    const tomorrow = await pg.evaluate(() => ymdToday(1));
    if (tomorrow.slice(0, 7) === await pg.evaluate(() => S.calMonth)) { await pg.click('.cd[data-d="' + tomorrow + '"]'); ok(/종강 총회/.test(await pg.textContent('#calAgenda')), '날짜를 누르면 그날 일정이 아래에 보인다'); }
    else ok(true, '날짜를 누르면 그날 일정이 아래에 보인다 (내일이 다음 달이라 건너뜀)');
    await pg.click('.cal-head [aria-label="다음 달"]'); ok(/\d+년 \d+월/.test(await pg.textContent('#calTitle')), '다음 달로 넘긴다');
    await pg.click('#tabs [data-tab=home]');
    await pg.click('.help-btn'); await pg.waitForSelector('.help-tabs');
    ok(await pg.isVisible('#helpGuide') && !(await pg.isVisible('#helpFaq')), "'?'를 누르면 [앱 사용법] 탭부터 보인다");
    await pg.click('.help-tabs button:has-text("자주 묻는 질문")'); await pg.waitForSelector('#helpFaq .faq details');
    ok(await pg.textContent('.faq summary >> nth=0') !== '' && /과방은 언제/.test(await pg.textContent('#faqBox')), '자주 묻는 질문이 분류별로 보인다');
    await pg.fill('#faq_q', '비밀번호'); ok(await pg.locator('.faq details').count() === 1 && await pg.locator('.faq details[open]').count() === 1, '찾으면 맞는 질문만 펼쳐서 보인다');
    await shot('12-faq'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    await pg.evaluate(() => home()); await settle();
    await pg.click('#tabs [data-tab=profile]'); await pg.waitForSelector('.hist-sum'); await pg.waitForSelector('.pref');
    ok(await pg.locator('.hrow').count() >= 2, '내 정보에 지난 대여 기록이 보인다');
    await pg.click('.pref >> nth=1'); await pg.waitForFunction(() => /껐어요/.test(document.querySelector('#toast').textContent));
    ok(await pg.getAttribute('.pref >> nth=1', 'aria-checked') === 'false', '알림 설정을 끄면 바로 저장된다');
    await shot('13-profile');
    await pg.evaluate(() => { S.links = [{ group: '도서관', items: [{ id: 'L9', name: '도서관 DB 찾아가기', desc: '로그인 후 순서', url: 'https://lib.kookmin.ac.kr', photos: [{ id: 'a', thumb: 'img/og-image.png', view: 'img/og-image.png' }, { id: 'b', thumb: 'img/icon-512.png', view: 'img/icon-512.png' }] }] }]; stack = ['home']; go('links'); });
    await settle(); await pg.click('button.lk'); await pg.waitForSelector('.lk-photos img');
    ok(await pg.locator('.lk-photos .lk-ph').count() === 2 && await pg.locator('.lk-sheet a.btn').count() === 1, '사진이 있는 혜택은 안내 사진과 [바로 가기]를 먼저 보여 준다');
    await shot('14-link-photos');
    await pg.click('.lk-ph >> nth=0'); await pg.waitForSelector('.vw-img img');
    await pg.click('.vw-nav.next'); ok(/2 \/ 2/.test(await pg.textContent('.vw-top')), '사진을 크게 보고 다음 사진으로 넘긴다');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(250); ok(await pg.locator('.overlay.viewer').count() === 0, 'Esc로 사진 창을 닫는다');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(250);
    await pg.evaluate(() => { S.links = null; home(); }); await settle();

    console.log('\n■ 동작 줄이기 설정');
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); const p2 = await c2.newPage();
    await p2.addInitScript(() => { try { localStorage.setItem('bth_intro', '1'); } catch (e) { } });
    await p2.goto(BASE + '/index.html'); await p2.fill('#l_id', '20260002'); await p2.fill('#l_pw', '123456'); await p2.click('#loginBtn'); await p2.waitForSelector('#tiles');
    await p2.click('.tile >> nth=3');
    ok(await p2.evaluate(() => !document.getElementById('navGhost') && !document.querySelector('.nav-push')), '넘김 효과 없이 바로 바뀐다'); await c2.close();

    console.log('\n■ 휴대폰에 저장해 두고 바로 열기 · 좁은 화면');
    const c3 = await b.newContext({ viewport: { width: 320, height: 640 } }), p3 = await c3.newPage();
    await p3.addInitScript(() => { try { localStorage.setItem('bth_intro', '1'); } catch (e) { } });
    await p3.goto(BASE + '/'); await p3.fill('#l_id', '20260002'); await p3.fill('#l_pw', '123456'); await p3.click('#loginBtn'); await p3.waitForSelector('#tiles');
    const over = [];
    for (const v of ['home', 'notices', 'cal', 'profile', 'pick', 'mine', 'room', 'suggest', 'links', 'sgMine', 'roomMine']) { await p3.evaluate(v => { noGhost = true; stack = v === 'home' ? [] : ['home']; go(v); }, v); await p3.waitForTimeout(150); if (await p3.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.ph-t')].some(e => e.scrollWidth > e.clientWidth))) over.push(v); }
    ok(!over.length, '폭 320px에서도 옆으로 넘치거나 제목이 잘리지 않는다' + (over.length ? ': ' + over : ''));
    await p3.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)); await p3.waitForFunction(() => navigator.serviceWorker.controller);
    const hits = []; await c3.route('**/*', r => { const q = r.request(); if (!q.serviceWorker() && /\.(js|css)|\/$/.test(new URL(q.url()).pathname)) hits.push(q.url()); return r.continue(); });
    await c3.setOffline(true); await p3.reload(); await p3.waitForSelector('#tiles .tile', { timeout: 4000 });
    ok(await p3.isVisible('#tabs'), '인터넷이 끊겨도 저장해 둔 화면으로 홈이 바로 열린다'); await c3.close();

    console.log('\n■ 관리자 화면');
    await pg.goto(BASE + '/admin.html'); await pg.fill('#a_sid', '20260001'); await pg.fill('#a_pw', '123456'); await pg.click('#loginBtn');
    await pg.waitForSelector('.seg.groups');
    ok((await pg.$$eval('.seg.groups button', els => els.map(e => e.childNodes[0].textContent.trim()))).join('|') === '오늘 할 일|물품|강의실|소식|더보기', '관리자 위쪽 구역은 5개: 오늘 할 일 · 물품 · 강의실 · 소식 · 더보기');
    ok(await pg.locator('.seg.groups button.on:has-text("오늘 할 일")').count() === 1, '관리자 화면은 [오늘 할 일]부터 열린다');
    await shot('08a-admin-today');
    await pg.click('.seg.groups button:has-text("소식")');
    ok((await pg.$$eval('.subsec button', els => els.map(e => e.textContent.trim()))).join('|') === '공지|캘린더', '[소식] 안에 공지·캘린더 탭');
    await pg.waitForSelector('#pane .rc');
    ok(await pg.locator('#pane .rc').count() === 6, '진행 중 공지 6개'); await shot('08-admin-notices');
    await pg.click('text=새 공지 쓰기'); await pg.waitForSelector('#nfTitle'); await pg.waitForTimeout(350); await shot('09-admin-form');
    await pg.click('#nfSave'); ok(/분류/.test(await pg.textContent('#toast')), '분류를 안 고르면 알려 준다');
    await pg.click('#nfCat button:has-text("모집")'); await pg.fill('#nfTitle', '학생회 집행부원 모집');
    const d = await pg.evaluate(() => { const x = new Date(); x.setDate(x.getDate() + 1); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); });
    ok(await pg.$eval('#nfTime', s => s.disabled && s.options.length === 49 && s.value === '23:59'), '마감 시각은 30분 단위 48칸 + 23:59, 날짜를 고르기 전에는 잠겨 있다');
    await pg.fill('#nfDead', d); await pg.selectOption('#nfTime', '18:30');
    ok(/내일 18:30에 마감/.test(await pg.textContent('#nfDeadHint')), '날짜·시각을 고르면 언제 내려가는지 알려 준다');
    await pg.fill('#nfBody', '함께할 집행부원을 찾아요.'); await pg.click('#nfSave'); await pg.waitForFunction(() => !document.querySelector('#nfTitle'));
    await pg.waitForFunction(() => document.querySelectorAll('#pane .rc').length === 7);
    ok(/18:30까지/.test(await pg.textContent('#pane .rc:has-text("집행부원")')), '공지를 올리면 목록에 바로 보이고, 마감 시각까지 나온다');
    await pg.click('#pane .rc:has-text("집행부원") button:has-text("내리기")'); await pg.click('.overlay .btn.primary'); await pg.waitForFunction(() => document.querySelectorAll('#pane .rc').length === 6);
    await pg.click('.stat:has-text("내린 공지")'); ok(await pg.locator('#pane .rc').count() === 1, '내린 공지는 [내린 공지]로 간다');
    await pg.click('#pane button:has-text("다시 게시")'); await pg.waitForFunction(() => /없어요/.test(document.querySelector('#pane').textContent));
    ok(true, '다시 게시할 수 있다');
    console.log('\n■ V9 관리자 화면: 일정 · 혜택·질문 · 통계 · 공지 읽음');
    await pg.click('.seg.groups button:has-text("소식")'); await pg.click('.subsec button:has-text("공지")'); await pg.click('.stat:has-text("진행 중")'); await pg.waitForSelector('#pane .rc');
    ok(/읽음 \d+\/2명/.test(await pg.textContent('#pane')), '공지 카드에 읽은 학우 수가 보인다');
    await pg.click('text=새 공지 쓰기'); await pg.waitForSelector('#nfPics .pp-add');
    ok(await pg.locator('#nfPub').count() === 1 && await pg.locator('#nfMail').count() === 0, '공지 쓰기에 사진·게시 시각이 있고, 메일 보내기는 없다');
    await pg.click('.overlay [data-x]'); await pg.waitForTimeout(250);
    await pg.click('.subsec button:has-text("캘린더")'); await pg.waitForSelector('#admCal .cd');
    const nEv = await pg.locator('#pane .rc:not(.poster-rc)').count();
    const day = await pg.evaluate(() => A.calMonth + '-20');
    await pg.click('#admCal [data-d="' + day + '"]'); await pg.waitForSelector('#evTitle');
    ok(await pg.inputValue('#evDate') === day, '관리자 달력에서 날짜를 누르면 그날로 일정 넣기가 열린다');
    await pg.fill('#evTitle', '겨울방학 시작'); await pg.click('#evCat button:has-text("학사")'); await pg.click('#evSave');
    await pg.waitForFunction(n => document.querySelectorAll('#pane .rc:not(.poster-rc)').length === n + 1, nEv); ok(true, '일정을 넣으면 목록에 바로 보인다');
    await pg.click('text=여러 개 한 번에'); await pg.waitForSelector('#ebText');
    const mo = await pg.evaluate(() => Number(A.calMonth.slice(5)));
    await pg.fill('#ebText', mo + '/21-' + mo + '/23 바탕 집행부원 모집 면접 #운영\n' + mo + '월 24일 크리스마스 (정기행사)\n' + mo + '/26 임용 2차 접수 임용\n날짜 없는 줄');
    ok(/빨간 줄 1개/.test(await pg.textContent('#ebSave')) && await pg.locator('.eb.bad').count() === 1, '붙여 넣으면 바로 미리 보이고, 날짜를 읽을 수 없는 줄은 빨갛게 알려 준다');
    const cats = await pg.$$eval('.eb:not(.bad) .chip', els => els.map(e => e.textContent)).then(x => x.join(','));
    ok(cats === '운영,정기행사,임용/한능검', '#분류 · (분류) · 맨 끝 낱말로 분류를 알아본다 (' + cats + ')');
    await pg.fill('#ebText', mo + '/21-' + mo + '/23 바탕 집행부원 모집 면접 #운영\n' + mo + '/26 임용 2차 접수 임용');
    await pg.click('#ebSave'); await pg.waitForFunction(n => document.querySelectorAll('#pane .rc:not(.poster-rc)').length === n + 3, nEv);
    ok(true, '여러 개를 한 번에 넣는다');
    await shot('15-admin-cal');
    await pg.click('.seg.groups button:has-text("더보기")');
    ok((await pg.$$eval('.subsec button', els => els.map(e => e.textContent.replace(/\d+/g, '').trim()))).join('|') === '건의|혜택·질문|회원|통계', '[더보기] 안에 건의·혜택·질문·회원·통계 탭');
    await pg.click('.subsec button:has-text("혜택·질문")'); await pg.waitForSelector('#pane .rc');
    await pg.click('text=혜택 넣기'); await pg.waitForSelector('#lfName'); await pg.fill('#lfName', '사진만 있는 혜택'); await pg.click('#lfSave');
    ok(/링크나 사진/.test(await pg.textContent('#toast')), '링크도 사진도 없으면 넣지 않는다');
    await pg.setInputFiles('#lfPics input[type=file]', path.join(__dirname, '..', 'img', 'og-image.png')); await pg.waitForSelector('#lfPics .pp-i.new');
    await shot('16-admin-link-form');
    await pg.click('#lfSave'); await pg.waitForFunction(() => /사진만 있는 혜택/.test(document.querySelector('#pane').textContent));
    ok(/사진 1장/.test(await pg.textContent('#pane .rc:has-text("사진만 있는 혜택")')), '사진을 올린 혜택이 목록에 보인다');
    await pg.click('.tabs button:has-text("자주 묻는 질문")'); ok(await pg.locator('#pane .rc').count() >= 9, '자주 묻는 질문 목록');
    await pg.click('.subsec button:has-text("통계")'); await pg.click('#pane ~ * button, .btn:has-text("이번 학기")').catch(() => { });
    await pg.waitForSelector('.stat-card', { timeout: 5000 });
    ok(await pg.locator('.bar-row').count() > 3, '통계: 이번 학기 숫자와 막대가 보인다');
    const dl = pg.waitForEvent('download'); await pg.click('text=학기 보고서용 CSV 내려받기'); const file = await dl;
    ok(/\.csv$/.test(file.suggestedFilename()), 'CSV를 내려받는다 (' + file.suggestedFilename() + ')');
    await shot('17-admin-stats');
    ok(errs.length === 0, '브라우저 오류 없음' + (errs.length ? ': ' + errs.slice(0, 3).join(' / ') : ''));
  } catch (e) { fail++; console.log('  실패  점검이 중간에 멈췄어요: ' + e.message.split('\n')[0]); }
  await b.close(); srv.kill();
  console.log('\n결과: 통과 ' + pass + ' · 실패 ' + fail + ' · 스크린샷 ' + OUT + '\n');
  process.exit(fail ? 1 : 0);
})();
