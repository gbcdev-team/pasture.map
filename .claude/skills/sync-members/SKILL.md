---
name: sync-members
description: data/members.csv를 원본으로 js/data/members.js(DEFAULT_MEMBERS_CSV)를 재생성. "명단 동기화", "members.js 갱신", "목데이터 반영", "sync members", members.csv를 수정했을 때 사용.
allowed-tools: Bash(node .claude/skills/sync-members/scripts/sync.mjs*), Bash(node .claude/skills/validate-data/scripts/validate.mjs*), Bash(git diff*)
---

# sync-members

`data/members.csv`가 **단일 원본(source of truth)** 입니다. `js/data/members.js`는 `file://`로 열어도 동작하도록 CSV를 JS 문자열로 감싼 사본이므로 직접 편집하지 않습니다.

## 절차

1. 변경 여부만 확인:
   ```bash
   node .claude/skills/sync-members/scripts/sync.mjs --check
   ```
2. 재생성:
   ```bash
   node .claude/skills/sync-members/scripts/sync.mjs
   ```
   - 첫 줄 헤더 주석 유지, BOM 제거, CRLF→LF
   - 템플릿 리터럴 안전 처리: `\` `` ` `` `${` 이스케이프
3. `git diff --stat js/data/members.js`로 변경 범위 확인
4. **반드시** `validate-data` 스킬 실행
5. 배포할 변경이면 `bump-version` 스킬로 `?v=` 올리기

## 주의

- 실제 교인 명단을 members.csv에 커밋하지 말 것 — 저장소에는 목데이터만 둡니다 (privacy 규칙 참고).
- 엑셀에서 저장한 CSV는 UTF-8(BOM 포함)로 저장해야 한글이 깨지지 않습니다. 스크립트는 BOM을 제거해 JS에 넣습니다.
