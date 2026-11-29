import { SETTLEMENT_CAUTION, SETTLEMENT_STEPS } from '../lib/guides'
import { CautionBox } from './TipList'

type Props = {
  tasks: Record<string, boolean>
  onToggle: (id: string) => void
}

/** '내 체크리스트' 탭 — 합격 후 정산·집행 4단계 체크리스트 (localStorage 연동) */
export function SettlementChecklist({ tasks, onToggle }: Props) {
  const done = SETTLEMENT_STEPS.filter((step) => tasks[step.id]).length
  return (
    <section className="settlement-section" aria-label="합격 후 정산·집행 체크리스트">
      <div className="section-heading">
        <div>
          <p className="eyebrow">AFTER ACCEPTANCE</p>
          <h2>합격 후 정산·집행 체크리스트</h2>
        </div>
        <span className="tabular settlement-progress">
          {done}/{SETTLEMENT_STEPS.length} 완료
        </span>
      </div>
      <p className="profile-lead">
        지원금은 받은 뒤가 더 까다롭습니다. 협약 체결 직후부터 이 순서로 준비하면 정산에서 되돌아가는 일을 줄일 수 있습니다. 체크한 항목은 이 기기에 저장됩니다.
      </p>

      <ol className="settlement-steps">
        {SETTLEMENT_STEPS.map((step) => {
          const checked = Boolean(tasks[step.id])
          return (
            <li key={step.id} className={checked ? 'settlement-step done' : 'settlement-step'} data-step={step.id}>
              <label className="settlement-check">
                <input type="checkbox" checked={checked} onChange={() => onToggle(step.id)} />
                <span className="settlement-order tabular">{step.order}</span>
                <span className="settlement-title">
                  <strong>{step.title}</strong>
                  <em>{step.summary}</em>
                </span>
              </label>
              <ul className="settlement-points">
                {step.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <p className="settlement-caution">주의 · {step.caution}</p>
            </li>
          )
        })}
      </ol>

      <div className="caution-wrap">
        <CautionBox {...SETTLEMENT_CAUTION} />
      </div>
    </section>
  )
}
