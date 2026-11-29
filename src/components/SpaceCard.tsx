import { SpaceGroup } from '../lib/models'

type Props = { space: SpaceGroup; onDetail: (space: SpaceGroup) => void }

export const mapLink = (space: SpaceGroup) =>
  `https://map.naver.com/p/search/${encodeURIComponent(`${space.name} ${space.address}`.trim())}`

export const countLabel = (space: SpaceGroup) => (space.countMissing ? '공간 수 확인 필요' : `공간 ${space.count.toLocaleString()}개`)

export function SpaceCard({ space, onDetail }: Props) {
  const extraPlaces = space.places.length - 1
  return <article className="space-card">
    <div className="space-header">
      <span className="space-type">{space.type}</span>
      <span className="space-count tabular">{countLabel(space)}</span>
    </div>
    <h3>{space.name}</h3>
    <p className="space-address">
      {space.address}
      {extraPlaces > 0 && <span className="space-more"> 외 {extraPlaces}곳</span>}
    </p>
    {(space.places.length > 1 || space.postalCode) && (
      <p className="space-meta">
        {[space.places.length > 1 ? `건물·지점 ${space.places.length}곳` : '', space.postalCode && `우편번호 ${space.postalCode}`].filter(Boolean).join(' · ')}
      </p>
    )}
    <dl className="space-contact">
      <div><dt>홈페이지</dt><dd>{space.homepage ? <a href={space.homepage} target="_blank" rel="noreferrer">{space.homepage.replace(/^https?:\/\//, '')}</a> : '등록된 홈페이지 없음 · 기관 문의 필요'}</dd></div>
      <div><dt>전화</dt><dd>API에 전화번호 없음 · 기관 문의 필요</dd></div>
      <div><dt>접수</dt><dd>사전 문의 후 방문·온라인 접수 (센터별 상이)</dd></div>
    </dl>
    <p className="space-intro">{space.intro || '센터 소개 정보는 등록 데이터에 없습니다. 운영 조건은 센터에 확인해 주세요.'}</p>
    <div className="card-actions">
      <button className="outline-button" onClick={() => onDetail(space)}>상세 보기</button>
      <a className="space-link-button" href={mapLink(space)} target="_blank" rel="noreferrer">지도 보기</a>
    </div>
  </article>
}
