import { Notice } from '../lib/models'
import type { EligibilityResult } from '../lib/profile'
import { APPLICATION_TIPS, ELIGIBILITY_TIPS, SETTLEMENT_TIPS, YOUTH_SCHOOL_CAUTION } from '../lib/guides'
import { CautionBox, TipList } from './TipList'
import { EligibilityDetail } from './EligibilityBadge'

type Props = { notice: Notice | null; eligibility?: EligibilityResult | null; onClose: () => void }

export function NoticeModal({ notice, eligibility, onClose }: Props) {
  if (!notice) return null
  const status = notice.status || notice.recruitmentStatus || '공고문 확인'
  const statusText = notice.statusNote ? `${status} (${notice.statusNote})` : status
  const regionText = notice.nationwide ? '전국(공통)' : notice.region || '지역 확인'
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
    <section className="modal" role="dialog" aria-modal="true" aria-label="지원사업 상세" onMouseDown={event => event.stopPropagation()}>
      <div className="modal-heading"><div><span className="source-badge">{notice.source}</span><h2>{notice.title}</h2></div><button className="icon-button" onClick={onClose} aria-label="닫기">×</button></div>
      <div className="card-badges">
        <span className={`recruitment-status ${notice.status === '모집중' ? 'open' : notice.status === '상시접수' ? 'ongoing' : notice.status === '마감' ? 'closed' : 'check'}`}>{status}</span>
        {notice.supportType && <span className={`support-badge ${notice.supportType.replace(/[\s/]/g, '-')}`}>{notice.supportType}</span>}
        {notice.category && <span className="type-badge">{notice.category}</span>}
        {notice.stages?.map((stage) => <span key={stage} className="stage-badge">{stage}</span>)}
      </div>
      {notice.youthSchool && (
        <div className="caution-wrap">
          <CautionBox {...YOUTH_SCHOOL_CAUTION} />
        </div>
      )}
      {eligibility && (
        <section className="detail-section">
          <h3>내 조건 자가진단</h3>
          <EligibilityDetail result={eligibility} />
        </section>
      )}
      <div className="detail-grid">
        <p><strong>신청 기간</strong>{notice.period || notice.deadline || '일정 확인 필요'}</p>
        <p><strong>모집 상태</strong>{statusText}</p>
        <p><strong>지역</strong>{regionText}</p>
        <p><strong>지원 성격</strong>{notice.supportType || '공고문 확인'}</p>
        <p><strong>소관 기관</strong>{notice.agency}</p>
        {notice.department && <p><strong>담당 부서</strong>{notice.department}</p>}
        {notice.integratedName && <p><strong>통합 공고</strong>{notice.integratedName}</p>}
        <p><strong>지원 분야</strong>{notice.category}</p>
        <p><strong>지원 대상</strong>{notice.target}</p>
        <p><strong>업력 기준</strong>{notice.stages?.length ? notice.stages.join(' · ') : '공고문 확인 필요'}</p>
        <p><strong>우대·창업 기간</strong>{notice.preferred}</p>
      </div>
      <section className="detail-section"><h3>사업 요약</h3><p>{notice.body || '상세 내용은 공고 원문에서 확인해 주세요.'}</p></section>
      {notice.applyMethod && <section className="detail-section"><h3>신청 방법</h3><p>{notice.applyMethod}</p></section>}
      {notice.contact && <section className="detail-section"><h3>문의처</h3><p>{notice.contact}</p></section>}
      <section className="detail-section"><h3>접수·마감 시 주의</h3><TipList tips={APPLICATION_TIPS} /></section>
      <section className="detail-section"><h3>자격 요건 확인</h3><TipList tips={ELIGIBILITY_TIPS} /></section>
      <section className="detail-section"><h3>합격 후 집행·정산</h3><TipList tips={SETTLEMENT_TIPS} /></section>
      {notice.link ? <a className="primary-button link-button" href={notice.link} target="_blank" rel="noreferrer">원문 공고 보기</a> : <div className="link-placeholder">원문 링크는 연결된 데이터에 없습니다.</div>}
    </section>
  </div>
}
