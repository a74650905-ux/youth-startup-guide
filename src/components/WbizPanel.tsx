import { WBIZ_CENTERS, WBIZ_HOME, WBIZ_NOTE } from '../lib/wbiz'

type Props = {
  /** 지금 고른 시·도. 같은 지역 센터를 강조한다. */
  region: string
}

/** 여성기업종합지원센터(WBIZ) 안내 — 공공데이터에 빠진 전용 입주 공고·센터를 따로 알려 준다. */
export function WbizPanel({ region }: Props) {
  const localCenters = WBIZ_CENTERS.filter((center) => center.regions.includes(region))

  return (
    <section className="wbiz-panel" aria-label="여성기업종합지원센터 WBIZ 안내">
      <div className="wbiz-head">
        <div>
          <p className="eyebrow">WBIZ</p>
          <h3>여성기업종합지원센터(WBIZ) 지역센터</h3>
          <p className="wbiz-note">{WBIZ_NOTE}</p>
        </div>
        <a className="outline-button wbiz-link" href={WBIZ_HOME} target="_blank" rel="noopener noreferrer">
          WBIZ 바로가기
        </a>
      </div>
      <details className="wbiz-centers" open>
        <summary>
          지역센터 18곳 연락처·주소
          {localCenters.length > 0 && <span className="wbiz-region-chip">{region}: {localCenters.map((center) => center.name).join(' · ')}</span>}
        </summary>
        <ul className="wbiz-list">
          {WBIZ_CENTERS.map((center) => (
            <li key={center.name} className={center.regions.includes(region) ? 'is-region' : undefined} data-center={center.name}>
              <strong>{center.name}</strong>
              <a className="wbiz-phone tabular" href={`tel:${center.phone.replace(/-/g, '')}`}>
                {center.phone}
              </a>
              <span className="wbiz-address">{center.address}</span>
            </li>
          ))}
        </ul>
        <p className="wbiz-foot">출처: 여성기업종합지원센터 누리집 · 입주 공고·자격은 센터마다 다르니 방문 전에 전화로 확인하세요.</p>
      </details>
    </section>
  )
}
