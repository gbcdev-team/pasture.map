# 목장 좌석 배치도

교회 목장(소그룹) 좌석 배치도 웹페이지입니다. 배치도에서 좌석을 누르면 해당 목장의 목원 명단(이름은 마스킹)을 보여 주고, QR로 출석을 체크할 수 있습니다.

## 실서버

https://pasturemap-gamma.vercel.app/

`main` 브랜치에 푸시하면 Vercel로 배포됩니다. 보안 헤더(CSP 등)는 [`vercel.json`](vercel.json)에서 관리합니다.

## 로컬 실행

빌드 도구가 없는 정적 사이트입니다.

```bash
python3 -m http.server 8000   # http://localhost:8000
```

## 더 보기

- 프로젝트 구조·규칙: [CLAUDE.md](CLAUDE.md)
- Supabase 설정·권한: [supabase/README.md](supabase/README.md)
