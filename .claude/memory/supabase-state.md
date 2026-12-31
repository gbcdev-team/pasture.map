# Supabase 상태 (코드에 안 보이는 부분, 2026-12-30 기준)

## 결정
- **명단 공개 읽기** (2026-12-07 사용자 결정, 범위: 비고까지 전부 공개). 로그인 안 한 사람도 admin이 올린 최신 명단을 본다.
  - 배경: admin이 CSV를 올려도 다른 브라우저(비로그인)에서는 목데이터만 보여서 "왜 반영이 안 되냐"는 질문이 나왔다.
  - `supabase/migrations/2026-12-07-public-read.sql`을 SQL Editor에서 실행 완료. 익명 테스트 결과: 읽기 OK, insert/delete 42501, RPC 교체 401, access 테이블 42501, 서버 559행 중 마스킹 안 된 이름 0.
- 로그인은 admin이 명단을 교체할 때만 필요하다.

## 로그인
- 기본 Magic Link 메일의 링크로 로그인한다 (`emailRedirectTo` = 현재 페이지).
- 6자리 코드 방식은 메일 템플릿 수정이 필요한데, 템플릿 수정은 자체 SMTP를 연결해야만 가능해서 포기했다.
- 기본 메일 발송은 **프로젝트 팀 멤버에게만** 가고 시간당 발송 수도 적다. 다른 사람 로그인이 필요해지면 SMTP(예: Gmail 앱 비밀번호)를 연결해야 한다. 앱 비밀번호는 대화·코드·`.env`에 두지 않는다.
- admin 계정은 담당자가 Authentication → Users 추가 + `pasture_map_access`에 role `admin` 행을 직접 넣었다.

## 미확인·미구현
- URL Configuration(Site URL·Redirect URLs = 실서버 주소, `http://localhost:8000/`)은 안내만 했고 실제 설정 여부는 확인하지 못했다.
- 이메일이 아닌 담당자 전용 아이디/비밀번호 로그인은 논의만 하고 **구현하지 않았다**. 사용자가 "테스트 성공"이라 했을 때도 그 경로는 코드에 없었다.
- 예전 테이블 `roster`/`roster_access`가 DB에 남아 있을 수 있다 (삭제 미확인).

## 서버 명단 직접 수정 (2026-12-19)
- 사용자가 요청해 Supabase MCP(OAuth)의 `execute_sql`로 운영 DB `pasture_map_roster`의 B09 행만 삭제 후 삽입(한 문장 CTE)했다. 정식 경로인 `pasture_map_replace_roster()`(admin 확인)를 우회한 것이며, **사전에 설명하고 동의를 받은 뒤** 했다. 서버에는 마스킹된 이름만 넣었다.
  - 배경: 사용자가 "너가 직접 변경해 달라"고 반복 요청했고, admin 로그인 세션은 Claude에게 없다.
  - 서버에 변경 전 백업은 없다. 바뀐 값은 B09 목원 3명 → 6명, 기존 비고(`새가족`)는 함께 사라졌다.
  - 이 방식은 기본값이 아니다. 다음에도 admin 업로드가 정식 경로이고, MCP 직접 수정은 사용자가 승인할 때만 한다.
- **원본 엑셀도 맞춰야 한다.** 나중에 원본 엑셀로 '명단 불러오기'를 하면 서버 명단이 통째로 교체되므로, 원본의 B09가 6명이 아니면 옛 값으로 덮어쓴다.
- 업로드 입력은 `.csv`·`.xlsx`·`.xls`를 모두 받고 같은 경로(`XLSX.read`)로 읽는다. 열은 `좌석ID,목자,목원,비고`.
- MCP 설정: `.mcp.json`의 supabase URL에 `read_only=true`를 추가해 커밋했다(`6458972`). 새 세션부터 적용된다. 이미 발급된 OAuth 토큰의 권한 범위(DB 쓰기·시크릿 읽기·함수 배포 등)는 그대로이니 대시보드의 연결된 앱에서 해제할지는 사용자가 정한다.
- MCP 인증 혼동: 사이트·대시보드 로그인과 MCP OAuth는 별개다. 사용자가 "로그인했다"고 해도 MCP 도구는 승인 URL → 콜백 승인 후에야 열린다.

## QR 출석 (2026-12-19 운영 DB 적용)
- 사용자 결정: 목원이 목장·마스킹 이름을 직접 선택(로그인 없음). 열람은 admin 전체·목자는 자기 목장만.
  - 이유: 현장에서 빠르게 찍게 하려고 로그인·개인 QR을 뺐다. 대신 토큰 만료·즉시 종료로 원격 출석을 줄인다.
- 목장별 QR(2026-12-19): 목자도 자기 `seat_ids` 목장 전용 세션을 만들고 자기가 만든 세션만 종료한다. admin은 '전체 목장'도 가능. 서버 `check_in`이 `wrong_seat`로 검증한다.
- 유효 시간: 만든 시점부터 **당일 자정까지**(서버 상한 1440분). 주일 하루 동안 쓰려는 사용자 요청. 단점은 QR 사진 유출 시 그날 원격 출석이 가능하다는 것(README에 기록).
- 적용 상태: `attendance.sql`·`session-day.sql`은 사용자가 SQL Editor에서 실행했다(attendance는 이후 수정돼 재실행이 필요했고 멱등). `mask-hardening.sql` 실행 여부는 확인하지 못했다.
- 사용자는 테스트 출석·세션 데이터를 SQL Editor에서 직접 전부 삭제했다(2026-12-19). MCP는 read_only라 Claude가 못 지운다. 이후 기록은 실제 예배 데이터다.
- 목자 로그인은 SMTP 연결과 `leader` 행(`seat_ids`)이 필요하다. 허용 이메일 추가도 대시보드 Users + `pasture_map_access` SQL을 사용자가 직접 한다.

## 출석 수동 보정 (2026-12-20)
- 사용자가 지난 예배 날짜의 출석을 고쳐 달라고 해서, Claude가 SQL만 써 주고 **사용자가 SQL Editor에서 직접 실행**했다(MCP는 read_only). B09 목원 일부(두 날짜, 날짜별 3~4명)를 넣었다.
- 출석 날짜는 출석 행이 아니라 **세션의 `created_at`(한국시간)** 에서 나온다. 그날 QR을 안 만들었으면 세션부터 만들어야 한다. 보정용 세션은 `label='출석 보정'`, `created_by='manual'`, `seat_id='B09'`(목장 전용), `expires_at`은 과거로 둬서 QR이 다시 열리지 않게 했다.
- 날짜를 잘못 넣어(12/5 → 12/6) 그 보정 세션의 `created_at`만 `update`로 옮겼다. 출석 행은 `session_id`로 묶여 있어 지우고 다시 넣을 필요가 없었다(`checked_at`만 맞춤).
- 이후 같은 보정을 할 때: 대상 마스킹 이름의 좌석ID 확인 → 그날 적용되는 세션 확인 → 없으면 보정 세션 생성 → `on conflict do nothing returning`으로 insert → 확인 select. 이름은 마스킹 값(`X*Y`)만 쓰고 메모리·커밋에는 적지 않는다.

## 2026-12-21 추가 SQL (사용자 실행 여부 **미확인**)
- `migrations/2026-12-21-attendance-edit.sql`: `pasture_map_set_attendance()` — admin 전체·목자 자기 `seat_ids`만 출석 취소·추가. 테이블 직접 쓰기 권한은 여전히 없다. 실행 전에는 '출석 보기'에서 누르면 오류 코드만 뜬다. 개인정보 규칙(`privacy.md`)에 이 예외를 사용자 결정으로 적어 두었다.
- `migrations/2026-12-21-one-qr-per-day.sql`: `start_session`에 목자 하루 1회 검사(`PM001`). 실행 전에는 제한이 안 걸린다.
- 월요일 테스트 세션·출석 삭제는 사용자가 SQL Editor에서 직접 해야 한다고 SQL(미리보기 select → `delete from pasture_map_sessions where dow=1`, 한국시간, 출석은 cascade)만 건넸다. 실행했는지는 모른다.
- QR 토큰은 DB에서 다시 읽을 수 없어서, 목자가 QR을 만든 뒤 새로고침·종료하면 그날은 다시 못 만든다 → admin이 대신 만들거나 만든 직후 이미지로 저장해 둔다.

## 목장 보고 저장 (2026-12-30, 사용자 실행 여부 **미확인**)
- `migrations/2026-12-30-reports.sql`: 테이블 `pasture_map_reports`(좌석·일자당 1행, RLS·정책 없음, 모든 역할 권한 회수) + `pasture_map_save_report()`·`pasture_map_get_report()`. admin 전체·목자 자기 `seat_ids`만. 저장 함수는 `p_members` 키에 `*`가 없으면 22023으로 거부한다. `*` 검사 추가본이다. `drop-prayer.sql`은 이 파일이 만든 테이블이 있어야 돌아가므로 먼저 한 번 실행돼 있어야 하고, `drop-prayer.sql`을 돌린 뒤에는 이 파일을 다시 실행하지 않는다(옛 함수가 되살아난다).
- `migrations/2026-12-30-report-list.sql`: `pasture_map_list_reports(seat)` — 일자·저장 시각만(내용 없음), 최신순 200건. 위 SQL 다음에 실행.
- 실행 전에는 저장이 "저장하지 못했습니다 (오류 …)", 목록은 "저장된 보고 없음"으로 보인다. 불러오기 실패는 조용히 무시해 QR 불러오기는 계속된다.
- 개인정보: 이름은 마스킹 키만, 장소는 자유 입력이라 서버가 이름 형식을 못 막는다(privacy-guard 경고, 안내 문구에 의존하기로 함). 기도 제목은 2026-12-31부터 서버에 없다(아래).

## 기도 제목 열 제거 (2026-12-31, 사용자 실행 여부 **미확인**)
- `migrations/2026-12-31-drop-prayer.sql`(한 트랜잭션): 옛 `save_report`(5인자)·`get_report` 삭제 → `prayer` 없는 `save_report(seat, day, place, members)`·`get_report`(place·members·updated_at) 재생성 → `prayer` 열 삭제. 실행하면 서버에 남은 기도 제목은 **영구 삭제**된다(사용자가 이 삭제에 동의함).
- **배포 순서:** 코드(`?v=76`)를 먼저 푸쉬해 반영한 뒤 SQL 실행. 순서가 어긋나면 그 사이 저장이 "함수 없음" 오류로 실패한다. 사용자가 처음엔 `update ... set prayer=''`를 하려다 "열 자체를 없애자"로 바꿨다(그 UPDATE는 불필요).
- 이 SQL 실행 뒤 옛 `2026-12-30-reports.sql`을 다시 돌리면 5인자 `save_report`(옛 함수)가 되살아나 혼선이 생긴다(`get_report` 반환형이 달라 오류가 날 수도 있다). 다시 돌리지 않는다.
- 반대로 새 코드만 배포하고 SQL을 안 돌려도 새 클라이언트는 4인자로 호출하므로 5인자 옛 함수와 맞지 않아 저장이 실패한다. 둘을 이어서 한다.
