---
paths:
  - "data/**"
  - "js/data/**"
---

# 데이터 파일 규칙

## 좌석 (js/data/seats.js)
- 좌표 `x, y, w, h`는 `assets/seatmap.jpg`(1920×1080) 기준 **픽셀** 값이다. 퍼센트로 쓰지 않는다 (app.js가 변환).
- `id` 접두사는 구역을 따른다: `G`=green, `O`=orange, `P`=pink, `B`=blue. 두 자리 번호(`G01`)이며 중복 금지.
- `zone`은 `green | orange | pink | blue` 중 하나만 허용.
- 좌석 추가·좌표 조정은 **seat-mapper** 에이전트에게 맡긴다.
- 배경 이미지를 교체하면 `MAP_WIDTH`/`MAP_HEIGHT`와 모든 좌표를 재검토한다.

## 명단 (data/members.csv ↔ js/data/members.js)
- `data/members.csv`가 원본(source of truth)이다. 열 순서: `좌석ID,목자,목원,비고`.
- CSV는 **UTF-8 BOM** 포함으로 저장한다 (엑셀에서 한글 깨짐 방지). BOM을 지우지 않는다.
- `js/data/members.js`의 `DEFAULT_MEMBERS_CSV`는 CSV를 그대로 옮긴 사본이다. 직접 고치지 말고 CSV 수정 후 **sync-members** 스킬로 동기화한다.
- 모든 `좌석ID`는 `SEATS`에 존재해야 하고, 같은 좌석의 `목자`는 `SEATS[].name`과 일치해야 한다.
- 명단 편집은 **roster-data-keeper** 에이전트에게 맡긴다.

## 공통
- 어떤 데이터 변경이든 끝나면 **validate-data** 스킬을 실행해 통과를 확인한다.
- 데이터는 목데이터만 둔다 (privacy 규칙 참고).
