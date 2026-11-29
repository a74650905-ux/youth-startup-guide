/**
 * 빌드 산출물 스모크 테스트 (로컬 검증용)
 *
 *   npm run smoke            (workdir: youth-startup-pages)
 *
 * 1단계: 프록시 미설정 → public/fallback-data.json 만으로 렌더되는지
 *        + 모집 상태 정렬 · 지역 분리 · 지원 성격/업력 필터 · 창업공간 안내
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

/** React 가 붙인 select/checkbox 를 실제 사용자처럼 바꾼다. */
const chooseSelect = (win, labelText, value) => {
  const label = [...win.document.querySelectorAll('label')].find((node) => node.textContent.includes(labelText) && node.querySelector('select'))
  const select = label?.querySelector('select')
  if (!select) return false
  const setter = Object.getOwnPropertyDescriptor(win.HTMLSelectElement.prototype, 'value').set
  setter.call(select, value)
  select.dispatchEvent(new win.Event('change', { bubbles: true }))
  return true
}

const clickButton = (win, text) => {
  const button = [...win.document.querySelectorAll('.nav-button, .card-actions button, .outline-button')].find((node) => node.textContent.includes(text))
  if (!button) return false
  button.dispatchEvent(new win.MouseEvent('click', { bubbles: true }))
  return true
}

const cardStatuses = (doc) => [...doc.querySelectorAll('.notice-card .recruitment-status')].map((node) => node.textContent.trim())
const cardBadges = (doc, selector) => [...doc.querySelectorAll(`.notice-card ${selector}`)].map((node) => node.textContent.trim())

/* ── 1단계: 프록시 없음 = 정적 폴백 ───────────────────── */
{
  const dom = buildDom({})
  await waitFor(() => ready(dom), 20000)
  await sleep(600)
  const { window } = dom
  const doc = window.document
  const pill = doc.querySelector('.data-pill')?.textContent?.trim()
  const cards = doc.querySelectorAll('.notice-card').length
  const bookmarksButton = [...doc.querySelectorAll('.notice-card button')].find((b) => b.textContent.includes('북마크'))
  const kpi = (label) => {
    const item = [...doc.querySelectorAll('.kpis div')].find((node) => node.querySelector('span')?.textContent.trim() === label)
    return Number(item?.querySelector('strong')?.textContent.replace(/,/g, '') || 0)
  }

  check('폴백: 상태 표시가 "저장 데이터"', pill === '저장 데이터', `pill=${pill}`)
  check('폴백: 공고 카드가 렌더됨', cards > 0, `${cards}장 표시`)
  check('폴백: KPI 모집중 공고 > 0', kpi('모집중 공고') > 0, String(kpi('모집중 공고')))
  check('폴백: KPI 상시접수 > 0', kpi('상시접수') > 0, String(kpi('상시접수')))
  check('폴백: 오류 배너 없음', !doc.querySelector('.error-state'), doc.querySelector('.error-state')?.textContent || '')

  /* 1-1. 모집중 우선 정렬 */
  const statuses = cardStatuses(doc)
  check('정렬: 첫 카드가 모집중', statuses[0] === '모집중', `첫 카드=${statuses[0]}`)
  const firstClosed = statuses.indexOf('마감')
  const lastOpen = statuses.lastIndexOf('모집중')
  check('정렬: 마감 공고가 모집중보다 뒤', firstClosed === -1 || lastOpen < firstClosed, `모집중 마지막=${lastOpen}, 마감 첫=${firstClosed}`)
  const ddays = [...doc.querySelectorAll('.notice-card .deadline')].slice(0, 6).map((node) => node.textContent.trim())
  const ddayNumbers = ddays.filter((value) => /^D-\d+$/.test(value)).map((value) => Number(value.slice(2)))
  check('정령: 모집중 카드가 D-day 오름차순', ddayNumbers.every((value, index) => index === 0 || ddayNumbers[index - 1] <= value), ddays.join(', '))

  /* 1-2. 지원 성격 배지 */
  const supportBadges = cardBadges(doc, '.support-badge')
  check('지원 성격: 카드에 성격 배지 표시', supportBadges.length >= cards, `${supportBadges.length}개 / 카드 ${cards}장`)
  const distinctSupport = [...new Set(supportBadges)]
  check('지원 성격: 2가지 이상으로 구분', distinctSupport.length >= 2, distinctSupport.join(' · '))

  /* 1-3. 업력 배지 */
  const stageBadges = cardBadges(doc, '.stage-badge')
  check('업력: 카드에 업력/미표기 배지 표시', stageBadges.length >= cards, `${stageBadges.length}개`)

  /* 1-4. 지역 분리 */
  chooseSelect(window, '지역', '경기')
  await sleep(500)
  const sectionTitles = [...doc.querySelectorAll('.notice-section-head h3')].map((node) => node.textContent.replace(/\s+/g, ' ').trim())
  const hasLocal = sectionTitles.some((title) => title.includes('경기 지역 한정'))
  const hasCommon = sectionTitles.some((title) => title.includes('전국 공통'))
  const localCards = doc.querySelectorAll('.notice-section')[0]?.querySelectorAll('.notice-card').length || 0
  check('지역: 경기 선택 시 "경기 지역 한정" 섹션', hasLocal, sectionTitles.join(' | '))
  check('지역: 경기 선택 시 "전국 공통" 섹션 분리', hasCommon, sectionTitles.join(' | '))
  check('지역: 지역 한정 섹션이 먼저 나옴', localCards > 0, `${localCards}장`)
  const localRegions = [...(doc.querySelectorAll('.notice-section')[0]?.querySelectorAll('.notice-agency') || [])].map((node) => node.textContent)
  check('지역: 지역 한정 섹션에 타 지역 공고 없음', localRegions.every((text) => !/서울|부산|대구|인천|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주/.test(text.replace('경기', ''))), localRegions.slice(0, 3).join(' / '))
  const commonCards = doc.querySelectorAll('.notice-section')[1]?.querySelectorAll('.notice-card').length || 0
  check('지역: 전국 공통 섹션에 카드 표시', commonCards > 0, `${commonCards}장`)

  const toggle = doc.querySelector('.toggle-row input[type="checkbox"]')
  if (toggle) toggle.click()
  await sleep(400)
  const titlesAfterToggle = [...doc.querySelectorAll('.notice-section-head h3')].map((node) => node.textContent)
  check('지역: "전국 공고 포함" 끄면 전국 공통 섹션 숨김', !titlesAfterToggle.some((title) => title.includes('전국 공통')), titlesAfterToggle.join(' | '))
  if (toggle) toggle.click()
  await sleep(400)

  /* 1-5. 지원 성격 필터 */
  chooseSelect(window, '지역', '전국')
  await sleep(300)
  chooseSelect(window, '지원 성격', '융자/대출')
  await sleep(400)
  const filtered = cardBadges(doc, '.support-badge')
  check('필터: 지원 성격 "융자/대출" 이 카드에만 남음', filtered.length > 0 && filtered.every((badge) => badge === '융자/대출'), `${filtered.length}장`)

  /* 1-6. 업력 필터 */
  chooseSelect(window, '지원 성격', '전체 성격')
  await sleep(200)
  chooseSelect(window, '창업 업력', '예비창업')
  await sleep(400)
  const stageAfter = [...doc.querySelectorAll('.notice-card')].map((card) => [...card.querySelectorAll('.stage-badge')].map((node) => node.textContent.trim()))
  check('필터: 업력 "예비창업" 결과가 예비창업/미표기만', stageAfter.length > 0 && stageAfter.every((badges) => badges.includes('예비창업') || badges.includes('업력 미표기')), `${stageAfter.length}장`)

  /* 1-7. 모집 상태 필터 */
  chooseSelect(window, '창업 업력', '전체 업력')
  await sleep(200)
  chooseSelect(window, '모집 상태', '상시접수')
  await sleep(400)
  const ongoingOnly = cardStatuses(doc)
  check('필터: 모집 상태 "상시접수"만 표시', ongoingOnly.length > 0 && ongoingOnly.every((value) => value === '상시접수'), `${ongoingOnly.length}장`)
  chooseSelect(window, '모집 상태', '전체 상태')
  await sleep(300)

  /* 1-7b. 자격·접수 안내 */
  check('안내: 필터 영역에 자격 요건 안내', Boolean(doc.querySelector('.guide-box')) && (doc.querySelector('.guide-box')?.textContent || '').includes('나이 기준'), (doc.querySelector('.guide-box summary')?.textContent || '').trim())

  const searchInput = [...doc.querySelectorAll('input[type="search"]')][0]
  const typeSearch = (value) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(searchInput, value)
    searchInput.dispatchEvent(new window.Event('input', { bubbles: true }))
  }
  typeSearch('사관학교')
  await sleep(500)
  const schoolBanner = doc.querySelector('.caution-box')?.textContent || ''
  check('안내: "사관학교" 검색 시 유의 문구 표시', schoolBanner.includes('주 20시간') || schoolBanner.includes('존치'), schoolBanner.slice(0, 60))
  typeSearch('')
  await sleep(400)

  const firstDetailButton = [...doc.querySelectorAll('.notice-card .card-actions button')].find((b) => b.textContent.includes('상세'))
  firstDetailButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const noticeModalText = doc.querySelector('.modal')?.textContent?.replace(/\s+/g, ' ') || ''
  check('안내: 공고 상세에 접수·마감 주의', noticeModalText.includes('접수·마감 시 주의') && noticeModalText.includes('확인 전화'))
  check('안내: 공고 상세에 자격 요건·집행 정산', noticeModalText.includes('자격 요건 확인') && noticeModalText.includes('집행·정산'))
  ;[...doc.querySelectorAll('.modal .icon-button')].forEach((b) => b.dispatchEvent(new window.MouseEvent('click', { bubbles: true })))
  await sleep(300)

  /* 1-8. 북마크 · 체크리스트 */
  const liveBookmarkButton = [...doc.querySelectorAll('.notice-card button')].find((b) => b.textContent.includes('북마크'))
  liveBookmarkButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const stored = JSON.parse(window.localStorage.getItem('ysa.bookmarks.v1') || '[]')
  check('북마크: localStorage 에 저장', stored.length === 1, `${stored.length}건`)

  const checklistTab = [...doc.querySelectorAll('.nav-button')].find((b) => b.textContent.includes('체크리스트'))
  checklistTab?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  check('체크리스트 탭: 저장한 공고 표시', doc.querySelectorAll('.saved-item').length === 1)
  const asideText = doc.querySelector('.task-panel')?.textContent?.replace(/\s+/g, ' ') || ''
  check('체크리스트 탭: 접수·정산 주의 안내', asideText.includes('접수·마감 주의') && asideText.includes('집행·정산'), asideText.slice(0, 60))

  /* 1-9. 창업공간 안내 */
  const spaceTab1 = [...doc.querySelectorAll('.nav-button')].find((b) => b.textContent.includes('창업공간'))
  spaceTab1?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(400)
  const spaceCards = doc.querySelectorAll('.space-card').length
  check('폴백: 창업공간 카드 렌더', spaceCards > 0, `${spaceCards}곳 표시 / ${doc.querySelector('.space-card h3')?.textContent || ''}`)
  const contactRows = doc.querySelectorAll('.space-card .space-contact div').length
  check('창업공간: 카드에 홈페이지·전화·접수 안내', contactRows >= spaceCards * 3, `${contactRows}행 / 카드 ${spaceCards}장`)
  const spaceNames = [...doc.querySelectorAll('.space-card h3')].map((node) => node.textContent.trim())
  check('창업공간: 같은 센터가 카드로 중복되지 않음', new Set(spaceNames).size === spaceNames.length, `${spaceNames.length}장 / 고유 ${new Set(spaceNames).size}개`)
  check('창업공간: KPI 가 센터 기준', (doc.querySelector('.kpi-note')?.textContent || '').includes('센터 기준'), doc.querySelector('.kpi-note')?.textContent || '')
  const detailButton = [...doc.querySelectorAll('.space-card .card-actions button')].find((b) => b.textContent.includes('상세'))
  detailButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const modalText = doc.querySelector('.modal')?.textContent?.replace(/\s+/g, ' ') || ''
  check('창업공간: 상세 모달에 신청 절차·문의처', modalText.includes('신청 절차') && modalText.includes('문의처'), modalText.slice(0, 80))
  check('창업공간: 상세 모달에 건물·호실 목록', modalText.includes('건물·호실'), doc.querySelector('.place-list')?.textContent?.replace(/\s+/g, ' ').slice(0, 60) || '')
  check('창업공간: 상세 모달에 입주 전 업종·주소 확인 안내', modalText.includes('업종') && modalText.includes('주소 이전'))
  check('창업공간: API에 없는 값은 "기관 문의 필요"로 안내', modalText.includes('기관 문의 필요'))
  dom.window.close()
}

/* ── 2단계: Worker 프록시 경유 실시간 ─────────────────── */
if (!key) {
  console.log('ℹ️ DATA_GO_KR_KEY 없음 → 2단계(실시간) 생략')
} else {
  const dom = buildDom({ proxyUrl: 'https://proxy.local' })
  await waitFor(() => ready(dom), 120000)
  await sleep(1500)
  const { window } = dom
  const doc = window.document
  const pill = doc.querySelector('.data-pill')?.textContent?.trim()
  const cards = doc.querySelectorAll('.notice-card').length
  const kpi = (label) => {
    const item = [...doc.querySelectorAll('.kpis div')].find((node) => node.querySelector('span')?.textContent.trim() === label)
    return item?.querySelector('strong')?.textContent.trim() || ''
  }
  const statuses = cardStatuses(doc)
  check('실시간: 상태 표시가 "실시간 연동"', pill === '실시간 연동', `pill=${pill}`)
  check('실시간: 공고 카드 렌더', cards > 0, `${cards}장 표시`)
  check('실시간: 첫 카드가 모집중', statuses[0] === '모집중', statuses.slice(0, 5).join(', '))
  const spaceKpi = kpi('창업공간')
  const spaceNote = [...doc.querySelectorAll('.kpis div')].find((node) => node.querySelector('span')?.textContent.trim() === '창업공간')?.querySelector('.kpi-note')?.textContent || ''
  check('실시간: 창업공간 KPI 가 센터 기준', Number(spaceKpi.replace(/,/g, '')) > 0 && spaceNote.includes('센터 기준'), `${spaceKpi} / ${spaceNote}`)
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
