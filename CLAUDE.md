# 바탕화면 (교육학과 학생회 '바탕' 학우용 웹앱)

교육학과 학생회 '바탕'의 학우용 웹앱입니다. 학과 공지, 물품 대여, 강의실 예약, 건의함, KMU 혜택, 관리자 화면이 있습니다.
현재 버전은 V8이고, V9(출시 전 점검: 보안·성능·검색 차단 + 알림함·학과 달력·이용 기록·알림 설정·공지 사진/예약 게시/읽음/메일·자주 묻는 질문·혜택 안내 사진·운영 통계)를 테스트용에서 확인하는 단계입니다. 운영 방법은 `docs/운영안내.md`.

## 폴더 구조
- **루트(GitHub Pages 화면)**: `index.html`, `admin.html`, `app.js`, `admin.js`, `common.js`, `styles.css`, `admin.css`, `config.js`, `logos.js`, `sw.js`(서비스 워커), `offline.html`, `img/`
  - 학우와 관리자가 실제로 보는 화면입니다.
  - `config.js`의 `BATANG_API`는 구글 시트 쪽 웹앱 주소(`…/exec`)입니다. **이 주소를 바꾸지 마세요.**
- **`apps-script/`(구글 시트 쪽 서버)**: `Code.gs`, `Index.html`, `Admin.html`, `Common.html`, `Styles.html`, `Logos.html`, `appsscript.json`
  - 서버 로직과 데이터 읽고 쓰기는 `Code.gs`에 있습니다.
  - `apps-script/*.html`은 구글 안에서 직접 보여 주는 화면이고, 루트 화면과 **같은 화면의 다른 버전**입니다. 화면을 고칠 때는 두 쪽이 모두 맞는지 확인하세요.
  - `Index.html`의 `<script>` 안은 `app.js`, `Admin.html`의 `<script>`는 `admin.js`·`<style>`은 `admin.css`, `Common.html`은 `common.js`, `Styles.html`의 `<style>` 안은 `styles.css`와 내용이 같습니다. 루트 파일을 고친 뒤 `node tests/sync-apps-script.js`로 옮겨 주세요.
  - `Logos.html`은 그림을 GitHub Pages의 `img/` 주소로 불러옵니다(`logos.js`와 같은 그림). 그림 이름을 바꾸면 두 파일을 함께 고칩니다.
- **`tests/`(자동 테스트·연습용 서버)**: 운영·테스트 시트와 무관하게 컴퓨터에서만 돕니다. 아래 [검증 방법] 참고.

## 배포 구조
- `main`에 `apps-script/` 파일이 올라가면 GitHub Actions(`.github/workflows/deploy-apps-script.yml`)가 구글 시트의 Apps Script에 자동으로 올리고, 같은 배포 주소를 새 버전으로 갱신합니다.
- **운영 시트에 바로 반영되므로**, `main`에 합치는 순간 학우들이 쓰는 서버가 바뀝니다.
- 루트 화면은 GitHub Pages로 자동 배포됩니다.

## 작업 규칙
1. **`main`에 직접 커밋하지 않습니다.** 작업 브랜치를 만들고 PR로 합칩니다. 브랜치 이름은 `v6-기능이름` 형식으로 짓습니다.
2. 수정 전에 **무엇을 어느 파일에서 바꿀지 먼저 요약**하고, 승인을 받은 뒤 고칩니다.
3. 시트 열 이름을 바꾸지 않습니다. `Code.gs`의 `HEADERS`가 열 이름으로 칸을 찾기 때문입니다. 열을 추가할 때는 `HEADERS`의 맨 끝에 붙이고 `ADDED_COLS_`에도 적습니다(운영 시트에 없으면 처음 읽을 때 맨 오른쪽에 저절로 붙음).
7. 스크립트 속성 `SESSION_SECRET`(로그인)과 `PW_PEPPER`(비밀번호)는 지우거나 바꾸지 않습니다. 바뀌면 모든 학우가 로그인하지 못합니다.
4. 비밀 값(`.clasprc.json`, 관리자 PIN, 비밀번호, 세션 비밀키)은 코드, 커밋 메시지, 채팅에 넣지 않습니다.
5. 커밋 메시지와 주석, 화면 문구는 **한국어**로 씁니다.
6. 기존 기능을 지우기 전에 어떤 학우 기능에 영향이 있는지 먼저 확인합니다.

## 검증 방법
- 자동 테스트(서버): `node tests/api.test.js` — `Code.gs`를 가짜 구글 서비스(시트·캐시·메일·드라이브) 위에서 돌려 가입·대여·예약·건의·공지·일정·알림·통계·관리자 권한을 확인합니다. 인터넷·구글 계정이 필요 없습니다. **고친 뒤 항상 통과해야 합니다.**
- 화면 자동 점검(선택): `node tests/ui-check.js` — Playwright가 있으면 실제 브라우저로 로그인·공지·화면 넘김·알림함·달력·내 정보·혜택 사진·관리자 공지/일정/혜택/통계를 눌러 봅니다.
- 연습용 서버: `node tests/dev-server.js` → `http://localhost:8787` (학우 20260002 / 123456, 관리자 `/admin.html` 20260001 / 123456). 끄면 데이터가 사라지는 가짜 서버입니다.
- 서버 확인: 웹앱 주소 뒤에 `?ping=1`을 붙이면 `{"ok":true …}`가 나와야 합니다.
- 화면 확인: 로그인, 물품 목록, 강의실 예약 화면이 열리는지 봅니다.
- 실기기 확인(사용자): 사파리, 크롬, 카카오톡 인앱 브라우저에서 버튼과 화면이 정상인지 확인합니다. Claude Code가 대신 할 수 없습니다.

## 테스트 (테스트용 시트 사본)
- 운영 시트에서 바로 테스트하지 않는 것을 원칙으로 합니다.
- **테스트용 환경**: 운영 시트의 사본(개인정보를 지운 것)과 거기 붙은 별도 Apps Script 프로젝트입니다.
  - GitHub 비밀 값 `STAGING_SCRIPT_ID`(사본 스크립트 ID), `STAGING_DEPLOYMENT_ID`(사본 웹앱 배포 ID)를 씁니다.
  - `staging` 브랜치에 `apps-script/` 변경을 올리면 GitHub Actions가 **테스트용에만** 배포합니다. 운영은 바뀌지 않습니다.
  - 테스트는 사본 웹앱 주소(`…/exec`, 관리자는 `…/exec?page=admin`)로 엽니다. GitHub Pages 화면은 운영 서버를 부르므로 테스트에 쓰지 않습니다.
- **작업 순서**: `v6-기능이름` 브랜치에서 작업 → `staging`에 합쳐 올려 테스트 → 확인되면 PR로 `main`에 합침(운영 배포).
- `staging` 브랜치는 테스트가 끝나면 `main`과 같게 맞춰 둡니다.
