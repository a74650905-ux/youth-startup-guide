import { useEffect, useMemo, useRef, useState } from 'react'
import type { Notice } from '../lib/models'
import type { UserProfile } from '../lib/profile'
import {
  BizPlan,
  EMPTY_PLAN,
  PSST,
  PsstKey,
  buildPlanText,
  buildPrompt,
  buildSkeleton,
  planStatus,
  profileBrief,
  readPlan,
  writePlan,
} from '../lib/bizplan'
import { copyText, printTarget } from '../lib/share'

type Props = {
  notices: Notice[]
  /** 북마크한 공고 — 선택 목록 맨 위에 둔다. */
  savedNotices: Notice[]
  profile: UserProfile
  /** 공고 상세의 '이 공고로 사업계획서 쓰기'로 들어온 공고 */
  presetNotice: Notice | null
  onPresetConsumed: () => void
  /** 공고를 고르지 않았을 때 공고 찾기로 안내 */
  onGoNotice: () => void
}

export function BizPlanPanel({ notices, savedNotices, profile, presetNotice, onPresetConsumed, onGoNotice }: Props) {
  const [plan, setPlan] = useState<BizPlan>(() => readPlan())
  const [query, setQuery] = useState('')
  const [feedback, setFeedback] = useState('')
  const feedbackTimer = useRef<number | null>(null)

  const flash = (message: string) => {
    setFeedback(message)
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => setFeedback(''), 2400)
  }

  /* 공고 상세에서 '이 공고로 사업계획서 쓰기'로 들어오면 그 공고를 붙잡아 둔다. */
  useEffect(() => {
    if (!presetNotice) return
    setPlan((current) => ({
      ...current,
      noticeId: presetNotice.noticeId,
      noticeSource: presetNotice.source,
      noticeTitle: presetNotice.title,
    }))
    setQuery(presetNotice.title)
    onPresetConsumed()
  }, [presetNotice, onPresetConsumed])

  /* 초안은 입력할 때마다 이 브라우저에 저장한다(서버로 보내지 않는다). */
  useEffect(() => {
    const timer = window.setTimeout(() => writePlan({ ...plan, updatedAt: Date.now() }), 350)
    return () => window.clearTimeout(timer)
  }, [plan])

  const selectedNotice = useMemo(
    () => notices.find((notice) => notice.noticeId === plan.noticeId && notice.source === plan.noticeSource) || null,
    [notices, plan.noticeId, plan.noticeSource],
  )

  const options = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const pool = [...savedNotices, ...notices]
    const seen = new Set<string>()
    const unique = pool.filter((notice) => {
      const key = `${notice.source}:${notice.noticeId}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    const filtered = keyword ? unique.filter((notice) => `${notice.title} ${notice.agency}`.toLowerCase().includes(keyword)) : unique
    return filtered.slice(0, 40)
  }, [notices, savedNotices, query])

  const status = planStatus(plan)
  const patch = (next: Partial<BizPlan>) => setPlan((current) => ({ ...current, ...next }))
  const patchSection = (key: PsstKey, value: string) =>
    setPlan((current) => ({ ...current, sections: { ...current.sections, [key]: value } }))

  const fillSkeleton = (key: PsstKey) => {
    const hasContent = Boolean(plan.sections[key].trim())
    if (hasContent && !window.confirm('이 칸에 이미 쓴 내용이 있습니다. 기본 뼈대(예시 문구)로 바꾸면 지금 내용이 지워집니다. 계속할까요?')) return
    patchSection(key, buildSkeleton(key, plan, { profile, notice: selectedNotice }))
  }

  const ctxNotice = selectedNotice
  const handleCopyPrompt = async () => {
    const ok = await copyText(buildPrompt(plan, { profile, notice: ctxNotice }))
    flash(ok ? 'AI 프롬프트를 복사했습니다. ChatGPT·Claude·Gemini에 붙여넣으세요.' : '복사에 실패했습니다. 브라우저 권한을 확인해 주세요.')
  }
  const handleCopyPlan = async () => {
    const ok = await copyText(buildPlanText(plan, { profile, notice: ctxNotice }))
    flash(ok ? '초안 전체를 복사했습니다.' : '복사에 실패했습니다. 브라우저 권한을 확인해 주세요.')
  }
  const handleReset = () => {
    if (!window.confirm('작성한 초안을 모두 지울까요? 되돌릴 수 없습니다.')) return
    setPlan({ ...EMPTY_PLAN })
    flash('초안을 비웠습니다.')
  }

  return (
    <section className="content-section bizplan-section">
      <div className="section-heading">
        <div>
          <h2>사업계획서 도우미</h2>
          <p>공고와 내 조건을 넣으면 PSST 4개 섹션 뼈대와 AI 프롬프트를 만들어 줍니다. 작성한 글은 이 브라우저에만 저장됩니다.</p>
        </div>
        <span className="tabular bizplan-progress">
          {status.filled}/4 섹션 작성
        </span>
      </div>

      <div className="bizplan-print-area" id="bizplan-print">
        <div className="bizplan-controls">
          <div className="bizplan-notice">
            <label>
              지원사업 검색
              <input
                type="search"
                className="bizplan-search"
                value={query}
                placeholder="공고명·기관 (비우면 전체)"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label>
              공고 선택
              <select
                className="bizplan-notice-select"
                value={selectedNotice ? `${selectedNotice.source}:${selectedNotice.noticeId}` : ''}
                onChange={(event) => {
                  const [source, ...rest] = event.target.value.split(':')
                  const noticeId = rest.join(':')
                  const found = notices.find((notice) => notice.source === source && notice.noticeId === noticeId)
                  patch({ noticeSource: source || '', noticeId: noticeId || '', noticeTitle: found?.title || '' })
                }}
              >
                <option value="">공고 선택 안 함 (일반 초안)</option>
                {options.map((notice) => (
                  <option key={`${notice.source}:${notice.noticeId}`} value={`${notice.source}:${notice.noticeId}`}>
                    {notice.source === 'K-Startup' ? '[K] ' : '[기] '}
                    {notice.title.slice(0, 60)}
                  </option>
                ))}
              </select>
            </label>
            {!selectedNotice && (
              <p className="bizplan-hint">
                공고를 고르면 지원 규모·제외 조건이 프롬프트에 함께 들어갑니다.{' '}
                <button className="text-button" onClick={onGoNotice}>
                  공고 찾기로 이동
                </button>
              </p>
            )}
            {selectedNotice && (
              <div className="bizplan-notice-info">
                <span>{selectedNotice.source}</span>
                <strong>{selectedNotice.title}</strong>
                <span>{selectedNotice.agency}</span>
                {selectedNotice.funding.label && <span>지원 규모 {selectedNotice.funding.label}</span>}
              </div>
            )}
          </div>

          <div className="bizplan-fields">
            <label>
              아이템 한 줄 요약
              <input
                type="text"
                className="bizplan-item"
                value={plan.item}
                maxLength={120}
                placeholder="예: 중소기업 채용공고를 한 번에 모아 주는 알림 서비스"
                onChange={(event) => patch({ item: event.target.value })}
              />
            </label>
            <label>
              업종·분야
              <input
                type="text"
                className="bizplan-industry"
                value={plan.industry}
                maxLength={40}
                placeholder="예: 정보통신·SaaS"
                onChange={(event) => patch({ industry: event.target.value })}
              />
            </label>
            <label>
              핵심 키워드
              <input
                type="text"
                className="bizplan-keywords"
                value={plan.keywords}
                maxLength={200}
                placeholder="예: B2B, 구독형, 청년 채용, 자동화"
                onChange={(event) => patch({ keywords: event.target.value })}
              />
            </label>
          </div>
          <p className="bizplan-profile">
            내 조건: <strong>{profileBrief(profile)}</strong>
            {!profile.birthDate && !profile.sido && <span> · 공고 찾기 탭에서 조건을 입력하면 더 정확해집니다.</span>}
          </p>
        </div>

        <div className="psst-list">
          {PSST.map((section, index) => {
            const value = plan.sections[section.key]
            return (
              <article className="psst-card" key={section.key} data-section={section.key}>
                <div className="psst-head">
                  <h3>
                    <span className="psst-order tabular">{index + 1}</span>
                    {section.title} <em>{section.en}</em>
                  </h3>
                  <span className="tabular psst-count">{value.trim().length.toLocaleString()}자</span>
                </div>
                <ul className="psst-guide">
                  {section.guide.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <textarea
                  className={`psst-text psst-${section.key}`}
                  rows={8}
                  value={value}
                  placeholder="여기에 작성하세요. 비어 있으면 아래 '기본 뼈대 넣기'로 예시 문구를 채울 수 있습니다."
                  onChange={(event) => patchSection(section.key, event.target.value)}
                />
                <div className="psst-print" aria-hidden="true">
                  {value}
                </div>
                <div className="psst-actions">
                  <button className="outline-button" onClick={() => fillSkeleton(section.key)}>
                    기본 뼈대 넣기
                  </button>
                </div>
              </article>
            )
          })}
        </div>

        <section className="bizplan-ai">
          <h3>AI에 붙여넣을 맞춤 프롬프트</h3>
          <p>
            선택한 공고(사업명·지원 규모·제외 조건)와 내 조건, 내가 적은 키워드를 한 번에 조합합니다. ChatGPT·Claude·Gemini에 붙여넣으면 PSST
            초안을 만들어 줍니다.
          </p>
          <textarea className="bizplan-prompt" readOnly rows={6} value={buildPrompt(plan, { profile, notice: ctxNotice })} />
          <div className="psst-print" aria-hidden="true">
            {buildPrompt(plan, { profile, notice: ctxNotice })}
          </div>
          <p className="detail-note">
            프롬프트에는 “확인되지 않은 수치를 만들지 말 것”과 “대필이 아닌 초안”이라는 조건이 들어 있습니다. 최종 문장은 본인이 확인하고 고쳐
            주세요.
          </p>
        </section>
      </div>

      <div className="bizplan-footer no-print">
        <div className="bizplan-footer-actions">
          <button className="primary-button" onClick={() => void handleCopyPrompt()}>
            AI 프롬프트 복사
          </button>
          <button className="outline-button" onClick={() => void handleCopyPlan()}>
            초안 전체 복사
          </button>
          <button className="outline-button" onClick={() => printTarget('bizplan')}>
            인쇄·PDF 저장
          </button>
          <button className="outline-button" onClick={handleReset}>
            초안 비우기
          </button>
        </div>
        {feedback && (
          <p className="copy-feedback" role="status">
            {feedback}
          </p>
        )}
        <p className="detail-note">
          선정을 보장하는 유료 대필·컨설팅은 신고 대상입니다. 이 도구는 본인이 쓰는 초안을 돕는 용도이며, 작성한 내용의 사실관계는 본인이
          확인해야 합니다.
        </p>
      </div>
    </section>
  )
}
