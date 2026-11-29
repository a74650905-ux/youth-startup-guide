# 청년 창업 지원사업 & 창업공간 매칭

청년 창업 지원사업 공고와 창업공간(보육센터)을 한 화면에서 찾아보는 정적 웹앱입니다.
프론트엔드는 GitHub Pages로, 공공데이터 호출은 Cloudflare Worker 프록시로 처리합니다.

## 구성

| 구성요소 | 위치 |
|---|---|
| 웹앱 (정적 페이지) | 이 저장소 → GitHub Pages (Source: GitHub Actions) |
| 공공데이터 프록시 | Cloudflare Worker `youth-startup-proxy` |

## 데이터 출처

- 중소벤처기업부 기업마당 — 중소기업 지원사업 공고
- 창업진흥원 K-Startup — 지원사업 공고
- 창업진흥원 창업공간플랫폼 — 등록센터 목록

모두 공공데이터포털(data.go.kr) 오픈 API를 사용하며, 인증키는 Worker 시크릿에만 보관합니다.

## 배포

`main` 브랜치에 푸시하면 GitHub Actions가 Pages로 배포합니다.
