import { useState } from 'react'
import { Notice } from '../lib/models'
import type { EligibilityResult } from '../lib/profile'
import { APPLICATION_TIPS, ELIGIBILITY_TIPS, SETTLEMENT_TIPS, YOUTH_SCHOOL_CAUTION } from '../lib/guides'
import { copyText } from '../lib/share'
import { CautionBox, TipList } from './TipList'
import { EligibilityDetail } from './EligibilityBadge'

type Props = {
  notice: Notice | null
  eligibility?: EligibilityResult | null
  onClose: () => void
  /** 마감일을 .ics 캘린더 일정으로 내려받기 */
  onIcs?: (notice: Notice) => void
  /** 이 공고로 사업계획서 도우미 열기 */
  onPlan?: (notice: Notice) => void
}

const statusText = (notice: Notice) => {
  const status = notice.status || notice.recruitmentStatus || '공고문 확인'
  return notice.statusNote ? `${status} (${notice.statusNote})` : status
}

const statusClass = (notice: Notice) =>
  notice.status === '모집중' ? 'open' : notice.status === '접수예정' ? 'upcoming' : notice.status === '상시접수' ? 'ongoing' : notice.status === '마감' ? 'closed' : 'check'

const fileKind = (name: string) => {
  const extension = name.split('.').pop()?.toUpperCase() || ''
  return extension && extension.length <= 5 ? extension : '파일'
}

const noticeToText = (notice: Notice) =>
  [
    notice.title,
    `${notice.source} · ${notice.agency}`,
    `모집 상태: ${statusText(notice)}`,
    `신청 기간: ${notice.period || '일정 확인 필요'}`,
    `지역: ${notice.nationwide ? '전국(공통)' : notice.region}`,
    `지원 대상: ${notice.target}`,
    notice.funding?.label ? `지원 규모: ${notice.funding.label}${notice.funding.loan ? ' (상환 필요)' : ''}` : '',
    notice.exclusion ? `신청 제외 대상: ${notice.exclusion}` : '',
    notice.attachments.length ? `첨부: ${notice.attachments.join(', ')}` : '',
    notice.link ? `원문: ${notice.link}` : '',
  ]
    .filter(Boolean)
    .join('\n')

export function NoticeModal({ notice, eligibility, onClose, onIcs, onPlan }: Props) {
  const [copied, setCopied] = useState(false)
  if (!notice) return null
  const hwp = notice.attachments.filter((name) => /\.hwpx?$/i.test(name))

  const handleCopy = async () => {
    const ok = await copyText(noticeToText(notice))
    setCopied(ok)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={onClose}
    >
      <section className="modal" role="dialog" aria-modal="true" aria-label="지원사업 상세" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <span className="source-badge">{notice.source}</span>
            <h2>{notice.title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>
        <div className="card-badges">
          <span className={`recruitment-status ${statusClass(notice)}`}>{notice.status}</span>
          {notice.firstCome && <span className="stage-badge first-come">선착순</span>}
          {notice.funding?.loan && <span className="stage-badge loan">상환 필요</span>}
          {notice.supportType && <span className={`support-badge ${notice.supportType.replace(/[\s/]/g, '-')}`}>{notice.supportType}</span>}
          {notice.category && <span className="type-badge">{notice.category}</span>}
          {notice.stages?.map((stage) => (
            <span key={stage} className="stage-badge">
              {stage}
            </span>
          ))}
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
          <p>
            <strong>신청 기간</strong>
            {notice.period || notice.deadline || '일정 확인 필요'}
          </p>
          <p>
            <strong>모집 상태</strong>
            {statusText(notice)}
          </p>
          <p>
            <strong>지역</strong>
            {notice.nationwide ? '전국(공통)' : notice.region || '지역 확인'}
          </p>
          <p>
            <strong>지원 성격</strong>
            {notice.supportType || '공고문 확인'}
          </p>
          <p>
            <strong>지원 규모</strong>
            {notice.funding?.label || '공고문 확인'}
          </p>
          <p>
            <strong>내 부담·상환</strong>
            {[notice.funding?.selfPay, notice.funding?.loan ? '상환 필요(융자·대출)' : ''].filter(Boolean).join(' · ') || '공고문 확인'}
          </p>
          <p>
            <strong>소관 기관</strong>
            {notice.agency}
          </p>
          {notice.department && (
            <p>
              <strong>담당 부서</strong>
              {notice.department}
            </p>
          )}
          {notice.integratedName && (
            <p>
              <strong>통합 공고</strong>
              {notice.integratedName}
            </p>
          )}
          <p>
            <strong>지원 대상</strong>
            {notice.target}
          </p>
          <p>
            <strong>업력 기준</strong>
            {notice.stages?.length ? notice.stages.join(' · ') : '공고문 확인 필요'}
          </p>
          <p>
            <strong>우대·창업 기간</strong>
            {notice.preferred}
          </p>
        </div>

        {notice.funding?.label && (
          <section className="detail-section">
            <h3>지원 규모·자부담</h3>
            <ul className="funding-list">
              {notice.funding.amount && (
                <li>
                  <span>지원 금액</span>
                  <strong>{notice.funding.amount}</strong>
                </li>
              )}
              {notice.funding.ratio && (
                <li>
                  <span>지원 비율</span>
                  <strong>{notice.funding.ratio}</strong>
                </li>
              )}
              <li>
                <span>자부담</span>
                <strong>{notice.funding.selfPay || '공고문 확인'}</strong>
              </li>
              <li>
                <span>상환 여부</span>
                <strong>{notice.funding.loan ? '갚아야 하는 돈(융자·대출)' : '보조금(상환 없음)'}</strong>
              </li>
            </ul>
            <p className="detail-note">금액은 공고문 문장에서 자동으로 뽑은 값입니다. 실제 지원 규모·비율은 공고문 원문이 기준입니다.</p>
          </section>
        )}

        {notice.exclusion && (
          <section className="detail-section exclusion-section">
            <h3>신청 제외 대상</h3>
            <p>{notice.exclusion}</p>
            {notice.dupRestricted && (
              <p className="exclusion-warn">올해 다른 중앙정부·공공기관 창업사업화 지원사업에 선정된 경우 신청이 제한될 수 있습니다. 내 조건에 선정 이력을 체크하면 공고마다 경고가 표시됩니다.</p>
            )}
          </section>
        )}

        <section className="detail-section">
          <h3>첨부 공고문</h3>
          {notice.attachments.length ? (
            <>
              <ul className="attachment-list">
                {notice.attachments.map((name) => (
                  <li key={name}>
                    <span className="attachment-kind">{fileKind(name)}</span>
                    <span className="attachment-name">{name}</span>
                  </li>
                ))}
              </ul>
              {hwp.length > 0 && (
                <p className="detail-note hwp-note">
                  한글(HWP·HWPX) 파일은 모바일에서 바로 열리지 않을 수 있습니다. 열리지 않으면 PC에서 한컴오피스 뷰어로 열거나, 아래 원문 공고 페이지에서 미리보기를 이용하세요.
                </p>
              )}
              <p className="detail-note">파일 내려받기는 원문 공고 페이지에서 할 수 있습니다.</p>
            </>
          ) : (
            <p className="detail-note">이 데이터에는 첨부 파일 목록이 없습니다. 원문 공고 페이지에서 공고문(PDF·HWP)을 확인하세요.</p>
          )}
        </section>

        <section className="detail-section">
          <h3>사업 요약</h3>
          <p>{notice.body || '상세 내용은 공고 원문에서 확인해 주세요.'}</p>
        </section>
        {notice.applyMethod && (
          <section className="detail-section">
            <h3>신청 방법</h3>
            <p>{notice.applyMethod}</p>
          </section>
        )}
        {notice.contact && (
          <section className="detail-section">
            <h3>문의처</h3>
            <p>{notice.contact}</p>
          </section>
        )}
        <section className="detail-section">
          <h3>접수·마감 시 주의</h3>
          <TipList tips={APPLICATION_TIPS} />
        </section>
        <section className="detail-section">
          <h3>자격 요건 확인</h3>
          <TipList tips={ELIGIBILITY_TIPS} />
        </section>
        <section className="detail-section">
          <h3>합격 후 집행·정산</h3>
          <TipList tips={SETTLEMENT_TIPS} />
        </section>

        <div className="modal-actions">
          {notice.link ? (
            <a className="primary-button link-button" href={notice.link} target="_blank" rel="noreferrer">
              원문 공고 보기
            </a>
          ) : (
            <span className="link-placeholder">원문 링크는 연결된 데이터에 없습니다.</span>
          )}
          {notice.applyUrl && (
            <a className="outline-button link-button" href={notice.applyUrl} target="_blank" rel="noreferrer">
              온라인 신청
            </a>
          )}
          {notice.deadline && onIcs && (
            <button className="outline-button" onClick={() => onIcs(notice)}>
              캘린더에 마감일 추가(.ics)
            </button>
          )}
          {onPlan && (
            <button className="outline-button" onClick={() => onPlan(notice)}>
              이 공고로 사업계획서 쓰기
            </button>
          )}
          <button className="outline-button" onClick={() => void handleCopy()}>
            {copied ? '복사됨' : '공고 정보 복사'}
          </button>
        </div>
      </section>
    </div>
  )
}
