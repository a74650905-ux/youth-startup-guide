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
import { fileURLToPath, pathToFileURL } from 'node:url'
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

// 라이브러리 단위 검증용 번들 (분할 재시도·지원 성격 분류·날짜 계산)
const libPath = path.join(root, '.cache', 'lib-bundle.mjs')
await build({
  stdin: { contents: "export * from './src/lib/models'\nexport * from './src/lib/api'", resolveDir: root, loader: 'ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  define: { 'import.meta.env.BASE_URL': '"./"', 'import.meta.env.VITE_PROXY_URL': '""' },
  outfile: libPath,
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

/** React 입력값을 실제 사용자처럼 바꾼다(date/text 공통). */
const setInput = (win, selector, value) => {
  const input = win.document.querySelector(selector)
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set
  setter.call(input, value)
  input.dispatchEvent(new win.Event('input', { bubbles: true }))
  input.dispatchEvent(new win.Event('change', { bubbles: true }))
  return true
}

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

  /* 1-7b-2. D-day: KST 날짜 차이로 오늘 마감은 D-Day, 내일 마감은 D-1 */
  const kstToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const expectedDday = (deadline) => {
    const [year, month, day] = deadline.split('-').map(Number)
    const [ty, tm, td] = kstToday.split('-').map(Number)
    const diff = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(ty, tm - 1, td)) / 86400000)
    return diff <= 0 ? 'D-Day' : `D-${diff}`
  }
  const deadlineRows = [...doc.querySelectorAll('.notice-card .deadline')].map((node) => ({ deadline: node.dataset.deadline || '', label: node.textContent.trim() }))
  const ddayRows = deadlineRows.filter((row) => /^D/.test(row.label))
  const mismatched = ddayRows.filter((row) => !row.deadline || expectedDday(row.deadline) !== row.label)
  check('D-day: 표시가 마감일·KST 날짜 차이와 일치', ddayRows.length >= 2 && mismatched.length === 0, mismatched.slice(0, 3).map((row) => `${row.deadline}→${row.label}`).join(' / ') || ddayRows.slice(0, 4).map((row) => `${row.deadline}→${row.label}`).join(', '))
  const tomorrowRows = deadlineRows.filter((row) => expectedDday(row.deadline) === 'D-1')
  check('D-day: 내일 마감은 D-1 (D-2 아님)', tomorrowRows.length === 0 || tomorrowRows.every((row) => row.label === 'D-1'), tomorrowRows.map((row) => `${row.deadline}→${row.label}`).slice(0, 3).join(', '))

  /* 1-7b-3. 탭별 검색어 분리 — 공고 검색어가 창업공간 탭으로 넘어가지 않음 */
  typeSearch('사관학교')
  await sleep(400)
  const spaceTabForQuery = [...doc.querySelectorAll('.nav-button')].find((b) => b.textContent.includes('창업공간'))
  spaceTabForQuery?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(500)
  const spaceSearchValue = doc.querySelector('.space-search')?.value ?? ''
  check('검색어: 창업공간 탭 검색어는 공고 검색어와 별도', spaceSearchValue === '', `창업공간 검색어="${spaceSearchValue}"`)
  check('검색어: 공고 검색어 때문에 창업공간 결과가 비지 않음', doc.querySelectorAll('.space-card').length > 0, `${doc.querySelectorAll('.space-card').length}곳`)
  setInput(window, '.space-search', '양주')
  await sleep(400)
  const spaceFiltered = [...doc.querySelectorAll('.space-card')].map((node) => node.textContent)
  check('검색어: 창업공간 검색어로는 창업공간만 필터', spaceFiltered.length > 0 && spaceFiltered.every((text) => text.includes('양주')), `${spaceFiltered.length}곳`)
  setInput(window, '.space-search', '')
  await sleep(400)
  const noticeTabForQuery = [...doc.querySelectorAll('.nav-button')].find((b) => b.textContent.includes('공고 찾기'))
  noticeTabForQuery?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(500)
  const noticeSearchValue = doc.querySelector('.notice-search')?.value ?? ''
  check('검색어: 공고 찾기 탭 검색어가 유지됨', noticeSearchValue === '사관학교', `공고 검색어="${noticeSearchValue}"`)
  check('검색어: 창업공간 검색어가 공고 결과를 좁히지 않음', doc.querySelectorAll('.notice-card').length > 0, `${doc.querySelectorAll('.notice-card').length}장`)
  setInput(window, '.notice-search', '')
  await sleep(500)

  /* 1-7c. 내 조건 자가진단 — 만 나이·업력 계산기 */
  check('자가진단: 입력 전에는 판정 배지 없음', doc.querySelectorAll('.notice-card .eligibility-badge').length === 0)
  check('자가진단: 입력 안내 문구 표시', (doc.querySelector('.elig-summary')?.textContent || '').includes('입력하면'))
  setInput(window, '.profile-birth', '2003-06-23')
  setInput(window, '.profile-base', '2026-11-29')
  await sleep(400)
  const ageText = doc.querySelector('.age-years')?.textContent?.trim() || ''
  check('계산기: 만 나이 자동 계산(2003-06-23 → 만 23세)', ageText.includes('만 23세'), ageText)
  const ageMeta = doc.querySelector('.age-meta')?.textContent || ''
  check('계산기: 기준일·생일 경과 표시', ageMeta.includes('2026-11-29') && ageMeta.includes('생일 지남'), ageMeta)
  const cutoffRow = doc.querySelector('.cutoff-table tr[data-limit="39"]')
  check('계산기: 만 39세 이하 기준 충족/기준 출생일 표시', cutoffRow?.getAttribute('data-ok') === 'true' && /1986-11-30/.test(cutoffRow.textContent), cutoffRow?.textContent?.replace(/\s+/g, ' ').trim() || '')

  chooseSelect(window, '사업자등록', '기창업')
  await sleep(300)
  setInput(window, '.profile-open', '2024-03-01')
  await sleep(400)
  const bizAge = doc.querySelector('.business-age')?.textContent?.trim() || ''
  check('계산기: 업력 자동 계산(2024-03-01 개업 → 업력 2년 8개월)', bizAge.includes('2년 8개월'), bizAge)
  chooseSelect(window, '사업자등록', '예비창업')
  await sleep(300)

  /* 1-7d. 프로필 입력 → 공고별 3단계 배지 */
  chooseSelect(window, '시·도', '경기')
  setInput(window, '.profile-sigungu', '양주시')
  chooseSelect(window, '재직 여부', '재직중')
  await sleep(600)
  const savedProfile = JSON.parse(window.localStorage.getItem('ysa.profile.v1') || '{}')
  check('자가진단: 프로필이 localStorage 에 저장', savedProfile.sido === '경기' && savedProfile.birthDate === '2003-06-23' && savedProfile.employment === '재직중', JSON.stringify(savedProfile))
  const cardCount = doc.querySelectorAll('.notice-card').length
  const badges = cardBadges(doc, '.eligibility-badge')
  check('자가진단: 모든 공고 카드에 판정 배지', cardCount > 0 && badges.length === cardCount, `${badges.length}개 / 카드 ${cardCount}장`)
  check('자가진단: 배지가 3단계 중 하나로만 표시', badges.every((text) => ['지원 가능', '요건 미충족', '공고문 확인 필요'].includes(text)), [...new Set(badges)].join(' · '))
  const countOf = (cls) => Number((doc.querySelector(`.elig-summary .${cls}`)?.textContent || '0').replace(/,/g, ''))
  check(
    '자가진단: 지원 가능·요건 미충족·공고문 확인 필요가 모두 집계됨',
    countOf('count-ok') > 0 && countOf('count-fail') > 0 && countOf('count-check') > 0,
    `가능 ${countOf('count-ok')} · 미충족 ${countOf('count-fail')} · 확인필요 ${countOf('count-check')}`,
  )
  const reasonText = doc.querySelector('.notice-card .eligibility-reason')?.textContent?.trim() || ''
  check('자가진단: 배지 옆에 판정 이유 표시', reasonText.length > 5, reasonText.slice(0, 60))
  const badgeTitle = doc.querySelector('.notice-card .eligibility-row')?.getAttribute('title') || ''
  check('자가진단: 배지 툴팁에 항목별 근거', badgeTitle.includes('[연령]') && badgeTitle.includes('[지역]'), badgeTitle.split('\n')[1] || badgeTitle.slice(0, 60))

  const eligibilityDetailButton = [...doc.querySelectorAll('.notice-card .card-actions button')].find((b) => b.textContent.includes('상세'))
  eligibilityDetailButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const modalWithProfile = doc.querySelector('.modal')?.textContent?.replace(/\s+/g, ' ') || ''
  check('자가진단: 상세 모달에 내 조건 판정', modalWithProfile.includes('내 조건 자가진단') && (doc.querySelectorAll('.modal .eligibility-checks li').length === 4), `${doc.querySelectorAll('.modal .eligibility-checks li').length}항목`)
  ;[...doc.querySelectorAll('.modal .icon-button')].forEach((b) => b.dispatchEvent(new window.MouseEvent('click', { bubbles: true })))
  await sleep(300)

  const resetButton = [...doc.querySelectorAll('.profile-actions button')].find((b) => b.textContent.includes('초기화'))
  resetButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(400)
  check('자가진단: 초기화하면 배지도 사라짐', doc.querySelectorAll('.notice-card .eligibility-badge').length === 0)
  check('자가진단: 초기화하면 저장값도 비워짐', (JSON.parse(window.localStorage.getItem('ysa.profile.v1') || '{}').sido || '') === '')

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

  /* 1-8b. 합격 후 정산·집행 체크리스트 */
  const steps = [...doc.querySelectorAll('.settlement-step')]
  const stepTitles = steps.map((node) => node.querySelector('.settlement-title strong')?.textContent?.trim() || '')
  check('정산 체크리스트: 4단계 렌더', steps.length === 4, stepTitles.join(' / '))
  check(
    '정산 체크리스트: 전용 카드·사전승인·비목별 증빙·e나라도움 포함',
    ['사업비 전용 카드', '사전승인', '비목별 증빙', 'e나라도움'].every((keyword) => stepTitles.some((title) => title.includes(keyword))),
    stepTitles.join(' / '),
  )
  const pointCount = doc.querySelectorAll('.settlement-step .settlement-points li').length
  const cautionCount = doc.querySelectorAll('.settlement-step .settlement-caution').length
  check('정산 체크리스트: 단계별 주의사항 표시', pointCount >= 12 && cautionCount === 4, `항목 ${pointCount} · 주의 ${cautionCount}`)
  const firstStepBox = doc.querySelector('.settlement-step input[type="checkbox"]')
  firstStepBox?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const settlementSaved = JSON.parse(window.localStorage.getItem('ysa.settlementChecklist.v1') || '{}')
  check('정산 체크리스트: 체크 상태가 localStorage 에 저장', settlementSaved.card === true, JSON.stringify(settlementSaved))
  check('정산 체크리스트: 완료 개수 표시', (doc.querySelector('.settlement-progress')?.textContent || '').includes('1/4'), doc.querySelector('.settlement-progress')?.textContent || '')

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

/* ── 1-10단계: 라이브러리 단위 검증 (날짜·분할 재시도·지원 성격) ── */
{
  const lib = await import(pathToFileURL(libPath).href)
  const kstToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  check('날짜: todayISO 가 KST 날짜', lib.todayISO() === kstToday, `${lib.todayISO()} / ${kstToday}`)
  check('날짜: 오늘 마감은 남은 일수 0(D-Day)', lib.daysUntil(kstToday, kstToday) === 0, String(lib.daysUntil(kstToday, kstToday)))
  const plus = (days) => {
    const [year, month, day] = kstToday.split('-').map(Number)
    const date = new Date(Date.UTC(year, month - 1, day + days))
    return date.toISOString().slice(0, 10)
  }
  check('날짜: 내일 마감은 남은 일수 1(D-1)', lib.daysUntil(plus(1), kstToday) === 1, String(lib.daysUntil(plus(1), kstToday)))
  check('날짜: 어제 마감은 음수', lib.daysUntil(plus(-1), kstToday) === -1, String(lib.daysUntil(plus(-1), kstToday)))

  /* 기업마당 502 → page=1·2·3 을 size=200 으로 호출해 500건 누락 없이 */
  const calls = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input) => {
    const url = new URL(String(input))
    calls.push(`${url.pathname}?${url.searchParams.toString()}`)
    const size = Number(url.searchParams.get('size'))
    const page = Number(url.searchParams.get('page'))
    if (size === 500) return new Response('bad gateway', { status: 502 })
    const items = Array.from({ length: size }, (_, index) => ({ pblancId: `P${(page - 1) * size + index + 1}` }))
    return new Response(JSON.stringify({ ok: true, items, total: 9999 }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  let businessItems = []
  let businessError = ''
  try {
    businessItems = await lib.loadLiveBusiness('https://proxy.local', 500)
  } catch (error) {
    businessError = String(error)
  }
  globalThis.fetch = realFetch
  const fallbackCalls = calls.filter((call) => !call.includes('size=500')).map((call) => call.replace('/api/bizinfo?', ''))
  check('기업마당 폴백: 500 실패 후 page 1·2·3 을 size=200 으로 호출', fallbackCalls.join(' , ') === 'page=1&size=200 , page=2&size=200 , page=3&size=200', fallbackCalls.join(' / ') || businessError)
  check('기업마당 폴백: 500건 누락·중복 없음', businessItems.length === 500 && new Set(businessItems.map((item) => item.pblancId)).size === 500, `${businessItems.length}건`)

  /* 지원 성격 오분류 보정 */
  const mentoring = lib.mapKstartup({ biz_pbanc_nm: '2027년 청년 창업 멘토링 지원사업', aply_trgt_ctnt: '입주기업 및 예비창업자', pbanc_ctnt: '입주기업을 대상으로 1:1 멘토링과 교육을 지원합니다.' })
  check('지원 성격: 멘토링 공고가 "교육/멘토링"', mentoring.supportType === '교육/멘토링', mentoring.supportType)
  const occupancy = lib.mapKstartup({ biz_pbanc_nm: '창업보육센터 입주기업 모집', pbanc_ctnt: '입주 공간 제공 및 교육·멘토링 프로그램 운영' })
  check('지원 성격: 입주 공고는 "공간 입주"', occupancy.supportType === '공간 입주', occupancy.supportType)
  const loan = lib.mapBusiness({ pblancNm: '소상공인 정책자금 융자 지원사업', bsnsSumryCn: '저리로 융자 지원' })
  check('지원 성격: 융자 공고는 "융자/대출"', loan.supportType === '융자/대출', loan.supportType)
  const snapshot = JSON.parse(fallbackBody)
  const allNotices = [...lib.normalizeRows(snapshot.business.items).map(lib.mapBusiness), ...lib.normalizeRows(snapshot.kstartup.rows).map(lib.mapKstartup)]
  const misclassified = allNotices.filter((notice) => /멘토링|교육|컨설팅|아카데미|캠프|강좌/.test(notice.title) && !/입주|입점|공간/.test(notice.title) && notice.supportType === '공간 입주')
  check('지원 성격: 제목이 교육·멘토링인 공고가 "공간 입주"로 분류되지 않음', misclassified.length === 0, `${misclassified.length}건 ${misclassified.slice(0, 2).map((notice) => notice.title).join(' / ')}`)
  const supportSpread = new Set(allNotices.map((notice) => notice.supportType))
  check('지원 성격: 5가지 성격이 모두 구분됨', supportSpread.size >= 5, [...supportSpread].join(' · '))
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
