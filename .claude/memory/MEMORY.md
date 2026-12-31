# 프로젝트 메모리

코드·git 기록만으로는 알 수 없는 결정·외부 설정 상태·주의할 점을 모아 둔다. 저장소가 공개이므로 이메일·실명·키는 적지 않는다.

- [작업 방식](workflow.md) — 요청·검증·커밋/배포 흐름, 서브에이전트 위임(별칭 금지), 스크린샷 검증 방법, 실명 수정 요청 대응
- [디자인·기능 결정](design-decisions.md) — shadcn, lucide CDN, 커스텀 선택창, 한 회기 출석 히스토리·뒤로 버튼, 출석 수정·QR 하루 1회·이미지 저장·목장 출석률 그래프, 세션 삭제·목장 보고(저장 버튼으로 DB 저장, 저장된 보고 목록, 인라인 shadcn 달력), 흰 테마, 영화 예매식 UI, 모바일 2배, PC 768px, 불러오기 admin 전용, sessionStorage 없음, 2027 제목·카카오 썸네일
- [Supabase 상태](supabase-state.md) — 공개 읽기 결정, 매직 링크 로그인 유지(2026-12-31 결정)·SMTP 한계, 12-31 DB 복원, MCP 직접 수정·read_only, QR 출석 결정·적용 상태, 출석 수동 보정 절차, 2026-12-21 추가 SQL(미확인)·12-30 목장 보고 SQL(12-31 재실행 완료), 미확인 설정
- [주의할 점](gotchas.md) — CSV 줄바꿈, `[hidden]` 덮어쓰기, CSS 우선순위, flex 찌그러짐, iOS 키보드·visualViewport, SQL Editor 0행 성공, macOS sed·`&&` heredoc 건너뜀, 네이티브 date 팝업·달력 넘침, 히스토리 날짜 단위, sticky 배너, `.login-form .btn` 여백, ⋯ 메뉴 폭, Playwright resize, zsh 글롭, 서비스 워커의 옛 CSP 헤더, SQL 복원 순서 등 실제로 겪은 문제
- [남은 일](followups.md) — 실기기 검증, 1글자 이름 마스킹, OG 이미지 주소 확인 등

최종 갱신: 2026-12-31 (커밋 `ad96424` 기준, 오늘 실험 전부 되돌림·SW 캐시 수정·입력칸/바텀시트 높이 푸쉬 완료)
