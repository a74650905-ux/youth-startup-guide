import { Space } from '../lib/models'
import { mapLink } from './SpaceCard'

type Props = { space: Space | null; onClose: () => void }

export function SpaceModal({ space, onClose }: Props) {
  if (!space) return null
  const coord = space.latitude && space.longitude ? `${space.latitude}, ${space.longitude}` : ''
  return <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
    <section className="modal" role="dialog" aria-modal="true" aria-label="창업공간 상세" onMouseDown={(event) => event.stopPropagation()}>
      <div className="modal-heading">
        <div>
          <span className="space-type">{space.type}</span>
          <h2>{space.name}</h2>
        </div>
        <button className="icon-button" onClick={onClose} aria-label="닫기">×</button>
      </div>
      <div className="detail-grid">
        <p><strong>지역</strong>{space.region || '지역 정보 확인 필요'}</p>
        <p><strong>제공 공간</strong>{space.count === '정보 없음' ? '정보 없음 · 기관 문의 필요' : `${space.count}개`}</p>
        <p><strong>주소</strong>{space.address}</p>
        <p><strong>우편번호</strong>{space.postalCode || '정보 없음'}</p>
        <p><strong>건물명</strong>{space.building || '정보 없음'}</p>
        <p><strong>좌표</strong>{coord || '정보 없음'}</p>
        <p><strong>운영기관</strong>등록 데이터에 운영기관 항목 없음 · 기관 문의 필요</p>
        <p><strong>등록 ID</strong>{space.id}</p>
      </div>
      <section className="detail-section">
        <h3>문의처</h3>
        <p>
          홈페이지: {space.homepage ? <a href={space.homepage} target="_blank" rel="noreferrer">{space.homepage}</a> : '등록된 홈페이지가 없습니다. 기관 문의 필요'}
        </p>
        <p>전화: 창업공간 API가 전화번호를 제공하지 않습니다. 홈페이지 또는 1357(창업지원 통합콜센터)로 센터 문의처를 확인해 주세요.</p>
      </section>
      <section className="detail-section">
        <h3>신청 절차 안내</h3>
        <ol className="step-list">
          <li>센터 홈페이지에서 입주 공고·모집 일정을 확인합니다.</li>
          <li>전화 또는 방문으로 입주 자격·공간 유무를 사전 문의합니다.</li>
          <li>센터가 안내하는 서류(사업계획서·사업자등록증 등)를 준비해 온라인 또는 방문 접수합니다.</li>
        </ol>
        <p className="detail-note">위 순서는 일반적인 절차입니다. 실제 접수 방법·기간은 센터마다 다르므로 반드시 해당 센터에 확인해 주세요.</p>
      </section>
      <section className="detail-section">
        <h3>센터 소개</h3>
        <p>{space.intro || '센터 소개 정보는 등록 데이터에 없습니다. 운영 조건은 센터에 확인해 주세요.'}</p>
      </section>
      <div className="modal-actions">
        <a className="primary-button link-button" href={mapLink(space)} target="_blank" rel="noreferrer">지도에서 위치 보기</a>
      </div>
    </section>
  </div>
}
