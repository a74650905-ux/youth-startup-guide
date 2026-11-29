import type { Tip } from '../lib/guides'

/** 주의사항 목록. 공고 상세·체크리스트·창업공간 상세에서 같은 모양으로 쓴다. */
export function TipList({ tips }: { tips: Tip[] }) {
  return (
    <ul className="tip-list">
      {tips.map((tip) => (
        <li key={tip.title}>
          <strong>{tip.title}</strong>
          <span>{tip.body}</span>
        </li>
      ))}
    </ul>
  )
}

/** 강조가 필요한 단일 경고 블록. */
export function CautionBox({ title, body }: Tip) {
  return (
    <div className="caution-box" role="note">
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  )
}
