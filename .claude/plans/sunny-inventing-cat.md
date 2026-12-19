# QR 출석 체크 기능 계획

## Context
현장(교회)에서 admin이 QR을 보여 주면 목원이 자기 휴대폰으로 찍어 출석이 기록되게 한다.
지금 앱은 출석 개념이 없고, 서버 명단(`pasture_map_roster`)에는 `seat_id` + 마스킹 이름(`member_masked`)만 있다.
출석 기록은 종교 활동 정보라 공개 명단보다 민감하므로, `.claude/rules/privacy.md`의 범위를 넘는 새 권한을 **명시적 예외**로 추가해야 한다.

### 사용자 결정 (2026-12-19)
- 본인 확인: 목원이 **목장 선택 → 마스킹된 이름 선택**. 로그인·개인 QR 없음.
- QR: **예배(세션)마다 새로 생성**하는 일회성 토큰, 정해진 시간 뒤 만료.
- 열람: **admin은 전체, 목자는 자기 목장만**. 일반 사용자는 출석 입력만 가능.

## 설계

### 1. DB (신규 `supabase/migrations/2026-12-19-attendance.sql`, `schema.sql`에도 반영)
- `pasture_map_sessions`: `id uuid`, `token text unique`(랜덤 24자 이상), `label`, `created_at`, `expires_at`. 직접 접근 권한은 아무에게도 주지 않는다.
- `pasture_map_attendance`: `session_id fk`, `seat_id`, `member_masked`, `checked_at`, **unique(session_id, seat_id, member_masked)**. `member_masked`에는 roster와 같은 `*` 체크 제약을 건다.
- `pasture_map_access` 확장: role에 `leader` 추가, `seat_ids text[]`(담당 좌석ID). 본인 행만 읽는 기존 정책 유지.
- RPC (모두 `security definer`, `search_path = ''`):
  - `pasture_map_start_session(minutes int, label text)`: admin 전용, 토큰과 만료 시각 반환.
  - `pasture_map_check_in(token text, seat text, member text)`: **anon 실행 허용**. 토큰 존재·만료 확인, `(seat, member)`가 roster에 있는지 확인, `on conflict do nothing`으로 삽입. 오류는 코드만 반환.
- 열람 RLS: `select`는 `authenticated`에만, admin은 전체, leader는 `seat_id = any(seat_ids)`만.
- `anon`에는 attendance/sessions 테이블 권한을 주지 않고, `pasture_map_check_in` 실행 권한만 준다.

### 2. 프런트
- QR 라이브러리: CDN(cdnjs, 고정 버전)의 QR 생성기 1개를 `index.html`에 추가. 구현 시 Context7로 API·버전 확인.
- 새 파일 `js/attendance.js`(app.js보다 먼저 로드, `sb`·`role`·`findRoster`·`maskName` 등 app.js 전역은 호출 시점에 사용). `index.html`·`app.js`의 `?v=N` 목록에 추가.
- **admin: '출석 QR'** 버튼(⋯ 메뉴, `loadBtn`처럼 admin에게만 보임, `refreshRole` 재사용) → `<dialog>`(기존 `#popup` 패턴)에 QR(`location.origin + location.pathname + "?checkin=<token>"`), 만료 시각, 실시간 체크 수(개수만) 표시.
- **목원: `?checkin=<token>`으로 진입**(app.js에 URL 파라미터 처리 신규, 현재 없음) → 목장 선택 → 이미 로드된 명단의 마스킹 이름 목록 → 탭하면 `check_in` RPC. 성공·중복·만료 메시지는 코드 기반, 이름은 화면에 마스킹으로만 표시. 처리 후 `history.replaceState`로 토큰을 주소창에서 지운다.
- **열람('출석 보기')**: admin·leader 로그인 시 세션(날짜) 선택 → 목장별 출석/미출석 목록(마스킹). leader는 RLS 덕분에 자기 목장만 조회된다.
- `refreshRole()`(`app.js:280-292`)이 `seat_ids`도 읽도록 확장.

### 3. 문서·규칙
- `.claude/rules/privacy.md`에 출석 예외 추가: 마스킹 이름만 저장, anon은 RPC 실행만, 열람은 로그인 사용자, 출석 이름도 `maskName()` 필수.
- `supabase/README.md`(200줄 이하), `CLAUDE.md` 요약, `.claude/memory` 갱신.

## 선행 조건·위험
- **목자 로그인은 SMTP 연결이 필요**하다. 기본 메일은 프로젝트 팀 멤버에게만 가서 목자(비멤버)는 매직 링크를 받지 못한다. 1차 구현은 admin 열람까지 동작하게 하고, 목자 열람은 SMTP 연결 후 활성화한다.
- 마스킹이 같은 이름이 한 목장에 있으면(`unique`) 한 명으로 합쳐진다. 보고서에 "동일 마스킹 N명" 한계를 명시한다.
- QR 사진을 공유하면 만료 전까지 원격 출석이 가능하다. 기본 만료를 짧게(예: 3시간) 두고 admin이 즉시 종료할 수 있게 한다.
- `check_in`이 anon 공개이므로 토큰이 유일한 방어선이다. 남용(이름 추측 연타)에 대비해 세션당 시도 제한을 검토한다.
- 운영 DB에 SQL 적용은 사용자가 SQL Editor에서 직접 실행한다(MCP는 read_only).

## 검증
1. 로컬 `python3 -m http.server`에서 `?checkin=<가짜토큰>` 진입 시 오류 문구가 나오고 기록이 생기지 않는지 확인.
2. SQL 적용 후 anon 키로 확인: attendance `select`/`insert`는 42501, 잘못된·만료 토큰 `check_in`은 거부, 정상 토큰은 성공, 같은 사람 중복은 무시.
3. admin 로그인 → '출석 QR' 표시 → 휴대폰으로 QR 스캔 → 목장·이름 선택 → 출석 확인, 열람 화면에 반영.
4. leader 계정으로 자기 목장만 조회되는지 확인(SMTP 연결 후).
5. `node .claude/skills/validate-data/scripts/validate.mjs`, `bump-version`, 커밋 전 `privacy-guard`.
