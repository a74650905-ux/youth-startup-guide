import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  envProxyUrl,
  getProxyUrl,
  isProxySaved,
  loadFallback,
  loadLiveBusiness,
  loadLiveKstartup,
  loadLiveSpaces,
  normalizeProxyUrl,
  setProxyUrl as persistProxyUrl,
} from './lib/api'
import { mapBusiness, mapKstartup, mapSpace, normalizeRows, Notice, Space } from './lib/models'
import { addBookmark, bookmarkKey, readBookmarks, readChecklist, removeBookmark, sortBookmarks, writeChecklist } from './lib/storage'
import { NoticeCard } from './components/NoticeCard'
import { NoticeModal } from './components/NoticeModal'
import { SpaceCard } from './components/SpaceCard'
import { SettingsModal } from './components/SettingsModal'

type Tab = '공고 찾기' | '창업공간' | '내 체크리스트'
type SourceKey = 'business' | 'kstartup' | 'spaces'
type DataMode = 'loading' | 'live' | 'partial' | 'fallback' | 'empty'

type DataStatus = {
  mode: DataMode
  live: SourceKey[]
  stale: SourceKey[]
  updatedAt: string
  snapshotAt: string
}

const stages = ['전체 단계', '예비창업자', '초기창업 1~3년', '도약기']
const ages = ['전체 연령', '만 39세 이하 청년']
const fields = ['전체 분야', '자금·금융', '사업화', 'R&D·기술', '교육·멘토링', '공간', '창업지원', '기타']
const checklistItems = ['사업계획서', '창업기업확인서', '주민등록초본 또는 연령 증빙', '사업자등록증(해당 시)', '발표 자료']
const PAGE_SIZE = 40

const toDate = (day: string) => (day ? new Date(`${day}T23:59:59`).getTime() : Number.POSITIVE_INFINITY)
const hasText = (notice: Notice, expression: RegExp) => expression.test(`${notice.title} ${notice.target} ${notice.benefit} ${notice.body} ${notice.preferred}`)

const matchesStage = (notice: Notice, stage: string) => {
  if (stage === '전체 단계') return true
  if (stage === '예비창업자') return hasText(notice, /예비.?창업|창업.?예정|신규.?창업/)
  if (stage === '초기창업 1~3년') return hasText(notice, /초기.?창업|창업.?[1-3]년|업력.?[1-3]년/)
  return hasText(notice, /도약|성장|스케일|중견|업력.?[4-7]년/)
}
const matchesAge = (notice: Notice, age: string) => age === '전체 연령' || hasText(notice, /청년|만.?39세|만.?[1-3][0-9]세/)

const dedupeNotices = (list: Notice[]) => {
  const seen = new Set<string>()
  return list.filter((notice) => {
    if (!notice?.id || seen.has(notice.id)) return false
    seen.add(notice.id)
    return true
  })
}

const formatStamp = (value: string) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export default function App() {
  const [tab, setTab] = useState<Tab>('공고 찾기')
  const [notices, setNotices] = useState<Notice[]>([])
  const [spaces, setSpaces] = useState<Space[]>([])
  const [bookmarks, setBookmarks] = useState(() => sortBookmarks(readBookmarks()))
  const [tasks, setTasks] = useState<Record<string, boolean>>(() => readChecklist())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<DataStatus>({ mode: 'loading', live: [], stale: [], updatedAt: '', snapshotAt: '' })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [region, setRegion] = useState('전국')
  const [stage, setStage] = useState('전체 단계')
  const [age, setAge] = useState('전체 연령')
  const [field, setField] = useState('전체 분야')
  const [spaceType, setSpaceType] = useState('전체 유형')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Notice | null>(null)
  const [noticeLimit, setNoticeLimit] = useState(PAGE_SIZE)
  const [spaceLimit, setSpaceLimit] = useState(PAGE_SIZE)

  /** 폴백 스냅숏을 먼저 깔고, 프록시가 있으면 실시간 값으로 덮어쓴다. */
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const proxy = normalizeProxyUrl(getProxyUrl())
    const snapshot = await loadFallback()

    let businessRows = normalizeRows(snapshot?.business?.items)
    let kstartupRows = normalizeRows(snapshot?.kstartup?.rows)
    let spaceRows = normalizeRows(snapshot?.spaces?.rows)
    const snapshotAt = snapshot?.generatedAt || ''

    if (!proxy) {
      setNotices(dedupeNotices([...businessRows.map(mapBusiness), ...kstartupRows.map(mapKstartup)]))
      setSpaces(spaceRows.map(mapSpace))
      setStatus({ mode: snapshot ? 'fallback' : 'empty', live: [], stale: [], updatedAt: '', snapshotAt })
      if (!snapshot) setError('저장된 스냅숏 데이터(fallback-data.json)를 불러오지 못했습니다. 데이터 연결 설정에서 Worker 주소를 넣어 주세요.')
      setLoading(false)
      return
    }

    const [businessResult, kstartupResult, spaceResult] = await Promise.allSettled([
      loadLiveBusiness(proxy, 500),
      loadLiveKstartup(proxy, 300),
      loadLiveSpaces(proxy, 500),
    ])

    const live: SourceKey[] = []
    const stale: SourceKey[] = []

    if (businessResult.status === 'fulfilled' && businessResult.value.length) {
      businessRows = normalizeRows(businessResult.value)
      live.push('business')
    } else {
      stale.push('business')
    }
    if (kstartupResult.status === 'fulfilled' && kstartupResult.value.length) {
      kstartupRows = normalizeRows(kstartupResult.value)
      live.push('kstartup')
    } else {
      stale.push('kstartup')
    }
    if (spaceResult.status === 'fulfilled' && spaceResult.value.length) {
      spaceRows = normalizeRows(spaceResult.value)
      live.push('spaces')
    } else {
      stale.push('spaces')
    }

    setNotices(dedupeNotices([...businessRows.map(mapBusiness), ...kstartupRows.map(mapKstartup)]))
    setSpaces(spaceRows.map(mapSpace))
    setStatus({
      mode: live.length === 3 ? 'live' : live.length ? 'partial' : snapshot ? 'fallback' : 'empty',
      live,
      stale,
      updatedAt: new Date().toISOString(),
      snapshotAt,
    })
    if (!live.length) {
      setError(`실시간 연동에 실패해 ${snapshot ? '저장된 스냅숏' : '아무 데이터도'} 보여 주지 못하고 있습니다. Worker 주소와 시크릿(DATA_GO_KR_KEY)을 확인해 주세요.`)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setNoticeLimit(PAGE_SIZE)
  }, [region, stage, age, field, query, tab])

  useEffect(() => {
    setSpaceLimit(PAGE_SIZE)
  }, [region, spaceType, tab])

  const regions = useMemo(
    () => ['전국', ...Array.from(new Set([...notices.map((notice) => notice.region), ...spaces.map((space) => space.region)])).filter(Boolean).sort()],
    [notices, spaces],
  )

  const keyword = query.trim().toLowerCase()

  const visibleNotices = useMemo(
    () =>
      notices
        .filter(
          (notice) =>
            (region === '전국' || notice.region.includes(region) || notice.region === '전국') &&
            (field === '전체 분야' || notice.category === field) &&
            matchesStage(notice, stage) &&
            matchesAge(notice, age) &&
            (!keyword || `${notice.title} ${notice.agency} ${notice.target} ${notice.body}`.toLowerCase().includes(keyword)),
        )
        .sort((a, b) => toDate(a.deadline) - toDate(b.deadline)),
    [notices, region, stage, age, field, keyword],
  )

  const visibleSpaces = useMemo(
    () =>
      spaces.filter(
        (space) =>
          (region === '전국' || space.region.includes(region)) &&
          (spaceType === '전체 유형' || space.type === spaceType) &&
          (!keyword || `${space.name} ${space.address} ${space.type} ${space.intro}`.toLowerCase().includes(keyword)),
      ),
    [spaces, region, spaceType, keyword],
  )

  const savedKeys = useMemo(() => new Set(bookmarks.map((bookmark) => bookmarkKey(bookmark.source, bookmark.noticeId))), [bookmarks])

  const today = new Date().setHours(0, 0, 0, 0)
  const activeNotices = notices.filter((notice) => notice.recruitmentStatus !== '모집마감' && toDate(notice.deadline) >= today)
  const deadlineSoon = activeNotices.filter((notice) => {
    const days = Math.ceil((toDate(notice.deadline) - Date.now()) / 86400000)
    return days >= 0 && days <= 7
  }).length

  const businessCount = notices.filter((notice) => notice.source === '기업마당').length
  const kstartupCount = notices.filter((notice) => notice.source === 'K-Startup').length

  const toggleBookmark = (notice: Notice) => {
    const key = bookmarkKey(notice.source, notice.noticeId)
    const next = savedKeys.has(key) ? removeBookmark(notice.source, notice.noticeId) : addBookmark(notice)
    setBookmarks(sortBookmarks(next))
  }

  const removeSaved = (source: string, noticeId: string) => setBookmarks(sortBookmarks(removeBookmark(source, noticeId)))

  const toggleTask = (item: string) => {
    const next = { ...tasks, [item]: !tasks[item] }
    setTasks(next)
    writeChecklist(next)
  }

  const applyProxy = (url: string) => {
    persistProxyUrl(url)
    void load()
  }

  const disableProxy = () => {
    persistProxyUrl('')
    void load()
  }

  const statusLabel: Record<DataMode, string> = {
    loading: '불러오는 중',
    live: '실시간 연동',
    partial: '일부 실시간',
    fallback: '저장 데이터',
    empty: '데이터 없음',
  }

  const sourceName: Record<SourceKey, string> = { business: '기업마당', kstartup: 'K-Startup', spaces: '창업공간' }
  const statusMessage = (() => {
    if (status.mode === 'loading') return '공고와 창업공간을 불러오고 있습니다.'
    if (status.mode === 'live') return `기업마당 ${businessCount.toLocaleString()}건 · K-Startup ${kstartupCount.toLocaleString()}건 · 창업공간 ${spaces.length.toLocaleString()}곳을 data.go.kr 에서 방금 받았습니다.`
    if (status.mode === 'partial')
      return `실시간: ${status.live.map((key) => sourceName[key]).join(', ') || '없음'} / 저장 데이터: ${status.stale.map((key) => sourceName[key]).join(', ')}`
    if (status.mode === 'fallback')
      return `Worker 주소가 연결되지 않아 ${formatStamp(status.snapshotAt) || '미리 받아 둔'} 스냅숏으로 보여 줍니다. (기업마당 ${businessCount.toLocaleString()} · K-Startup ${kstartupCount.toLocaleString()} · 창업공간 ${spaces.length.toLocaleString()})`
    return '표시할 데이터가 없습니다. 데이터 연결 설정에서 Worker 주소를 넣어 주세요.'
  })()

  const shownNotices = visibleNotices.slice(0, noticeLimit)
  const shownSpaces = visibleSpaces.slice(0, spaceLimit)

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#top">
            청년창업 <span>매칭</span>
          </a>
          <nav aria-label="주요 메뉴">
            {(['공고 찾기', '창업공간', '내 체크리스트'] as Tab[]).map((item) => (
              <button key={item} className={tab === item ? 'nav-button active' : 'nav-button'} onClick={() => setTab(item)}>
                {item}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main id="top" className="container">
        <section className="hero">
          <p className="eyebrow">YOUTH STARTUP SUPPORT</p>
          <h1>
            내 조건에 맞는 지원사업과
            <br />
            창업공간을 한 번에 찾으세요.
          </h1>
          <p>기업마당·K-Startup 공고와 전국 창업공간 등록센터를 한 화면에서 비교합니다. 마감 임박 공고부터 정렬됩니다.</p>
        </section>

        <section className={`data-bar ${status.mode}`} aria-label="데이터 연결 상태">
          <div className="data-bar-main">
            <span className={`data-pill ${status.mode}`}>{statusLabel[status.mode]}</span>
            <p>{statusMessage}</p>
          </div>
          <div className="data-bar-actions">
            {status.updatedAt && <span className="data-stamp">갱신 {formatStamp(status.updatedAt)}</span>}
            <button className="outline-button" onClick={() => setSettingsOpen(true)}>
              {isProxySaved() ? '연결 설정' : '데이터 연결'}
            </button>
            <button className="outline-button" onClick={() => void load()} disabled={loading}>
              {loading ? '불러오는 중' : '새로고침'}
            </button>
          </div>
        </section>

        {error && (
          <div className="error-state">
            <span>{error}</span>
            <button onClick={() => void load()}>다시 불러오기</button>
          </div>
        )}

        <section className="kpis" aria-label="현황 요약">
          <div>
            <span>모집중 공고</span>
            <strong className="tabular">{activeNotices.length.toLocaleString()}</strong>
          </div>
          <div>
            <span>7일 이내 마감</span>
            <strong className="tabular">{deadlineSoon.toLocaleString()}</strong>
          </div>
          <div>
            <span>내 북마크</span>
            <strong className="tabular">{bookmarks.length}</strong>
          </div>
          <div>
            <span>창업공간</span>
            <strong className="tabular">{spaces.length.toLocaleString()}</strong>
          </div>
        </section>

        {tab === '공고 찾기' && (
          <>
            <section className="filter-panel">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">MATCHING FILTER</p>
                  <h2>내 조건으로 공고 찾기</h2>
                </div>
                <span className="tabular">{visibleNotices.length.toLocaleString()}건 매칭</span>
              </div>
              <div className="filters">
                <label>
                  검색어
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="공고명·기관·키워드" />
                </label>
                <label>
                  지역
                  <select value={region} onChange={(event) => setRegion(event.target.value)}>
                    {regions.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label>
                  창업 단계
                  <select value={stage} onChange={(event) => setStage(event.target.value)}>
                    {stages.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label>
                  연령
                  <select value={age} onChange={(event) => setAge(event.target.value)}>
                    {ages.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label>
                  관심 분야
                  <select value={field} onChange={(event) => setField(event.target.value)}>
                    {fields.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section className="content-section">
              <div className="section-heading">
                <h2>맞춤 지원사업</h2>
                <p>마감일이 가까운 순서입니다.</p>
              </div>
              {loading ? (
                <p className="state">최신 지원사업 정보를 불러오는 중입니다.</p>
              ) : visibleNotices.length ? (
                <>
                  <div className="notice-grid">
                    {shownNotices.map((notice) => (
                      <NoticeCard key={notice.id} notice={notice} saved={savedKeys.has(bookmarkKey(notice.source, notice.noticeId))} onSave={toggleBookmark} onDetail={setSelected} />
                    ))}
                  </div>
                  {visibleNotices.length > shownNotices.length && (
                    <div className="more-row">
                      <button className="outline-button" onClick={() => setNoticeLimit((limit) => limit + PAGE_SIZE)}>
                        {visibleNotices.length - shownNotices.length}건 더 보기
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="state">선택한 조건에 맞는 공고가 없습니다. 조건을 넓혀 다시 확인해 주세요.</p>
              )}
            </section>
          </>
        )}

        {tab === '창업공간' && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">STARTUP SPACE</p>
                <h2>창업공간 플랫폼 등록센터 찾기</h2>
              </div>
              <p>주소와 제공 공간 수를 비교해 보세요.</p>
            </div>
            <div className="space-summary">
              <span>검색 결과</span>
              <strong className="tabular">{visibleSpaces.length.toLocaleString()}곳</strong>
              <p>센터별 입주 조건은 홈페이지 또는 해당 센터에 확인해 주세요.</p>
            </div>
            <div className="filters space-filters">
              <label>
                검색어
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="센터명·주소" />
              </label>
              <label>
                지역
                <select value={region} onChange={(event) => setRegion(event.target.value)}>
                  {regions.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label>
                센터 유형
                <select value={spaceType} onChange={(event) => setSpaceType(event.target.value)}>
                  {['전체 유형', ...Array.from(new Set(spaces.map((space) => space.type).filter(Boolean))).sort()].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            {loading ? (
              <p className="state">창업공간 정보를 불러오는 중입니다.</p>
            ) : visibleSpaces.length ? (
              <>
                <div className="space-grid">
                  {shownSpaces.map((space) => (
                    <SpaceCard key={space.id} space={space} />
                  ))}
                </div>
                {visibleSpaces.length > shownSpaces.length && (
                  <div className="more-row">
                    <button className="outline-button" onClick={() => setSpaceLimit((limit) => limit + PAGE_SIZE)}>
                      {visibleSpaces.length - shownSpaces.length}곳 더 보기
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p className="state">선택한 조건의 등록센터가 없습니다. 지역 또는 유형을 바꿔 확인해 주세요.</p>
            )}
          </section>
        )}

        {tab === '내 체크리스트' && (
          <section className="checklist-layout content-section">
            <div>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">MY APPLICATIONS</p>
                  <h2>북마크한 지원사업</h2>
                </div>
                <p>마감일 순으로 정렬됩니다. 이 브라우저에 저장됩니다.</p>
              </div>
              {bookmarks.length ? (
                <div className="saved-list">
                  {bookmarks.map((bookmark) => {
                    let data: Notice | null = null
                    try {
                      data = JSON.parse(bookmark.payload) as Notice
                    } catch {
                      data = null
                    }
                    return (
                      <article className="saved-item" key={bookmarkKey(bookmark.source, bookmark.noticeId)}>
                        <div>
                          <span className="source-badge">{bookmark.source}</span>
                          <h3>{bookmark.title}</h3>
                          <p>마감 {bookmark.deadline || '일정 확인'}</p>
                        </div>
                        <div className="saved-actions">
                          <button className="outline-button" onClick={() => data && setSelected(data)} disabled={!data}>
                            상세 보기
                          </button>
                          <button className="outline-button" onClick={() => removeSaved(bookmark.source, bookmark.noticeId)}>
                            삭제
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <p className="state">북마크한 공고가 없습니다. 공고 찾기에서 관심 공고를 저장해 보세요.</p>
              )}
            </div>
            <aside className="task-panel">
              <p className="eyebrow">PREPARATION</p>
              <h2>지원 준비 서류</h2>
              <p>체크한 항목은 이 기기에 저장됩니다.</p>
              <ul>
                {checklistItems.map((item) => (
                  <li key={item}>
                    <label>
                      <input type="checkbox" checked={Boolean(tasks[item])} onChange={() => toggleTask(item)} />
                      <span>{item}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </aside>
          </section>
        )}
      </main>

      <footer>
        <div className="container footer-inner">
          <p>출처: 중소벤처기업부 기업마당 · 창업진흥원 K-Startup · 창업공간플랫폼 (공공데이터포털 data.go.kr)</p>
          <p>정적 사이트(GitHub Pages) + Cloudflare Workers 프록시 · 북마크와 체크리스트는 이 브라우저에만 저장됩니다.</p>
        </div>
      </footer>

      <NoticeModal notice={selected} onClose={() => setSelected(null)} />
      <SettingsModal open={settingsOpen} current={normalizeProxyUrl(getProxyUrl())} envUrl={envProxyUrl()} onClose={() => setSettingsOpen(false)} onApply={applyProxy} onDisable={disableProxy} />
    </div>
  )
}
