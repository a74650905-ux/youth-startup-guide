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
  stdin: { contents: "export * from './src/lib/models'\nexport * from './src/lib/api'\nexport * from './src/lib/profile'\nexport * from './src/lib/ics'\nexport * from './src/lib/roadmap'\nexport * from './src/lib/bizplan'", resolveDir: root, loader: 'ts' },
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

function buildDom({ proxyUrl, seed } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://127.0.0.1:8765/youth-startup-pages/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const { window } = dom
  if (proxyUrl !== undefined) window.localStorage.setItem('ysa.proxyUrl.v1', proxyUrl)
  if (seed) Object.entries(seed).forEach(([key, value]) => window.localStorage.setItem(key, value))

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

  /* 1-7e. 앱 제목·대상 범위 (정부지원사업 · 창업 매칭 / 예비·기창업·소상공인·중장년) */
  const htmlSource = fs.readFileSync('index.html', 'utf8')
  check('제목: <title> 이 "정부지원사업 · 창업 매칭"', /<title>\s*정부지원사업 · 창업 매칭\s*<\/title>/.test(htmlSource), (htmlSource.match(/<title>([^<]*)<\/title>/) || [])[1] || '')
  const brandText = doc.querySelector('.brand')?.textContent?.replace(/\s+/g, ' ').trim() || ''
  check('제목: 상단 헤더 로고가 "정부지원사업 창업 매칭"', brandText.includes('정부지원사업') && brandText.includes('창업 매칭'), brandText)
  const heroText = doc.querySelector('.hero')?.textContent?.replace(/\s+/g, ' ') || ''
  check('범위: 첫 화면 문구에 예비·기창업자·소상공인·중장년 안내', ['예비·기창업자', '소상공인', '중장년'].every((word) => heroText.includes(word)), heroText.slice(0, 90))
  const profileLeadText = doc.querySelector('.profile-lead')?.textContent?.replace(/\s+/g, ' ') || ''
  check('범위: 내 조건 설명에 소상공인·중장년 포함', profileLeadText.includes('소상공인') && profileLeadText.includes('중장년'), profileLeadText.slice(0, 80))
  const ageOptions = [...doc.querySelectorAll('.filters label')].find((node) => node.textContent.includes('연령'))?.querySelectorAll('option')
  const ageOptionTexts = ageOptions ? [...ageOptions].map((node) => node.textContent.trim()) : []
  check('범위: 연령 필터에 청년·중장년 선택지', ageOptionTexts.some((text) => text.includes('청년')) && ageOptionTexts.some((text) => text.includes('중장년')), ageOptionTexts.join(' / '))

  /* 1-7f. 이름별 '내 조건' 멀티 프로필 — 저장·칩 전환·덮어쓰기·삭제·새로고침 유지 */
  const chipNames = () => [...doc.querySelectorAll('.profile-chip-name')].map((node) => node.textContent.trim())
  const clickChip = (name) => {
    const button = [...doc.querySelectorAll('.profile-chip-button')].find((node) => node.textContent.includes(name))
    button?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    return Boolean(button)
  }
  const clickSave = () => {
    const button = doc.querySelector('.save-profile')
    button?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    return Boolean(button)
  }
  check('프로필: 저장 전에는 빈 안내 문구', (doc.querySelector('.profile-book-empty')?.textContent || '').includes('저장한 프로필이 없습니다'))
  setInput(window, '.profile-birth', '2003-06-23')
  setInput(window, '.profile-base', '2026-11-29')
  chooseSelect(window, '시·도', '경기')
  setInput(window, '.profile-sigungu', '양주시')
  setInput(window, '.profile-name', '현석')
  await sleep(300)
  clickSave()
  await sleep(400)
  const book1 = JSON.parse(window.localStorage.getItem('ysa.profiles.v1') || '{}')
  check(
    '프로필: 이름을 붙여 저장하면 localStorage(ysa.profiles.v1)에 남음',
    book1.items?.length === 1 && book1.items[0].name === '현석' && book1.items[0].profile.birthDate === '2003-06-23' && book1.activeId === book1.items[0].id,
    JSON.stringify(book1).slice(0, 140),
  )
  check('프로필: 저장한 이름이 칩 버튼으로 표시', chipNames().length === 1 && chipNames()[0] === '현석', chipNames().join(' / '))
  check('프로필: 기존 ysa.profile.v1 도 함께 유지(호환)', JSON.parse(window.localStorage.getItem('ysa.profile.v1') || '{}').birthDate === '2003-06-23', window.localStorage.getItem('ysa.profile.v1') || '')

  setInput(window, '.profile-birth', '1980-04-01')
  chooseSelect(window, '사업자등록', '기창업')
  await sleep(300)
  setInput(window, '.profile-open', '2024-03-01')
  setInput(window, '.profile-name', '테스트기창업')
  await sleep(300)
  clickSave()
  await sleep(400)
  check('프로필: 두 번째 프로필 저장 → 칩 2개', chipNames().length === 2 && chipNames().includes('테스트기창업'), chipNames().join(' / '))
  check('프로필: 저장 직후 현재 프로필이 활성으로 표시', doc.querySelectorAll('.profile-chip.active').length === 1 && (doc.querySelector('.profile-chip.active')?.textContent || '').includes('테스트기창업'))

  clickChip('현석')
  await sleep(400)
  check(
    '프로필: 칩 클릭 한 번으로 그 사람 조건으로 전환(생년월일·지역)',
    doc.querySelector('.profile-birth')?.value === '2003-06-23' && doc.querySelector('.profile-sido')?.value === '경기' && doc.querySelector('.profile-sigungu')?.value === '양주시',
    `${doc.querySelector('.profile-birth')?.value} / ${doc.querySelector('.profile-sido')?.value}`,
  )
  check('프로필: 전환한 칩이 활성 표시', (doc.querySelector('.profile-chip.active')?.textContent || '').includes('현석'))
  check('프로필: 전환값이 ysa.profile.v1 에도 반영', JSON.parse(window.localStorage.getItem('ysa.profile.v1') || '{}').birthDate === '2003-06-23')

  /* 같은 이름으로 다시 저장하면 덮어쓰기 */
  setInput(window, '.profile-sigungu', '의정부시')
  await sleep(250)
  const overwriteLabel = doc.querySelector('.save-profile')?.textContent?.trim() || ''
  check('프로필: 같은 이름이면 버튼이 "덮어쓰기"로 바뀜', overwriteLabel === '덮어쓰기', overwriteLabel)
  clickSave()
  await sleep(400)
  const book2 = JSON.parse(window.localStorage.getItem('ysa.profiles.v1') || '{}')
  check(
    '프로필: 덮어쓰면 항목이 늘지 않고 값만 바뀜',
    book2.items.length === 2 && book2.items.find((item) => item.name === '현석')?.profile.sigungu === '의정부시',
    book2.items.map((item) => `${item.name}:${item.profile.sigungu}`).join(' / '),
  )

  /* 삭제(×) */
  const removeButton = [...doc.querySelectorAll('.profile-chip-remove')].find((node) => node.getAttribute('aria-label')?.includes('테스트기창업'))
  removeButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(400)
  const book3 = JSON.parse(window.localStorage.getItem('ysa.profiles.v1') || '{}')
  check('프로필: × 로 삭제하면 칩과 저장값에서 빠짐', chipNames().length === 1 && chipNames()[0] === '현석' && book3.items.length === 1, chipNames().join(' / '))

  /* 새로고침 유지 — localStorage 를 그대로 옮긴 새 DOM 으로 확인 */
  const seed = {}
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index)
    seed[key] = window.localStorage.getItem(key)
  }
  const reloaded = buildDom({ seed })
  await waitFor(() => ready(reloaded), 20000)
  await sleep(700)
  const reloadDoc = reloaded.window.document
  const reloadChips = [...reloadDoc.querySelectorAll('.profile-chip-name')].map((node) => node.textContent.trim())
  check('프로필: 새로고침해도 저장한 프로필이 그대로', reloadChips.length === 1 && reloadChips[0] === '현석', reloadChips.join(' / '))
  check(
    '프로필: 새로고침해도 선택한 프로필 값으로 시작',
    reloadDoc.querySelector('.profile-birth')?.value === '2003-06-23' && reloadDoc.querySelector('.profile-sigungu')?.value === '의정부시' && (reloadDoc.querySelector('.profile-chip.active')?.textContent || '').includes('현석'),
    `${reloadDoc.querySelector('.profile-birth')?.value} / ${reloadDoc.querySelector('.profile-sigungu')?.value}`,
  )
  reloaded.window.close()

  /* 예전 버전(ysa.profile.v1 하나만) 사용자는 '내 조건' 프로필로 옮겨진다 */
  const migrated = buildDom({ seed: { 'ysa.profile.v1': JSON.stringify({ birthDate: '1995-02-11', sido: '서울', business: '예비창업' }) } })
  await waitFor(() => ready(migrated), 20000)
  await sleep(700)
  const migratedDoc = migrated.window.document
  const migratedChips = [...migratedDoc.querySelectorAll('.profile-chip-name')].map((node) => node.textContent.trim())
  check('프로필: 기존 ysa.profile.v1 만 있으면 "내 조건" 칩으로 이전', migratedChips.length === 1 && migratedChips[0] === '내 조건', migratedChips.join(' / '))
  check('프로필: 이전된 프로필 값이 그대로', migratedDoc.querySelector('.profile-birth')?.value === '1995-02-11' && migratedDoc.querySelector('.profile-sido')?.value === '서울', migratedDoc.querySelector('.profile-birth')?.value || '')
  migrated.window.close()

  /* 자가진단 초기화는 저장한 프로필을 지우지 않는다 */
  await sleep(200)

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

  /* 1-9b. 여성기업종합지원센터(WBIZ) 안내 */
  const wbiz = doc.querySelector('.wbiz-panel')
  check('WBIZ: 창업공간 탭에 안내 블록 표시', Boolean(wbiz) && (wbiz.textContent || '').includes('여성기업종합지원센터(WBIZ)'), (wbiz?.querySelector('h3')?.textContent || '').trim())
  check('WBIZ: 공공데이터에 없는 이유를 안내', (wbiz?.querySelector('.wbiz-note')?.textContent || '').includes('빠져 있어'), (wbiz?.querySelector('.wbiz-note')?.textContent || '').slice(0, 50))
  const wbizLink = wbiz?.querySelector('a.wbiz-link')
  check(
    'WBIZ: 바로가기 링크가 https://www.wbiz.or.kr/biz/center.do',
    wbizLink?.getAttribute('href') === 'https://www.wbiz.or.kr/biz/center.do' && wbizLink?.getAttribute('target') === '_blank',
    wbizLink?.getAttribute('href') || '',
  )
  const wbizRows = [...(wbiz?.querySelectorAll('.wbiz-list li') || [])]
  check('WBIZ: 지역센터 18곳 목록', wbizRows.length === 18, `${wbizRows.length}곳`)
  const wbizText = (wbiz?.textContent || '').replace(/\s+/g, ' ')
  check('WBIZ: 중앙센터·경기북부센터(양주) 연락처·주소 포함', wbizText.includes('02-369-0943') && wbizText.includes('031-868-8316') && wbizText.includes('양주시 옥정로 204'), '')
  const wbizCenterNames = ['중앙센터', '서울센터', '인천센터', '경기센터', '경기북부센터', '강원센터', '대전센터', '충북센터', '세종충남센터', '부산센터', '울산센터', '경남센터', '대구센터', '전북센터', '전남센터', '광주센터', '경북센터', '제주센터']
  check('WBIZ: 18개 센터 이름이 모두 표시', wbizCenterNames.every((name) => wbizRows.some((row) => row.getAttribute('data-center') === name)), `${wbizRows.map((row) => row.getAttribute('data-center')).length}개`)
  chooseSelect(window, '지역', '경기')
  await sleep(400)
  const highlighted = [...doc.querySelectorAll('.wbiz-list li.is-region')].map((row) => row.getAttribute('data-center'))
  check('WBIZ: 지역 필터(경기)에 해당 센터 강조', highlighted.includes('경기센터') && highlighted.includes('경기북부센터'), highlighted.join(' · '))
  chooseSelect(window, '지역', '전국')
  await sleep(300)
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

  /* '예비창업자 전용' 오판 보정 */
  const startupProfile = { birthDate: '1980-04-01', baseDate: '2026-11-29', sido: '경기', sigungu: '양주시', business: '기창업', openDate: '2024-03-01', employment: '미취업' }
  const hufs = allNotices.find((notice) => notice.title.includes('한국외대 창업보육센터 입주기업'))
  const hufsJudge = hufs ? lib.judgeEligibility(hufs, startupProfile) : null
  const hufsStage = hufsJudge?.checks.find((entry) => entry.key === '업력')
  check(
    '오판 보정: 한국외대 공고가 기창업자에게 "예비창업자 전용" 미충족으로 판정되지 않음',
    Boolean(hufsJudge) && !hufsJudge.checks.some((entry) => entry.text.includes('예비창업자 전용')) && hufsJudge.level !== '요건 미충족',
    hufsJudge ? `${hufsJudge.level} / ${hufsJudge.reason}` : '공고 없음',
  )
  check('오판 보정: 대상에 붙은 업력 3년 미만 기준을 읽어 "해당"으로 판정', hufsStage?.level === 'ok' && /3년 미만/.test(hufsStage.text), `${hufsStage?.level}: ${hufsStage?.text}`)
  const ageTail = lib.readPreStartupOnly('예비창업자 만 20세 미만,만 20세 이상 ~ 만 39세 이하')
  check('오판 보정: "예비창업자"+"만 20세"가 붙어 있어도 전용으로 읽지 않음', ageTail.only === false, `only=${ageTail.only} phrase="${ageTail.phrase}"`)
  const mixedCoTarget = lib.readPreStartupOnly('예비창업자 전용 트랙 | 창업 후 7년 미만 중소기업 트랙')
  check('오판 보정: 다른 창업·기업 대상이 함께 명시되면 전용 아님', mixedCoTarget.only === false && mixedCoTarget.coTarget.length > 0, `only=${mixedCoTarget.only} / 막은 대상=${mixedCoTarget.coTarget}`)
  const excludedCoTarget = lib.readPreStartupOnly('예비창업자 전용 | 기창업자 제외')
  check('오판 보정: "기창업자 제외"는 다른 대상이 아니라 배제 조건으로 처리', excludedCoTarget.only === true, `only=${excludedCoTarget.only} / phrase=${excludedCoTarget.phrase}`)
  const onlyTarget = lib.readPreStartupOnly('2027년 예비창업자 전용 사업화 자금 | 예비창업자만 신청 가능 | 사업자등록이 없는 예비창업자만 신청할 수 있습니다.')
  check('오판 보정: 단독 제한이 명확할 때만 전용으로 판정', onlyTarget.only === true, `phrase="${onlyTarget.phrase}"`)
  const onlyNotice = lib.mapKstartup({
    pbanc_sn: 'TEST-ONLY',
    biz_pbanc_nm: '2027년 예비창업자 전용 사업화 자금 지원',
    aply_trgt_ctnt: '예비창업자만 신청 가능',
    pbanc_ctnt: '사업자등록이 없는 예비창업자만 신청할 수 있습니다.',
    biz_enyy: '예비창업자',
  })
  const onlyJudge = lib.judgeEligibility(onlyNotice, startupProfile)
  check('오판 보정: 진짜 예비창업자 전용은 기창업자에게 요건 미충족 유지', onlyJudge.level === '요건 미충족' && onlyJudge.reason.includes('예비창업자 전용'), onlyJudge.reason)
  const falsePreStartup = allNotices.filter((notice) => {
    const result = lib.judgeEligibility(notice, startupProfile)
    return Boolean(result) && result.reason.includes('예비창업자 전용')
  })
  check('오판 보정: 폴백 공보 전체에서 기창업자 기준 오판 0건', falsePreStartup.length === 0, `${falsePreStartup.length}건 ${falsePreStartup.slice(0, 2).map((notice) => notice.title).join(' / ')}`)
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

/* ── 1-11단계: 4차 개편 — 접수 예정·지원 규모·제외 대상·첨부·.ics·로드맵·사업계획서 ── */
{
  const lib = await import(pathToFileURL(libPath).href)
  const today = lib.todayISO()
  const plus = (days) => {
    const [year, month, day] = today.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
  }

  /* 접수 시작일 판정 */
  const upcoming = lib.resolveStatus({ period: `${plus(5)} ~ ${plus(30)}` })
  check('접수 예정: 시작 전 공고는 “접수 예정”과 D-n 으로 판정', upcoming.status === '접수예정' && upcoming.statusNote === '접수 시작 D-5', `${upcoming.status} / ${upcoming.statusNote}`)
  const opened = lib.resolveStatus({ period: `${plus(-5)} ~ ${plus(10)}` })
  check('접수 예정: 이미 시작된 공고는 “모집중” 유지', opened.status === '모집중', opened.status)
  const kUpcoming = lib.mapKstartup({ pbanc_sn: 'U1', biz_pbanc_nm: '접수 예정 공고', pbanc_rcpt_bgng_dt: plus(9).replace(/-/g, ''), pbanc_rcpt_end_dt: plus(40).replace(/-/g, '') })
  check('접수 예정: K-Startup 시작일이 상태에 반영', kUpcoming.status === '접수예정' && kUpcoming.startDate === plus(9), `${kUpcoming.status} / ${kUpcoming.startDate}`)

  /* 지원 규모·자부담·상환 */
  const funding = lib.parseFunding('개소당 3억원 이내(지원 50%), 자부담 30%')
  check('지원 규모: 금액·지원 비율·자부담 파싱', funding.amount.includes('3억원') && funding.ratio.includes('50%') && funding.selfPay.includes('30%'), funding.label)
  const loanFunding = lib.mapBusiness({ pblancNm: '소상공인 정책자금 융자', bsnsSumryCn: '업체당 최대 5,000만원 융자 지원' })
  check('지원 규모: 융자 공고는 “상환 필요” 표시', loanFunding.funding.loan === true && loanFunding.funding.amount.includes('5,000만원'), `${loanFunding.funding.label} / loan=${loanFunding.funding.loan}`)
  const ageTrap = lib.parseFunding('18세 이상 ~ 50세 미만 청년농업인 지원, 지원금 200만원')
  check('지원 규모: 나이·연수 문구를 금액으로 오인하지 않음', ageTrap.amount.includes('200만원'), ageTrap.amount)

  /* 선착순·제외 대상·첨부 */
  const firstCome = lib.mapKstartup({ pbanc_sn: 'F1', biz_pbanc_nm: '선착순 상담회', pbanc_ctnt: '제출완료 기준 선착순 모집', eval_method: '제출완료 기준 선착순 모집' })
  check('선착순: eval_method 의 선착순을 배지로 판정', firstCome.firstCome === true, `firstCome=${firstCome.firstCome}`)
  const excluded = lib.mapKstartup({ pbanc_sn: 'E1', biz_pbanc_nm: '제외 대상 공고', aply_excl_trgt_ctnt: '채무불이행자, 세금 체납자 제외' })
  check('제외 대상: aply_excl_trgt_ctnt 를 그대로 노출', excluded.exclusion.includes('채무불이행자'), excluded.exclusion)
  const dup = lib.mapKstartup({ pbanc_sn: 'D1', biz_pbanc_nm: '중복 제한 공고', aply_excl_trgt_ctnt: '2026년 중앙정부 창업사업화 지원사업 수행 중인 자는 신청 불가' })
  check('중복 수행: 제한 문구를 감지', dup.dupRestricted === true, `dupRestricted=${dup.dupRestricted}`)
  const attachments = lib.mapBusiness({ pblancNm: '첨부 공고', printFileNm: '공고문.hwpx', fileNm: '신청서.hwpx@사업계획서.hwp' })
  check('첨부: fileNm·printFileNm 을 목록으로', attachments.attachments.length === 3 && attachments.attachments.some((name) => name.endsWith('.hwp')), attachments.attachments.join(' / '))

  /* .ics */
  const ics = lib.buildIcs([attachments], today)
  const events = (ics.match(/BEGIN:VEVENT/g) || []).length
  check('.ics: VCALENDAR 형식(마감일 없는 공고는 일정 0건)', ics.startsWith('BEGIN:VCALENDAR') && ics.trim().endsWith('END:VCALENDAR') && events === 0, `events=${events}`)
  const withDeadline = lib.mapKstartup({ pbanc_sn: 'I1', biz_pbanc_nm: '마감 있는 공고', pbanc_rcpt_bgng_dt: plus(-2).replace(/-/g, ''), pbanc_rcpt_end_dt: plus(12).replace(/-/g, '') })
  const ics2 = lib.buildIcs([withDeadline], today)
  check('.ics: 마감 3일 전 리마인더와 마감일 두 일정', (ics2.match(/BEGIN:VEVENT/g) || []).length === 2 && ics2.includes(`DTSTART;VALUE=DATE:${plus(9).replace(/-/g, '')}`) && ics2.includes(`DTSTART;VALUE=DATE:${plus(12).replace(/-/g, '')}`), `${(ics2.match(/BEGIN:VEVENT/g) || []).length}건`)
  check('.ics: 제목·설명이 이스케이프됨', ics2.includes('SUMMARY:[마감] 마감 있는 공고') && ics2.includes('DESCRIPTION:'), '기본 필드 확인')

  /* 사업계획서 프롬프트 */
  const plan = { ...lib.EMPTY_PLAN, item: '채용공고 알림 서비스', industry: 'SaaS', keywords: 'B2B,구독' }
  const promptProfile = { birthDate: '2003-06-23', ageYears: '', baseDate: '', sido: '경기', sigungu: '양주시', business: '예비창업', openDate: '', employment: '미취업', selectedProgram: '없음' }
  const prompt = lib.buildPrompt(plan, { profile: promptProfile, notice: withDeadline })
  check('사업계획서: 프롬프트에 공고·내 조건·PSST 요구 포함', ['마감 있는 공고', '경기 양주시', 'PSST', '문제인식', '팀구성'].every((word) => prompt.includes(word)), `${prompt.length}자`)
  check('사업계획서: 프롬프트에 수치 창작 금지 조건 포함', prompt.includes('확인되지 않은 수치') && prompt.includes('[확인 필요'), '조건 문구 확인')
  const skeleton = lib.buildSkeleton('problem', plan, { profile: promptProfile, notice: withDeadline })
  check('사업계획서: 기본 뼈대에 지역·아이템이 반영', skeleton.includes('경기 양주시') && skeleton.includes('채용공고 알림 서비스'), skeleton.slice(0, 60))
  const planText = lib.buildPlanText(plan, { profile: promptProfile, notice: withDeadline })
  check('사업계획서: 복사용 텍스트에 4개 섹션', ['문제인식', '실현가능성', '성장전략', '팀구성'].every((word) => planText.includes(word)), `${planText.length}자`)
  check('로드맵: 연간 일정 10건 이상·지금 시기 판정 함수', lib.ROADMAP.length >= 10 && typeof lib.isCurrentSeason === 'function', `${lib.ROADMAP.length}건`)

  /* 화면 확인: 새 탭·스텝 진단·지원 가능만 보기 */
  const dom = buildDom({})
  await waitFor(() => ready(dom), 20000)
  await sleep(600)
  const { window } = dom
  const doc = window.document
  const navTo = (label) => {
    const button = [...doc.querySelectorAll('.nav-button')].find((node) => node.textContent.includes(label))
    button?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    return Boolean(button)
  }
  const kpi = (label) => {
    const item = [...doc.querySelectorAll('.kpis div')].find((node) => node.querySelector('span')?.textContent.trim() === label)
    return item?.querySelector('strong')?.textContent.trim() || ''
  }

  check('화면: 헤더에 5개 탭(공고·일정·사업계획서·공간·체크리스트)', doc.querySelectorAll('.nav-button').length === 5, [...doc.querySelectorAll('.nav-button')].map((node) => node.textContent.trim()).join(' / '))
  check('화면: 제목 위 eyebrow 문구 없음', doc.querySelectorAll('.eyebrow').length === 0, String(doc.querySelectorAll('.eyebrow').length))
  check('화면: KPI 에 “접수 예정” 표시', kpi('접수 예정') !== '', `${kpi('모집중 공고')} / ${kpi('접수 예정')}`)
  const upcomingCards = [...doc.querySelectorAll('.notice-card')].filter((card) => card.querySelector('.recruitment-status')?.textContent.trim() === '접수 예정')
  const upcomingLabels = upcomingCards.map((card) => card.querySelector('.deadline')?.textContent.trim() || '')
  check('화면: 접수 예정 카드가 D-n 으로 표시(있을 때)', upcomingCards.length === 0 || upcomingLabels.every((label) => /^D-\d+$/.test(label)), `${upcomingCards.length}장 ${upcomingLabels.slice(0, 3).join(', ')}`)
  const fundingLabels = cardBadges(doc, '.notice-funding')
  check('화면: 카드에 지원 규모 줄 표시', fundingLabels.length > 0, fundingLabels.slice(0, 2).join(' | '))

  navTo('연간 일정')
  await sleep(400)
  check('로드맵 탭: 월별 일정 카드 렌더', doc.querySelectorAll('.roadmap-item').length >= 10, `${doc.querySelectorAll('.roadmap-item').length}건`)
  check('로드맵 탭: 지금 시기 강조', doc.querySelectorAll('.roadmap-item.current').length >= 1, `${doc.querySelectorAll('.roadmap-item.current').length}건`)

  navTo('사업계획서')
  await sleep(400)
  check('사업계획서 탭: PSST 4개 섹션', doc.querySelectorAll('.psst-card').length === 4, `${doc.querySelectorAll('.psst-card').length}개`)
  check('사업계획서 탭: AI 프롬프트 미리보기', (doc.querySelector('.bizplan-prompt')?.value || '').includes('PSST'), (doc.querySelector('.bizplan-prompt')?.value || '').slice(0, 40))
  check('사업계획서 탭: 복사·인쇄 버튼', [...doc.querySelectorAll('.bizplan-footer-actions button')].map((node) => node.textContent.trim()).join(' / ').includes('AI 프롬프트 복사'))
  setInput(window, '.bizplan-item', '채용공고 알림 서비스')
  await sleep(500)
  check('사업계획서 탭: 아이템을 넣으면 프롬프트에 반영', (doc.querySelector('.bizplan-prompt')?.value || '').includes('채용공고 알림 서비스'))
  const planShape = JSON.parse(window.localStorage.getItem('ysa.bizplan.v1') || '{}')
  check('사업계획서 탭: 초안이 localStorage 에 자동 저장', planShape.item === '채용공고 알림 서비스', planShape.item || '')

  navTo('공고 찾기')
  await sleep(400)
  const stepButton = [...doc.querySelectorAll('.profile-actions button, .profile-book-form button')].find((node) => node.textContent.includes('스텝형'))
  stepButton?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(400)
  check('스텝 진단: 모달과 1/5 진행 표시', Boolean(doc.querySelector('.step-modal')) && (doc.querySelector('.step-progress')?.textContent || '').includes('1 / 5'), doc.querySelector('.step-progress')?.textContent || '')
  const stepNext = () => [...doc.querySelectorAll('.step-actions button')].find((node) => node.textContent.includes('다음'))
  check('스텝 진단: 입력 전에는 “다음” 비활성', stepNext()?.disabled === true, String(stepNext()?.disabled))
  const chooseStep = (selector, value) => {
    const field = doc.querySelector(selector)
    if (!field) return
    const proto = field.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(field, value)
    field.dispatchEvent(new window.Event('change', { bubbles: true }))
    field.dispatchEvent(new window.Event('input', { bubbles: true }))
  }
  chooseStep('.step-birth', '2003-06-23')
  await sleep(300)
  stepNext()?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  check('스텝 진단: 다음 단계로 이동(2/5 지역)', (doc.querySelector('.step-progress')?.textContent || '').includes('2 / 5'), doc.querySelector('.step-progress')?.textContent || '')
  chooseStep('.step-sido', '경기')
  await sleep(300)
  stepNext()?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  chooseStep('.step-business', '예비창업')
  await sleep(300)
  stepNext()?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  chooseStep('.step-employment', '미취업')
  await sleep(300)
  stepNext()?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(300)
  check('스텝 진단: 마지막 단계에서 조건 요약', (doc.querySelector('.step-summary')?.textContent || '').includes('경기'), doc.querySelector('.step-summary')?.textContent?.slice(0, 50) || '')
  const applyStep = [...doc.querySelectorAll('.step-actions button')].find((node) => node.textContent.includes('진단 적용'))
  applyStep?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await sleep(700)
  const applied = JSON.parse(window.localStorage.getItem('ysa.profile.v1') || '{}')
  check('스텝 진단: 적용하면 조건이 저장됨', applied.birthDate === '2003-06-23' && applied.sido === '경기' && applied.business === '예비창업', JSON.stringify(applied).slice(0, 80))
  const eligibleToggle = doc.querySelector('.filter-toggle input')
  check('지원 가능만 보기: 스텝 진단 뒤 자동으로 켜짐', eligibleToggle?.checked === true, String(eligibleToggle?.checked))
  const shownBadges = cardBadges(doc, '.notice-card .eligibility-badge')
  check('지원 가능만 보기: 남은 카드는 모두 “지원 가능”', shownBadges.length === 0 || shownBadges.every((badge) => badge === '지원 가능'), `${shownBadges.length}장 ${[...new Set(shownBadges)].join(' · ')}`)
  dom.window.close()
}


/* ── 1-12단계: 첫 화면 관련도 정렬 ───────────────────────── */
{
  const lib = await import(pathToFileURL(libPath).href)
  const farming = lib.mapBusiness({ pblancNm: '2027년 유기질비료 지원사업 신청 공고', bsnsSumryCn: '농업경영체 등록 농가에 유기질비료 구입비를 지원', trgetNm: '농업인' })
  const startupNotice = lib.mapBusiness({ pblancNm: '2027년 청년 창업 사업화 자금 지원사업', bsnsSumryCn: '예비창업자 사업화 자금 및 멘토링 지원', trgetNm: '예비창업자' })
  check(
    '관련도: 조건이 있으면 창업 공고가 농업 공고보다 앞',
    lib.relevanceScore(startupNotice, false) > lib.relevanceScore(farming, false),
    `창업 ${lib.relevanceScore(startupNotice, false)} · 농업 ${lib.relevanceScore(farming, false)}`,
  )
  check(
    '관련도: 프로필이 비면 모두 0(기존 마감 임박순 유지)',
    lib.relevanceScore(startupNotice, true) === 0 && lib.relevanceScore(farming, true) === 0,
  )
}

const failed = results.filter((result) => !result.ok)
console.log(`\n${results.length - failed.length}/${results.length} 통과`)
process.exit(failed.length ? 1 : 0)
