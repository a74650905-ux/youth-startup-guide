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
import { compareNotices, daysUntil, groupSpaces, mapBusiness, mapKstartup, mapSpace, normalizeRows, NATIONWIDE_LABEL, Notice, NoticeStatus, relevanceScore, Space, SpaceGroup, StageKey, SupportType, todayISO } from './lib/models'
import { addBookmark, bookmarkKey, ProfileBook, readBookmarks, readChecklist, readProfile, readProfileBook, readSettlement, removeBookmark, sortBookmarks, writeChecklist, writeProfile, writeProfileBook, writeSettlement } from './lib/storage'
import { countEligibility, EligibilityResult, EMPTY_PROFILE, isProfileEmpty, judgeEligibility, UserProfile } from './lib/profile'
import { downloadIcs } from './lib/ics'
import { copyText, printTarget } from './lib/share'
import { NoticeCard } from './components/NoticeCard'
import { NoticeModal } from './components/NoticeModal'
import { ProfilePanel } from './components/ProfilePanel'
import { SettlementChecklist } from './components/SettlementChecklist'
import { SpaceCard } from './components/SpaceCard'
import { SpaceModal } from './components/SpaceModal'
import { WbizPanel } from './components/WbizPanel'
import { SettingsModal } from './components/SettingsModal'
import { StepDiagnosis } from './components/StepDiagnosis'
import { RoadmapPanel } from './components/RoadmapPanel'
import { BizPlanPanel } from './components/BizPlanPanel'
import { CautionBox, TipList } from './components/TipList'
import { APPLICATION_TIPS, ELIGIBILITY_TIPS, SETTLEMENT_TIPS, YOUTH_SCHOOL_CAUTION } from './lib/guides'

type Tab = '공고 찾기' | '연간 일정' | '사업계획서 도우미' | '창업공간' | '내 체크리스트'
type SourceKey = 'business' | 'kstartup' | 'spaces'
type DataMode = 'loading' | 'live' | 'partial' | 'fallback' | 'empty'

type DataStatus = {
  mode: DataMode
  live: SourceKey[]
  stale: SourceKey[]
  updatedAt: string
  snapshotAt: string
}

const stageOptions = ['전체 업력', '예비창업', '초기창업(3년 이내)', '도약기(3~7년)']
const statusOptions: { value: string; label: string }[] = [
  { value: '전체 상태', label: '전체 상태' },
  { value: '모집중', label: '모집중' },
  { value: '접수예정', label: '접수 예정' },
  { value: '상시접수', label: '상시접수' },
  { value: '마감', label: '마감' },
]
const sortOptions = ['관련도 우선', '마감 임박순', '지원 가능 우선', '이름순']
const supportOptions: ('' | SupportType)[] = ['', '사업화 자금', '융자/대출', '공간 입주', '교육/멘토링', '행사/네트워크', '기타']
const ages = ['전체 연령', '청년 (만 39세 이하)', '중장년 (만 40세 이상)']
const fields = ['전체 분야', '자금·금융', '사업화', 'R&D·기술', '교육·멘토링', '공간', '창업지원', '기타']
const checklistItems = ['사업계획서', '창업기업확인서', '주민등록초본 또는 연령 증빙', '사업자등록증(해당 시)', '발표 자료']
const PAGE_SIZE = 24

const stageKey = (option: string): StageKey | '' => (option === '예비창업' ? '예비창업' : option.startsWith('초기창업') ? '초기창업' : option.startsWith('도약기') ? '도약기' : '')
const hasText = (notice: Notice, expression: RegExp) => expression.test(`${notice.title} ${notice.target} ${notice.benefit} ${notice.body} ${notice.preferred}`)

const matchesStage = (notice: Notice, option: string) => {
  const key = stageKey(option)
  if (!key) return true
  if (notice.stages?.includes(key)) return true
  // 업력 표기가 없는 공고는 자격을 배제할 수 없으므로 함께 보여 준다.
  if (!notice.stages?.length) return true
  return false
}
const matchesAge = (notice: Notice, age: string) => {
  if (age === '전체 연령') return true
  if (age.startsWith('중장년')) return hasText(notice, /중장년|신중년|만.?4[0-9]세|만.?[5-6][0-9]세|연령\s*제한\s*없|전\s*연령/)
  return hasText(notice, /청년|만.?39세|만.?[1-3][0-9]세/)
}
const matchesStatus = (notice: Notice, option: string) => option === '전체 상태' || notice.status === (option as NoticeStatus)
const matchesSupport = (notice: Notice, option: string) => !option || notice.supportType === option
const matchesRegion = (notice: Notice, region: string) => region === '전국' || Boolean(notice.nationwide) || notice.region === region || Boolean(notice.regionTags?.includes(region))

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

const daysLeft = (deadline: string) => {
  if (!deadline) return Number.POSITIVE_INFINITY
  return daysUntil(deadline)
}

/** 복사·인쇄용 공고 한 줄 요약 */
const noticeLine = (notice: Notice, index: number) =>
  [
    `${index + 1}. ${notice.title}`,
    `   ${notice.source} · ${notice.agency} · ${notice.nationwide ? '전국(공통)' : notice.region}`,
    `   상태: ${notice.status}${notice.statusNote ? ` (${notice.statusNote})` : ''}${notice.deadline ? ` · 마감 ${notice.deadline}` : ''}`,
    notice.funding?.label ? `   지원 규모: ${notice.funding.label}${notice.funding.loan ? ' (상환 필요)' : ''}` : '',
    notice.link ? `   원문: ${notice.link}` : '',
  ]
    .filter(Boolean)
    .join('\n')

const eligibilityOrder = (level?: EligibilityResult['level'] | null) =>
  level === '지원 가능' ? 0 : level === '공고문 확인 필요' ? 1 : level === '요건 미충족' ? 2 : 3

type NoticeSectionProps = {
  title: string
  description?: string
  items: Notice[]
  limit: number
  onMore: () => void
  savedKeys: Set<string>
  onSave: (notice: Notice) => void
  onDetail: (notice: Notice) => void
  eligibilityById?: Map<string, EligibilityResult | null>
  emptyText?: string
}

function NoticeSection({ title, description, items, limit, onMore, savedKeys, onSave, onDetail, eligibilityById, emptyText }: NoticeSectionProps) {
  const shown = items.slice(0, limit)
  return (
    <section className="notice-section">
      <div className="notice-section-head">
        <div>
          <h3>
            {title} <span className="count tabular">{items.length.toLocaleString()}건</span>
          </h3>
          {description && <p>{description}</p>}
        </div>
      </div>
      {items.length ? (
        <>
          <div className="notice-grid">
            {shown.map((notice) => (
              <NoticeCard
                key={notice.id}
                notice={notice}
                saved={savedKeys.has(bookmarkKey(notice.source, notice.noticeId))}
                onSave={onSave}
                onDetail={onDetail}
                eligibility={eligibilityById?.get(notice.id) ?? null}
              />
            ))}
          </div>
          {items.length > shown.length && (
            <div className="more-row">
              <button className="outline-button" onClick={onMore}>
                {title} {items.length - shown.length}건 더 보기
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="state">{emptyText || '해당하는 공고가 없습니다.'}</p>
      )}
    </section>
  )
}

export default function App() {
  const [tab, setTab] = useState<Tab>('공고 찾기')
  const [notices, setNotices] = useState<Notice[]>([])
  const [spaces, setSpaces] = useState<Space[]>([])
  const [bookmarks, setBookmarks] = useState(() => sortBookmarks(readBookmarks()))
  const [tasks, setTasks] = useState<Record<string, boolean>>(() => readChecklist())
  const [settlementTasks, setSettlementTasks] = useState<Record<string, boolean>>(() => readSettlement())
  const [profileBook, setProfileBook] = useState<ProfileBook>(() => readProfileBook(readProfile<UserProfile>(EMPTY_PROFILE)))
  const [profile, setProfile] = useState<UserProfile>(() => {
    const legacy = readProfile<UserProfile>(EMPTY_PROFILE)
    const book = readProfileBook(legacy)
    const active = book.items.find((item) => item.id === book.activeId)
    return active ? active.profile : legacy
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<DataStatus>({ mode: 'loading', live: [], stale: [], updatedAt: '', snapshotAt: '' })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [stepOpen, setStepOpen] = useState(false)
  const [bizPlanNotice, setBizPlanNotice] = useState<Notice | null>(null)
  // 프로필에 지역이 있으면 첫 화면부터 그 지역 공고를 보여 준다(전국 목록에 파묻히지 않게).
  const [region, setRegion] = useState(() => (profile.sido ? profile.sido : '전국'))
  const [stage, setStage] = useState('전체 업력')
  const [age, setAge] = useState('전체 연령')
  const [field, setField] = useState('전체 분야')
  const [statusFilter, setStatusFilter] = useState('전체 상태')
  const [supportFilter, setSupportFilter] = useState<'' | SupportType>('')
  const [includeNationwide, setIncludeNationwide] = useState(true)
  // 조건을 넣어 둔 사용자는 '지원 가능'만 보고 시작한다.
  const [onlyEligible, setOnlyEligible] = useState(() => !isProfileEmpty(profile))
  // 조건을 넣어 둔 사용자는 내 업종과 무관한 공고(농업·축제 등)를 뒤로 보낸 순서로 시작한다.
  const [sortMode, setSortMode] = useState(() => (isProfileEmpty(profile) ? '마감 임박순' : '관련도 우선'))
  const [copyFeedback, setCopyFeedback] = useState('')
  const [spaceType, setSpaceType] = useState('전체 유형')
  const [noticeQuery, setNoticeQuery] = useState('')
  const [spaceQuery, setSpaceQuery] = useState('')
  const [selected, setSelected] = useState<Notice | null>(null)
  const [selectedSpace, setSelectedSpace] = useState<SpaceGroup | null>(null)
  const [localLimit, setLocalLimit] = useState(PAGE_SIZE)
  const [commonLimit, setCommonLimit] = useState(PAGE_SIZE)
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
    setLocalLimit(PAGE_SIZE)
    setCommonLimit(PAGE_SIZE)
  }, [region, stage, age, field, noticeQuery, tab, statusFilter, supportFilter, includeNationwide, onlyEligible, sortMode])

  useEffect(() => {
    setSpaceLimit(PAGE_SIZE)
  }, [region, spaceType, tab, spaceQuery])

  /** 창업공간 API는 같은 센터를 건물·호실 단위로 여러 행 내려 준다 → 센터 단위로 묶는다. */
  const spaceGroups = useMemo(() => groupSpaces(spaces), [spaces])

  const regions = useMemo(() => {
    const found = new Set<string>()
    notices.forEach((notice) => {
      if (notice.nationwide) return
      const tags = notice.regionTags?.length ? notice.regionTags : notice.region && notice.region !== NATIONWIDE_LABEL ? [notice.region] : []
      tags.forEach((tag) => found.add(tag))
    })
    spaceGroups.forEach((space) => space.region && found.add(space.region))
    const order = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']
    const sorted = [...found].sort((a, b) => {
      const left = order.indexOf(a)
      const right = order.indexOf(b)
      return (left === -1 ? 99 : left) - (right === -1 ? 99 : right)
    })
    return ['전국', ...sorted]
  }, [notices, spaceGroups])

  const keyword = noticeQuery.trim().toLowerCase()
  const spaceKeyword = spaceQuery.trim().toLowerCase()
  const schoolQuery = /사관학교/.test(keyword)

  /** 공고별 3단계 판정 — 필터보다 먼저 계산해야 '지원 가능만 보기'가 쓸 수 있다. */
  const eligibilityById = useMemo(() => {
    const map = new Map<string, EligibilityResult | null>()
    if (isProfileEmpty(profile)) return map
    notices.forEach((notice) => map.set(notice.id, judgeEligibility(notice, profile)))
    return map
  }, [notices, profile])

  const onlyEligibleActive = onlyEligible && !isProfileEmpty(profile) && eligibilityById.size > 0

  /** 필터를 모두 적용한 결과 (지역은 지역 한정/전국 공통을 나눠 그리므로 여기서는 '지역 관련'까지만 본다). */
  const matchedNotices = useMemo(
    () =>
      notices.filter(
        (notice) =>
          matchesRegion(notice, region) &&
          (field === '전체 분야' || notice.category === field) &&
          matchesStage(notice, stage) &&
          matchesAge(notice, age) &&
          matchesStatus(notice, statusFilter) &&
          matchesSupport(notice, supportFilter) &&
          (!onlyEligibleActive || eligibilityById.get(notice.id)?.level === '지원 가능') &&
          (!keyword || `${notice.title} ${notice.agency} ${notice.target} ${notice.body}`.toLowerCase().includes(keyword)),
      ),
    [notices, region, stage, age, field, statusFilter, supportFilter, keyword, onlyEligibleActive, eligibilityById],
  )

  const profileBlank = isProfileEmpty(profile)
  const sorter = useMemo(() => {
    if (sortMode === '이름순') return (a: Notice, b: Notice) => a.title.localeCompare(b.title, 'ko')
    if (sortMode === '지원 가능 우선')
      return (a: Notice, b: Notice) => {
        const diff = eligibilityOrder(eligibilityById.get(a.id)?.level) - eligibilityOrder(eligibilityById.get(b.id)?.level)
        return diff !== 0 ? diff : compareNotices(a, b)
      }
    if (sortMode === '관련도 우선')
      return (a: Notice, b: Notice) => {
        const diff = relevanceScore(b, profileBlank) - relevanceScore(a, profileBlank)
        return diff !== 0 ? diff : compareNotices(a, b)
      }
    return compareNotices
  }, [sortMode, eligibilityById, profileBlank])

  const localNotices = useMemo(() => matchedNotices.filter((notice) => !notice.nationwide).sort(sorter), [matchedNotices, sorter])
  const commonNotices = useMemo(() => matchedNotices.filter((notice) => notice.nationwide).sort(sorter), [matchedNotices, sorter])
  const allSorted = useMemo(() => [...matchedNotices].sort(sorter), [matchedNotices, sorter])
  const visibleCount = region === '전국' ? localNotices.length + commonNotices.length : localNotices.length + (includeNationwide ? commonNotices.length : 0)

  const visibleSpaces = useMemo(
    () =>
      spaceGroups.filter(
        (space) =>
          (region === '전국' || space.region === region) &&
          (spaceType === '전체 유형' || space.type === spaceType) &&
          (!spaceKeyword ||
            `${space.name} ${space.address} ${space.type} ${space.intro} ${space.places.map((place) => `${place.building} ${place.address}`).join(' ')}`
              .toLowerCase()
              .includes(spaceKeyword)),
      ),
    [spaceGroups, region, spaceType, spaceKeyword],
  )

  const savedKeys = useMemo(() => new Set(bookmarks.map((bookmark) => bookmarkKey(bookmark.source, bookmark.noticeId))), [bookmarks])

  const openNotices = notices.filter((notice) => notice.status === '모집중')
  const ongoingNotices = notices.filter((notice) => notice.status === '상시접수')
  const upcomingNotices = notices.filter((notice) => notice.status === '접수예정')
  const deadlineSoon = openNotices.filter((notice) => {
    const days = daysLeft(notice.deadline)
    return days >= 0 && days <= 7
  }).length
  const nationwideCount = notices.filter((notice) => notice.nationwide).length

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

  const toggleSettlement = (id: string) => {
    const next = { ...settlementTasks, [id]: !settlementTasks[id] }
    setSettlementTasks(next)
    writeSettlement(next)
  }

  const updateProfile = (patch: Partial<UserProfile>) => {
    const next = { ...profile, ...patch }
    setProfile(next)
    writeProfile(next)
  }

  /** 지금 조건을 이름 붙여 저장한다. 같은 이름이면 덮어쓴다. */
  const saveProfileAs = (name: string) => {
    const trimmed = name.trim().slice(0, 16)
    if (!trimmed || isProfileEmpty(profile)) return
    const existing = profileBook.items.find((item) => item.name === trimmed)
    const id = existing?.id || `profile-${Date.now().toString(36)}`
    const items = existing
      ? profileBook.items.map((item) => (item.id === id ? { ...item, name: trimmed, profile, updatedAt: Date.now() } : item))
      : [...profileBook.items, { id, name: trimmed, profile, updatedAt: Date.now() }]
    const next: ProfileBook = { activeId: id, items }
    setProfileBook(next)
    writeProfileBook(next)
    writeProfile(profile)
  }

  /** 저장한 프로필로 현재 조건을 바로 바꿔 본다. */
  const selectProfile = (id: string) => {
    const item = profileBook.items.find((entry) => entry.id === id)
    if (!item) return
    setProfile(item.profile)
    writeProfile(item.profile)
    const next: ProfileBook = { ...profileBook, activeId: id }
    setProfileBook(next)
    writeProfileBook(next)
  }

  const deleteProfile = (id: string) => {
    const next: ProfileBook = {
      activeId: profileBook.activeId === id ? '' : profileBook.activeId,
      items: profileBook.items.filter((item) => item.id !== id),
    }
    setProfileBook(next)
    writeProfileBook(next)
  }

  const resetProfile = () => {
    setProfile(EMPTY_PROFILE)
    writeProfile(EMPTY_PROFILE)
    const next: ProfileBook = { ...profileBook, activeId: '' }
    setProfileBook(next)
    writeProfileBook(next)
  }

  /** 프로필이 입력되어 있을 때만 공고별 3단계 판정을 만든다. */
  const eligibilityCounts = useMemo(() => countEligibility(notices.map((notice) => eligibilityById.get(notice.id) ?? null)), [notices, eligibilityById])

  /** 저장한 북마크를 공고 객체로 되살린 목록 (사업계획서·캘린더 내보내기에 쓴다) */
  const savedNotices = useMemo(
    () =>
      bookmarks.flatMap((bookmark) => {
        try {
          const parsed = JSON.parse(bookmark.payload) as Notice
          return parsed && parsed.title ? [parsed] : []
        } catch {
          return []
        }
      }),
    [bookmarks],
  )

  const applyProxy = (url: string) => {
    persistProxyUrl(url)
    void load()
  }

  /** 스텝형 진단 결과를 적용하고, 그 사람 기준으로 목록을 다시 좁힌다. */
  const applyDiagnosis = (draft: UserProfile) => {
    setProfile(draft)
    writeProfile(draft)
    if (draft.sido) setRegion(draft.sido)
    setOnlyEligible(true)
    setStepOpen(false)
    setTab('공고 찾기')
  }

  const openBizPlan = (notice: Notice) => {
    setBizPlanNotice(notice)
    setSelected(null)
    setTab('사업계획서 도우미')
  }

  const flash = (message: string) => {
    setCopyFeedback(message)
    window.setTimeout(() => setCopyFeedback(''), 2400)
  }

  /** 화면에 보이는 목록을 텍스트로 복사 */
  const copyNoticeList = async (items: Notice[], label: string) => {
    if (!items.length) return
    const text = [`${label} (${items.length}건)`, `기준: ${todayISO()} · 정부지원사업 창업 매칭`, '', ...items.map((notice, index) => noticeLine(notice, index))].join('\n')
    const ok = await copyText(text)
    flash(ok ? `${label} ${items.length}건을 복사했습니다.` : '복사에 실패했습니다. 브라우저 권한을 확인해 주세요.')
  }

  const exportIcs = (items: Notice[], filename: string) => {
    const ok = downloadIcs(items, todayISO(), filename)
    flash(ok ? '캘린더 파일(.ics)을 내려받았습니다. 열면 마감일과 3일 전 알림이 저장됩니다.' : '마감일이 있는 공고가 없어 캘린더 파일을 만들지 못했습니다.')
  }

  const searchRoadmapItem = (term: string) => {
    setNoticeQuery(term)
    setRegion('전국')
    setField('전체 분야')
    setStatusFilter('전체 상태')
    setSupportFilter('')
    setTab('공고 찾기')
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
    if (status.mode === 'live')
      return `기업마당 ${businessCount.toLocaleString()}건 · K-Startup ${kstartupCount.toLocaleString()}건 · 창업공간 ${spaceGroups.length.toLocaleString()}개 센터(등록 ${spaces.length.toLocaleString()}건)를 data.go.kr 에서 방금 받았습니다. (전국 공통 ${nationwideCount.toLocaleString()}건 포함)`
    if (status.mode === 'partial')
      return `실시간: ${status.live.map((key) => sourceName[key]).join(', ') || '없음'} / 저장 데이터: ${status.stale.map((key) => sourceName[key]).join(', ')}`
    if (status.mode === 'fallback')
      return `Worker 주소가 연결되지 않아 ${formatStamp(status.snapshotAt) || '미리 받아 둔'} 스냅숏으로 보여 줍니다. (기업마당 ${businessCount.toLocaleString()} · K-Startup ${kstartupCount.toLocaleString()} · 창업공간 ${spaceGroups.length.toLocaleString()}개 센터)`
    return '표시할 데이터가 없습니다. 데이터 연결 설정에서 Worker 주소를 넣어 주세요.'
  })()

  const showSplit = region !== '전국'

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#top">
            정부지원사업 <span>창업 매칭</span>
          </a>
          <nav aria-label="주요 메뉴">
            {(['공고 찾기', '연간 일정', '사업계획서 도우미', '창업공간', '내 체크리스트'] as Tab[]).map((item) => (
              <button key={item} className={tab === item ? 'nav-button active' : 'nav-button'} onClick={() => setTab(item)} aria-current={tab === item ? 'page' : undefined}>
                {item}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main id="top" className="container">
        <section className="hero">
          <h1>
            내 조건에 맞는 정부지원사업과
            <br />
            창업공간을 한 번에 찾으세요.
          </h1>
          <p>예비·기창업자, 소상공인, 중장년 누구나 기업마당·K-Startup 공고와 전국 창업공간 등록센터를 한 화면에서 비교합니다. 모집중(마감 임박순) → 접수 예정 → 상시접수 → 마감 순으로 정렬됩니다.</p>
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
            <strong className="tabular">{openNotices.length.toLocaleString()}</strong>
          </div>
          <div>
            <span>상시접수</span>
            <strong className="tabular">{ongoingNotices.length.toLocaleString()}</strong>
          </div>
          <div>
            <span>접수 예정</span>
            <strong className="tabular">{upcomingNotices.length.toLocaleString()}</strong>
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
            <strong className="tabular">{spaceGroups.length.toLocaleString()}</strong>
            <em className="kpi-note">센터 기준 · 공간 {spaces.reduce((sum, space) => sum + (Number.parseInt(space.count, 10) || 0), 0).toLocaleString()}개</em>
          </div>
        </section>

        {tab === '공고 찾기' && (
          <>
            <ProfilePanel
              profile={profile}
              counts={eligibilityCounts}
              profiles={profileBook.items}
              activeProfileId={profileBook.activeId}
              onChange={updateProfile}
              onReset={resetProfile}
              onSaveProfile={saveProfileAs}
              onSelectProfile={selectProfile}
              onDeleteProfile={deleteProfile}
              onOpenStep={() => setStepOpen(true)}
            />
            <section className="filter-panel">
              <div className="section-heading">
                <div>
                  <h2>내 조건으로 공고 찾기</h2>
                </div>
                <span className="tabular">{visibleCount.toLocaleString()}건 매칭</span>
              </div>
              <div className="filters">
                <label>
                  검색어
                  <input type="search" className="notice-search" value={noticeQuery} onChange={(event) => setNoticeQuery(event.target.value)} placeholder="공고명·기관·키워드" />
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
                  모집 상태
                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    {statusOptions.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  지원 성격
                  <select value={supportFilter} onChange={(event) => setSupportFilter(event.target.value as '' | SupportType)}>
                    {supportOptions.map((item) => (
                      <option key={item || 'all'} value={item}>
                        {item || '전체 성격'}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  창업 업력
                  <select value={stage} onChange={(event) => setStage(event.target.value)}>
                    {stageOptions.map((item) => (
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
                <label>
                  정렬
                  <select value={sortMode} onChange={(event) => setSortMode(event.target.value)}>
                    {sortOptions.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="filter-toggle">
                <input
                  type="checkbox"
                  checked={onlyEligibleActive}
                  disabled={isProfileEmpty(profile)}
                  onChange={(event) => setOnlyEligible(event.target.checked)}
                />
                <span>
                  내 조건 지원 가능만 보기
                  {onlyEligibleActive && <strong className="tabular"> {visibleCount.toLocaleString()}건</strong>}
                  <em>
                    {isProfileEmpty(profile)
                      ? '위에서 내 조건을 먼저 입력하면 켤 수 있습니다.'
                      : '요건 미충족·공고문 확인 필요 공고를 숨기고, 명시된 기준을 모두 통과한 공고만 보여 줍니다.'}
                  </em>
                </span>
              </label>
              <p className="filter-hint">‘모집중’은 마감일이 남은 공고, ‘접수 예정’은 아직 접수가 시작되지 않은 공고, ‘상시접수’는 예산 소진 시·선착순·상시 접수처럼 날짜가 아닌 문구로 접수하는 공고입니다. 업력 표기가 없는 공고는 자격을 배제할 수 없어 업력 필터를 골라도 ‘업력 미표기’로 함께 나옵니다. ‘관련도 우선’은 자격 판정과 별개로, 내 조건과 무관한 업종(농업·축제 등) 공고를 목록 뒤로 보내는 정렬입니다.</p>
              <details className="guide-box">
                <summary>신청 전 꼭 확인하세요 — 나이·거주지·재직 여부 함정</summary>
                <TipList tips={ELIGIBILITY_TIPS} />
                <p className="detail-note">실제 자격은 공고 원문이 기준입니다. 조건이 애매하면 접수 전에 소관 기관에 전화로 확인하세요.</p>
              </details>
              {showSplit && (
                <label className="toggle-row">                  <input type="checkbox" checked={includeNationwide} onChange={(event) => setIncludeNationwide(event.target.checked)} />
                  <span>
                    전국 공통 공고 포함 <strong className="tabular">{commonNotices.length.toLocaleString()}건</strong>
                    <em>지역과 무관하게 전국에서 신청할 수 있는 공고입니다. 끄면 {region} 한정 공고만 봅니다.</em>
                  </span>
                </label>
              )}
            </section>

            <section className="content-section">
              <div className="section-heading">
                <div>
                  <h2>맞춤 지원사업</h2>
                  <p>모집중(마감 임박순) → 접수 예정 → 상시접수 → 마감(최근 마감순) 순서입니다.</p>
                </div>
                <div className="list-tools no-print">
                  <button className="outline-button" onClick={() => void copyNoticeList(allSorted, '맞춤 지원사업')} disabled={!allSorted.length}>
                    목록 복사
                  </button>
                  <button className="outline-button" onClick={() => printTarget('notices')} disabled={!visibleCount}>
                    인쇄·PDF
                  </button>
                </div>
              </div>
              {copyFeedback && (
                <p className="copy-feedback" role="status">
                  {copyFeedback}
                </p>
              )}
              {schoolQuery && <div className="caution-wrap"><CautionBox {...YOUTH_SCHOOL_CAUTION} /></div>}
              {loading ? (
                <p className="state">최신 지원사업 정보를 불러오는 중입니다.</p>
              ) : !visibleCount ? (
                <p className="state">
                  {onlyEligibleActive
                    ? '내 조건으로 ‘지원 가능’ 판정을 받은 공고가 없습니다. ‘내 조건 지원 가능만 보기’를 끄거나 조건·지역을 넓혀 보세요.'
                    : '선택한 조건에 맞는 공고가 없습니다. 조건을 넓혀 다시 확인해 주세요.'}
                </p>
              ) : showSplit ? (
                <>
                  <NoticeSection
                    title={`${region} 지역 한정 공고`}
                    description={`${region}에서만 신청할 수 있는 공고입니다.`}
                    items={localNotices}
                    limit={localLimit}
                    onMore={() => setLocalLimit((limit) => limit + PAGE_SIZE)}
                    savedKeys={savedKeys}
                    onSave={toggleBookmark}
                    onDetail={setSelected}
                    eligibilityById={eligibilityById}
                    emptyText={`${region} 한정 공고가 없습니다. 아래 전국 공통 공고를 확인해 보세요.`}
                  />
                  {includeNationwide && (
                    <NoticeSection
                      title="전국 공통 공고"
                      description="지역 조건 없이 전국에서 신청할 수 있는 공고입니다."
                      items={commonNotices}
                      limit={commonLimit}
                      onMore={() => setCommonLimit((limit) => limit + PAGE_SIZE)}
                      savedKeys={savedKeys}
                      onSave={toggleBookmark}
                      onDetail={setSelected}
                      eligibilityById={eligibilityById}
                    />
                  )}
                </>
              ) : (
                <NoticeSection
                  title="전체 공고"
                  description="모집중 공고가 먼저 나옵니다. 지역을 고르면 지역 한정 공고와 전국 공통 공고를 나눠서 볼 수 있습니다."
                  items={allSorted}
                  limit={localLimit}
                  onMore={() => setLocalLimit((limit) => limit + PAGE_SIZE)}
                  savedKeys={savedKeys}
                  onSave={toggleBookmark}
                  onDetail={setSelected}
                  eligibilityById={eligibilityById}
                />
              )}
            </section>
          </>
        )}

        {tab === '연간 일정' && <RoadmapPanel onSearch={searchRoadmapItem} />}

        {tab === '사업계획서 도우미' && (
          <BizPlanPanel
            notices={notices}
            savedNotices={savedNotices}
            profile={profile}
            presetNotice={bizPlanNotice}
            onPresetConsumed={() => setBizPlanNotice(null)}
            onGoNotice={() => setTab('공고 찾기')}
          />
        )}

        {tab === '창업공간' && (
          <section className="content-section">
            <div className="section-heading">
              <div>
                <h2>창업공간 플랫폼 등록센터 찾기</h2>
              </div>
              <p>주소·공간 수·문의처를 비교해 보세요.</p>
            </div>
            <div className="space-summary">
              <span>검색 결과</span>
              <strong className="tabular">{visibleSpaces.length.toLocaleString()}곳</strong>
              <p>같은 센터가 건물·호실 단위로 여러 건 등록된 경우 센터 1곳으로 묶어 보여 줍니다. 입주 조건과 신청 절차는 센터마다 다르니 카드의 상세 보기에서 문의처·건물 목록을 확인하고, 확정 전 센터에 한 번 더 문의해 주세요.</p>
            </div>
            <WbizPanel region={region} />
            <div className="filters space-filters">
              <label>
                검색어
                <input type="search" className="space-search" value={spaceQuery} onChange={(event) => setSpaceQuery(event.target.value)} placeholder="센터명·주소" />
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
                  {['전체 유형', ...Array.from(new Set(spaceGroups.map((space) => space.type).filter(Boolean))).sort()].map((item) => (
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
                  {visibleSpaces.slice(0, spaceLimit).map((space) => (
                    <SpaceCard key={space.id} space={space} onDetail={setSelectedSpace} />
                  ))}
                </div>
                {visibleSpaces.length > spaceLimit && (
                  <div className="more-row">
                    <button className="outline-button" onClick={() => setSpaceLimit((limit) => limit + PAGE_SIZE)}>
                      {visibleSpaces.length - spaceLimit}곳 더 보기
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
          <>
            <section className="checklist-layout content-section">
            <div>
              <div className="section-heading">
                <div>
                  <h2>북마크한 지원사업</h2>
                </div>
                <p>마감일 순으로 정렬됩니다. 이 브라우저에 저장됩니다.</p>
              </div>
              <div className="list-tools no-print">
                <button className="outline-button" onClick={() => void copyNoticeList(savedNotices, '북마크한 지원사업')} disabled={!savedNotices.length}>
                  목록 복사
                </button>
                <button className="outline-button" onClick={() => exportIcs(savedNotices, 'youth-startup-bookmarks.ics')} disabled={!savedNotices.length}>
                  마감일 캘린더(.ics)
                </button>
                <button className="outline-button" onClick={() => printTarget('page')}>
                  인쇄·PDF
                </button>
              </div>
              {copyFeedback && (
                <p className="copy-feedback" role="status">
                  {copyFeedback}
                </p>
              )}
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
                          <p>마감 {bookmark.deadline || (data?.statusNote ?? '일정 확인')}</p>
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
              <div className="aside-guide">
                <h3>접수·마감 주의</h3>
                <TipList tips={APPLICATION_TIPS} />
              </div>
              <div className="aside-guide">
                <h3>합격 후 집행·정산</h3>
                <TipList tips={SETTLEMENT_TIPS} />
              </div>
              <div className="aside-guide">
                <h3>자격 요건 확인</h3>
                <TipList tips={ELIGIBILITY_TIPS} />
              </div>
            </aside>
          </section>
            <SettlementChecklist tasks={settlementTasks} onToggle={toggleSettlement} />
            <div className="list-tools no-print checklist-tools">
              <button className="outline-button" onClick={() => void copyNoticeList(savedNotices, '합격 준비 목록')} disabled={!savedNotices.length}>
                준비 목록 복사
              </button>
              <button className="outline-button" onClick={() => printTarget('page')}>
                체크리스트 인쇄·PDF
              </button>
            </div>
          </>
        )}
      </main>

      <footer>
        <div className="container footer-inner">
          <p>출처: 중소벤처기업부 기업마당 · 창업진흥원 K-Startup · 창업공간플랫폼 (공공데이터포털 data.go.kr)</p>
          <p>정적 사이트(GitHub Pages) + Cloudflare Workers 프록시 · 북마크와 체크리스트는 이 브라우저에만 저장됩니다.</p>
        </div>
      </footer>

      <NoticeModal
        notice={selected}
        eligibility={selected ? eligibilityById.get(selected.id) ?? null : null}
        onClose={() => setSelected(null)}
        onIcs={(notice) => exportIcs([notice], `youth-startup-${notice.noticeId}.ics`)}
        onPlan={openBizPlan}
      />
      <SpaceModal space={selectedSpace} onClose={() => setSelectedSpace(null)} />
      <StepDiagnosis open={stepOpen} profile={profile} onClose={() => setStepOpen(false)} onApply={applyDiagnosis} />
      <SettingsModal open={settingsOpen} current={normalizeProxyUrl(getProxyUrl())} envUrl={envProxyUrl()} onClose={() => setSettingsOpen(false)} onApply={applyProxy} onDisable={disableProxy} />
    </div>
  )
}
