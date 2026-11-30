export type NoticeStatus = '모집중' | '접수예정' | '상시접수' | '일정확인' | '마감'
export type SupportType = '사업화 자금' | '융자/대출' | '공간 입주' | '교육/멘토링' | '행사/네트워크' | '기타'
export type StageKey = '예비창업' | '초기창업' | '도약기'

export type Notice = {
  id: string
  source: '기업마당' | 'K-Startup'
  noticeId: string
  title: string
  /** 지역 필터에 쓰는 대표 지역. 전국 단위 공고는 `전국(공통)` */
  region: string
  /** 17개 시·도 태그에서 실제로 걸린 지역들 */
  regionTags: string[]
  /** 지역 태그가 10개 이상이거나 전국 키워드가 있는 공고 */
  nationwide: boolean
  category: string
  /** 지원 성격(사업화 자금·융자/대출·공간 입주·교육/멘토링·행사/네트워크) */
  supportType: SupportType
  target: string
  benefit: string
  preferred: string
  /** 종료일(YYYY-MM-DD). 문구형 접수는 빈 문자열 */
  deadline: string
  /** 접수 시작일(YYYY-MM-DD). 시작일이 없으면 빈 문자열 */
  startDate: string
  period: string
  /** 정규화한 모집 상태 */
  status: NoticeStatus
  /** 상태 부연 (예: 예산 소진 시까지) */
  statusNote: string
  /** 업력 기준 태그 */
  stages: StageKey[]
  /** 청년창업사관학교 관련 공고 (조건·존치 여부 유의) */
  youthSchool: boolean
  body: string
  agency: string
  department: string
  integratedName: string
  link: string
  recruitmentStatus: string
  contact: string
  applyMethod: string
  hashTags: string
  /** 지원 규모·자부담·상환 여부 (지원금액 파싱 결과) */
  funding: FundingInfo
  /** 신청 제외 대상 원문 문구 */
  exclusion: string
  /** 선착순·예산 소진 접수 공고 */
  firstCome: boolean
  /** 중복 수행(다른 창업사업화 선정 이력) 제한 문구가 있는 공고 */
  dupRestricted: boolean
  /** 첨부 공고문 파일 이름 목록 */
  attachments: string[]
  /** 온라인 신청 바로가기 주소 */
  applyUrl: string
}

export type FundingInfo = {
  /** '최대 1억원' 처럼 사람이 읽는 지원 규모 (없으면 '') */
  amount: string
  /** '최대 50%' 지원 비율 (없으면 '') */
  ratio: string
  /** '자부담 30%' (없으면 '') */
  selfPay: string
  /** 상환(융자·대출) 필요 여부 */
  loan: boolean
  /** 카드에 한 줄로 보여 줄 요약 */
  label: string
}

export type Space = {
  id: string
  name: string
  type: string
  region: string
  address: string
  count: string
  intro: string
  homepage: string
  building: string
  postalCode: string
  latitude: string
  longitude: string
  buildingId: string
}

/** 같은 센터(센터명 + 시·도)의 건물·호실 행을 하나로 묶은 카드 단위. */
export type SpaceGroup = {
  id: string
  name: string
  type: string
  region: string
  address: string
  postalCode: string
  homepage: string
  intro: string
  latitude: string
  longitude: string
  /** 제공 공간 수 합계 */
  count: number
  /** 공간 수 정보가 하나도 없는 경우 true */
  countMissing: boolean
  /** 건물·호실 목록 */
  places: { building: string; address: string; count: string }[]
}

type DataRow = Record<string, unknown>

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : value === null || value === undefined ? '' : String(value).trim())

export const stripHtml = (value = '') =>
  value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()

/* ────────────────────────── 지역 분류 ────────────────────────── */

export const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'] as const

export const NATIONWIDE_LABEL = '전국(공통)'

const REGION_PATTERNS: Record<string, RegExp> = {
  서울: /서울/,
  부산: /부산/,
  대구: /대구/,
  인천: /인천/,
  광주: /광주/,
  대전: /대전/,
  울산: /울산/,
  세종: /세종/,
  경기: /경기/,
  강원: /강원/,
  충북: /충북|충청북도/,
  충남: /충남|충청남도/,
  전북: /전북|전라북도/,
  전남: /전남|전라남도/,
  경북: /경북|경상북도/,
  경남: /경남|경상남도/,
  제주: /제주/,
}

/** 값 하나(해시태그 토큰·기관명·제목)에서 걸리는 지역들. `전남광주` 는 두 지역으로 나눈다. */
export const regionsInText = (value = ''): string[] => {
  const compact = value.replace(/\s+/g, '')
  if (!compact) return []
  const found: string[] = []
  if (/전남광주/.test(compact)) found.push('전남', '광주')
  for (const region of REGIONS) {
    if (found.includes(region)) continue
    if (REGION_PATTERNS[region]?.test(compact)) found.push(region)
  }
  return found
}

const NATIONWIDE_PATTERN = /전국|전\s*지역|전지역|온라인\s*전체/

type RegionResult = { region: string; regionTags: string[]; nationwide: boolean }

/**
 * 지역 판정.
 * 기업마당 전국 공고는 17개 시·도 해시태그가 전부 붙어 있어서
 * 첫 번째 태그(서울 등)를 대표 지역으로 쓰면 지역 공고와 뒤섞인다.
 * → 해시태그 지역이 10개 이상이거나 전국 키워드가 있으면 `전국(공통)`.
 */
export const resolveRegion = ({ title = '', agency = '', hashTags = '', regionHint = '' }: { title?: string; agency?: string; hashTags?: string; regionHint?: string }): RegionResult => {
  const tokens = hashTags
    .split(/[,#|/\n]+/)
    .map((token) => token.trim())
    .filter(Boolean)

  const tagRegions = new Set<string>()
  tokens.forEach((token) => regionsInText(token).forEach((region) => tagRegions.add(region)))

  const bracket = title.match(/^\s*[[(（]\s*([^\])）]+)\s*[\])）]/)?.[1] || ''
  const titleRegions = regionsInText(bracket)
  const agencyRegions = regionsInText(agency)
  const hintRegions = regionsInText(regionHint)

  const nationwide = tagRegions.size >= 10 || NATIONWIDE_PATTERN.test(hashTags) || NATIONWIDE_PATTERN.test(bracket) || /^전국$/.test(regionHint.trim())

  if (nationwide) {
    return { region: NATIONWIDE_LABEL, regionTags: [...tagRegions], nationwide: true }
  }

  const regionTags = [...new Set([...titleRegions, ...agencyRegions, ...hintRegions, ...tagRegions])]
  if (regionTags.length) {
    const fromText = titleRegions[0] || agencyRegions[0] || hintRegions[0]
    const mergedOnly = !fromText && regionTags.length === 2 && regionTags.includes('전남') && regionTags.includes('광주')
    const primary = mergedOnly ? '전남·광주' : fromText || REGIONS.find((region) => tagRegions.has(region)) || regionTags[0]
    return { region: primary, regionTags, nationwide: false }
  }
  // 지역 정보가 전혀 없으면 지역 한정이라고 단정하지 않고 전국 공통으로 둔다.
  return { region: NATIONWIDE_LABEL, regionTags: [], nationwide: true }
}

/* ────────────────────────── 접수 마감 판정 ────────────────────────── */

const pad2 = (value: string) => value.padStart(2, '0')

const RANGE_PATTERN = /(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?\s*(?:~|∼|-|–|부터|에서)\s*(?:(20\d{2})\s*[.\-/년]\s*)?(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/

const fullDates = (value = ''): string[] => {
  const out: string[] = []
  const pattern = /(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g
  let match
  while ((match = pattern.exec(value)) !== null) {
    out.push(`${match[1]}-${pad2(match[2])}-${pad2(match[3])}`)
  }
  return out
}

/** 신청 기간 문자열에서 종료일(YYYY-MM-DD)을 뽑는다. 문구형이면 ''. */
export const deadlineFromPeriod = (period = ''): string => {
  const range = period.match(RANGE_PATTERN)
  if (range) {
    let year = Number(range[4] || range[1])
    const startMonth = Number(range[2])
    const endMonth = Number(range[5])
    if (!range[4] && endMonth < startMonth) year += 1
    return `${year}-${pad2(range[5])}-${pad2(range[6])}`
  }
  const dates = fullDates(period)
  if (dates.length) return dates[dates.length - 1]
  const compact = period.replace(/\D/g, '')
  if (compact.length >= 8 && /^20\d{6}/.test(compact)) return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`
  return ''
}

/** 신청 기간 문자열에서 시작일(YYYY-MM-DD)을 뽑는다. 시작일이 없으면 ''. */
export const startDateFromPeriod = (period = ''): string => {
  const range = period.match(RANGE_PATTERN)
  if (range) return `${range[1]}-${pad2(range[2])}-${pad2(range[3])}`
  const dates = fullDates(period)
  return dates.length > 1 ? dates[0] : ''
}

const ONGOING_WORDS = /상시|수시|연중|예산\s*소진|소진\s*시|선착순|모집\s*완료|모집\s*마감|마감\s*시|조기\s*마감|마감\s*까지/
const VARY_WORDS = /(사업|차수|지원\s*분야|지원\s*내용|세부\s*사업|분야)별\s*상이|상이함/

const noteFromPeriod = (period = ''): string => {
  if (/예산\s*소진|소진\s*시/.test(period)) return '예산 소진 시까지'
  if (/선착순/.test(period)) return '선착순 접수'
  if (VARY_WORDS.test(period)) return '사업별 상이'
  if (/모집\s*완료|모집\s*마감|마감\s*시|조기\s*마감/.test(period)) return '모집 완료 시까지'
  if (/상시/.test(period)) return '상시 접수'
  if (/수시|연중/.test(period)) return '수시 접수'
  return period.trim()
}

export const todayISO = () => {
  // 공고는 한국 시간 기준. 기기·서버 시간대가 달라도 KST 날짜를 쓴다.
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted
  } catch {
    /* Intl 미지원 환경은 아래 로컬 날짜로 */
  }
  const now = new Date()
  return `${now.getFullYear()}-${pad2(String(now.getMonth() + 1))}-${pad2(String(now.getDate()))}`
}

/**
 * 마감일까지 남은 일수(순수 날짜 차이, KST 기준).
 * 시각을 섞으면 오늘 마감이 D-1 로 밀리므로 자정끼리 뺀다.
 * → 오늘 마감 = 0(D-Day), 내일 마감 = 1(D-1), 이미 지난 날짜 = 음수.
 */
export const daysUntil = (deadline: string, today = todayISO()): number => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return Number.POSITIVE_INFINITY
  const [year, month, day] = deadline.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(ty, tm - 1, td)) / 86400000)
}

type StatusInput = { period?: string; endDate?: string; startDate?: string; apiClosed?: boolean }

type StatusResult = { status: NoticeStatus; statusNote: string; deadline: string; startDate: string }

/**
 * 모집 상태 판정: API 마감 표시 → **접수 시작 전(접수 예정)** → 날짜 → 문구형(상시접수) → 일정 확인.
 * 시작일을 함께 보지 않으면 12/20 접수 공고가 오늘 '모집중'으로 잘못 뜬다.
 */
export const resolveStatus = ({ period = '', endDate = '', startDate = '', apiClosed = false }: StatusInput): StatusResult => {
  const today = todayISO()
  const deadline = endDate || deadlineFromPeriod(period)
  const start = startDate || startDateFromPeriod(period)
  if (apiClosed) return { status: '마감', statusNote: '모집 마감', deadline, startDate: start }
  if (start && start > today) {
    return { status: '접수예정', statusNote: `접수 시작 D-${daysUntil(start, today)}`, deadline, startDate: start }
  }
  if (deadline) {
    const note = ONGOING_WORDS.test(period) && !/20\d{2}/.test(period) ? noteFromPeriod(period) : ''
    return deadline >= today
      ? { status: '모집중', statusNote: note, deadline, startDate: start }
      : { status: '마감', statusNote: '기간 종료', deadline, startDate: start }
  }
  if (ONGOING_WORDS.test(period)) return { status: '상시접수', statusNote: noteFromPeriod(period), deadline: '', startDate: start }
  if (VARY_WORDS.test(period)) return { status: '일정확인', statusNote: noteFromPeriod(period), deadline: '', startDate: start }
  return { status: '일정확인', statusNote: period.trim() || '공고문 확인', deadline: '', startDate: start }
}

/**
 * 첫 화면 관련도 점수 — 내 조건과 무관한 업종(농업·축제·전통시장 등) 공고를 뒤로 보낸다.
 * 자격 판정은 건드리지 않고 '순서'만 바꾼다(숨기지 않는다).
 * 프로필이 비어 있으면 모두 0 → 기존 마감 임박순과 같다.
 */
const RELEVANT_TERMS = /창업|사업화|스타트업|소상공인|벤처|중소기업|기업|자금|융자|보조금|바우처|R&D|기술개발|입주|멘토링|투자/
const OFF_TOPIC_TERMS = /농업|농가|농산물|농업인|비료|농약|축산|수산|어업|임업|임산물|축제|부스|마을|관광|전통시장|장터|체험|귀농|어촌/

export const relevanceScore = (notice: Notice, profileEmpty: boolean): number => {
  if (profileEmpty) return 0
  const text = `${notice.title} ${notice.category} ${notice.supportType} ${notice.target}`
  let score = 0
  if (RELEVANT_TERMS.test(text)) score += 2
  if (notice.supportType === '사업화 자금' || notice.supportType === '융자/대출') score += 1
  if (notice.stages?.length) score += 1
  if (OFF_TOPIC_TERMS.test(text)) score -= 4
  return score
}

export const statusRank: Record<NoticeStatus, number> = { 모집중: 0, 접수예정: 1, 상시접수: 2, 일정확인: 3, 마감: 4 }

/** 모집중(마감 임박순) → 상시접수 → 일정확인 → 마감(최근 마감순) */
export const compareNotices = (a: Notice, b: Notice) => {
  const rankDiff = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9)
  if (rankDiff !== 0) return rankDiff
  if (a.status === '마감') {
    if (a.deadline !== b.deadline) return b.deadline.localeCompare(a.deadline)
    return a.title.localeCompare(b.title, 'ko')
  }
  if (a.status === '모집중' && a.deadline !== b.deadline) return a.deadline.localeCompare(b.deadline)
  // 접수 예정은 '시작이 가까운 순'으로 보여 준다.
  if (a.status === '접수예정') {
    const left = a.startDate || '9999-12-31'
    const right = b.startDate || '9999-12-31'
    if (left !== right) return left.localeCompare(right)
  }
  return a.title.localeCompare(b.title, 'ko')
}

/* ────────────────────────── 지원 규모·자부담·상환 ────────────────────────── */

const EMPTY_FUNDING: FundingInfo = { amount: '', ratio: '', selfPay: '', loan: false, label: '' }

const formatEok = (value: number) => {
  const eok = Math.floor(value)
  const man = Math.round((value - eok) * 10000)
  if (eok && man) return `${eok}억 ${man.toLocaleString('ko-KR')}만원`
  if (eok) return `${eok}억원`
  return `${man.toLocaleString('ko-KR')}만원`
}

/**
 * 지원 규모 문장에서 금액·지원 비율·자부담을 뽑는다.
 * 예) "개소당 3억원 이내(50% 지원)" → amount '최대 3억원', ratio '최대 50%'
 *     "자부담 30%" → selfPay '자부담 30%'
 */
export const parseFunding = (input = '', loan = false): FundingInfo => {
  const text = stripHtml(input)
  if (!text) return { ...EMPTY_FUNDING, loan }

  let amount = ''
  const amountPattern = /([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,4}(?:\.[0-9])?)\s*(억|천만|백만|만)\s*원?/g
  let match: RegExpExecArray | null
  while ((match = amountPattern.exec(text)) !== null) {
    // 나이·비율 문장(18세 이상, 3년 미만)은 금액이 아니다.
    const before = text.slice(Math.max(0, match.index - 14), match.index)
    if (/세\s*(?:이상|미만|이하)?\s*$/.test(before) || /년\s*$/.test(before)) continue
    const value = Number(match[1].replace(/,/g, ''))
    if (!Number.isFinite(value) || value <= 0) continue
    const unit = match[2]
    const formatted = unit === '억' ? formatEok(value) : `${Math.round(value * (unit === '천만' ? 1000 : unit === '백만' ? 100 : 1)).toLocaleString('ko-KR')}만원`
    amount = /최대|최고|한도/.test(before) ? `최대 ${formatted}` : formatted
    break
  }

  let selfPay = ''
  const selfPayMatch = /자부담[^\d%\n]{0,14}(\d{1,3})\s*%/.exec(text)
  if (selfPayMatch) selfPay = `자부담 ${selfPayMatch[1]}%`

  let ratio = ''
  const ratioPattern = /(\d{1,3})\s*%\s*(?:이내|한도|까지)?/g
  while ((match = ratioPattern.exec(text)) !== null) {
    const before = text.slice(Math.max(0, match.index - 10), match.index)
    if (/자부담/.test(before)) continue
    const value = Number(match[1])
    if (value <= 0 || value > 100) continue
    ratio = /최대|최고|한도/.test(before) ? `최대 ${value}%` : `${value}%`
    break
  }

  const label = [amount, ratio, selfPay].filter(Boolean).join(' · ')
  return { amount, ratio, selfPay, loan, label }
}

/** 선착순·예산 소진 접수 공고인지 */
export const detectFirstCome = (value = '') => /선착순|예산\s*소진|소진\s*시\s*(?:까지|마감)|조기\s*마감\s*될\s*수/.test(value)

/** 다른 창업사업화 지원사업 선정 이력으로 신청이 제한되는 공고인지 */
export const detectDupRestricted = (value = '') =>
  /중복\s*(?:수행|지원|참여|수혜)\s*(?:제한|불가|금지)|창업사업화\s*지원사업[^。\n]{0,40}수행\s*중|이미\s*선정[^。\n]{0,20}(?:제외|신청\s*불가)|수행\s*중인\s*자[^。\n]{0,10}(?:제외|신청\s*불가)/.test(value)

/** 본문에서 '신청 제외 대상' 문장을 찾아낸다(API에 제외 대상 필드가 없을 때). */
const extractExclusion = (apiValue = '', body = ''): string => {
  const direct = apiValue.replace(/^none$/i, '').trim()
  if (direct) return direct.length > 320 ? `${direct.slice(0, 320)}…` : direct
  const sentences = stripHtml(body).split(/(?<=[.。!?])\s+|\n+/)
  const found = sentences.filter((sentence) => /제외\s*(?:대상|자|업종|사업)|지원\s*제외|신청할\s*수\s*없|참여\s*제한/.test(sentence))
  if (!found.length) return ''
  const joined = found.slice(0, 3).join(' ').trim()
  return joined.length > 320 ? `${joined.slice(0, 320)}…` : joined
}

const ATTACHMENT_SPLIT = /[@;|\n]+/

/** 기업마당 fileNm('@' 구분) · printFileNm 을 첨부 목록으로 만든다. */
const parseAttachments = (printFileNm = '', fileNm = ''): string[] => {
  const names = [printFileNm, ...String(fileNm).split(ATTACHMENT_SPLIT)]
    .map((name) => name.replace(/^none$/i, '').trim())
    .filter(Boolean)
  return [...new Set(names)]
}

/* ────────────────────────── 분야·성격·업력 ────────────────────────── */

/**
 * 지원 분야 분류. 공고 제목·해시태그·본문을 함께 보고 고른다.
 * 기업마당의 `pldirSportRealmLclasCodeNm` 은 대부분 "창업" 하나뿐이라
 * 그것만 쓰면 모든 카드가 같은 분야로 몰린다.
 */
const categoryFromText = (value = '') => {
  if (/R&D|연구개발|기술개발|특허|실증|시제품|AI|인공지능|바이오|로봇/.test(value)) return 'R&D·기술'
  if (/자금|금융|융자|보증|투자|정책자금|펀드|보조금|지원금|사업비/.test(value)) return '자금·금융'
  if (/교육|멘토링|컨설팅|아카데미|캠프|역량|강좌|연수/.test(value)) return '교육·멘토링'
  if (/입주|공간|센터|보육|오피스|메이커|팩토리/.test(value)) return '공간'
  if (/수출|판로|마케팅|홍보|전시|박람회|유통|사업화|경영|디지털|브랜딩/.test(value)) return '사업화'
  if (/창업/.test(value)) return '창업지원'
  return '기타'
}

/**
 * 지원 성격(무엇을 주는 공고인지) 분류.
 * 제목에 있는 키워드를 3점, 본문 키워드를 1점으로 보고 가장 높은 성격을 고른다.
 * 예) 본문에 "입주기업 대상 멘토링"이 있어도 제목이 "멘토링 지원사업"이면 교육/멘토링으로 분류한다.
 * 동점이면 아래 배열 순서(융자 → 교육/멘토링 → 공간 입주 → 행사 → 사업화)가 우선이다.
 */
const SUPPORT_RULES: { type: SupportType; title: RegExp; body: RegExp }[] = [
  {
    type: '융자/대출',
    title: /융자|대출|보증|이자\s*지원|이차\s*보전|정책\s*자금|신용\s*보증|저리|상환/,
    body: /융자|대출|보증|이자\s*지원|이차\s*보전|정책\s*자금|신용\s*보증|저리|상환|자금\s*융통/,
  },
  {
    type: '교육/멘토링',
    title: /교육|멘토링|멘토|컨설팅|아카데미|캠프|강좌|연수|역량\s*강화|코칭|스쿨|클래스|세미나|특강|실무\s*과정/,
    body: /교육|멘토링|멘토|컨설팅|아카데미|캠프|강좌|연수|역량|코칭|상담회|교육생|스쿨|클래스|세미나|특강/,
  },
  {
    type: '공간 입주',
    title: /입주|입점|보육실|오피스|창업\s*공간|공간\s*지원|임대료|임차료|사무실|스튜디오|보육센터/,
    body: /입주|입점|보육실|오피스|창업\s*공간|공간\s*지원|센터\s*입주|임대료|임차료|임대\s*보증금|사무실/,
  },
  {
    type: '행사/네트워크',
    title: /행사|박람회|전시회|네트워크|포럼|데모데이|경진대회|공모전|컨퍼런스|설명회|워크숍|교류회|페스타|밋업/,
    body: /행사|박람회|전시회|네트워크|포럼|데모데이|경진대회|공모전|컨퍼런스|설명회|워크숍|교류회|페스타|밋업|데모\s*데이/,
  },
  {
    type: '사업화 자금',
    title: /사업화|시제품|마케팅|판로|홍보|수출|브랜딩|디자인|특허|지원금|보조금|사업비|R&D|연구개발|바우처|제작|고도화|실증/,
    body: /사업화|시제품|마케팅|판로|홍보|수출|브랜딩|디자인|특허|지원금|보조금|사업비|R&D|연구개발|바우처|제작|고도화|실증/,
  },
]

const supportTypeFromText = ({ text = '', title = '', category = '' }: { text?: string; title?: string; category?: string }): SupportType => {
  const head = title || text.slice(0, 120)
  let best: { type: SupportType; score: number } | null = null
  for (const rule of SUPPORT_RULES) {
    const score = (rule.title.test(head) ? 3 : 0) + (rule.body.test(text) ? 1 : 0)
    if (score > 0 && (!best || score > best.score)) best = { type: rule.type, score }
  }
  if (best) return best.type
  if (category === '자금·금융') return '사업화 자금'
  if (category === '교육·멘토링') return '교육/멘토링'
  if (category === '공간') return '공간 입주'
  return '기타'
}

const stageFromText = (value = ''): StageKey[] => {
  const stages = new Set<StageKey>()
  if (/예비\s*창업|창업\s*예정|창업\s*준비|신규\s*창업|아이디어\s*단계/.test(value)) stages.add('예비창업')
  if (/1년\s*미만|2년\s*미만|3년\s*미만|\d\s*년\s*이내|초기\s*창업|업력\s*3\s*년/.test(value)) stages.add('초기창업')
  if (/5년\s*미만|7년\s*미만|10년\s*미만|도약|성장\s*단계|스케일\s*업|업력\s*[4-7]\s*년/.test(value)) stages.add('도약기')
  return [...stages]
}

/** K-Startup `biz_enyy` 값(예: "예비창업자,1년미만,3년미만,7년미만")을 업력 태그로 바꾼다. */
const stagesFromEnyy = (value = ''): StageKey[] => {
  const stages = new Set<StageKey>()
  if (/예비/.test(value)) stages.add('예비창업')
  if (/1년미만|2년미만|3년미만/.test(value)) stages.add('초기창업')
  if (/5년미만|7년미만|10년미만/.test(value)) stages.add('도약기')
  return [...stages]
}

const summaryFromText = (value = '') => {
  const clean = stripHtml(value)
  return clean.length > 170 ? `${clean.slice(0, 170)}…` : clean
}

export const normalizeRows = (rows: unknown): Record<string, string>[] =>
  Array.isArray(rows)
    ? rows.flatMap((item: DataRow) => {
        if (!item || typeof item !== 'object') return []
        const nested = item.data
        if (Array.isArray(nested)) {
          return nested.map((value) => Object.fromEntries(Object.entries(value as DataRow).map(([key, value]) => [key, text(value)])))
        }
        const source = nested && typeof nested === 'object' ? { ...item, ...(nested as DataRow) } : item
        return [Object.fromEntries(Object.entries(source as DataRow).map(([key, value]) => [key, text(value)]))]
      })
    : []

export const mapBusiness = (row: Record<string, string>): Notice => {
  const period = row.reqstBeginEndDe || row.reqstDt || ''
  const body = stripHtml(row.bsnsSumryCn || row.description_17 || row.description || '')
  const hashTags = row.hashTags || ''
  const title = row.pblancNm || row.title_12 || row.title || '지원사업 공고'
  const agency = row.jrsdInsttNm || row.author || '기업마당'
  const category = categoryFromText(`${hashTags} ${title} ${row.pblancNm || ''} ${row.trgetNm || ''} ${body.slice(0, 300)}`)
  const region = resolveRegion({ title, agency, hashTags })
  const target = row.trgetNm || '공고문에서 지원 대상을 확인해 주세요.'
  const { status, statusNote, deadline, startDate } = resolveStatus({ period })
  const supportType = supportTypeFromText({ text: `${title} ${hashTags} ${row.trgetNm || ''} ${body.slice(0, 500)}`, title, category })
  const funding = parseFunding(`${body} ${row.reqstMthPapersCn || ''}`, supportType === '융자/대출')
  return {
    id: `business-${row.pblancId || row.seq || title}`,
    source: '기업마당',
    noticeId: row.pblancId || row.seq || title || 'business-notice',
    title,
    region: region.region,
    regionTags: region.regionTags,
    nationwide: region.nationwide,
    category,
    supportType,
    target,
    benefit: summaryFromText(body),
    preferred: row.excInsttNm ? `수행기관: ${row.excInsttNm}` : '세부 공고문 확인',
    deadline,
    startDate,
    period,
    status,
    statusNote,
    stages: stageFromText(`${title} ${target} ${body.slice(0, 500)}`),
    youthSchool: /청년창업사관학교|창업사관학교/.test(`${title} ${body}`),
    body,
    agency,
    department: '',
    integratedName: '',
    link: row.pblancUrl || row.link_13 || row.link || '',
    recruitmentStatus: status,
    contact: row.refrncNm || '',
    applyMethod: stripHtml(row.reqstMthPapersCn || ''),
    hashTags,
    funding,
    exclusion: extractExclusion(row.aply_excl_trgt_ctnt || '', body),
    firstCome: detectFirstCome(`${hashTags} ${period} ${body} ${row.reqstMthPapersCn || ''}`) && status !== '상시접수',
    dupRestricted: detectDupRestricted(`${title} ${target} ${body}`),
    attachments: parseAttachments(row.printFileNm, row.fileNm),
    applyUrl: row.rceptEngnHmpgUrl || '',
  }
}

const formatKDate = (value = '') => {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 8 ? `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}` : value
}

const kDateToISO = (value = '') => {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 8 ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}` : ''
}

export const mapKstartup = (row: Record<string, string>): Notice => {
  const start = formatKDate(row.pbanc_rcpt_bgng_dt || '')
  const end = formatKDate(row.pbanc_rcpt_end_dt || '')
  const startISO = kDateToISO(row.pbanc_rcpt_bgng_dt || '')
  const endISO = kDateToISO(row.pbanc_rcpt_end_dt || '')
  const body = stripHtml(row.pbanc_ctnt || '')
  const title = row.biz_pbanc_nm || row.intg_pbanc_biz_nm || '지원사업 공고'
  const agency = row.pbanc_ntrp_nm || row.sprv_inst || '창업진흥원'
  const methods = [row.aply_mthd_onli_rcpt_istc, row.aply_mthd_vst_rcpt_istc, row.aply_mthd_pssr_rcpt_istc, row.aply_mthd_fax_rcpt_istc, row.aply_mthd_eml_rcpt_istc]
    .filter(Boolean)
    .join(' · ')
  const category = categoryFromText(`${row.supt_biz_clsfc || ''} ${title} ${body.slice(0, 300)}`)
  const region = resolveRegion({ title, agency, regionHint: row.supt_regin || '' })
  const target = row.aply_trgt_ctnt || row.aply_trgt || '지원 대상 정보 확인 필요'
  const apiClosed = row.rcrt_prgs_yn === 'N'
  const { status, statusNote, deadline, startDate } = resolveStatus({ period: end || start, endDate: endISO, startDate: startISO, apiClosed })
  const supportType = supportTypeFromText({ text: `${row.supt_biz_clsfc || ''} ${title} ${target} ${body.slice(0, 500)}`, title, category })
  const funding = parseFunding(`${row.support_ctnt || ''} ${body}`, supportType === '융자/대출')
  const enyyStages = stagesFromEnyy(row.biz_enyy || '')
  const stages = enyyStages.length ? enyyStages : stageFromText(`${target} ${row.biz_enyy || ''} ${title}`)
  return {
    id: `kstartup-${row.pbanc_sn || row.biz_pbanc_nm || 'notice'}`,
    source: 'K-Startup',
    noticeId: row.pbanc_sn || row.biz_pbanc_nm || 'kstartup-notice',
    title,
    region: region.region,
    regionTags: region.regionTags,
    nationwide: region.nationwide,
    category,
    supportType,
    target,
    benefit: summaryFromText(body),
    preferred: [row.biz_trgt_age, row.biz_enyy, row.prfn_matr].filter(Boolean).join(' · ') || '세부 공고문 확인',
    deadline,
    startDate,
    period: start && end ? `${start} ~ ${end}` : end || start,
    status,
    statusNote,
    stages,
    youthSchool: /청년창업사관학교|창업사관학교/.test(`${title} ${body}`),
    body,
    agency,
    department: row.biz_prch_dprt_nm || '',
    integratedName: row.intg_pbanc_biz_nm || '',
    link: row.detl_pg_url || row.biz_aply_url || row.biz_gdnc_url || '',
    recruitmentStatus: status,
    contact: row.prch_cnpl_no || '',
    applyMethod: methods,
    hashTags: '',
    funding,
    exclusion: extractExclusion(row.aply_excl_trgt_ctnt || '', body),
    firstCome: detectFirstCome(`${row.eval_method || ''} ${row.support_ctnt || ''} ${body}`) && status !== '상시접수',
    dupRestricted: detectDupRestricted(`${title} ${target} ${row.aply_excl_trgt_ctnt || ''} ${body}`),
    attachments: parseAttachments(row.printFileNm, row.fileNm),
    applyUrl: row.biz_aply_url || '',
  }
}

export const mapSpace = (row: Record<string, string>): Space => ({
  id: row.cntr_id || row.id || `${row.cntr_nm}-${row.addr}`,
  name: row.cntr_nm || '등록 창업공간',
  type: row.cntr_type_nm || '센터 유형 확인 필요',
  region: regionsInText(row.addr || '')[0] || regionsInText(row.regin_clss || '')[0] || '',
  address: row.addr || '주소 정보 준비 중',
  count: row.spce_cnt || '정보 없음',
  intro: stripHtml(row.cntr_intrd_type_nm || ''),
  homepage: row.hmpg || '',
  building: row.buld_nm || '',
  postalCode: row.pstno || '',
  latitude: row.latde || '',
  longitude: row.lgtde || '',
  buildingId: row.buld_id || '',
})

/* ────────────────────────── 창업공간 그룹화 ────────────────────────── */

const normKey = (value = '') => value.replace(/[\s()[\],.]/g, '')

/**
 * 창업공간 API는 같은 센터를 건물·호실 단위로 여러 행 내려 준다.
 * 센터명 + 시·도 기준으로 묶어 1개 카드로 보여 주고, 건물 목록은 카드/상세에 정리한다.
 * (같은 이름이라도 시·도가 다르면 지역별 센터로 따로 둔다 — 예: 장애인기업종합지원센터 16개 지역센터)
 */
export const groupSpaces = (spaces: Space[]): SpaceGroup[] => {
  const groups = new Map<string, Space[]>()
  spaces.forEach((space) => {
    const key = `${normKey(space.name)}|${space.region || regionsInText(space.address)[0] || ''}`
    const bucket = groups.get(key)
    if (bucket) bucket.push(space)
    else groups.set(key, [space])
  })

  return [...groups.entries()].map(([key, rows]) => {
    const withHomepage = rows.find((row) => row.homepage) || rows[0]
    const withIntro = [...rows].sort((a, b) => (b.intro?.length || 0) - (a.intro?.length || 0))[0]
    const main = rows[0]
    const counts = rows.map((row) => Number.parseInt(row.count, 10)).filter((value) => Number.isFinite(value))
    const places: { building: string; address: string; count: string }[] = []
    const seenPlaces = new Set<string>()
    rows.forEach((row) => {
      const placeKey = `${normKey(row.building)}|${normKey(row.address)}`
      if (seenPlaces.has(placeKey)) return
      seenPlaces.add(placeKey)
      places.push({ building: row.building || '건물명 미등록', address: row.address, count: row.count })
    })
    const types = new Map<string, number>()
    rows.forEach((row) => row.type && types.set(row.type, (types.get(row.type) || 0) + 1))
    const type = [...types.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || main.type
    return {
      id: key,
      name: main.name,
      type,
      region: main.region || regionsInText(main.address)[0] || '',
      address: main.address,
      postalCode: rows.find((row) => row.postalCode)?.postalCode || '',
      homepage: withHomepage.homepage || '',
      intro: withIntro.intro || '',
      latitude: rows.find((row) => row.latitude)?.latitude || '',
      longitude: rows.find((row) => row.longitude)?.longitude || '',
      count: counts.reduce((sum, value) => sum + value, 0),
      countMissing: !counts.length,
      places,
    }
  })
}
