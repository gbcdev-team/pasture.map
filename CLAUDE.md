# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 개요

교회 목장(소그룹) 좌석 배치도 웹페이지. 배치도 이미지(`assets/seatmap.jpg`) 위에 투명 좌석 버튼을 얹고, 클릭하면 해당 목장의 목원 명단을 팝업으로 보여준다. 빌드 도구·패키지 매니저·테스트 프레임워크가 없는 정적 바닐라 JS 사이트다.

## 명령어

```bash
python3 -m http.server 8000                          # 로컬 실행 → http://localhost:8000
node .claude/skills/validate-data/scripts/validate.mjs   # 좌석·명단 정합성 검사 (오류 시 exit 1) — 테스트 대용
node .claude/skills/sync-members/scripts/sync.mjs        # members.csv → members.js 재생성 (--check: 차이만 확인)
node .claude/skills/bump-version/scripts/bump.mjs        # index.html의 ?v=N 일괄 증가
```

## 아키텍처

**스크립트 로드 순서가 곧 의존성이다.** 모듈 시스템 없이 `index.html`의 `<script>` 순서로 전역 상수를 공유한다:
`xlsx`·`supabase-js` (CDN) → `js/data/seats.js` (`SEATS`, `MAP_WIDTH`, `MAP_HEIGHT`) → `js/data/members.js` (`DEFAULT_MEMBERS_CSV`) → `js/config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) → `js/select.js` (`enhanceSelect`, shadcn 모양 선택창) → `js/datepicker.js` (`enhanceDate`, shadcn 달력) → `js/attendance.js` → `js/report.js` → `js/app.js` → `js/pwa.js` (서비스 워커 등록)

**좌표계:** `seats.js`의 `x/y/w/h`는 1920×1080 원본 이미지 기준 픽셀. `app.js`가 이를 퍼센트로 변환해 버튼을 배치하므로 지도 크기가 바뀌어도 좌석이 따라간다. 확대/축소는 CSS 변수 `--zoom` 하나로 `.map` 너비를 바꾸는 방식(`css/style.css`)이며, `setZoom()`이 스크롤 위치를 보정해 화면 중심을 유지한다.

**명단 데이터 흐름:**
- 원본은 `data/members.csv` (열: `좌석ID,목자,목원,비고`, UTF-8 BOM). `js/data/members.js`는 같은 내용을 템플릿 문자열로 복제한 것으로, 페이지가 `file://`이나 fetch 없이도 목데이터를 띄우기 위함이다. CSV를 고치면 반드시 sync 스크립트로 맞춘다.
- 목데이터와 서버 명단은 같은 경로(`XLSX.read`/행 배열 → `setMembers`)로 화면에 올린다. '명단 불러오기' 버튼은 **로그인한 admin에게만** 보이며(`refreshRole`), 불러온 엑셀/CSV는 브라우저에서 읽어 마스킹 후 서버 명단을 교체한다. 원문 명단은 브라우저 메모리에서만 다루고 어디에도 저장하지 않는다.
- **공유 명단(Supabase):** 서버의 `pasture_map_roster`는 공개 읽기이므로 로그인 없이도 기본 명단으로 쓴다. 로그인은 admin이 명단을 교체할 때만 필요하다. admin이 불러오기를 하면 목자 이름은 좌석ID로 바꿔 빼고, `maskName()`으로 가린 목원 이름만 `pasture_map_replace_roster()`로 서버 명단을 교체한다. 서버에는 원문 이름이 없으므로 검색은 검색어를 같은 방식으로 가려 비교한다(`nameMatches`). 설정·권한 관리는 [supabase/README.md](supabase/README.md)를 본다.
- **QR 출석(`js/attendance.js`):** admin(전체·목장별)과 목자(담당 목장 전용)가 '출석 QR'로 세션 토큰 QR(`?checkin=토큰&seat=좌석ID`)을 만들고, 목원은 로그인 없이 목장·마스킹 이름을 눌러 `pasture_map_check_in()`을 호출한다. 출석·세션 테이블은 직접 접근 불가이고 열람은 admin(전체)·leader(`seat_ids`)만 한다. 명단 팝업에서 admin·목자가 목원을 누르면 한 회기(2026년 12월~2027년 11월, `TERM_START`) 출석 히스토리(`showMemberHistory`)를 보고, '출석률 보기' 버튼(`showRateChart`)으로 목장 전체 목원의 출석률 막대 그래프를 한눈에 본다. 목원별 집계는 `buildHistory`를 그대로 써서 히스토리와 일치한다, 결석은 그 목장에 적용되는 세션이 열린 날만 센다. 적용 SQL은 `supabase/migrations/2026-12-19-attendance.sql`. 목원이 다른 목원 이름을 잘못 눌렀을 때는 admin·목자가 '출석 보기'에서 목원을 눌러 `pasture_map_set_attendance()`로 취소·추가한다(`2026-12-21-attendance-edit.sql`). 잘못 만든 QR은 '출석 보기'의 '이 예배 삭제'로 지운다(`pasture_map_delete_session()`: admin 전체·목자 자기가 만든 것만, 출석 0건인 세션만, `2026-12-27-delete-session.sql`). 히스토리 날짜가 세션 생성일에서 나오기 때문이다.
- **목장 보고(`js/report.js`):** admin·목자(담당 목장)가 '목장 보고'에서 일자·목장을 고르면 그날 QR 출석자를 '주일예배 현장 출석'으로 채우고(`sessionIdsOnDay`), 목원별 출석·결석 토글, 결석 사유, 기도 제목을 입력해 디모데 앱에 붙일 문구를 복사한다. QR 기록에는 주일예배·목장 모임 구분이 없어 현장 출석만 채운다. 입력은 메모리 `Map`에 두고, '저장' 버튼으로만 `pasture_map_save_report()`를 호출해 서버에 올린다(목장·일자당 1건 덮어쓰기, 열 때 `pasture_map_get_report()`로 불러오고 '저장된 보고' 선택창은 `pasture_map_list_reports()`, storage 저장 없음). 기도 제목만 서버 대신 이 기기의 IndexedDB(`pasture_map_prayer`, 키 `좌석ID|일자`)에 '저장' 때 넣고(2026-12-31, `pasture_map_reports.prayer` 열은 `2026-12-31-drop-prayer.sql`로 제거), '저장된 보고' 목록은 서버 일자와 IndexedDB 일자를 합쳐 보여 준다. 기기·주소를 옮길 때는 '내보내기'(담당 목장 기도 제목을 엑셀로 열리는 CSV로 저장, 열 `좌석ID,일자,기도제목`)→새 기기에서 '가져오기'(CSV·엑셀·JSON, IndexedDB에만 쓰고 기존 키는 덮어쓰지 않음)→옛 기기에서 로그아웃 후 사이트 데이터를 지운다. 일자는 `js/datepicker.js`의 달력으로 고른다. 적용 SQL은 `supabase/migrations/2026-12-30-reports.sql`·`2026-12-30-report-list.sql`.
- 시작할 때 명단 우선순위: 서버 명단(공개, 비어 있거나 오류면 건너뜀) → 목데이터.
- 좌석 ↔ 명단 매칭(`findRoster`): `좌석ID` 우선, 없으면 `목자` 이름으로. 같은 목자 이름의 좌석이 여러 개면 이름 매칭을 하지 않으므로 그런 좌석은 CSV에 좌석ID가 필수다.
- 화면에 표시되는 목원 이름은 항상 `maskName()`으로 가린다.

**구역(zone):** `green|orange|pink|blue`, 좌석 ID 접두사 `G/O/P/B`와 대응. 구역 색은 CSS `:root` 토큰(`--green` 등, shadcn 토큰과 별도), 라벨은 `app.js`의 `ZONE_LABEL`에 있어 함께 수정해야 한다.

**아이콘:** lucide를 CDN(jsDelivr, 버전 고정)으로 불러온다. `<i data-lucide="이름"></i>`를 쓰면 `lucide.createIcons()`(app.js 끝)가 SVG로 바꾼다. JS로 아이콘을 동적으로 추가했다면 그 뒤에 `createIcons()`를 다시 부른다. 설치·빌드 없음.

**디자인:** shadcn/ui 디자인 시스템(zinc 토큰·`--radius`·lucide 아이콘)을 `css/style.css`에 순수 CSS로 옮겨 쓴다. Tailwind·React는 쓰지 않는다. 규칙은 `.claude/agents/ui-designer.md`.

**레이아웃 (영화 예매식):** 상단 바(제목·상태·검색·구역 칩, 600px 이하에서는 불러오기·로그인이 ⋯ 메뉴로) → 지도 → 하단 예매 바(`.booking`). 좌석을 처음 누르면 선택(`selectSeat`, `.seat.selected`)만 하고, 하단 바의 "명단 보기"나 같은 좌석을 다시 누르면 `openPopup`. 구역 칩은 `focusZone`으로 그 구역에 맞춰 확대하고, 두 손가락 핀치는 `setZoom(next, fx, fy)`로 손가락 사이 지점을 기준으로 확대한다. `100dvh`·safe-area 패딩, 데스크톱 기본 + `@media (max-width: 600px)` 오버라이드 구조.

**PWA:** `manifest.webmanifest`(상대경로 유지 — 2026-12-31부터 Vercel 루트 배포 `pasturemap-gamma.vercel.app`, 보안 헤더는 `vercel.json`), `sw.js`(루트, 정적 파일만 캐시·Supabase 요청은 가로채지 않음), 아이콘 `assets/icons/`. 정적 파일 구성이 크게 바뀌면 `sw.js`의 `CACHE` 이름을 올린다.

## 캐시 버스팅

로컬 CSS/JS는 `?v=N`으로 참조하며 모든 참조가 같은 N을 쓴다. css/js/data 파일을 바꿨다면 배포 전에 N을 올린다.

## 문서 규칙

- 마크다운(`*.md`) 파일은 한 파일당 200줄을 넘기지 않는다 (README, `.claude/rules`, agents, skills 포함).
- 넘어갈 것 같으면 **그 파일이 있는 폴더 안에** `docs/`를 만들어 주제별로 나눈다. 루트 `docs/`에 모으지 않는다.
  - 예: `.claude/rules/vanilla-js.md` → `.claude/rules/docs/<주제>.md`
- 원래 파일에는 한 줄 요약과 상대경로 링크(`docs/<주제>.md`)를 남긴다. 나눈 파일도 200줄 이하로 유지한다.
- 원래 파일에 frontmatter(`paths` 등)가 있으면 나눈 파일에도 복사한다.

## Claude Code 구성 (`.claude/`)

- `agents/`: `orchestrator`(메인 스레드용, `claude --agent orchestrator`)가 `seat-mapper`·`roster-data-keeper`·`ui-designer`(구현, UI는 shadcn/ui 디자인 철학)·`js-developer`(바닐라 JS 동작 코드)와 `ui-reviewer`·`privacy-guard`(읽기 전용 리뷰)에 위임한다.
- `rules/`: 파일 경로별 코딩 규칙. `privacy.md`는 항상 적용된다. 저장소에는 가상 이름 목데이터만 두며, 실제 명단 파일 패턴은 `.gitignore`로 막혀 있다.
- `skills/`: `validate-data`, `sync-members`, `bump-version`, `preview`, `save-memory`(`/save-memory`로 대화에서 기억할 내용을 골라 `memory/`에 저장).
- `memory/`: 코드로 알 수 없는 결정·Supabase 설정 상태·겪은 문제·남은 일. 작업 시작 전에 `memory/MEMORY.md`부터 읽는다.
