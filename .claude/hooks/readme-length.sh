#!/bin/bash
# 마크다운 문서 200줄 제한 (CLAUDE.md "문서 규칙")
# PostToolUse(Write|Edit) — 초과 시 exit 2 + stderr 로 Claude 에게 분할 지시를 전달한다.
LIMIT=200

f=$(jq -r '.tool_response.filePath // .tool_input.file_path // empty')
[ -n "$f" ] && [ -f "$f" ] || exit 0
case "$f" in *.md) ;; *) exit 0 ;; esac

n=$(wc -l < "$f" | tr -d ' ')
[ "$n" -le "$LIMIT" ] && exit 0

# 분할 위치: 그 파일이 속한 폴더의 docs/ (이미 docs/ 안이면 같은 docs/ 에 추가)
dir=$(dirname "$f")
case "$dir" in */docs) docs="$dir"; link_prefix="" ;; *) docs="$dir/docs"; link_prefix="docs/" ;; esac

cat >&2 <<MSG
[문서 규칙] $f 가 ${n}줄입니다 (한도 ${LIMIT}줄).
다음 순서로 바로 분할하세요:
1. 넘치는 내용을 주제별로 묶어 ${docs}/<주제>.md 새 파일로 옮긴다 (루트 docs/ 가 아니라 이 파일과 같은 폴더의 docs/). 각 파일도 ${LIMIT}줄 이하.
2. 원래 파일에서 옮긴 본문을 지우고, 그 자리에 한 줄 요약과 상대경로 링크를 남긴다.
   예) - 세부 규칙: [${link_prefix}<주제>.md](${link_prefix}<주제>.md)
3. 원래 파일에 YAML frontmatter(paths 등)가 있으면 새 파일에도 같은 frontmatter를 복사한다 (.claude/rules 는 하위 폴더까지 읽고, paths 가 없으면 항상 적용되기 때문).
4. 분할 후 원래 파일과 새 파일이 모두 ${LIMIT}줄 이하인지 wc -l 로 확인한다.
MSG
exit 2
