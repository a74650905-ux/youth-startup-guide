import { ROADMAP, ROADMAP_DISCLAIMER, isCurrentSeason } from '../lib/roadmap'

type Props = {
  /** 이 사업 이름으로 공고를 검색해 '공고 찾기'로 넘긴다. */
  onSearch?: (term: string) => void
}

const currentMonth = () => {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', month: '2-digit' }).format(new Date())
    return Number(formatted)
  } catch {
    return new Date().getMonth() + 1
  }
}

/** 연간 주요 지원사업 일정 — 월별 대표 공고 시기 안내 */
export function RoadmapPanel({ onSearch }: Props) {
  const month = currentMonth()
  const current = ROADMAP.filter((item) => isCurrentSeason(item, month))

  return (
    <section className="content-section roadmap-section">
      <div className="section-heading">
        <div>
          <h2>연간 주요 지원사업 일정</h2>
          <p>해마다 반복되는 대표 사업의 통상 공고 시기입니다. 지금 준비할 시기를 굵게 표시했습니다.</p>
        </div>
        <span className="tabular">{month}월 기준</span>
      </div>

      {current.length > 0 && (
        <div className="roadmap-now">
          <span>지금 준비할 시기</span>
          <p>{current.map((item) => `${item.name}(${item.months})`).join(' · ')}</p>
        </div>
      )}

      <ol className="roadmap-list">
        {ROADMAP.map((item) => (
          <li key={item.id} className={isCurrentSeason(item, month) ? 'roadmap-item current' : 'roadmap-item'} data-month={item.monthStart}>
            <div className="roadmap-when">
              <strong>{item.months}</strong>
              <span className="roadmap-category">{item.category}</span>
            </div>
            <div className="roadmap-body">
              <h3>{item.name}</h3>
              <p className="roadmap-org">{item.org}</p>
              <p className="roadmap-who">
                <span>대상</span> {item.who}
              </p>
              <p className="roadmap-note">{item.note}</p>
              <div className="roadmap-actions">
                <a className="text-link" href={item.link} target="_blank" rel="noreferrer">
                  {item.linkLabel}
                </a>
                {onSearch && (
                  <button className="text-button" onClick={() => onSearch(item.name)}>
                    이 사업 공고 찾기
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>

      <p className="detail-note roadmap-disclaimer">{ROADMAP_DISCLAIMER}</p>

      <section className="roadmap-steps">
        <h3>시기별 준비 순서</h3>
        <ol className="step-list">
          <li>내 조건(나이·지역·업력)을 먼저 진단해 신청 가능한 사업을 추립니다.</li>
          <li>관심 공고의 마감일을 캘린더(.ics)로 저장해 마감 3일 전 알림을 받습니다.</li>
          <li>사업계획서 도우미에서 PSST 초안을 먼저 쓰고, 공고문 양식에 맞춰 옮깁니다.</li>
          <li>접수 마감 2~3일 전에 제출하고 접수증을 캡처해 둡니다.</li>
        </ol>
      </section>
    </section>
  )
}
