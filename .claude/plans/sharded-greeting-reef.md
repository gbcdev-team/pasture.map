# 목장 전체 목원 출석률 그래프 버튼

## Context
명단 팝업(스크린샷의 "○○ 목장")에서는 목원을 하나씩 눌러야 그 사람의 출석 히스토리를 볼 수 있다.
목자·admin이 **버튼 하나로 목장 전체 목원의 출석률을 한눈에 비교**할 수 있게 한다. 서버·권한 변경은 없다(기존 읽기 권한으로 충분).

## 접근
**UI (명단 팝업, admin·목자에게만 보임)**
- `#pCount` 줄 옆에 `출석률 보기` 버튼(`#pRate`, `.btn`, lucide `bar-chart-3`)을 둔다. `openPopup`에서 `staff`일 때만 `hidden=false`.
- 누르면 목록(`#pList`) 대신 **목원별 가로 막대 그래프**(`#pRateView`)를 보여 준다. 한 줄 = `이름 | 막대(출석률 %) | 출석/전체`.
  - 기존 `hBack`(←) 버튼과 `resetPopupView()`를 재사용해 목록으로 돌아온다(`#pRateView`도 함께 숨김).
  - 출석률 높은 순 정렬, 막대 색은 `--primary`, 50% 미만은 `--destructive`로 강조, 요약 문구 "목장 평균 N% · 한 회기 2026년 12월 ~ 2027년 11월".
  - 막대 줄에는 `role="img"` + `aria-label`("이름 출석 5/8회 62%")을 달고, 이름은 `maskName()` 결과(`m["목원"]`)만 표시. 줄을 누르면 기존 `showMemberHistory(seat, name)`로 이동.

**데이터 (`js/attendance.js`, 새 함수 `showRateChart(seat, members)`)**
- `showMemberHistory`와 동일하게 회기(`TERM_START`/`TERM_MONTHS`) 범위로 쿼리 **2번만**:
  1. `pasture_map_sessions` (id, seat_id, created_at)
  2. `pasture_map_attendance` (session_id, member_masked) `.eq("seat_id", seat.id)` — 목원별 N번 쿼리 대신 목장 전체를 한 번에.
- `buildHistory(sessions, attendance, seat.id)`를 재사용하되 목원별로 호출(목원별 출석 배열로 나눠 전달) → 월요일 제외·하루 단위 집계 규칙이 개별 히스토리와 **항상 일치**.
- `historyReq` 번호로 늦은 응답 무시, 오류는 `오류 ${error.code}`만 표시(개인정보 규칙).
- 목원 목록은 `findRoster(seat)`에서 `maskName(m["목원"])`로 만든 이름 배열을 `openPopup`에서 넘긴다(전역 `findRoster`/`maskName`은 호출 시점에만 사용).
- 마스킹 이름 충돌(같은 마스킹 이름 2명)은 기존과 같은 한계: 한 행으로 합산됨 — 요약 아래에 표시하지 않고 followups에 이미 기록됨.

**스타일 (`css/style.css`)**: 기존 `.bar-chart`와 별개로 `.rate-row`(grid: 이름 / 트랙 / 수치), `.rate-track`, `.rate-bar`(`bar-rise`와 같은 가로 `scaleX` 애니메이션, `prefers-reduced-motion` 대응), `.rate-bar.low`. 600px 이하에서도 한 줄 유지.

## 변경 파일
- `index.html`: `#pRate` 버튼, `#pRateView` 컨테이너(`pHistory` 옆, 기본 hidden)
- `js/attendance.js`: `showRateChart`, `resetPopupView`에 새 컨테이너 숨김 추가, 버튼 핸들러
- `js/app.js`: `openPopup`에서 버튼 표시 토글 + 현재 좌석·목원 이름 보관(클릭 시 사용)
- `css/style.css`, `CLAUDE.md`(QR 출석 항목에 한 줄), `?v=N` bump(`bump-version`)
- 서버·SQL·`privacy.md` 변경 없음(새 권한·새 열 없음, 마스킹 이름·좌석ID만 읽기)

## 개인정보 점검
화면에는 `maskName()` 결과만, 로그·오류에 이름 없음, 새 저장/전송 없음. 이름 표시 로직(`openPopup`)을 건드리므로 커밋 전 **privacy-guard**로 점검.

## 검증
1. `node .claude/skills/validate-data/scripts/validate.mjs`
2. 로컬(`python3 -m http.server 8000`) admin/목자 로그인 → 명단 팝업에서 버튼 노출, 비로그인·viewer에서는 숨김 확인
3. 그래프의 각 목원 `출석/전체`가 목원 개별 히스토리(목원 클릭)와 같은지 비교, 월요일 제외·취소 반영 확인
4. 기록이 없는 목장은 "출석 QR이 열린 기록이 없습니다" 안내, 오류 시 코드만 표시
5. 모바일 폭(≤600px)에서 이름·막대·수치가 한 줄에 들어가는지, ← 버튼으로 목록 복귀 확인
