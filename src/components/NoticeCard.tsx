import { Notice, daysUntil } from '../lib/models'
import type { EligibilityResult } from '../lib/profile'
import { EligibilityBadge } from './EligibilityBadge'

type Props = {
  notice: Notice
  saved: boolean
  onSave: (notice: Notice) => void
  onDetail: (notice: Notice) => void
  /** '내 조건' 프로필이 입력됐을 때만 값이 있다. */
  eligibility?: EligibilityResult | null
}

const deadlineLabel = (notice: Notice) => {
  if (notice.status === '마감') return '마감'
  if (notice.status === '접수예정') return notice.statusNote || '접수 예정'
  if (notice.status === '상시접수') return notice.statusNote || '상시접수'
  if (notice.status === '일정확인') return notice.statusNote || '일정 확인'
  if (!notice.deadline) return '일정 확인'
  // 날짜만 비교한다(시각을 섞으면 오늘 마감이 D-1 로 밀린다).
  const days = daysUntil(notice.deadline)
  return days <= 0 ? 'D-Day' : `D-${days}`
}

const statusClass = (notice: Notice) =>
  notice.status === '모집중' ? 'open' : notice.status === '접수예정' ? 'upcoming' : notice.status === '상시접수' ? 'ongoing' : notice.status === '마감' ? 'closed' : 'check'

/** 7일 이내 마감은 마감 칩을 강조한다. */
const isUrgent = (notice: Notice) => {
  if (notice.status !== '모집중' || !notice.deadline) return false
  const days = daysUntil(notice.deadline)
  return days >= 0 && days <= 7
}

export function NoticeCard({ notice, saved, onSave, onDetail, eligibility }: Props) {
  const status = notice.status || '일정확인'
  const regionLabel = notice.nationwide ? '전국(공통)' : notice.region || '지역 확인'
  const funding = notice.funding?.label || ''
  return (
    <article
      className={`notice-card${eligibility ? ` eligible-${eligibility.level === '지원 가능' ? 'ok' : eligibility.level === '요건 미충족' ? 'fail' : 'check'}` : ''}`}
      data-notice-id={notice.id}
      data-status={status}
    >
      <div className="card-topline">
        <span className={`source-badge ${notice.source === '기업마당' ? 'business' : 'kstartup'}`}>{notice.source}</span>
        <div className="status-group">
          <span className={`recruitment-status ${statusClass(notice)}`}>{status}</span>
          <span
            className={`deadline${notice.status === '마감' ? ' closed' : ''}${isUrgent(notice) ? ' urgent' : ''}`}
            data-deadline={notice.deadline || ''}
          >
            {deadlineLabel(notice)}
          </span>
        </div>
      </div>
      <h3>{notice.title}</h3>
      <p className="notice-agency">
        {notice.agency} · <span className={notice.nationwide ? 'region-common' : undefined}>{regionLabel}</span>
      </p>
      {eligibility && <EligibilityBadge result={eligibility} />}
      <div className="card-badges">
        <span className={`support-badge ${notice.supportType?.replace(/[\s/]/g, '-') || ''}`}>{notice.supportType || '성격 미분류'}</span>
        {notice.category && <span className="type-badge">{notice.category}</span>}
        {notice.stages?.map((stage) => (
          <span key={stage} className="stage-badge">
            {stage}
          </span>
        ))}
        {!notice.stages?.length && <span className="stage-badge muted">업력 미표기</span>}
        {notice.firstCome && <span className="stage-badge first-come">선착순</span>}
        {notice.funding?.loan && <span className="stage-badge loan">상환 필요</span>}
        {notice.youthSchool && <span className="stage-badge school">사관학교 조건 확인</span>}
      </div>
      {funding && (
        <p className="notice-funding">
          <span>지원 규모</span> {funding}
        </p>
      )}
      <dl className="notice-info">
        <div>
          <dt>대상</dt>
          <dd>{notice.target}</dd>
        </div>
        <div>
          <dt>기간</dt>
          <dd>{notice.period || '일정 확인 필요'}</dd>
        </div>
      </dl>
      {notice.benefit && <p className="notice-summary">{notice.benefit}</p>}
      <div className="card-actions">
        <button className="outline-button" onClick={() => onDetail(notice)}>
          상세 보기
        </button>
        <button className={saved ? 'saved-button' : 'primary-button'} onClick={() => onSave(notice)}>
          {saved ? '북마크됨' : '북마크'}
        </button>
      </div>
    </article>
  )
}
