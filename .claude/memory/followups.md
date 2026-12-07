# 남은 일 (2026-12-07, 커밋 `a50d74e` 이후)

처리한 항목은 지운다.

- [ ] **실기기 검증:** 핀치 확대, 미니맵 끌기, 하단 시트, 2배 시작 배율을 실제 휴대폰(iOS Safari 포함)에서 확인. headless Chrome으로는 터치를 검증하지 못했다.
- [ ] **1글자 이름 마스킹:** `maskName()`은 1글자 이름을 그대로 두고, DB 제약도 2글자 미만을 허용한다. 명단이 공개라 실명이 그대로 노출될 수 있다. 업로드 때 `*`로 바꾸는 안을 제안했으나 미결정.
- [ ] **privacy-guard 참고 경고:** 공개 키로 전체 명단 일괄 조회 가능, 비고(장기결석·새가족 등) 공개, 작은 목장은 마스킹 이름 + 좌석으로 재식별 가능.
- [ ] Supabase URL Configuration 설정 여부 확인 ([supabase-state.md](supabase-state.md)).
- [ ] 예전 테이블 `roster`/`roster_access` 삭제 여부 확인.
- [ ] 옛 브랜치 `chore/claude-code-setup` 삭제 (요청 시).
