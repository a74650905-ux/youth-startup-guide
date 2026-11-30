import { useEffect, useMemo, useState } from 'react'
import { BusinessStatus, calcAge, EMPTY_PROFILE, EmploymentStatus, REGION_OPTIONS, SelectionHistory, UserProfile } from '../lib/profile'

type Props = {
  open: boolean
  profile: UserProfile
  onClose: () => void
  /** 마지막 단계에서 입력한 조건을 한 번에 적용하고 닫는다. */
  onApply: (patch: Partial<UserProfile>) => void
}

/**
 * 스텝형 맞춤 진단 — 한 화면에 질문 1~2개만 두고 ← 이전 / 다음 → 으로 넘어간다.
 * 폼을 한 번에 보여 주면 무엇을 먼저 넣어야 할지 몰라 이탈하는 사용자를 위해 만들었다.
 */
const STEPS = [
  { id: 'age', title: '나이', question: '나이를 알려 주세요.' },
  { id: 'region', title: '지역', question: '어디에 살고 있나요?' },
  { id: 'business', title: '창업 단계', question: '사업자등록이 되어 있나요?' },
  { id: 'employment', title: '현재 상태', question: '지금 재직 중인가요?' },
  { id: 'selection', title: '선정 이력', question: '올해 다른 창업사업에 선정된 적이 있나요?' },
] as const

export function StepDiagnosis({ open, profile, onClose, onApply }: Props) {
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<UserProfile>(profile)

  useEffect(() => {
    if (open) {
      setDraft({ ...EMPTY_PROFILE, ...profile })
      setStep(0)
    }
  }, [open, profile])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const age = useMemo(() => (draft.birthDate ? calcAge(draft.birthDate, draft.baseDate) : null), [draft.birthDate, draft.baseDate])
  const canNext = useMemo(() => {
    const current = STEPS[step].id
    if (current === 'age') return Boolean(draft.birthDate || draft.ageYears)
    if (current === 'region') return Boolean(draft.sido)
    if (current === 'business') return Boolean(draft.business)
    if (current === 'employment') return Boolean(draft.employment)
    return true
  }, [step, draft])

  const summary = useMemo(
    () =>
      [
        draft.birthDate ? (age ? `만 ${age.years}세` : draft.birthDate) : draft.ageYears ? `만 ${draft.ageYears}세` : '',
        [draft.sido, draft.sigungu].filter(Boolean).join(' '),
        draft.business === '예비창업' ? '예비창업' : draft.business === '기창업' ? `기창업${draft.openDate ? ` (개업 ${draft.openDate})` : ''}` : '',
        draft.employment === '재직중' ? '4대보험 재직중' : draft.employment === '미취업' ? '미취업' : '',
        draft.selectedProgram ? `올해 선정 이력 ${draft.selectedProgram}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    [draft, age],
  )

  if (!open) return null

  const isLast = step === STEPS.length - 1
  const patch = (next: Partial<UserProfile>) => setDraft((current) => ({ ...current, ...next }))

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="modal step-modal" role="dialog" aria-modal="true" aria-label="스텝형 맞춤 진단" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <h2>맞춤 진단</h2>
            <p className="step-progress tabular" aria-live="polite">
              {step + 1} / {STEPS.length} · {STEPS[step].title}
            </p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        <div className="step-track" aria-hidden="true">
          {STEPS.map((item, index) => (
            <span key={item.id} className={index <= step ? 'step-dot active' : 'step-dot'} />
          ))}
        </div>

        <div className="step-body">
          <p className="step-question">{STEPS[step].question}</p>

          {step === 0 && (
            <div className="step-fields">
              <label>
                생년월일
                <input
                  type="date"
                  className="step-birth"
                  value={draft.birthDate}
                  max={draft.baseDate || undefined}
                  onChange={(event) => patch({ birthDate: event.target.value, ...(event.target.value ? { ageYears: '' } : {}) })}
                />
              </label>
              <p className="step-or">생년월일을 넣기 어려우면 만 나이만 입력해도 됩니다.</p>
              <label>
                만 나이
                <input
                  type="number"
                  inputMode="numeric"
                  className="step-age"
                  min={14}
                  max={99}
                  placeholder="예: 23"
                  value={draft.ageYears}
                  onChange={(event) => patch({ ageYears: event.target.value.replace(/[^0-9]/g, '').slice(0, 2) })}
                />
              </label>
              {age && <p className="step-note">만 {age.years}세 · 생일 {age.birthdayPassed ? '지남' : '전'} (기준일 {age.baseISO})</p>}
            </div>
          )}

          {step === 1 && (
            <div className="step-fields">
              <label>
                시·도
                <select className="step-sido" value={draft.sido} onChange={(event) => patch({ sido: event.target.value })}>
                  <option value="">선택</option>
                  {REGION_OPTIONS.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                시·군·구 (선택)
                <input
                  type="text"
                  className="step-sigungu"
                  placeholder="예: 양주시"
                  value={draft.sigungu}
                  onChange={(event) => patch({ sigungu: event.target.value })}
                />
              </label>
              <p className="step-note">지역 공고는 거주지가 아니라 사업장 소재지를 보는 경우가 많습니다.</p>
            </div>
          )}

          {step === 2 && (
            <div className="step-fields">
              <label>
                사업자등록
                <select
                  className="step-business"
                  value={draft.business}
                  onChange={(event) => patch({ business: event.target.value as BusinessStatus, ...(event.target.value === '기창업' ? {} : { openDate: '' }) })}
                >
                  <option value="">선택</option>
                  <option value="예비창업">예비창업 (사업자 없음)</option>
                  <option value="기창업">기창업 (사업자 있음)</option>
                </select>
              </label>
              {draft.business === '기창업' && (
                <label>
                  개업일
                  <input type="date" className="step-open" value={draft.openDate} onChange={(event) => patch({ openDate: event.target.value })} />
                </label>
              )}
              <p className="step-note">업력은 개업일부터 오늘까지 자동 계산합니다. 공고마다 기준일이 다를 수 있습니다.</p>
            </div>
          )}

          {step === 3 && (
            <div className="step-fields">
              <label>
                현재 상태
                <select
                  className="step-employment"
                  value={draft.employment}
                  onChange={(event) => patch({ employment: event.target.value as EmploymentStatus })}
                >
                  <option value="">선택</option>
                  <option value="미취업">미취업</option>
                  <option value="재직중">4대보험 재직중</option>
                </select>
              </label>
              <p className="step-note">재직자·4대보험 가입자를 제외하는 공고가 있어 미리 표시해 둡니다.</p>
            </div>
          )}

          {step === 4 && (
            <div className="step-fields">
              <label>
                올해 중앙정부·공공기관 창업사업화 지원사업 선정 이력
                <select
                  className="step-selection"
                  value={draft.selectedProgram}
                  onChange={(event) => patch({ selectedProgram: event.target.value as SelectionHistory })}
                >
                  <option value="">선택 안 함</option>
                  <option value="없음">없음</option>
                  <option value="있음">있음 (선정되어 수행 중)</option>
                </select>
              </label>
              <p className="step-note">선정 이력이 있으면 중복 수행을 제한하는 공고에 경고가 붙습니다. 최종 확인은 기관이 합니다.</p>
            </div>
          )}

          {isLast && summary && (
            <div className="step-summary">
              <span>입력한 조건</span>
              <strong>{summary}</strong>
            </div>
          )}
        </div>

        <div className="step-actions">
          <button className="outline-button" onClick={() => (step === 0 ? onClose() : setStep((value) => value - 1))}>
            {step === 0 ? '취소' : '← 이전'}
          </button>
          {isLast ? (
            <button className="primary-button" onClick={() => onApply(draft)}>
              진단 적용
            </button>
          ) : (
            <button className="primary-button" onClick={() => setStep((value) => value + 1)} disabled={!canNext}>
              다음 →
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
