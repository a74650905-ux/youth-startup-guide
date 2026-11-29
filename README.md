# 청년 창업 지원사업 & 창업공간 매칭

청년 창업 지원사업 공고와 창업공간(보육센터)을 한 화면에서 찾아보는 정적 웹앱입니다.
프런트엔드는 **GitHub Pages**로, 공공데이터 호출은 **Cloudflare Worker 프록시**로 처리합니다.

- **라이브**: https://a74650905-ux.github.io/youth-startup-guide/
- **데이터 프록시**: https://youth-startup-proxy.incheon-airport-helper.workers.dev

## 구성

| 구성요소 | 위치 |
|---|---|
| 웹앱 (정적 페이지) | 이 저장소 → GitHub Pages (Source: GitHub Actions) |
| 공공데이터 프록시 | Cloudflare Worker `youth-startup-proxy` |

```
├─ src/                    앱 소스 (App.tsx, lib/api.ts, lib/storage.ts, lib/models.ts …)
├─ public/
│  ├─ fallback-data.json   정적 폴백 스냅숏 (기업마당 500 · K-Startup 300 · 창업공간 421)
│  └─ .nojekyll            GitHub Pages Jekyll 처리 방지
├─ scripts/
│  ├─ export_fallback.py   폴백 스냅숏 재생성 (DB + data.go.kr)
│  └─ smoke-local.mjs      빌드 결과 스모크 테스트 (jsdom)
├─ worker/
│  ├─ worker.js            data.go.kr 프록시 (인증키 숨김 · CORS · 캐시 · XML→JSON)
│  ├─ wrangler.toml        배포 설정
│  └─ test-local.mjs       Worker 단독 검증 (실제 API 호출)
└─ .github/workflows/deploy.yml   GitHub Pages 자동 배포
```

## 데이터 출처

- 중소벤처기업부 기업마당 — 중소기업 지원사업 공고
- 창업진흥원 K-Startup — 지원사업 공고
- 창업진흥원 창업공간플랫폼 — 등록센터 목록

모두 공공데이터포털(data.go.kr) 오픈 API를 사용하며, **인증키는 Worker 시크릿(`DATA_GO_KR_KEY`)에만 보관**합니다.
프록시가 없거나 실패해도 `public/fallback-data.json` 스냅숏으로 화면이 비지 않습니다.

## 로컬에서 빌드·확인

```bash
npm install
npm run build          # → dist/
npm run preview        # dist 를 http://localhost:4173 에서 확인
npm run typecheck      # TypeScript 검사
```

`.env.example` 을 `.env` 로 복사해 `VITE_PROXY_URL` 을 채우면 그 주소가 빌드에 박힙니다(선택).

## 배포

현재 이 저장소의 Pages 는 **`gh-pages` 브랜치(빌드 산출물)** 를 소스로 배포됩니다.
(Settings → Pages → Build and deployment → Source: *Deploy from a branch* → `gh-pages` / `/(root)`)

```bash
# 소스 수정 후 배포
npm ci && VITE_PROXY_URL=https://youth-startup-proxy.incheon-airport-helper.workers.dev npm run build
# dist/ 내용을 gh-pages 브랜치에 올린다(예: 별도 체크아웃 폴더에서)
```

`.github/workflows/deploy.yml` 은 GitHub Actions 방식(`Deploy to GitHub Pages`) 자동 배포용이며,
저장소에 Push 하려면 Pickle GitHub App 에 `Workflows: Read and write` 권한이 필요합니다.
그 권한을 허용한 뒤 이 워크플로를 올리고 Pages Source 를 *GitHub Actions* 로 바꾸면,
이후로는 `main` 에 푸시만 하면 자동으로 빌드·배포됩니다.

빌드에 박히는 프록시 주소는 워크플로 기본값(`https://youth-startup-proxy.incheon-airport-helper.workers.dev`)을 쓰거나,
**Settings → Secrets and variables → Actions → Variables** 의 `VITE_PROXY_URL` 로 바꿀 수 있습니다.
