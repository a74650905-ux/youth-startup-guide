/**
 * Worker 로컬 검증 스크립트 (배포 전 확인용)
 *
 *   DATA_GO_KR_KEY=<인증키> node worker/test-local.mjs
 *   DATA_GO_KR_KEY=<인증키> node worker/test-local.mjs bizinfo 5
 *
 * Worker 런타임 없이 node 의 fetch 로 실제 data.go.kr 을 호출해
 * 라우팅 · 인증키 주입 · CORS 헤더 · XML→JSON 변환이 동작하는지 본다.
 * 인증키는 환경변수로만 받고 출력하지 않는다.
 */
import worker from './worker.js'

const key = process.env.DATA_GO_KR_KEY
if (!key) {
  console.error('DATA_GO_KR_KEY 환경변수가 필요합니다.')
  process.exit(1)
}

const route = process.argv[2] || 'bizinfo'
const size = process.argv[3] || '3'

const env = { DATA_GO_KR_KEY: key }
const ctx = { waitUntil() {} }

const request = new Request(`https://proxy.local/api/${route}?page=1&size=${size}`, {
  headers: { Origin: 'https://example.github.io' },
})

const response = await worker.fetch(request, env, ctx)
const body = await response.json()

console.log('status:', response.status)
console.log('cors:', response.headers.get('Access-Control-Allow-Origin'))
console.log('ok:', body.ok, '| total:', body.total, '| rows:', (body.items || body.rows || []).length, '| fetchedAt:', body.fetchedAt)

const sample = (body.items || body.rows || [])[0] || {}
const title = sample.pblancNm || sample.biz_pbanc_nm || sample.cntr_nm || '(없음)'
console.log('첫 항목:', title)

const empty = (body.items || body.rows || []).some((row) => !row || Object.keys(row).length === 0)
if (!response.ok || empty) {
  console.error('검증 실패')
  process.exit(1)
}
console.log('검증 통과')
