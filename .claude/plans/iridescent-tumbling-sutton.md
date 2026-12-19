# 목원 1년 출석 히스토리

## Context
명단 팝업(`#popup`)에서 목원 이름 옆에 오늘 출석 라벨이 붙게 됐다. 이제 목원을 누르면 **최근 1년의 출석 이력**을 볼 수 있게 한다.
사용자가 고른 방식: **날짜 목록 + 요약**, 결석은 **그 목장에 적용되는 QR 세션이 열린 날만** 센다.
출석 기록은 admin·목자만 읽을 수 있으므로(RLS) 이 기능도 admin·목자 전용이다. 새 테이블·권한·SQL은 필요 없다.

## 동작
- admin·목자가 팝업에서 목원 행을 누르면 팝업 안의 목록이 히스토리 화면으로 바뀐다 (`← 목록` 버튼으로 복귀). 별도 다이얼로그는 만들지 않는다(모바일 시트에서 겹치지 않게).
- 상단 요약: `최근 1년 출석 38/48회 (79%)`. 아래에 최신순 날짜 목록: `12월 19일 (토)  [출석]` / `12월 12일 (토)  결석`.
- "열린 날" = 최근 1년 안에 만들어진 세션 중 `seat_id`가 null(전체용)이거나 해당 목장인 세션이 있는 날짜(로컬 날짜 기준). 같은 날 세션이 여럿이면 하루로 합치고, 그중 하나라도 출석 기록이 있으면 출석.
- 열린 날이 없으면 `최근 1년간 출석 QR이 열린 기록이 없습니다.`
- 일반 방문자·viewer에게는 행이 눌리지 않는다 (커서·`role="button"` 없음).

## 데이터 (쿼리 2회, 서버 변경 없음)
1. `pasture_map_sessions`: `select id, seat_id, created_at` · `created_at >= 1년 전` · 최신순.
2. `pasture_map_attendance`: `select session_id` · `seat_id = 목장` · `member_masked = 이름` · `checked_at >= 1년 전`.
   `session_id in (...)`는 세션이 많으면 URL이 길어지므로 쓰지 않고, 받은 행을 JS에서 세션 목록과 맞춘다.
- 기본 행 제한(1000)보다 훨씬 적다(주 1회 + 목장별 세션 수준).

## 변경 파일
- `js/attendance.js`
  - 순수 함수 `buildHistory(sessions, attendance, seatId)` → `{ days: [{date, present}], present, total }` (날짜 합치기·요약 계산). 테스트하기 쉽게 DOM과 분리.
  - `showMemberHistory(seat, masked)`: 위 두 쿼리 → `buildHistory` → 렌더. 오류는 `error.code`만 표시(`privacy.md`).
  - 기존 재사용: `timeText`, `emptyItem`, `.roster li`, `.note.present`(출석 배지). 결석은 `.note` 대신 muted 글자.
- `js/app.js` `openPopup()`: role이 admin·leader이면 각 `li`에 클릭·Enter 핸들러(`showMemberHistory`)와 `role="button" tabindex="0"`을 붙인다. 목록/히스토리 전환 함수 추가.
- `index.html`: `#popup .popup-body`에 `#pHistory`(뒤로 버튼·요약·`ul`) 추가. `hidden` 기본.
- `css/style.css`: 클릭 가능한 행 hover(`@media (hover: hover)`), 요약·결석 텍스트 스타일. 토큰만 사용.
- 문서: `CLAUDE.md` QR 출석 항목에 한 줄. 캐시 `bump-version`(v31).

## 개인정보
- 새 저장·전송 없음. 서버로 나가는 값은 기존과 같은 마스킹된 이름·좌석ID뿐, 읽기만 한다.
- 목자는 RLS로 자기 `seat_ids` 출석만 읽으므로 다른 목장 이력은 비어 보인다.
- 한계(기존과 동일): 같은 목장에 마스킹이 같은 이름이 둘이면 이력이 합쳐진다.
- 커밋 전에 privacy-guard로 점검한다 (이름 표시 로직 변경).

## 검증
1. `node --check js/attendance.js js/app.js`, `validate-data`.
2. `buildHistory`를 node로 직접 실행: 같은 날 여러 세션, 전체용+목장용 혼합, 1년 이전 제외, 세션 없음.
3. 로컬 서버(8000)에서 admin 로그인 → 목장 팝업 → 목원 클릭 → 요약·목록·뒤로 동작. 목자 계정은 담당 목장만 이력이 보이는지, 비로그인은 행이 눌리지 않는지 확인.
4. 모바일 폭(390px)에서 시트 안 스크롤·뒤로 버튼 터치 영역(40px 이상) 확인.

## 배포
- 아직 푸시하지 않은 변경(QR 하루 유효, 오늘 출석 라벨, `session-day.sql`)이 작업 트리에 있다. 이번 작업과 함께 커밋·푸시 여부는 사용자에게 확인한다.
