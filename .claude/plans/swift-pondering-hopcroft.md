# 목장 보고 화면 (기획서: ~/Downloads/목장보고_기획서.md)

## Context
목자가 디모데 성도 앱 '목장 보고서'에 목원별 출석·결석 사유·기도 제목을 입력하는 일이 번거롭다.
pasture.map에서 QR 출석 결과를 불러와 한 화면에서 정리하고, 앱에는 보면서 누르고 글은 **복사해 붙이게** 한다.
1차는 DB 변경 없음, 바닐라 JS, 새 파일 `js/report.js`. (이전의 '세션 삭제' 작업은 완료·별도라 이 계획에서 제외)

## 결정 (사용자 확인 + 기획서 기본값)
- 복사: 항목(주일예배 현장·온라인·목장 모임)마다 '사유 복사' 버튼 하나, 내용은 그 항목 결석자만 `이름: 사유` 줄. 기도 제목은 `[기도 제목]` 아래 `이름: 내용` 줄.
- 선택: 항목마다 출석/결석 토글, 같은 버튼을 다시 누르면 미선택으로 해제.
- 기본값: QR 출석자는 '주일예배 현장=출석', 나머지·온라인·목장 모임은 미선택. 기도 제목·사유는 새로고침 후 유지하지 않는다.
- 접근: 로그인한 목자(`mySeats`의 목장만)·admin(전체). 진입은 '출석 보기' 옆 '목장 보고' 버튼.

## 구현 방식: 서브에이전트에 위임 (직접 작성하지 않음)
역할별로 나눠 맡기고, 아래 **DOM 계약**을 프롬프트에 그대로 넘겨 동시 작업이 어긋나지 않게 한다.

1. **ui-designer** (HTML·CSS): `index.html`에 버튼·다이얼로그, `css/style.css`에 스타일. shadcn 토큰·`.btn`·`.att-edit`·`dialog`(모바일 하단 시트)·`.field` 재사용, 터치 40px, 가로 스크롤 없음, 아이콘 `clipboard-list`.
2. **general-purpose** (JS): `js/report.js` 작성 + `attendance.js` 최소 수정. ui-designer와 같은 DOM 계약을 사용.
3. 통합: 메인 스레드가 `bump-version`·`sw.js`·문서 갱신과 검증.
4. **ui-reviewer**(모바일·접근성) → **privacy-guard**(이름 노출·저장 여부) 점검 후 보고.

### DOM 계약 (id)
- 버튼: `reportBtn`(`attBtn` 바로 뒤, 기본 `hidden`), 다이얼로그 `reportDlg`(`.popup-head`/`.popup-body login-form` 구조는 `attDlg`와 동일).
- 입력: `reportSeat`(select, `enhanceSelect`), `reportDate`(`input type=date`, 기본 오늘), `reportPlace`(text).
- 목록: `reportList`(`ul`, 목원 카드 `li`를 JS가 생성), `reportMsg`(`.ck-msg` 상태줄), `reportLoad`(QR 출석 다시 불러오기 버튼).
- 결과: `reportPrayerPreview`·`reportPrayerCopy`, 사유 복사 버튼 `reportCopyOnsite`·`reportCopyOnline`·`reportCopyMeeting`.
- 목원 카드(JS 생성): 마스킹 이름, 항목 3개 각각 `출석`/`결석` 토글(`aria-pressed`), 결석일 때만 해당 항목 사유 `input`, 기도 제목 `textarea`.

## 변경 파일
- `js/report.js`(신규): 상태는 메모리 `Map`(키 `좌석ID|날짜`)에만 둔다. 목원은 `findRoster(seat)` + `maskName()`.
  - QR 불러오기: 해당 날짜·목장의 세션 id를 구해(`attendance.js`의 `daySessionIds`를 날짜 기준 공용 함수 `sessionIdsOnDay(date, seatId)`로 분리해 재사용) `pasture_map_attendance`에서 `member_masked`를 읽어 '현장 출석'으로 채운다.
  - 복사: `navigator.clipboard.writeText`, 실패하면 `textarea` 선택 + `execCommand('copy')` 대체. 결과는 `reportMsg`에 표시. **오류는 코드만**, 이름·내용은 로그·메시지에 넣지 않는다.
  - 나가기 경고: 입력이 하나라도 있으면 `beforeunload` 경고, 목장·일자를 바꾸면 현재 입력이 사라진다는 확인.
  - DOM은 `createElement`/`textContent`만 사용(`innerHTML` 금지).
- `js/attendance.js`: `applyAttendanceRole()`에 `reportBtn.hidden = !staff` 추가, `daySessionIds` → 날짜 기준 공용 함수로 분리(동작 불변).
- `index.html`: 버튼·다이얼로그, `js/report.js?v=N` 를 `attendance.js` 다음·`app.js` 앞에 추가(순서 규칙). ≤600px ⋯ 메뉴 구조도 기존 버튼과 같게 맞춘다.
- `css/style.css`: 목원 카드·토글 그룹·사유칸 스타일만 추가. 새 색은 토큰만.
- `sw.js`: 정적 파일 구성이 바뀌므로 `CACHE` 이름 올림(+ 파일 목록이 있으면 `js/report.js` 추가).
- 문서: `CLAUDE.md`(report.js 한 줄, 로드 순서에 `report.js` 추가), `.claude/rules/privacy.md`에 "목장 보고의 결석 사유·기도 제목은 메모리에만, 서버·storage 저장 금지" 한 줄. 각 200줄 이하 확인.

## 알려진 한계 (화면 안내문에도 반영)
- QR 기록에 주일예배/목장 모임 구분이 없어 QR 출석자는 '주일예배 현장'으로만 채운다.
- 마스킹 이름이 같은 목원은 출석이 합쳐진다.
- 디모데 앱 출석 버튼은 직접 눌러야 한다. 보고사항 글자 수 제한은 미확인이라 UI에서 제한하지 않는다.

## 검증
1. `node .claude/skills/validate-data/scripts/validate.mjs`, `node --check js/report.js js/attendance.js`.
2. 로컬 `python3 -m http.server 8000` (`preview` 스킬)로 목자 계정: 담당 목장만 select에 보이는지, QR 출석자가 '현장 출석'으로 채워지는지.
3. 결석을 누르면 그 항목 사유칸만 열리고, 다시 누르면 해제·사유칸 닫힘.
4. 항목별 사유 복사·기도 제목 복사 문구가 형식대로인지(붙여넣어 확인), 결석자 없는 항목은 복사 버튼이 안내만 한다.
5. 입력 후 새로고침 시 경고가 뜨고, 새로고침 뒤 내용이 남지 않는다. localStorage·sessionStorage에 기록이 없는지 개발자도구로 확인.
6. 모바일 폭(≤600px)에서 가로 스크롤 없음, 터치 타깃 ≥40px.
7. `bump-version`으로 `?v=N` 일괄 증가, 커밋 전 privacy-guard·ui-reviewer 결과 확인.
