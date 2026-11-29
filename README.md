# 정부지원사업 · 창업 매칭

기업마당·K-Startup 정부지원사업 공고와 창업공간(보육센터)을 한 화면에서 찾아보는 정적 웹앱입니다.
예비·기창업자, 소상공인, 중장년 누구나 ‘내 조건’(생년월일·지역·사업자등록·재직 여부)을 넣어 공고별 자격을 비교할 수 있고, 이름별로 조건을 저장해 다른 사람 조건으로도 바꿔 볼 수 있습니다.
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

## 분류 규칙 (v2)

- **모집 상태**: `모집중`(마감일이 남음) · `상시접수`(예산 소진 시까지·선착순·상시/수시 접수처럼 날짜가 아닌 문구) · `일정확인`(사업별 상이) · `마감`
  정렬은 **모집중(마감 임박순) → 상시접수 → 일정확인 → 마감(최근 마감순)**.
- **지역**: 해시태그에서 지역이 10개 이상이거나 `전국` 키워드가 있으면 `전국(공통)`. 지역 필터를 고르면 `{지역} 지역 한정 공고`와 `전국 공통 공고`를 나눠 보여 주고, ‘전국 공고 포함’ 체크박스로 끌 수 있습니다. (`전남광주` 태그는 두 지역으로 나눠 봅니다.)
- **지원 성격**: `사업화 자금` · `융자/대출` · `공간 입주` · `교육/멘토링` · `행사/네트워크` · `기타` — 제목·분야·본문 키워드로 판정.
- **업력**: K-Startup `biz_enyy`(예비창업자/1년미만…)와 기업마당 대상·본문 키워드로 `예비창업` · `초기창업` · `도약기` 판정. 업력 표기가 없는 공고는 ‘업력 미표기’로 함께 표시합니다.
- **창업공간**: API가 건물·호실 단위로 여러 행을 내려 주므로 **센터명 + 시·도** 기준으로 묶어 1개 카드로 보여 줍니다(421건 → 약 359개 센터). 건물·호실 목록과 공간 수 합계는 카드/상세 모달에서 확인할 수 있습니다. 같은 이름이어도 시·도가 다르면 지역별 센터로 따로 둡니다.

## 신청 전 안내 (v2)

- 공고 상세·체크리스트·필터에 **접수·확인 절차**(이메일·방문 접수 후 담당자 확인 전화 필수, 마감 시각 16시·18시 상이 → 마감일 오전 제출완료·접수번호 확인), **자격 요건**(청년 나이 기준 만 34·39·45·49세 공고별 상이, 거주지 vs 사업장 소재지, 재직자·4대보험 제외 여부), **합격 후 집행·정산**(e나라도움, 자부담 비율, 증빙) 안내를 넣었습니다.
- 창업공간 상세에는 **업종 제한·주소 이전 기한** 확인 안내를 넣었습니다.
- ‘청년창업사관학교’가 제목·본문에 있거나 검색어에 포함되면 **주 20시간 출석·권역 변경 불가, 2027년 존치 여부 미정(11월 30일 국회 예결위 결정 예정)** 유의 문구를 표시합니다.

## 내 조건 자가진단 · 합격 후 정산 (v3)

- **만 나이·업력 자동 계산기**: 생년월일과 개업일(선택)을 넣으면 기준일(비우면 오늘) 기준 만 나이와 업력(○년 ○개월)을 실시간으로 계산합니다. 만 34·39·45·49세 이하 기준 충족 여부와 기준 출생일도 함께 보여 줍니다.
- **3단계 판정 배지**: 시·도·시·군·구, 사업자등록(예비창업·기창업+개업일), 재직 여부(미취업·4대보험 재직중)를 입력하면 공고 카드·상세에 `지원 가능` · `요건 미충족` · `공고문 확인 필요` 배지가 붙습니다(localStorage 저장).
  - `요건 미충족`은 공고 데이터에 기준(예: 만 39세 이하, 경기 한정, 재직자 제외)이 **명시되어 있고 벗어날 때만** 표시하고 이유를 함께 보여 줍니다.
  - 기준이 없거나 나이 표기가 여러 구간으로 엇갈려 단정할 수 없으면 `공고문 확인 필요`로 둡니다. 프로필을 비우면 배지를 표시하지 않습니다.
- **합격 후 정산·집행 체크리스트**: `내 체크리스트` 탭에 ① 사업비 전용 카드 발급 ② 사전승인 ③ 비목별 증빙 ④ e나라도움·회계정산 4단계와 단계별 주의사항, 체크 상태 저장(localStorage)을 넣었습니다.

## 로컬에서 빌드·확인

```bash
npm install
npm run build          # → dist/
npm run preview        # dist 를 http://localhost:4173 에서 확인
npm run typecheck      # TypeScript 검사
npm run smoke          # 폴백·실시간 스모크 테스트 (jsdom)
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
