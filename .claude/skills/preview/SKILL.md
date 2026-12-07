---
name: preview
description: 로컬 서버로 좌석 배치도를 띄워 브라우저에서 동작 확인. "미리보기", "로컬 실행", "화면 확인", "preview", "브라우저에서 확인", UI·CSS·JS 수정 후 실제 동작을 볼 때 사용.
---

# preview

빌드 도구가 없는 순수 정적 사이트이므로 루트에서 정적 서버만 띄우면 됩니다.

## 1. 서버 시작

Bash 도구에서 `run_in_background: true`로 실행 (저장소 루트):

```bash
python3 -m http.server 8000
```

→ http://localhost:8000

> `file://`로 열어도 동작은 하지만(members.js가 CSV를 내장), 실제 배포 환경과 같게 HTTP로 확인합니다.

## 2. 체크리스트 (Claude in Chrome 사용 가능 시)

`claude-in-chrome` 스킬을 먼저 로드하고 **새 탭**에서 진행합니다.

1. **초기 로드** — 하단 상태줄에 `목데이터 사용 중 · 목장 88개 중 88개 연결 · 목원 N명` 표시, 콘솔 오류 없음
2. **모바일 폭** — `resize_window`로 390×844: 헤더가 하단 고정, 가로 스크롤 없음, `(엑셀/CSV)` 문구 숨김
3. **좌석 클릭** — 임의 좌석 클릭 → `<dialog>` 팝업, 목자명·구역 배지·목원 수, 이름 가운데 마스킹(`홍*동`)
4. **팝업 닫기** — × 버튼, 바깥(backdrop) 클릭, Esc
5. **검색** — 목자 이름·목원 이름 입력 → 해당 좌석 `.match` 강조 + 자동 스크롤, 팝업 내 `.hit` 강조
6. **확대/축소** — + / − / 맞춤, 화면 중심 유지, 1~4배 제한
7. **파일 불러오기** — `data/members.csv` 업로드 → 상태줄이 `불러온 파일: members.csv`로 변경 (파일 선택창은 사용자 조작이 필요할 수 있으니 `file_upload` 도구 사용)

alert/confirm을 띄우는 동작은 피합니다. 결과는 필요 시 `gif_creator`로 기록.

## 3. 서버 종료

확인이 끝나면 백그라운드 작업을 `TaskStop`으로 종료하거나:

```bash
lsof -ti tcp:8000 | xargs kill
```
