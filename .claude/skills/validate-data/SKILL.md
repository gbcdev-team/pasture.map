---
name: validate-data
description: 좌석(seats.js)·명단(members.csv / members.js) 데이터 정합성 검사. "데이터 검증", "좌석 데이터 확인", "명단 검사", "validate", seats.js·members.csv·members.js를 수정한 직후, 커밋 전에 사용.
allowed-tools: Bash(node .claude/skills/validate-data/scripts/validate.mjs*), Read
---

# validate-data

`js/data/seats.js`, `js/data/members.js`, `data/members.csv` 세 파일이 서로 맞는지 검사합니다.

## 실행

```bash
node .claude/skills/validate-data/scripts/validate.mjs        # 저장소 루트에서
```

종료 코드: 오류가 있으면 `1`, 경고만 있으면 `0`.

## 검사 항목

| 구분 | 항목 |
|---|---|
| ❌ 오류 | 좌석ID 중복 |
| ❌ 오류 | ID 접두사 ↔ zone 불일치 (`G`=green, `O`=orange, `P`=pink, `B`=blue) |
| ❌ 오류 | 좌표가 `MAP_WIDTH×MAP_HEIGHT`(1920×1080) 범위 밖 |
| ❌ 오류 | CSV의 좌석ID가 SEATS에 없음 |
| ❌ 오류 | CSV의 `목자` ≠ 해당 좌석의 `name` |
| ❌ 오류 | `members.csv` ≠ `DEFAULT_MEMBERS_CSV` (BOM·끝 개행 무시) |
| ⚠️ 경고 | 좌석 사각형 겹침 (클릭 영역 충돌 가능) |
| ⚠️ 경고 | 같은 좌석 내 목원 이름 중복, 목원/좌석ID 빈 행, 명단 없는 좌석 |

## 결과 대응

- **동기화 불일치** → `sync-members` 스킬 실행 후 재검사
- **목자 불일치** → 좌석 이름(seats.js)이 맞는지, CSV가 맞는지 사용자에게 확인 (임의 수정 금지)
- **좌표 문제·겹침** → `seat-mapper` 에이전트에 위임
- 겹침 경고 중 몇 px 수준은 원본 배치도 특성상 정상일 수 있음. 새로 생긴 겹침만 주의
- 같은 이름의 목자가 여러 좌석에 있으면(예: 정지혁 G02·G22) 앱은 이름 매칭을 하지 않으므로 CSV에 좌석ID가 반드시 있어야 함
