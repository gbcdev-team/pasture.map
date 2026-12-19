---
paths:
  - "css/**/*.css"
---

# CSS 규칙

- 외부 CSS 프레임워크(Tailwind, Bootstrap 등)·전처리기(Sass 등)를 쓰지 않는다. `css/style.css` 한 파일을 유지한다.
- **디자인 철학은 shadcn/ui**를 따른다 (zinc 중립색, 얇은 경계, 낮은 그림자, `--radius` 체계, lucide 아이콘은 CDN으로 불러와 `<i data-lucide>`로 쓴다). 상세 규칙·컴포넌트 매핑은 `ui-designer` 에이전트(`.claude/agents/ui-designer.md`)에 있다.
- 색상은 `:root`의 shadcn 토큰만 사용한다: `--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`(각 `-foreground` 포함), `--destructive`, `--border`, `--input`, `--ring`, `--radius`. 새 색이 필요하면 하드코딩 대신 토큰을 추가한다.
- 테마는 **라이트(흰색) 고정**이다. `prefers-color-scheme: dark` 블록을 추가하지 않는다(사용자 결정 2026-12-07).
- 구역 색은 `--green`, `--orange`, `--pink`, `--blue`이며 `seats.js`의 `zone` 값과 1:1 대응한다. 클래스도 `.badge.green` 처럼 zone 이름을 그대로 쓴다. 구역을 추가하면 토큰·배지·`ZONE_LABEL`(app.js)을 함께 바꾼다.
- 반응형: 기본 스타일 + `@media (max-width: 600px)` 모바일 오버라이드 구조를 따른다. hover 효과는 `@media (hover: hover)` 안에만 둔다 (터치 기기 고착 방지).
- 높이는 `100dvh`/`dvh` 단위를 쓴다 (모바일 주소창 대응). `100vh` 금지.
- 노치·홈 인디케이터 대응: 하단 고정 요소는 `max(Npx, env(safe-area-inset-bottom))` 또는 `calc(... + env(safe-area-inset-*))`로 패딩한다.
- 지도 확대는 `.map`의 `--zoom` 변수 하나로 제어한다 (JS `setZoom`이 설정). 크기 계산식에 별도 scale/transform을 추가하지 않는다.
- 좌석 버튼(`.seat`)은 퍼센트 좌표로 배치되므로 `position`/크기 속성을 CSS에서 고정 px로 덮어쓰지 않는다.
- 모바일 터치 타깃은 최소 40px 이상을 유지한다.
- 수정 후 index.html의 `style.css?v=N`을 `bump-version` 스킬로 올린다.
