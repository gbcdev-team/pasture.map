# 남은 일 (2026-12-19, 커밋 `0da5d31` 이후)

처리한 항목은 지운다.

- [ ] **실기기 검증:** 핀치 확대, 미니맵 끌기, 하단 시트, 2배 시작 배율을 실제 휴대폰(iOS Safari 포함)에서 확인. headless Chrome으로는 터치를 검증하지 못했다.
- [ ] **mask-hardening 적용 확인:** `maskName()`이 1글자도 `*`로 가리도록 바꿨고(같은 목장에 1글자 이름이 둘이면 `*` 하나로 합쳐짐), `migrations/2026-12-19-mask-hardening.sql`(기존 행 `*` 치환·제약 통일·`end_session` 0행 오류)을 SQL Editor에서 실행해야 한다. 명단은 admin이 다시 올려야 새 규칙이 반영된다.
- 결정(2026-12-19): 목자가 전체 목장 세션의 메타데이터(예배 이름·시각)를 보는 것은 유지한다. 숨기면 전체 QR 출석 기록을 목자가 고를 수 없다.
- [ ] **privacy-guard 참고 경고:** 공개 키로 전체 명단 일괄 조회 가능, 비고(장기결석·새가족 등) 공개, 작은 목장은 마스킹 이름 + 좌석으로 재식별 가능.
- [ ] **목장 이름·목데이터 실명 여부:** privacy-guard 확인 요청. `js/data/seats.js`의 목장 이름(목자 이름 87개)은 마스킹 없이 표시되고, `data/members.csv` 목원 559명이 전부 가상인지는 미확인. 실명이면 표시 방식 변경·목데이터 정리 (사용자 답 대기).
- [ ] admin으로 로그인했을 때 '명단 불러오기' 버튼이 보이는지 확인 (로그인이 필요해 직접 확인 못 함).
- [ ] Supabase URL Configuration 설정 여부 확인 ([supabase-state.md](supabase-state.md)).
- [ ] 예전 테이블 `roster`/`roster_access` 삭제 여부 확인.
- [ ] 옛 브랜치 `chore/claude-code-setup` 삭제 (요청 시).
- [ ] **OG 이미지 주소 확인:** `og:image`의 `https://gbcdev-team.github.io/pasture.map/assets/og-image.jpg`는 추정값. 실제 배포 주소와 카카오톡 미리보기(공유 디버거로 캐시 초기화)를 확인한다.
- [ ] **원본 엑셀 B09 갱신:** 서버 B09만 직접 6명으로 고쳤다. 원본 엑셀의 B09가 옛 값이면 다음 업로드에서 덮어쓴다 ([supabase-state.md](supabase-state.md)).
- [ ] **B09 비고·표기 확인:** 기존 비고(`새가족`)가 사라졌고 새 6명은 비고가 비어 있다. 동명이인 구분 영문 표기가 붙은 1명은 `A`를 뺀 마스킹으로 저장했다. 사용자 답 대기.
- [ ] **Supabase MCP 연결 해제 여부:** `read_only=true`는 재시작 후 적용. 기존 OAuth 토큰은 대시보드 연결된 앱에서 해제해야 완전히 사라진다 (사용자 결정 대기).
- [ ] **QR 출석 실사용 검증:** 운영 DB에 attendance·session-day 적용 완료, 모바일 화면(QR 창·선택창 검색)은 사용자가 확인했다. 남은 것: 실제 예배일 스캔, 목자 계정 화면, `wrong_seat` 거부.
- [ ] **목자(leader) 열람·QR 생성:** SMTP 연결 + `pasture_map_access`에 `leader`·`seat_ids` 행이 있어야 동작한다. 미설정.
- [ ] **check_in 남용 제한:** 이름 추측 연타 대비 세션당 시도 제한은 검토만 했고 미구현. QR이 자정까지 유효해져서(사진 유출 시 같은 날 원격 출석 가능) 중요도가 올랐다. 마스킹이 같은 이름은 한 명으로 합쳐지는 한계.
- [ ] **히스토리 조회의 이름 노출:** `showMemberHistory`가 마스킹된 이름을 REST 쿼리스트링(`.eq("member_masked", …)`)에 싣는다. 원문은 아니며 RLS로 막혀 있다. 주소 노출까지 없애려면 RPC로 옮긴다(privacy-guard 권고, 미결정).
