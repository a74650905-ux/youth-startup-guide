/**
 * '내 조건' 자가진단 — 만 나이·업력 자동 계산과 공고별 3단계 판정.
 *
 * 판정 원칙:
 *  - 공고 데이터에 기준이 **명시되어 있고 그 범위를 벗어난 경우에만** `요건 미충족`.
 *  - 기준이 없거나, 표기가 여러 개로 엇갈려 단정할 수 없으면 `공고문 확인 필요`.
 *  - 명시된 기준을 모두 통과하고 실제로 비교한 기준이 하나 이상 있으면 `지원 가능`.
 *  - 프로필이 비어 있으면 판정하지 않는다(null).
 */
import { Notice, NATIONWIDE_LABEL, REGIONS, todayISO } from './models'

export type BusinessStatus = '' | '예비창업' | '기창업'
export type EmploymentStatus = '' | '미취업' | '재직중'
export type SelectionHistory = '' | '없음' | '있음'

export type UserProfile = {
  /** 생년월일 YYYY-MM-DD */
  birthDate: string
  /** 만 나이 직접 입력(생년월일을 모를 때). 숫자 문자열 */
  ageYears: string
  /** 기준일 YYYY-MM-DD (비우면 오늘) */
  baseDate: string
  sido: string
  sigungu: string
  business: BusinessStatus
  /** 개업일 YYYY-MM-DD (기창업일 때) */
  openDate: string
  employment: EmploymentStatus
  /** 올해 중앙정부·공공기관 창업사업화 지원사업 선정 이력 */
  selectedProgram: SelectionHistory
}

export const EMPTY_PROFILE: UserProfile = {
  birthDate: '',
  ageYears: '',
  baseDate: '',
  sido: '',
  sigungu: '',
  business: '',
  openDate: '',
  employment: '',
  selectedProgram: '',
}

export const isProfileEmpty = (profile: UserProfile) =>
  !profile.birthDate &&
  !profile.ageYears &&
  !profile.baseDate &&
  !profile.sido &&
  !profile.sigungu &&
  !profile.business &&
  !profile.openDate &&
  !profile.employment &&
  !profile.selectedProgram

/* ────────────────────────── 날짜·나이 계산 ────────────────────────── */

const pad2 = (value: number) => String(value).padStart(2, '0')

/** YYYY-MM-DD → 로컬 Date. 형식이 틀리면 null. */
export const parseDate = (value = ''): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

export const toISO = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

export const addMonths = (date: Date, months: number) => new Date(date.getFullYear(), date.getMonth() + months, date.getDate())

/** 기준일(비우면 오늘)을 YYYY-MM-DD 로 돌려준다. */
export const resolveBaseDate = (baseDate = '') => (parseDate(baseDate) ? baseDate : todayISO())

export type AgeInfo = {
  /** 만 나이 */
  years: number
  /** 만 나이 기준 개월(생일 이후 지난 개월) */
  months: number
  days: number
  /** 기준일까지 생일이 지났는지 */
  birthdayPassed: boolean
  baseISO: string
  birthISO: string
}

/** 만 나이 — 생일이 지나야 한 살이 오른다. */
export const calcAge = (birthDate: string, baseDate = ''): AgeInfo | null => {
  const birth = parseDate(birthDate)
  const base = parseDate(resolveBaseDate(baseDate))
  if (!birth || !base || base.getTime() < birth.getTime()) return null
  const birthdayPassed = base.getMonth() > birth.getMonth() || (base.getMonth() === birth.getMonth() && base.getDate() >= birth.getDate())
  const years = base.getFullYear() - birth.getFullYear() - (birthdayPassed ? 0 : 1)
  const anchor = new Date(birth.getFullYear() + years, birth.getMonth(), birth.getDate())
  let months = (base.getFullYear() - anchor.getFullYear()) * 12 + (base.getMonth() - anchor.getMonth())
  if (addMonths(anchor, months).getTime() > base.getTime()) months -= 1
  const days = Math.round((base.getTime() - addMonths(anchor, Math.max(months, 0)).getTime()) / 86400000)
  return { years, months: Math.max(months, 0), days: Math.max(days, 0), birthdayPassed, baseISO: toISO(base), birthISO: toISO(birth) }
}

export type BusinessAgeInfo = {
  years: number
  months: number
  days: number
  totalMonths: number
  /** 개업일이 기준일보다 뒤(미래)인지 */
  future: boolean
  baseISO: string
  openISO: string
}

/** 업력 — 개업일부터 기준일까지 몇 년 몇 개월. */
export const calcBusinessAge = (openDate: string, baseDate = ''): BusinessAgeInfo | null => {
  const open = parseDate(openDate)
  const base = parseDate(resolveBaseDate(baseDate))
  if (!open || !base) return null
  if (base.getTime() < open.getTime()) {
    return { years: 0, months: 0, days: 0, totalMonths: 0, future: true, baseISO: toISO(base), openISO: toISO(open) }
  }
  let months = (base.getFullYear() - open.getFullYear()) * 12 + (base.getMonth() - open.getMonth())
  if (addMonths(open, months).getTime() > base.getTime()) months -= 1
  const anchor = addMonths(open, months)
  const days = Math.round((base.getTime() - anchor.getTime()) / 86400000)
  return { years: Math.floor(months / 12), months: months % 12, days, totalMonths: months, future: false, baseISO: toISO(base), openISO: toISO(open) }
}

/** 공고에서 자주 쓰는 청년 나이 상한. 기준 출생일을 함께 계산해 준다. */
export const AGE_LIMITS = [34, 39, 45, 49] as const

/** '만 N세 이하'에 해당하려면 이 날짜 이후(당일 포함)에 태어나야 한다. */
export const cutoffBirthDate = (limit: number, baseDate = ''): string => {
  const base = parseDate(resolveBaseDate(baseDate))
  if (!base) return ''
  const date = new Date(base.getFullYear() - (limit + 1), base.getMonth(), base.getDate())
  date.setDate(date.getDate() + 1)
  return toISO(date)
}

export const formatAge = (age: AgeInfo) => `만 ${age.years}세` + (age.months ? ` ${age.months}개월` : '')

export const formatBusinessAge = (age: BusinessAgeInfo) =>
  age.future ? '개업일이 기준일보다 뒤입니다' : `업력 ${age.years}년 ${age.months}개월`

/* ────────────────────────── 공고 기준 읽기 ────────────────────────── */

/**
 * 판정에 쓰는 공고 문구. 제목·대상·우대 문구는 서로 다른 칸이라 구분자로 끊는다.
 * (구분자 없이 이어 붙이면 "예비창업자" + "만 20세 미만" 이 "예비창업자 만"으로 읽혀 전용 공고로 오판된다)
 */
const noticeText = (notice: Notice) => [notice.title, notice.target, notice.preferred, notice.body.slice(0, 1500)].filter(Boolean).join(' | ')

type AgeBounds = { min: number | null; max: number | null; ambiguous: string }

const AGE_RANGE = /(?:만\s*)?(\d{1,2})\s*세\s*(이상|초과|부터)?\s*[~∼\-–]\s*(?:만\s*)?(\d{1,2})\s*세\s*(이하|미만)?/g
const AGE_SINGLE = /(?:만\s*)?(\d{1,2})\s*세\s*(이하|미만|이상|초과)/g

/**
 * 공고문에서 나이 기준(하한·상한)을 읽는다.
 * '만 39세 이하, 만 40세 이상' 처럼 상·하한이 서로 어긋나거나 상한이 여러 개면 단정하지 않고 ambiguous 로 돌려준다.
 */
export const readAgeBounds = (text: string): AgeBounds => {
  const spans: [number, number][] = []
  const mins: number[] = []
  const maxs: number[] = []
  // 유아·아동 기준("출생아 만 1세 이하" 등)은 신청자 나이가 아니므로 14세 미만 값은 버린다.
  const MIN_AGE = 14
  const keep = (value: number) => Number.isFinite(value) && value >= MIN_AGE && value <= 100
  let match: RegExpExecArray | null
  AGE_RANGE.lastIndex = 0
  while ((match = AGE_RANGE.exec(text)) !== null) {
    spans.push([match.index, match.index + match[0].length])
    const start = Number(match[1])
    const startQualifier = match[2] || '이상'
    const startValue = startQualifier === '초과' ? start + 1 : start
    if (keep(startValue)) mins.push(startValue)
    const end = Number(match[3])
    const endQualifier = match[4] || '이하'
    const endValue = endQualifier === '미만' ? end - 1 : end
    if (keep(endValue)) maxs.push(endValue)
  }
  AGE_SINGLE.lastIndex = 0
  while ((match = AGE_SINGLE.exec(text)) !== null) {
    const inside = spans.some(([from, to]) => match!.index >= from && match!.index < to)
    if (inside) continue
    const value = Number(match[1])
    if (!Number.isFinite(value)) continue
    const qualifier = match[2]
    if (qualifier === '이하' && keep(value)) maxs.push(value)
    else if (qualifier === '미만' && keep(value - 1)) maxs.push(value - 1)
    else if (qualifier === '이상' && keep(value)) mins.push(value)
    else if (qualifier === '초과' && keep(value + 1)) mins.push(value + 1)
  }
  const uniqueMins = [...new Set(mins)].sort((a, b) => a - b)
  const uniqueMaxs = [...new Set(maxs)].sort((a, b) => a - b)
  const parts = [...new Set([...uniqueMins.map((value) => `만 ${value}세 이상`), ...uniqueMaxs.map((value) => `만 ${value}세 이하`)])]
  const conflictingRange = uniqueMins.length && uniqueMaxs.length && uniqueMins[0] >= uniqueMaxs[0]
  const ambiguous = uniqueMins.length > 1 || uniqueMaxs.length > 1 || conflictingRange ? parts.join('·') : ''
  return { min: uniqueMins.length ? uniqueMins[0] : null, max: uniqueMaxs.length ? uniqueMaxs[0] : null, ambiguous }
}

/** 재직자·4대보험 관련 제외 조건 */
const EMPLOYMENT_EXCLUDES: { pattern: RegExp; label: string }[] = [
  { pattern: /재직자[^。\n]{0,20}(제외|참여\s*불가|신청\s*불가|지원\s*불가|제한|대상\s*아님)/, label: '재직자 제외' },
  { pattern: /(4대\s*보험|건강보험|국민연금|고용보험)[^。\n]{0,20}가입자?[^。\n]{0,12}(제외|불가|제한|대상\s*아님)/, label: '4대보험 가입자 제외' },
  { pattern: /(제외|불가|제한)[^。\n]{0,12}(재직자|4대\s*보험)/, label: '재직자 제외' },
  { pattern: /미취업\s*(자|청년)?\s*(만|한정|전용|대상)/, label: '미취업자 한정' },
  { pattern: /겸업\s*(불가|제한)/, label: '겸업 제한' },
]

const firstMatch = (text: string, pattern: RegExp) => {
  const found = pattern.exec(text)
  return found ? found[0].replace(/\s+/g, ' ').trim() : ''
}

/* ────────────────────────── '예비창업자 전용' 판정 ────────────────────────── */

/**
 * 예비창업자 외 다른 창업·기업 대상.
 * 대상에 이 중 하나라도 함께 적혀 있으면 '예비창업자 전용'으로 단정하지 않는다.
 * 예) "- 3년미만 초기창업기업 - 예비창업자", "창업 후 7년 미만 중소기업 또는 예비창업자"
 */
const OTHER_BUSINESS_TARGET_SOURCE =
  '초기\\s*창업\\s*기업|창업\\s*기업|기\\s*창업|중소\\s*기업|소상\\s*공인|재\\s*창업|스타트업|벤처\\s*기업|법인\\s*사업자|개인\\s*사업자|\\d{1,2}\\s*년\\s*(?:미만|이하|이내|이상|초과)'
const OTHER_BUSINESS_TARGET_PATTERN = new RegExp(`(?:${OTHER_BUSINESS_TARGET_SOURCE})`)

/**
 * '예비창업자 단독 제한'으로 읽을 수 있는 표기.
 * `예비창업자 만 20세 미만`처럼 뒤에 나이(숫자)가 오는 '만'은 제한 표현이 아니므로 제외한다.
 */
const PRE_STARTUP_ONLY_PATTERNS: RegExp[] = [
  /예비\s*창업(?:자)?\s*(?:전용|한정|에\s*한|만(?!\s*\d))/,
  /사업자\s*(?:등록)?\s*미\s*보유자?\s*(?:만|전용|한정)/,
  /사업자등록(?:이|을)?\s*없는\s*(?:분|자|사람)\s*(?:만|전용|한정)/,
]

/** 다른 대상 문구가 '…제외'로 쓰인 경우(예: "기창업자 제외")는 대상이 아니라 배제 조건이므로 건너뛴다. */
const CO_TARGET_EXCLUSION_TAIL = /(제외|불가|대상\s*아님|신청할\s*수\s*없|지원\s*불가)/

const findCoTarget = (text: string): string => {
  const pattern = new RegExp(OTHER_BUSINESS_TARGET_SOURCE, 'g')
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const tail = text.slice(match.index, match.index + match[0].length + 14)
    if (CO_TARGET_EXCLUSION_TAIL.test(tail)) continue
    return match[0].replace(/\s+/g, ' ').trim()
  }
  return ''
}

export type PreStartupOnlyRead = {
  /** 예비창업자 단독 제한이 명확한지 */
  only: boolean
  /** '전용'으로 읽은 문구 */
  phrase: string
  /** 전용 판정을 막은 다른 대상 문구 */
  coTarget: string
}

/**
 * 공고가 '예비창업자 전용'인지 읽는다.
 * 단독 제한 표기가 있어도 초기창업기업·중소기업·소상공인·N년 미만 같은 다른 대상이 함께 적혀 있으면 only=false.
 */
export const readPreStartupOnly = (text: string): PreStartupOnlyRead => {
  const found = PRE_STARTUP_ONLY_PATTERNS.map((pattern) => pattern.exec(text)).find((match) => Boolean(match))
  if (!found) return { only: false, phrase: '', coTarget: '' }
  const phrase = found[0].replace(/\s+/g, ' ').trim()
  const coTarget = findCoTarget(text)
  if (coTarget) return { only: false, phrase, coTarget }
  return { only: true, phrase, coTarget: '' }
}

/* ────────────────────────── 3단계 판정 ────────────────────────── */

export type EligibilityLevel = '지원 가능' | '요건 미충족' | '공고문 확인 필요'
export type CheckLevel = 'ok' | 'fail' | 'none' | 'unknown'
export type CheckKey = '연령' | '지역' | '재직' | '업력' | '중복'
export type EligibilityCheck = { key: CheckKey; level: CheckLevel; text: string }
export type EligibilityResult = {
  level: EligibilityLevel
  checks: EligibilityCheck[]
  /** 배지 옆에 한 줄로 보여 줄 이유 */
  reason: string
}

const AREA_NOTE = '지역 공고는 거주지가 아니라 사업장 소재지를 보는 경우가 많습니다.'

export const judgeEligibility = (notice: Notice, profile: UserProfile): EligibilityResult | null => {
  if (isProfileEmpty(profile)) return null

  const text = noticeText(notice)
  const baseISO = resolveBaseDate(profile.baseDate)
  const age = profile.birthDate ? calcAge(profile.birthDate, baseISO) : null
  const manualAge = Number.parseInt(profile.ageYears, 10)
  const years = age ? age.years : Number.isFinite(manualAge) && manualAge > 0 && manualAge < 120 ? manualAge : null
  const ageLabel = age ? formatAge(age) : years !== null ? `만 ${years}세(직접 입력)` : ''
  const businessAge = profile.openDate ? calcBusinessAge(profile.openDate, baseISO) : null
  const checks: EligibilityCheck[] = []

  /* 1) 연령 */
  if (!profile.birthDate && years === null) {
    checks.push({ key: '연령', level: 'unknown', text: '생년월일 또는 만 나이를 입력하면 나이 기준을 비교합니다.' })
  } else if (!age && years === null) {
    checks.push({ key: '연령', level: 'unknown', text: '생년월일 형식을 확인해 주세요. (YYYY-MM-DD)' })
  } else {
    const structured = `${notice.title} ${notice.target} ${notice.preferred}`
    const fromStructured = readAgeBounds(structured)
    const hasStructured = fromStructured.min !== null || fromStructured.max !== null || Boolean(fromStructured.ambiguous)
    // 대상·우대 조건에 나이 기준이 있으면 그것을 우선하고, 없을 때만 본문에서 읽는다(본문에는 법정대리인 동의 같은 무관한 나이 언급이 섞인다).
    const bounds = hasStructured ? fromStructured : readAgeBounds(notice.body)
    if (bounds.ambiguous) {
      checks.push({ key: '연령', level: 'unknown', text: `공고문에 나이 기준이 여러 구간으로 표기되어 있습니다(${bounds.ambiguous}). 내 연령이 어느 구간인지 기준일·대상 구분을 공고문에서 확인하세요.` })
    } else if (bounds.min === null && bounds.max === null) {
      checks.push({ key: '연령', level: 'none', text: '공고 데이터에 나이 기준이 표기되지 않았습니다.' })
    } else if (years !== null && ((bounds.max !== null && years > bounds.max) || (bounds.min !== null && years < bounds.min))) {
      const rangeText = [bounds.min !== null ? `만 ${bounds.min}세 이상` : '', bounds.max !== null ? `만 ${bounds.max}세 이하` : ''].filter(Boolean).join(' · ')
      checks.push({ key: '연령', level: 'fail', text: `공고 기준은 ${rangeText}인데 ${ageLabel}(${baseISO} 기준)입니다.` })
    } else {
      const rangeText = [bounds.min !== null ? `만 ${bounds.min}세 이상` : '', bounds.max !== null ? `만 ${bounds.max}세 이하` : ''].filter(Boolean).join(' · ')
      checks.push({ key: '연령', level: 'ok', text: `공고 기준 ${rangeText}에 ${ageLabel}로 해당합니다.` })
    }
  }

  /* 2) 지역 */
  if (!profile.sido) {
    checks.push({ key: '지역', level: 'unknown', text: '시·도를 입력하면 지역 한정 공고인지 비교합니다.' })
  } else if (notice.nationwide || notice.region === NATIONWIDE_LABEL || (notice.regionTags?.length ?? 0) >= 10) {
    checks.push({ key: '지역', level: 'ok', text: '전국 공통 공고로 지역 제한이 없습니다.' })
  } else {
    const tags = notice.regionTags?.length ? notice.regionTags : notice.region ? [notice.region] : []
    const matches = tags.includes(profile.sido)
    const tagText = tags.length ? tags.join('·') : notice.region
    if (matches) {
      checks.push({ key: '지역', level: 'ok', text: `${tagText} 지역 공고로 내 시·도(${profile.sido})와 맞습니다. 시·군 단위 제한이 있으면 공고문을 확인하세요.` })
    } else if (tags.length) {
      checks.push({ key: '지역', level: 'fail', text: `공고 지역은 ${tagText}인데 내 시·도는 ${profile.sido}입니다. ${AREA_NOTE}` })
    } else {
      checks.push({ key: '지역', level: 'unknown', text: '공고 데이터에서 지역을 확인하지 못했습니다.' })
    }
  }

  /* 3) 재직 여부 */
  const employmentRule = EMPLOYMENT_EXCLUDES.find((rule) => rule.pattern.test(text))
  if (!profile.employment) {
    checks.push({ key: '재직', level: 'unknown', text: '재직 여부를 입력하면 재직자 제외 공고인지 비교합니다.' })
  } else if (!employmentRule) {
    checks.push({ key: '재직', level: 'none', text: '공고 데이터에 재직자 제외 문구가 확인되지 않았습니다.' })
  } else if (profile.employment === '재직중') {
    checks.push({ key: '재직', level: 'fail', text: `공고에 "${employmentRule.label}" 조건이 있어 4대보험 재직 중에는 신청이 어렵습니다.` })
  } else {
    checks.push({ key: '재직', level: 'ok', text: `공고에 "${employmentRule.label}" 조건이 있고 미취업 상태로 해당합니다.` })
  }

  /* 4) 사업자등록·업력 */
  if (!profile.business) {
    checks.push({ key: '업력', level: 'unknown', text: '사업자등록 여부를 입력하면 예비창업·기창업 조건을 비교합니다.' })
  } else if (profile.business === '예비창업') {
    const excluded = firstMatch(text, /예비\s*창업(자)?[^。\n]{0,8}(제외|대상\s*아님|신청\s*불가)/)
    const minYears = /(?:업력|창업)\s*(\d{1,2})\s*년\s*(이상|초과)/.exec(text)
    if (excluded) {
      checks.push({ key: '업력', level: 'fail', text: `공고에 예비창업자 제외 조건이 있습니다("${excluded}").` })
    } else if (minYears) {
      checks.push({ key: '업력', level: 'fail', text: `공고에 업력 ${minYears[1]}년 ${minYears[2]} 조건이 있어 예비창업자는 해당하지 않습니다.` })
    } else if (notice.stages?.includes('예비창업')) {
      checks.push({ key: '업력', level: 'ok', text: '공고 대상에 예비창업자가 포함되어 있습니다.' })
    } else {
      checks.push({ key: '업력', level: 'none', text: '공고 데이터에 예비창업·기창업 구분이 표기되지 않았습니다.' })
    }
  } else {
    const preStartupOnly = readPreStartupOnly(text)
    // "3년미만 초기창업기업"처럼 대상 문구 안에 붙은 업력 기준도 함께 읽는다.
    const maxYears =
      /(?:업력|창업)\s*(\d{1,2})\s*년\s*(미만|이하|이내)/.exec(text) ||
      /(\d{1,2})\s*년\s*(미만|이하|이내)\s*(?:의\s*)?(?:초기\s*)?(?:창업\s*기업|기업|스타트업|소상\s*공인)/.exec(text)
    const minYears = /(?:업력|창업)\s*(\d{1,2})\s*년\s*(이상|초과)/.exec(text)
    if (preStartupOnly.only) {
      checks.push({ key: '업력', level: 'fail', text: `공고가 예비창업자 전용으로 보입니다("${preStartupOnly.phrase}").` })
    } else if (!profile.openDate || !businessAge) {
      checks.push({ key: '업력', level: 'unknown', text: '개업일을 입력하면 업력 기준(예: 3년 이내)과 비교합니다.' })
    } else if (businessAge.future) {
      checks.push({ key: '업력', level: 'unknown', text: '개업일이 기준일보다 뒤로 입력되었습니다.' })
    } else if (maxYears) {
      const limit = Number(maxYears[1])
      const limitMonths = (maxYears[2] === '이하' || maxYears[2] === '이내' ? limit : limit - 1) * 12 + 11
      if (businessAge.totalMonths > limitMonths) {
        checks.push({ key: '업력', level: 'fail', text: `공고 기준은 업력 ${maxYears[1]}년 ${maxYears[2]}인데 ${formatBusinessAge(businessAge)}입니다.` })
      } else {
        checks.push({ key: '업력', level: 'ok', text: `공고 기준 업력 ${maxYears[1]}년 ${maxYears[2]}에 ${formatBusinessAge(businessAge)}로 해당합니다.` })
      }
    } else if (minYears) {
      if (businessAge.years < Number(minYears[1])) {
        checks.push({ key: '업력', level: 'fail', text: `공고 기준은 업력 ${minYears[1]}년 ${minYears[2]}인데 ${formatBusinessAge(businessAge)}입니다.` })
      } else {
        checks.push({ key: '업력', level: 'ok', text: `공고 기준 업력 ${minYears[1]}년 ${minYears[2]}에 ${formatBusinessAge(businessAge)}로 해당합니다.` })
      }
    } else if (notice.stages?.length && !notice.stages.includes('예비창업')) {
      checks.push({ key: '업력', level: 'none', text: `공고 업력 구분은 ${notice.stages.join('·')}이며, 구체적 업력 기준은 공고문 확인이 필요합니다.` })
    } else if (preStartupOnly.phrase) {
      checks.push({
        key: '업력',
        level: 'unknown',
        text: `공고에 예비창업자 조건("${preStartupOnly.phrase}")이 있지만 ${preStartupOnly.coTarget} 등 다른 대상도 함께 적혀 있어 예비창업자 전용으로 단정하지 않습니다.`,
      })
    } else {
      checks.push({ key: '업력', level: 'none', text: '공고 데이터에 업력 기준이 표기되지 않았습니다.' })
    }
  }

  /* 5) 올해 창업사업화 선정 이력 → 중복 수행 제한 */
  if (profile.selectedProgram === '있음') {
    checks.push(
      notice.dupRestricted
        ? {
            key: '중복',
            level: 'fail',
            text: '올해 중앙정부·공공기관 창업사업화 사업에 선정된 이력이 있어 이 공고는 중복 수행 제한에 해당할 수 있습니다. 신청 제외 대상을 공고문에서 확인하세요.',
          }
        : {
            key: '중복',
            level: 'none',
            text: '공고 데이터에 중복 수행 제한 문구가 확인되지 않았습니다. 다만 선정 이력은 기관이 최종 확인하므로 공고문의 제외 대상을 확인하세요.',
          },
    )
  }

  const failed = checks.filter((check) => check.level === 'fail')
  const unknown = checks.filter((check) => check.level === 'unknown')
  const ok = checks.filter((check) => check.level === 'ok')

  let level: EligibilityLevel
  if (failed.length) level = '요건 미충족'
  else if (unknown.length) level = '공고문 확인 필요'
  else if (ok.length) level = '지원 가능'
  else level = '공고문 확인 필요'

  const reason = failed[0]?.text || unknown[0]?.text || ok[0]?.text || '공고문을 확인해 주세요.'
  return { level, checks, reason }
}

export type EligibilityCounts = Record<EligibilityLevel, number>

export const countEligibility = (results: (EligibilityResult | null)[]): EligibilityCounts => {
  const counts: EligibilityCounts = { '지원 가능': 0, '요건 미충족': 0, '공고문 확인 필요': 0 }
  results.forEach((result) => {
    if (result) counts[result.level] += 1
  })
  return counts
}

export const REGION_OPTIONS = [...REGIONS]
