import type { EligibilityResult } from '../lib/profile'

const levelClass = (level: EligibilityResult['level']) => (level === '지원 가능' ? 'ok' : level === '요건 미충족' ? 'fail' : 'check')

type Props = {
  result: EligibilityResult
  /** 이유를 배지 옆에 함께 보여 줄지 (모달에서는 별도 목록으로 보여 준다) */
  showReason?: boolean
  label?: string
}

/** 공고 카드·상세에 붙는 3단계 자가진단 배지. 마우스를 올리면 판정 근거가 모두 보인다. */
export function EligibilityBadge({ result, showReason = true, label }: Props) {
  const tooltip = [label, ...result.checks.map((check) => `[${check.key}] ${check.text}`)].filter(Boolean).join('\n')
  return (
    <div className="eligibility-row" title={tooltip} data-level={result.level}>
      <span className={`eligibility-badge ${levelClass(result.level)}`}>{result.level}</span>
      {showReason && <span className="eligibility-reason">{result.reason}</span>}
    </div>
  )
}

/** 상세 모달용 — 항목별 판정 근거 목록 */
export function EligibilityDetail({ result }: { result: EligibilityResult }) {
  const mark: Record<string, string> = { ok: '○', fail: '×', none: '–', unknown: '?' }
  return (
    <div className="eligibility-detail" data-level={result.level}>
      <p className="eligibility-headline">
        <span className={`eligibility-badge ${levelClass(result.level)}`}>{result.level}</span>
        <span>{result.reason}</span>
      </p>
      <ul className="eligibility-checks">
        {result.checks.map((check) => (
          <li key={check.key} data-level={check.level}>
            <strong>
              {mark[check.level]} {check.key}
            </strong>
            <span>{check.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
