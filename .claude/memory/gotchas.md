# 주의할 점 (실제로 겪은 문제)

- **CSV 줄바꿈:** 사용자가 `data/members.csv`를 편집하는 도구가 CRLF로 저장해서 diff가 파일 전체로 잡힌다. `perl -pi -e 's/\r$//' data/members.csv`로 LF로 바꾸고 마지막 줄바꿈을 확인한 뒤 sync·validate를 돌린다.
- **`[hidden]`이 안 먹던 문제:** `.btn`·`.badge`의 `display` 규칙이 `hidden` 속성을 덮어써서 "기본 명단으로" 버튼과 빈 배지가 보였다. `[hidden] { display: none !important; }`로 해결. 새 컴포넌트에 `display`를 줄 때도 이 규칙이 지켜 준다.
- **같은 우선순위 CSS 순서:** `.menu-btn { display: none }`이 뒤에 오는 `.icon-btn { display: grid }`에 덮여 데스크톱에 ⋯ 버튼이 보였다. 숨김 규칙은 기본 규칙 뒤에 둔다.
- **미니맵 좌표:** 절대 위치 % 값은 padding 박스 기준이라 패딩 있는 컨테이너에 바로 넣으면 몇 % 어긋난다. 이미지와 박스를 `position: relative`인 안쪽 래퍼(`.mm-inner`)에 넣었다.
- **zsh 글로브:** 일치하는 파일이 없으면 `ls README*`나 `grep --include=*.css`가 "no matches found"로 실패한다. 패턴은 따옴표로 감싼다 (`--include='*.css'`).
- **perl 치환에서 `$1` 뒤 문자:** `s/(...)/$1[hidden].../`처럼 `$1` 뒤에 `[`가 오면 배열 접근으로 해석되어 내용이 사라진다. 여러 줄 치환은 Python 스크립트나 Edit 도구가 안전하다.
- **absolute 드롭다운 위치:** 가장 가까운 `position: relative` 조상 기준이다. ⋯ 메뉴가 헤더 전체 아래(구역 칩 밑)로 떨어졌던 원인. 버튼과 메뉴를 같은 래퍼로 묶어 해결.
- **`.env`는 읽지 않는다** (사용자 권한 설정에서 거부됨).
