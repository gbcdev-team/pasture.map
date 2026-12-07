# Supabase 상태 (코드에 안 보이는 부분, 2026-12-07 기준)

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
