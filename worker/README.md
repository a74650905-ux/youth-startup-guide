# Cloudflare Workers 프록시

`worker.js` 하나로 data.go.kr 3개 API를 프록시합니다. 인증키는 Worker 시크릿에만 둡니다.

## 배포 3단계

```bash
cd worker
npx wrangler login
npx wrangler secret put DATA_GO_KR_KEY     # data.go.kr 서비스키(Decoding) 입력
npx wrangler deploy
```

배포 후 나오는 `https://youth-startup-proxy.<계정>.workers.dev` 를 앱의 **데이터 연결** 설정에 넣거나
`.env` 의 `VITE_PROXY_URL` 에 넣고 다시 빌드합니다.

## 확인

```bash
curl https://youth-startup-proxy.<계정>.workers.dev/api/health
curl "https://youth-startup-proxy.<계정>.workers.dev/api/bizinfo?page=1&size=3"
curl "https://youth-startup-proxy.<계정>.workers.dev/api/kstartup?page=1&size=3"
curl "https://youth-startup-proxy.<계정>.workers.dev/api/spaces?page=1&size=3"
```

배포 없이 로컬에서 실제 API 로 검증하려면:

```bash
DATA_GO_KR_KEY=<키> node test-local.mjs bizinfo 3
DATA_GO_KR_KEY=<키> node test-local.mjs kstartup 2
DATA_GO_KR_KEY=<키> node test-local.mjs spaces 2
```

## 설정값

| 이름 | 필수 | 설명 |
|---|---|---|
| `DATA_GO_KR_KEY` | ✔ | data.go.kr 서비스키. `wrangler secret put` 으로 넣는다(파일·코드에 쓰지 않는다). |
| `ALLOWED_ORIGINS` | | 쉼표 구분 허용 오리진. 예: `https://myid.github.io,http://localhost:5173`. 비우면 `*`. |
| `UPSTREAM_TIMEOUT_MS` | | 업스트림 타임아웃(기본 12000ms). |

`wrangler.toml` 의 `[vars]` 에는 공개 값만 넣습니다. 시크릿은 절대 여기에 쓰지 않습니다.

## 동작

- 기업마당 API는 JSON을 지원하지 않아 **XML을 받아 JSON으로 변환**합니다(`parseBizinfoXml`).
- K-Startup·창업공간은 `returnType=json` 으로 받아 `{ total, rows }` 로 정규화합니다.
- 같은 요청은 엣지 캐시(`caches.default`, 10분)로 재사용합니다.
- 오류 시 `{ ok:false, error, message }` 와 502 를 돌려주고, 앱은 자동으로 정적 폴백으로 넘어갑니다.
