# Supabase 명단 공유 설정

담당자(admin)가 명단을 한 번 올리면, 허용된 목자들이 각자 휴대폰에서 로그인만 하고 최신 명단을 본다.

## 구조

```
담당자 브라우저: 엑셀/CSV 읽기 → 목원 이름은 maskName()으로 가림, 목자 이름은 좌석ID로 바꿈
                 → pasture_map_replace_roster() 호출 (원문 이름은 서버로 가지 않음)
Supabase:        pasture_map_roster(마스킹된 이름) + pasture_map_access(허용 이메일·역할) + RLS
누구나:          사이트 접속 → roster 읽기(로그인 불필요) → 화면 표시
```

- `pasture_map_roster.member_masked`에는 `*`가 없는 2글자 이상 이름이 들어갈 수 없다(DB 제약). 원문이 실수로 올라오는 것을 서버가 막는다.
- 읽기: **공개**. 로그인하지 않아도 마스킹된 이름·좌석ID·비고를 볼 수 있다(공개 키로 API 직접 조회도 가능).
- 로그인은 담당자(admin)가 명단을 교체할 때만 필요하다.
- 교체: `role = 'admin'`인 사용자만 `pasture_map_replace_roster()`로 할 수 있다. 삭제와 삽입은 한 트랜잭션에서 처리한다.
- 좌석ID가 없고 목자 이름으로도 좌석을 하나로 특정할 수 없는 행은 올리지 않는다(확인 창에 제외 인원 표시).
- `config.js`가 비어 있으면 목데이터와 이 탭에서만 쓰는 로컬 불러오기로 동작한다(Supabase 없이).

## 처음 설정 (한 번)

1. **스키마**: SQL Editor에서 [`schema.sql`](schema.sql)을 실행한다. 예전 스키마를 이미 실행했다면 [`migrations/`](migrations/)의 파일을 날짜 순으로 실행한다.
2. **연결 정보**: Project Settings → API에서 Project URL과 `anon`(public) key를 `js/config.js`에 넣는다.
   - `service_role` key는 절대 넣지 않는다. 이 키는 RLS를 무시한다.
3. **로그인 링크가 돌아올 주소**: Authentication → URL Configuration에서 설정한다.
   - Site URL: `https://gbcdev-team.github.io/pasture.map/`
   - Redirect URLs: 위 주소와 `http://localhost:8000/`
   - 로그인은 기본 Magic Link 메일의 링크로 한다. 앱이 `emailRedirectTo`로 현재 페이지 주소를 보내며, 목록에 없는 주소는 Site URL로 대체된다.
4. **가입 제한**: Authentication → Sign In / Providers에서 Email은 켜 두고 **Allow new users to sign up**은 끈다.
   앱도 `shouldCreateUser: false`로 요청하므로, 등록되지 않은 이메일에는 메일이 가지 않는다.
5. **메일 발송 제한**: 기본 제공 메일은 프로젝트 팀 멤버 이메일로만 가고 시간당 발송 수도 매우 적다. 목자들이 메일을 받으려면 Authentication → SMTP Settings에 자체 SMTP(예: Gmail 앱 비밀번호)를 연결한다.
   SMTP를 연결해야 메일 템플릿도 수정할 수 있다. 한 번 로그인하면 세션이 유지되므로 메일은 처음 로그인할 때만 필요하다.

## 사용자 추가 / 제거

사용자를 추가할 때는 두 곳에 모두 등록해야 한다.

1. Authentication → Users → **Add user** → *Create new user*에서 이메일을 입력한다(비밀번호 없이, Auto Confirm 체크).
2. SQL Editor:
   ```sql
   insert into public.pasture_map_access (email, role) values ('mokja@example.com', 'viewer');
   -- 담당자: role 'admin'
   ```

제거할 때는 `delete from public.pasture_map_access where email = '...';`를 실행한다. 이것만으로 다음 요청부터 명단이 보이지 않는다. Users에서도 삭제하면 이후 로그인 자체가 막힌다.

## 명단 갱신 (담당자)

1. 사이트에서 admin 이메일로 로그인한다.
2. **명단 불러오기**로 엑셀/CSV를 선택하고 확인 창에서 진행한다.
3. 상태 줄에 `서버 명단 · … · 방금 N명 올림`이 나오면 끝이다. 목자들은 새로고침하면 바로 새 명단을 본다.

## QR 출석

현장에서 admin이 QR을 보여 주면 목원이 휴대폰으로 찍어 출석한다. 로그인은 필요 없다.

- **적용**: `schema.sql` 다음에 [`migrations/2026-12-19-attendance.sql`](migrations/2026-12-19-attendance.sql)을 SQL Editor에서 실행하고, 이어서 [`mask-hardening.sql`](migrations/2026-12-19-mask-hardening.sql)·[`session-day.sql`](migrations/2026-12-19-session-day.sql)(최대 유효 24시간)을 실행한다(1글자 이름을 `*`로 바꾸고 제약을 `*` 포함으로 통일, 종료 실패 시 오류).
- **흐름**: admin·목자 '출석 QR' → 대상 목장 선택(목자는 담당 목장만, admin은 '전체 목장'도 가능) → '새 QR 만들기'(만든 시점부터 당일 자정까지 유효, `pasture_map_start_session`, 서버 최대 24시간) → 목원이 QR로 `?checkin=토큰&seat=좌석ID` 진입 → 목장 고정 상태에서 마스킹 이름 선택 → `pasture_map_check_in` 호출. 같은 사람은 한 번만 기록되고(`dup`), 만료·잘못된 토큰·다른 목장 QR(`wrong_seat`)은 거부된다. 목자는 자기가 만든 세션만 종료할 수 있다.
- **출석 수정**: 목원이 다른 목원 이름을 잘못 눌렀을 때 '출석 보기'에서 목원을 눌러 취소·추가한다. [`migrations/2026-12-21-attendance-edit.sql`](migrations/2026-12-21-attendance-edit.sql)을 실행하면 `pasture_map_set_attendance()`(admin 전체, 목자 담당 목장만)가 생긴다.
- **하루 한 번**: [`migrations/2026-12-21-one-qr-per-day.sql`](migrations/2026-12-21-one-qr-per-day.sql)을 실행하면 목자는 자기 목장 QR을 하루(한국 시간)에 한 번만 만들 수 있다(오류 코드 `PM001`). admin은 제한이 없다.
- **재적용**: 이미 이전 버전을 적용했어도 이 파일을 다시 실행하면 `seat_id`·`created_by` 열과 새 함수 시그니처가 반영된다.
- **권한**: `anon`은 `check_in` 실행만 가능하다. 출석·세션 테이블은 직접 읽기·쓰기가 막혀 있고(세션 `token` 열은 읽을 수도 없다), 열람은 로그인한 admin(전체)·leader(담당 목장)만 한다.
- **목자(leader) 등록**: Users에 추가한 뒤 SQL Editor에서 담당 좌석ID와 함께 넣는다. 목자 로그인은 SMTP 연결이 필요하다.
  ```sql
  insert into public.pasture_map_access (email, role, seat_ids)
  values ('mokja@example.com', 'leader', array['B09']);
  ```
- **한계**: 한 목장에 마스킹이 같은 이름이 둘이면 한 명으로 합쳐진다. QR 사진을 공유하면 만료 전까지 원격 출석이 가능하므로 '출석 종료'로 즉시 닫을 수 있다.

## 주의

- 명단이 공개이므로 이름은 반드시 마스킹되어 올라가야 한다(DB 제약이 막는다). 비고(장기결석·새가족 등)도 공개되니 올릴 내용을 담당자가 판단한다.
- 목장 소속은 종교 정보(개인정보보호법상 민감정보)를 드러낸다. 구성원 동의와 접근자 관리는 교회 쪽 책임 아래 진행한다.
- 프로젝트 지역은 서울(`ap-northeast-2`)을 권장한다.
- 무료 플랜은 7일 동안 요청이 없으면 일시 정지된다. 대시보드에서 다시 켤 수 있다.
- 비고 열은 원문 그대로 저장된다. 민감한 비고 유형을 새로 추가할 때는 저장할지 함께 검토한다.
