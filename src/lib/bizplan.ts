/**
 * 사업계획서 도우미 — PSST(문제인식·실현가능성·성장전략·팀구성) 초안 빌더.
 *
 * - 공고와 내 조건을 조합해 섹션별 뼈대 문장을 만들어 준다(빈 화면 공포 제거).
 * - 같은 조합으로 AI(ChatGPT·Claude·Gemini)에 붙여넣을 프롬프트를 만든다.
 * - 작성한 초안은 이 브라우저(localStorage)에만 저장한다.
 */
import type { Notice } from './models'
import type { UserProfile } from './profile'
import { calcAge, resolveBaseDate } from './profile'

export type PsstKey = 'problem' | 'solution' | 'scaleup' | 'team'

export type BizPlan = {
  noticeSource: string
  noticeId: string
  noticeTitle: string
  /** 아이템 한 줄 요약 */
  item: string
  /** 업종·분야 */
  industry: string
  /** 내가 적은 키워드(쉼표 구분) */
  keywords: string
  sections: Record<PsstKey, string>
  updatedAt: number
}

export const EMPTY_PLAN: BizPlan = {
  noticeSource: '',
  noticeId: '',
  noticeTitle: '',
  item: '',
  industry: '',
  keywords: '',
  sections: { problem: '', solution: '', scaleup: '', team: '' },
  updatedAt: 0,
}

export const PSST: { key: PsstKey; title: string; en: string; guide: string[] }[] = [
  {
    key: 'problem',
    title: '문제인식',
    en: 'Problem',
    guide: [
      '해결하려는 문제를 “누가, 언제, 왜 불편한지” 한 문장으로 시작하세요.',
      '느낌표보다 숫자를 씁니다. 시장 규모·이용자 수는 출처가 있는 값만 쓰고, 모르면 [확인 필요]로 남깁니다.',
      '왜 지금 이 문제가 중요한지(정책·기술·생활 변화)를 1~2줄 덧붙입니다.',
    ],
  },
  {
    key: 'solution',
    title: '실현가능성',
    en: 'Solution',
    guide: [
      '아이템이 문제를 어떻게 푸는지, 기존 방법과 무엇이 다른지 비교합니다.',
      '만들 수 있는 근거(보유 기술·경험·준비물·일정)를 구체적으로 적습니다.',
      '개발·제작 일정은 월 단위 표로 정리하면 심사위원이 읽기 쉽습니다.',
    ],
  },
  {
    key: 'scaleup',
    title: '성장전략',
    en: 'Scale-up',
    guide: [
      '누구에게 어떻게 팔지(채널·가격·첫 고객)를 정합니다.',
      '지원금을 어디에 얼마나 쓸지 비목(인건비·재료비·마케팅비)으로 나눠 적습니다.',
      '6개월·1년 뒤 목표를 측정 가능한 숫자(매출·이용자·계약)로 잡습니다.',
    ],
  },
  {
    key: 'team',
    title: '팀구성',
    en: 'Team',
    guide: [
      '대표(나)가 이 일을 해야 하는 이유를 경험·역량으로 설명합니다.',
      '함께하는 사람이 있으면 역할을 나눠 적고, 없으면 자문·멘토·외주 계획으로 대신합니다.',
      '부족한 역량과 채우는 방법을 솔직하게 적는 편이 신뢰를 줍니다.',
    ],
  },
]

export const PLAN_STORAGE_KEY = 'ysa.bizplan.v1'

export const readPlan = (): BizPlan => {
  try {
    const raw = localStorage.getItem(PLAN_STORAGE_KEY)
    if (!raw) return EMPTY_PLAN
    const parsed = JSON.parse(raw) as Partial<BizPlan>
    return {
      ...EMPTY_PLAN,
      ...parsed,
      sections: { ...EMPTY_PLAN.sections, ...(parsed.sections || {}) },
    }
  } catch {
    return EMPTY_PLAN
  }
}

export const writePlan = (plan: BizPlan) => {
  try {
    localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan))
  } catch {
    /* 저장 공간이 없거나 막힌 경우 */
  }
}

/** '만 23세 · 경기 양주시 · 예비창업 · 미취업' 처럼 프로필을 한 줄로 */
export const profileBrief = (profile: UserProfile): string => {
  const baseISO = resolveBaseDate(profile.baseDate)
  const age = profile.birthDate ? calcAge(profile.birthDate, baseISO) : null
  const ageText = age ? `만 ${age.years}세` : profile.ageYears ? `만 ${Number(profile.ageYears)}세` : ''
  const parts = [
    ageText,
    [profile.sido, profile.sigungu].filter(Boolean).join(' '),
    profile.business === '예비창업' ? '예비창업(사업자 없음)' : profile.business === '기창업' ? '기창업' : '',
    profile.employment === '재직중' ? '4대보험 재직중' : profile.employment === '미취업' ? '미취업' : '',
    profile.selectedProgram === '있음' ? '올해 창업사업화 선정 이력 있음' : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : '아직 입력하지 않음'
}

type Ctx = { profile: UserProfile; notice: Notice | null }

const regionText = (profile: UserProfile) => [profile.sido, profile.sigungu].filter(Boolean).join(' ') || '[지역]'
const stageText = (profile: UserProfile) =>
  profile.business === '기창업' ? '기창업' : profile.business === '예비창업' ? '예비창업' : '[창업 단계]'

const noticeLine = (notice: Notice | null) => (notice ? `「${notice.title}」(${notice.agency})` : '「지원사업명」')

/** 섹션별 기본 뼈대 — 프로필·공고·아이템을 넣어 바로 고쳐 쓸 수 있는 문장으로 만든다. */
export const buildSkeleton = (key: PsstKey, plan: BizPlan, ctx: Ctx): string => {
  const item = plan.item.trim() || '[아이템 한 줄 요약]'
  const industry = plan.industry.trim() || '[업종·분야]'
  const region = regionText(ctx.profile)
  const stage = stageText(ctx.profile)
  const notice = noticeLine(ctx.notice)

  if (key === 'problem') {
    return [
      `1. 문제 인식`,
      `- ${region}에서 ${item}을(를) 준비하는 ${stage} 창업자로서, 아래 문제를 해결하려 합니다.`,
      `- 문제: [누가 / 언제 / 무엇이 불편한지 한 문장]`,
      `- 근거: [인용 가능한 통계·조사·인터뷰 출처, 없으면 “확인 필요”]`,
      `- 왜 지금: [정책·기술·생활 변화 1~2줄]`,
      `- 이 사업(${notice})이 이 문제를 푸는 데 왜 맞는지 한 줄.`,
    ].join('\n')
  }

  if (key === 'solution') {
    return [
      `2. 실현 가능성`,
      `- 아이템: ${item} (${industry})`,
      `- 해결 방식: [고객이 겪는 문제를 어떤 기능·서비스로 푸는지 2~3문장]`,
      `- 기존 방법과의 차이: [비교 대상 1~2개와 다른 점]`,
      `- 만들 수 있는 근거: [보유 기술·경험·자격·준비물]`,
      `- 일정: 1개월 [ ] → 2~3개월 [ ] → 4~6개월 [ ]`,
    ].join('\n')
  }

  if (key === 'scaleup') {
    return [
      `3. 성장 전략`,
      `- 첫 고객: [누구에게 / 어디서 / 얼마에]`,
      `- 판로·채널: [온라인·오프라인 채널과 근거]`,
      `- 지원금 사용 계획: 인건비 [ ]% · 재료·제작비 [ ]% · 마케팅 [ ]% · 기타 [ ]%`,
      `- 목표: 6개월 [매출·이용자·계약 건수] → 1년 [ ]`,
      `- 위험과 대비: [가장 큰 위험 1개와 대응]`,
    ].join('\n')
  }

  return [
    `4. 팀 구성`,
    `- 대표: [이름] · ${stage} · ${region} 거주`,
    `- 이 일을 해야 하는 이유: [관련 경험·역량 2~3줄]`,
    `- 함께하는 사람: [역할별 이름 또는 “1인 창업”]`,
    `- 부족한 역량: [ ] → 채우는 방법: [멘토·외주·교육]`,
  ].join('\n')
}

const checkItems = (plan: BizPlan) => {
  const missing: string[] = []
  if (!plan.item.trim()) missing.push('아이템 한 줄 요약')
  if (!plan.industry.trim()) missing.push('업종·분야')
  if (!plan.keywords.trim()) missing.push('핵심 키워드')
  ;(Object.keys(plan.sections) as PsstKey[]).forEach((key) => {
    if (!plan.sections[key].trim()) missing.push(PSST.find((section) => section.key === key)?.title || key)
  })
  return missing
}

/** AI에 그대로 붙여넣는 맞춤 프롬프트 */
export const buildPrompt = (plan: BizPlan, ctx: Ctx): string => {
  const { notice, profile } = ctx
  const lines: string[] = []
  lines.push('아래 조건으로 정부지원사업 신청용 사업계획서(PSST) 초안을 작성해 줘.')
  lines.push('')
  lines.push('[공고 정보]')
  lines.push(`- 사업명: ${notice?.title || plan.noticeTitle || '[지원사업명]'}`)
  lines.push(`- 기관: ${notice ? `${notice.agency}${notice.department ? ` ${notice.department}` : ''}` : '[기관]'}`)
  lines.push(`- 출처: ${notice?.source || '[기업마당/K-Startup]'}`)
  if (notice) {
    lines.push(`- 신청 대상: ${notice.target}`)
    if (notice.funding.label) lines.push(`- 지원 규모: ${notice.funding.label}${notice.funding.loan ? ' (융자·상환 필요)' : ''}`)
    if (notice.period) lines.push(`- 접수 기간: ${notice.period}`)
    if (notice.exclusion) lines.push(`- 신청 제외 대상: ${notice.exclusion}`)
    if (notice.dupRestricted) lines.push('- 중복 수행 제한: 올해 다른 창업사업화 사업에 선정된 이력이 있으면 제한될 수 있음')
  }
  lines.push('')
  lines.push('[내 조건]')
  lines.push(`- ${profileBrief(profile)}`)
  if (profile.business === '기창업' && profile.openDate) lines.push(`- 개업일: ${profile.openDate}`)
  lines.push('')
  lines.push('[내 사업]')
  lines.push(`- 아이템 한 줄 요약: ${plan.item || '[아이템]'}`)
  lines.push(`- 업종·분야: ${plan.industry || '[업종]'}`)
  lines.push(`- 핵심 키워드: ${plan.keywords || '[키워드]'}`)
  if (plan.sections.problem || plan.sections.solution || plan.sections.scaleup || plan.sections.team) {
    lines.push('')
    lines.push('[내가 이미 적은 내용 — 이 내용과 모순되지 않게 발전시켜 줘]')
    PSST.forEach((section) => {
      const value = plan.sections[section.key].trim()
      if (value) lines.push(`▷ ${section.title}(${section.en})\n${value}`)
    })
  }
  lines.push('')
  lines.push('[작성 요구]')
  lines.push('1) PSST 4개 섹션으로 나눠 써 줘: 문제인식(Problem) · 실현가능성(Solution) · 성장전략(Scale-up) · 팀구성(Team).')
  lines.push('2) 섹션마다 소제목 3개 이상, 각 섹션 600~900자. 표는 1개까지.')
  lines.push('3) 확인되지 않은 수치·수상·후기는 절대 만들지 말고, 필요한 값은 [확인 필요: 무엇] 형태로 남겨 줘.')
  lines.push('4) 과장·상투적 표현(“혁신적인”, “독보적인”) 대신 구체적인 행동과 숫자로 써 줘.')
  lines.push('5) 마지막에 심사위원이 물을 만한 예상 질문 3개와 답변 요지를 붙여 줘.')
  lines.push('6) 한국어로, 신청자가 그대로 다듬어 제출할 수 있는 문체로 써 줘.')
  lines.push('')
  lines.push('※ 이 프롬프트는 내가 쓴 초안을 돕기 위한 것이며, 대필·선정 보장을 요구하는 내용이 아닙니다. 최종 내용은 내가 직접 확인하고 수정합니다.')
  return lines.join('\n')
}

/** 작성한 초안 전체를 복사·인쇄용 텍스트로 */
export const buildPlanText = (plan: BizPlan, ctx: Ctx): string => {
  const header = [
    `사업계획서 초안 (PSST)`,
    plan.noticeTitle ? `지원사업: ${plan.noticeTitle}` : ctx.notice ? `지원사업: ${ctx.notice.title}` : '',
    plan.item ? `아이템: ${plan.item}` : '',
    plan.industry ? `업종·분야: ${plan.industry}` : '',
    plan.keywords ? `핵심 키워드: ${plan.keywords}` : '',
    `내 조건: ${profileBrief(ctx.profile)}`,
    `작성일: ${new Date().toLocaleDateString('ko-KR')}`,
    '',
  ].filter((line) => line !== undefined)
  const body = PSST.map((section) => {
    const value = plan.sections[section.key].trim()
    return `${'─'.repeat(3)} ${section.title} (${section.en}) ${'─'.repeat(3)}\n${value || '(아직 작성하지 않음)'}`
  })
  return [...header, ...body, '', '※ 초안은 이 브라우저에만 저장됩니다. 제출 전 공고문 양식과 사실관계를 확인하세요.'].join('\n\n')
}

export const planStatus = (plan: BizPlan) => {
  const missing = checkItems(plan)
  const filled = 4 - missing.filter((item) => PSST.some((section) => section.title === item)).length
  return { filled, missing }
}
