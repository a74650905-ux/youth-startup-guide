/**
 * 빌드 산출물 스모크 테스트 (로컬 검증용)
 *
 *   npm run smoke            (workdir: youth-startup-pages)
 *
 * 1단계: 프록시 미설정 → public/fallback-data.json 만으로 렌더되는지
 * 2단계: 프록시 설정   → worker/worker.js 를 실제로 거쳐 data.go.kr 실시간 데이터가 붙는지
 *        (.cache/datakey 또는 DATA_GO_KR_KEY 가 있을 때만. 키는 출력하지 않는다)
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)
const bundlePath = path.join(root, '.cache', 'test-bundle.js')

await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  format: 'iife',
  jsx: 'automatic',
  loader: { '.css': 'empty', '.woff2': 'empty' },
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.BASE_URL': '"./"',
    'import.meta.env.VITE_PROXY_URL': '""',
  },
  outfile: bundlePath,
  logLevel: 'silent',
})

const bundle = fs.readFileSync(bundlePath, 'utf8')
const fallbackBody = fs.readFileSync('public/fallback-data.json', 'utf8')
const worker = (await import('../worker/worker.js')).default
const keyPath = path.join(root, '.cache', 'datakey')
const key = process.env.DATA_GO_KR_KEY || (fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function buildDom({ proxyUrl } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://127.0.0.1:8765/youth-startup-pages/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const { window } = dom
  if (proxyUrl !== undefined) window.localStorage.setItem('ysa.proxyUrl.v1', proxyUrl)

  window.Response = Response
  window.Request = Request
  window.fetch = async (input) => {
    const url = new URL(String(input), window.location.href).href
    if (url.includes('fallback-data.json')) {
      return new Response(fallbackBody, { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    if (url.startsWith('https://proxy.local/api/')) {
      const response = await worker.fetch(new Request(url, { headers: { Origin: window.location.origin } }), { DATA_GO_KR_KEY: key }, { waitUntil() {} })
      return new Response(await response.text(), { status: response.status, headers: response.headers })
    }
    throw new Error(`차단된 요청: ${url}`)
  }
  window.eval(bundle)
  return dom
}

const text = (win) => win.document.body.textContent.replace(/\s+/g, ' ')

const waitFor = async (fn, timeoutMs = 60000) => {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (fn()) return true
    await sleep(300)
  }
  return false
}

const ready = (dom) => {
  const pill = dom.window.document.querySelector('.data-pill')
  return Boolean(pill) && pill.textContent.trim() !== '불러오는 중'
}

/* ── 1단계: 프록시 없음 = 정적 폴백 ───────────────────── */
{
  const dom = buildDom({})
  await waitFor(() => ready(dom), 20000)
  await sleep(500)
  const { window } = dom
  const doc = window.document
  const pill = doc.querySelector('.data-pill')?.textContent?.trim()
  const cards = doc.querySelectorAll('.notice-card').length
  const bookmarksButton = [...doc.querySelectorAll('.notice-card button')].find((b) => b.textContent.includes('북마크'))

  check('폴백: 상태 표시가 "저장 데이터"', pill === '저장 데이터', `pill=${pill}`)
  check('폴백: 공고 카드가 렌더됨', cards > 0, `${cards}장 표시`)
  check('폴백: KPI 모집중 공고 > 0', Number(doc.querySelectorAll('.kpis strong')[0]?.textContent.replace(/,/g, '')) > 0, doc.querySelectorAll('.kpis strong')[0]?.textContent)
  check('폴백: 오류 배너 없음', !doc.querySelector('.error-state'), doc.querySelector('.error-state')?.textContent || '')

  bookmarksButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const stored = JSON.parse(window.localStorage.getItem('ysa.bookmarks.v1') || '[]')
  check('북마크: localStorage 에 저장', stored.length === 1, `${stored.length}건`)

  const checklistTab = [...doc.querySelectorAll('.nav-button')].find((b) => b.textContent.includes('체크리스트'))
  checklistTab?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  check('체크리스트 탭: 저장한 공고 표시', doc.querySelectorAll('.saved-item').length === 1)

  const spaceTab1 = [...doc.querySelectorAll('.nav-button')].find((b) => b.textContent.includes('창업공간'))
  spaceTab1?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(400)
  const spaceCards = doc.querySelectorAll('.space-card').length
  check('폴백: 창업공간 카드 렌더', spaceCards > 0, `${spaceCards}곳 표시 / ${doc.querySelector('.space-card h3')?.textContent || ''}`)
  dom.window.close()
}

/* ── 2단계: Worker 프록시 경유 실시간 ─────────────────── */
if (!key) {
  console.log('ℹ️ DATA_GO_KR_KEY 없음 → 2단계(실시간) 생략')
} else {
  const dom = buildDom({ proxyUrl: 'https://proxy.local' })
  await waitFor(() => ready(dom), 90000)
  await sleep(800)
  const { window } = dom
  const doc = window.document
  const pill = doc.querySelector('.data-pill')?.textContent?.trim()
  const cards = doc.querySelectorAll('.notice-card').length
  const kpis = [...doc.querySelectorAll('.kpis strong')].map((node) => node.textContent)
  check('실시간: 상태 표시가 "실시간 연동"', pill === '실시간 연동', `pill=${pill}`)
  check('실시간: 공고 카드 렌더', cards > 0, `${cards}장 표시`)
  check('실시간: 창업공간 421곳', kpis[3] === '421', `kpis=${kpis.join(' / ')}`)
  check('실시간: 오류 배너 없음', !doc.querySelector('.error-state'), doc.querySelector('.error-state')?.textContent || '')

  const spaceTab = [...doc.querySelectorAll('.nav-button')].find((b) => b.textContent.includes('창업공간'))
  spaceTab?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(500)
  const firstSpace = doc.querySelector('.space-card h3')?.textContent
  check('실시간: 창업공간 카드 실제 센터명', Boolean(firstSpace), firstSpace || '')
  dom.window.close()
}

const failed = results.filter((result) => !result.ok)
console.log(`\n${results.length - failed.length}/${results.length} 통과`)
process.exit(failed.length ? 1 : 0)
