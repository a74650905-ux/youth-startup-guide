import { Notice } from '../lib/models'

type Props = {
  notice: Notice
  saved: boolean
  onSave: (notice: Notice) => void
  onDetail: (notice: Notice) => void
}

const daysRemaining = (notice: Notice) => {
  if (notice.recruitmentStatus === '모집마감') return '마감'
  if (!notice.deadline) return notice.recruitmentStatus || '일정 확인'
  const end = new Date(`${notice.deadline}T23:59:59`).getTime()
  const days = Math.ceil((end - Date.now()) / 86400000)
  return days < 0 ? '마감' : days === 0 ? 'D-Day' : `D-${days}`
}

export function NoticeCard({ notice, saved, onSave, onDetail }: Props) {
  const dDay = daysRemaining(notice)
  return <article className="notice-card">
    <div className="card-topline">
      <span className={`source-badge ${notice.source === '기업마당' ? 'business' : 'kstartup'}`}>{notice.source}</span>
      <div className="status-group">{notice.recruitmentStatus && <span className={`recruitment-status ${notice.recruitmentStatus === '모집마감' ? 'closed' : ''}`}>{notice.recruitmentStatus}</span>}<span className={dDay === '마감' ? 'deadline closed' : 'deadline'}>{dDay}</span></div>
    </div>
    <h3>{notice.title}</h3>
    <p className="notice-agency">{notice.agency} · {notice.region}</p>
    <dl className="notice-info">
      <div><dt>분야</dt><dd>{notice.category}</dd></div>
      <div><dt>대상</dt><dd>{notice.target}</dd></div>
      <div><dt>기간</dt><dd>{notice.period || '일정 확인 필요'}</dd></div>
    </dl>
    {notice.benefit && <p className="notice-summary">{notice.benefit}</p>}
    <div className="card-actions">
      <button className="outline-button" onClick={() => onDetail(notice)}>상세 보기</button>
      <button className={saved ? 'saved-button' : 'primary-button'} onClick={() => onSave(notice)}>{saved ? '북마크됨' : '북마크'}</button>
    </div>
  </article>
}
