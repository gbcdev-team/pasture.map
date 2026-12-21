# 목자 출석 수정 (실수로 눌린 출석 취소·누락 출석 추가)

## Context
출석 체크 화면은 로그인 없이 목장 안의 이름을 누르는 방식이라, 목원이 다른 목원 이름을 실수로(또는 대신) 눌러 출석으로 기록될 수 있다.
지금은 기록을 고칠 방법이 없다(`pasture_map_attendance`는 쓰기 권한이 전혀 없고 `check_in`만 insert 한다).
목자가 **자기 목장의 출석을 직접 취소하거나 빠진 출석을 추가**할 수 있게 한다. admin은 전체 목장 가능.

## 접근
**UI: 기존 '출석 보기' 팝업(`attDlg`)에서 목원 행을 눌러 토글한다.**
이미 예배·목장을 고르면 목원별 `출석/미출석` 라벨 목록을 보여 주므로(`renderAttendance`) 가장 자연스럽다.
- 행을 누르면 확인 문구(인라인, `confirm()` 금지) → "출석 취소" / "출석 처리". 처리 후 `renderAttendance()` 재호출.
- 행은 `<button>`으로 바꿔 접근성 확보(기존 `.pick-btn` 스타일 재사용 가능). 결과는 목원용과 같은 상단 배너 톤(`ok/warn/error`)을 재사용해 표시.

**서버: 새 RPC `pasture_map_set_attendance(p_session uuid, p_seat text, p_member text, p_present boolean)`** (`security definer`)
- 권한: `pasture_map_role()`이 admin이면 모두, leader면 `p_seat = any(pasture_map_seats())`일 때만. 아니면 `42501` 예외(`start_session`과 동일 패턴).
- 세션 검증: 세션이 존재하고 `seat_id is null or seat_id = p_seat` 아니면 `wrong_seat`.
- 추가(`p_present=true`): 명단(`pasture_map_roster`)에 있는 마스킹 이름만 insert, 중복은 `dup`. `check_in`의 `unknown_member` 검증 로직 재사용.
- 취소(`false`): 해당 (session, seat, member) 행 delete. 없으면 `none`.
- 반환 코드: `ok · dup · none · wrong_seat · unknown_member`. 테이블 직접 insert/delete 권한은 **주지 않는다**.
- `revoke ... from public, anon` + `grant execute ... to authenticated`.

## 변경 파일
- `supabase/migrations/2026-12-21-attendance-edit.sql` (신규, 여러 번 실행해도 안전하게 `create or replace`) — 사용자가 SQL Editor에서 실행해야 함
- `js/attendance.js` — `renderAttendance`의 행을 버튼화, `setAttendance()` 호출·결과 배너, 로그인(sb) 없을 때 가드
- `index.html`(`attDlg`에 결과 배너 `<p>` 추가), `css/style.css`(행 버튼·배너 재사용), bump-version
- `.claude/rules/privacy.md` — QR 출석 예외 항목에 "2026-12-21 사용자 결정: admin·목자(자기 `seat_ids`)가 `pasture_map_set_attendance()`로만 출석 수정, 마스킹 이름·좌석ID만 다룸" 추가 (기존 문구가 "이 범위를 넘는 출석 권한을 추가하지 않는다"이므로 명시 필요)
- `supabase/README.md`·`CLAUDE.md` QR 출석 항목에 한 줄 반영, memory 갱신

## 개인정보 점검
- 이름은 `maskName()` 결과만 서버에 보내고 화면에도 그대로 표시. 로그·메시지에 이름 없음(오류는 코드만).
- anon에는 새 함수 권한 없음. leader는 자기 `seat_ids`만. 커밋 전 **privacy-guard**로 점검(`openPopup`/이름 표시 로직은 건드리지 않지만 출석 권한이 늘어남).

## 검증
1. `node .claude/skills/validate-data/scripts/validate.mjs`
2. 사용자가 마이그레이션 SQL 실행 후, 로컬(`python3 -m http.server 8000`)에서 목자 계정으로: 출석 취소 → 목록·명단 팝업의 '출석' 라벨·히스토리 반영, 누락 출석 추가, 다른 목장 좌석 시도 시 거부(42501 표시) 확인
3. 목원 화면에서 취소된 이름을 다시 눌러 재출석되는지(`ok`) 확인
4. 모바일 폭(600px 이하)에서 배너·행 버튼 가독성 확인
