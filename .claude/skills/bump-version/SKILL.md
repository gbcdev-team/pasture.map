---
name: bump-version
description: index.html의 CSS/JS 캐시 버스팅 쿼리(?v=N)를 일괄 증가. "버전 올려", "캐시 갱신", "bump version", "배포 준비", css/js/data 파일 수정 후 배포 전에 사용.
allowed-tools: Bash(node .claude/skills/bump-version/scripts/bump.mjs*), Bash(git diff*)
---

# bump-version

정적 호스팅(GitHub Pages 등)에서 브라우저·모바일이 옛 CSS/JS를 캐시하지 않도록 `index.html`의 모든 `?v=N`을 **같은 값으로** 올립니다.

## 실행

```bash
node .claude/skills/bump-version/scripts/bump.mjs            # 현재 최댓값 + 1
node .claude/skills/bump-version/scripts/bump.mjs index.html 10   # 특정 값 지정
```

## 규칙

- `css/`, `js/`, `js/data/` 중 하나라도 바뀌었다면 배포 전에 한 번 실행
- 일부만 올리지 말고 항상 전체를 같은 번호로 맞춤 (스크립트가 자동 처리)
- 실행 후 `git diff index.html`로 확인. 같은 커밋에 포함
- 외부 CDN(`xlsx@0.18.5`)은 버전이 URL 경로에 고정되어 있으므로 대상 아님
