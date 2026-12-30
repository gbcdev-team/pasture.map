---
paths:
  - "js/**/*.js"
---

# Vanilla JS 규칙

- 빌드 도구·번들러·프레임워크·npm 패키지를 도입하지 않는다. 브라우저에서 그대로 실행되는 순수 JS만 쓴다.
- `import`/`export`(ES 모듈)를 쓰지 않는다. 파일 간 공유는 일반 `<script>` 전역으로 하며, 로드 순서는 `seats.js → members.js → config.js → select.js → attendance.js → report.js → app.js` 고정이다.
  - `seats.js`: `MAP_WIDTH`, `MAP_HEIGHT`, `SEATS` 제공
  - `members.js`: `DEFAULT_MEMBERS_CSV` 제공
  - `config.js`: `SUPABASE_URL`, `SUPABASE_ANON_KEY` 제공 (공개 값만)
  - `select.js`: `enhanceSelect(select)` 제공 (네이티브 <select>를 shadcn 모양으로 감쌈)
  - `datepicker.js`: `enhanceDate(input)` 제공 (네이티브 date 입력을 shadcn 달력 팝오버로 감쌈, select.js 다음에 로드)
  - `attendance.js`: QR 출석 UI. `sb`·`role`·`mySeats`·`findRoster`·`maskName`은 app.js 전역이므로 함수가 호출될 때만 쓴다(로드 시점에 접근 금지)
  - `report.js`: 목장 보고 화면. `attendance.js`가 선언한 `reportBtn`·`reportDlg`를 재사용하고 다시 선언하지 않는다
  - 새 전역을 추가하면 index.html의 스크립트 순서를 함께 확인한다.
- `const` 우선, 재할당이 필요할 때만 `let`. `var` 금지. 콜백은 화살표 함수.
- DOM에 텍스트를 넣을 때는 반드시 `textContent`/`createElement`/`replaceChildren`을 쓴다. `innerHTML`·`insertAdjacentHTML` 금지 — 목원 이름·비고는 사용자가 올린 엑셀/CSV에서 오므로 XSS 위험이 있다.
- CSV 열 이름은 한국어 키 그대로 쓴다: `좌석ID`, `목자`, `목원`, `비고`. 영어 키로 바꾸지 않는다.
- 입력 셀 값은 `String(v ?? "").trim()`으로 정규화한다 (setMembers 패턴 유지).
- `XLSX`는 CDN에서 오므로 없을 수 있다. 사용 전 `window.XLSX`를 확인하고, 실패 시 `statusEl`에 한국어 안내를 표시한다.
- 화면에 목원 이름을 표시할 때는 `maskName()`을 거친다 (privacy 규칙 참고).
- 주석은 기존 밀도에 맞춰 한국어로, 블록 단위 한 줄 요약만 단다. 자명한 줄마다 주석을 달지 않는다.
- 사용자에게 보이는 문구(상태 메시지, aria-label)는 한국어로 쓴다.
- 수정 후 index.html의 `?v=N` 갱신은 `bump-version` 스킬로 처리한다.
