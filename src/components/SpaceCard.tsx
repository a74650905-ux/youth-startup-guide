import { Space } from '../lib/models'
type Props = { space: Space }
export function SpaceCard({ space }: Props) {
  const countLabel = space.count === '정보 없음' ? '공간 수 확인 필요' : `공간 ${space.count}개`
  return <article className="space-card">
    <div className="space-header"><span className="space-type">{space.type}</span><span className="space-count tabular">{countLabel}</span></div>
    <h3>{space.name}</h3>
    <p className="space-address">{space.address}</p>
    {(space.building || space.postalCode) && <p className="space-meta">{[space.building, space.postalCode && `우편번호 ${space.postalCode}`].filter(Boolean).join(' · ')}</p>}
    {(space.latitude || space.longitude) && <p className="space-meta tabular">좌표 {space.latitude || '-'}, {space.longitude || '-'}</p>}
    <p className="space-intro">{space.intro || '센터 소개 정보는 등록 데이터에 없습니다. 운영 조건은 센터에 확인해 주세요.'}</p>
    {space.homepage ? <a className="space-link" href={space.homepage} target="_blank" rel="noreferrer">센터 홈페이지 보기</a> : <div className="link-placeholder small">등록된 홈페이지 정보가 없습니다.</div>}
  </article>
}
