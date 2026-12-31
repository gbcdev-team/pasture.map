# 로그인 개편: 초대 링크 + 패스키 + admin 승인

## Context
현재 로그인은 이메일 매직 링크(`signInWithOtp`)다. iPhone에서는 메일 앱·Safari에서 링크를 열면 **홈 화면 PWA와 저장소가 분리**되어 PWA가 로그인되지 않는다. 기본 SMTP는 팀 멤버에게만, 시간당 2통이라 목자 로그인도 막혀 있다.
사용자가 정한 방향: admin이 1회용 초대 링크(24시간) 생성 → 목자가 링크를 열어 이름 입력 후 "등록하기" → 패스키(지문·얼굴) 등록 → admin 승인 후 사용. 이후 로그인은 버튼 한 번 + 지문. 분실·기기 변경은 admin이 본인 확인 후 재발급 링크를 만들고, 기존 패스키·세션은 삭제한다.
함께 정한 것: 사용 환경은 **홈 화면 PWA**(로그인과 IndexedDB가 같은 저장소라 일관됨), 기도 제목은 서버로 올리지 않고 **JSON 내보내기·가져오기**로 옮긴다. 초대는 **admin → 목자**만, 이메일 없는 계정은 **Edge Function이 임시 세션을 발급**한다.

## 0단계: 사전 검증 (구현 전에 끝낼 것)
1. 핀한 supabase-js 2.118.0에 `registerPasskey`/`signInWithPasskey`가 있는지 확인 (Context7는 베타로만 확인, 버전은 미확인). 없으면 CDN 버전을 올리거나, 대안으로 Edge Function에서 `@simplewebauthn/server`로 WebAuthn을 직접 처리한다.
2. 대시보드 Authentication → Passkeys 활성화, **RP ID = 실제 배포 도메인**. RP ID는 바꾸면 모든 패스키가 무효가 되므로 도메인을 확정한 뒤에만 켠다 (하위 경로 `/pasture.map/` 배포라 호스트명만 RP ID).
3. iOS 홈 화면 PWA(standalone)에서 패스키 프롬프트가 뜨는지 실기기 1회 확인.
→ 이 셋 중 하나라도 안 되면 설계를 사용자와 다시 논의한다.

## 접근 모델 변경 (이메일 → uid)
- `pasture_map_access`에 `user_id uuid`를 추가하고 `email` 의존을 단계적으로 제거. RLS·RPC의 `lower(auth.jwt()->>'email')` 조회를 `auth.uid()` 기준으로 교체 (기존 admin은 이메일 행을 유지해 호환).
- 새 테이블 `pasture_map_invites`: `id`, `token_hash`(해시만 저장), `seat_ids`, `created_by`, `expires_at`(24h), `used_at`, `status`(pending/registered/approved/revoked), `display_name`, `user_id`. RLS 없음·권한 회수, RPC로만 접근.
- 상태 흐름: 초대 생성(admin) → 링크 열기·이름 입력 → 임시 세션 → 패스키 등록(`registered`) → admin 승인(`approved`, `pasture_map_access`에 leader 행 생성) → 사용.
- **승인 전에는 어떤 권한도 없다** (access 행이 없으면 지금처럼 viewer 취급).

## 구현 범위
1. **Edge Function `invite-redeem`** (service_role은 함수 비밀값에만, 저장소·클라이언트 금지): 토큰 해시 검증·만료·1회용 확인 → `auth.admin.createUser`(이메일 없음) → 세션 발급 → invite를 `registered`로. 오류는 코드만 반환.
2. **Edge Function `invite-admin`** (admin JWT 확인 후): 초대 생성(토큰은 응답 1회만 노출), 승인, 재발급(기존 패스키 삭제·세션 `signOut(global)`·구 invite 폐기).
3. **SQL 마이그레이션** `supabase/migrations/2027-01-xx-passkey-login.sql`: 위 테이블·uid 기반 함수·`pasture_map_my_access()` 수정. 운영 적용은 사용자가 SQL Editor에서 실행(MCP는 read_only).
4. **`js/auth.js` 신설** (로드 순서: `config.js` 뒤, `attendance.js` 앞): 초대 링크(`?invite=토큰`) 처리 후 `history.replaceState`로 주소창 정리(`attendance.js`의 `?checkin=` 패턴 재사용), 등록 화면, `signInWithPasskey()`, 로그아웃.
5. **`js/app.js`**: `#login` 다이얼로그의 이메일 입력을 "패스키로 로그인" 버튼으로 교체, `refreshRole`은 유지(`getSession` 기반), admin 전용 '초대 관리'(목록·생성·승인·재발급) 화면 추가. 이메일 매직 링크는 admin 비상용 보조로 남길지 구현 시 사용자와 확인.
6. **기도 제목 내보내기·가져오기** (`js/report.js`): 기존 `prayerDays`/`prayerGet`/`prayerPut` 재사용. JSON `{version, items:[{key, text}]}` 다운로드, 파일 선택으로 가져오기(덮어쓰기 전 건수 안내, 서버 전송 없음).
7. `index.html`: `?v=N` 일괄 증가(`bump-version`), 스크립트 추가. `sw.js` `CACHE` 이름 증가.

## 보안·개인정보 원칙
- 서버에는 패스키 공개키만. 초대 토큰은 해시 저장, 1회용·24시간, 사용·재발급 시 즉시 폐기, 메모리에만 두고 주소창에서 지움.
- `service_role` 키는 Edge Function 비밀값에만 (privacy.md 준수). 화면에는 오류 코드만 표시, 로그에 이름·토큰 금지.
- 이름은 로그인 표시용 별칭이며 목원 실명이 아니다 → 입력 안내에 명시, 로그·커밋에 넣지 않음.
- 승인·재발급 감사 기록은 uid·시각만 남긴다.
- `privacy.md`, `CLAUDE.md`, `supabase/README.md`, memory 문서를 새 로그인 방식에 맞게 갱신. 커밋 전 `code-reviewer`·`privacy-guard` 필수.

## 수정할 주요 파일
- 신규: `js/auth.js`, `supabase/functions/invite-redeem/`, `supabase/functions/invite-admin/`, `supabase/migrations/2027-01-xx-passkey-login.sql`
- 수정: `js/app.js`(로그인·초대 관리), `js/report.js`(내보내기·가져오기), `index.html`, `css/style.css`, `sw.js`, `CLAUDE.md`, `.claude/rules/privacy.md`, `supabase/README.md`

## 재사용
`refreshRole`/`getSession`(`js/app.js`), `?checkin=` 정리 패턴(`js/attendance.js`), `prayerDays`·`prayerGet`·`prayerPut`(`js/report.js`), `enhanceSelect`·`enhanceDate`, shadcn 다이얼로그 스타일.

## 검증
1. 0단계 세 항목 통과 확인(콘솔에서 `supabase.auth.registerPasskey` 존재 여부, 실기기 프롬프트).
2. `node .claude/skills/validate-data/scripts/validate.mjs`, `node --check js/*.js`.
3. 로컬 `python3 -m http.server 8000` + Supabase 테스트 프로젝트(또는 운영 전 스테이징)로: 초대 생성 → 링크 열기 → 등록 → 승인 전 권한 없음 확인 → 승인 후 leader 권한 → 패스키 로그인 → 재발급 시 구 패스키·세션 무효.
4. 만료·재사용 토큰은 오류 코드만 표시되는지, anon으로 `pasture_map_invites` 직접 접근이 42501인지 확인.
5. iPhone 홈 화면 PWA 실기기: 등록·로그인·IndexedDB 기도 제목 유지·내보내기→다른 기기 가져오기.
6. 배포는 코드 푸쉬와 SQL·Edge Function 배포 순서를 사용자에게 안내(기존 prayer 열 삭제 SQL도 아직 미실행 상태임을 함께 상기).
