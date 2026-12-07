---
paths:
  - "index.html"
  - "css/**"
  - "js/**"
---

# 캐시 무효화·HTML 규칙

- index.html은 로컬 자원을 `?v=N` 쿼리로 참조한다 (`css/style.css?v=3`, `js/data/seats.js?v=3` 등). 정적 호스팅에서 캐시된 옛 파일이 뜨지 않게 하기 위함이다.
- `css/` 또는 `js/` 파일을 수정하면 index.html의 버전을 올린다. 모든 로컬 자원의 `v` 값을 **같은 숫자로 함께** 올린다 (일부만 올리지 않는다).
- 버전 갱신은 **bump-version** 스킬을 사용한다. 손으로 개별 수정하지 않는다.
- 새 로컬 CSS/JS 파일을 추가하면 같은 `?v=N`을 붙여 기존 순서 규칙(`seats.js → members.js → config.js → app.js`)에 맞게 넣는다.
- 외부 CDN 스크립트는 **정확한 버전으로 고정**한다 (예: `xlsx/0.18.5`). `latest`나 범위 버전 금지. 허용 CDN은 cdnjs 우선, cdnjs에 없으면 jsDelivr (예: `@supabase/supabase-js@2.118.0`).
- CDN 스크립트는 `<head>`에서 로컬 스크립트보다 먼저 로드한다. 로드 실패 시 app.js의 `window.XLSX` 가드가 동작해야 한다.
- 스크립트에 `type="module"`이나 `defer`를 임의로 추가하지 않는다 (전역 의존 순서가 바뀜). 로컬 스크립트는 `</body>` 직전에 둔다.
- `lang="ko"`, `viewport-fit=cover` 메타는 유지한다 (safe-area 대응).
- 사용자에게 보이는 텍스트·`aria-label`은 한국어로 쓴다.
