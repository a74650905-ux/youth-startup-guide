import { useEffect, useMemo, useState } from 'react'
import {
  AGE_LIMITS,
  BusinessStatus,
  calcAge,
  calcBusinessAge,
  cutoffBirthDate,
  EligibilityCounts,
  EmploymentStatus,
  formatBusinessAge,
  REGION_OPTIONS,
  resolveBaseDate,
  SelectionHistory,
  UserProfile,
} from '../lib/profile'
import type { SavedProfile } from '../lib/storage'

type Props = {
  profile: UserProfile
  counts: EligibilityCounts
  /** 이름을 붙여 저장한 프로필 목록 */
  profiles: SavedProfile[]
  /** 지금 불러와 있는 프로필 ID */
  activeProfileId: string
  onChange: (patch: Partial<UserProfile>) => void
  onReset: () => void
  onSaveProfile: (name: string) => void
  onSelectProfile: (id: string) => void
  onDeleteProfile: (id: string) => void
  /** 스텝형 맞춤 진단 모드 열기 */
  onOpenStep?: () => void
}

/** 시·도 목록 (17개 시·도) */
const SIDO_OPTIONS = REGION_OPTIONS

/** '내 조건' 자가진단 패널 — 만 나이·업력 자동 계산 + 이름별 프로필 저장 */
export function ProfilePanel({ profile, counts, profiles, activeProfileId, onChange, onReset, onSaveProfile, onSelectProfile, onDeleteProfile, onOpenStep }: Props) {
  const [name, setName] = useState('')
  const baseISO = resolveBaseDate(profile.baseDate)
  const age = useMemo(() => (profile.birthDate ? calcAge(profile.birthDate, baseISO) : null), [profile.birthDate, baseISO])
  const businessAge = useMemo(() => (profile.openDate ? calcBusinessAge(profile.openDate, baseISO) : null), [profile.openDate, baseISO])
  const saved = Boolean(
    profile.birthDate || profile.ageYears || profile.sido || profile.sigungu || profile.business || profile.employment || profile.openDate || profile.selectedProgram,
  )
  const total = counts['지원 가능'] + counts['요건 미충족'] + counts['공고문 확인 필요']
  const trimmedName = name.trim()
  const existing = profiles.find((item) => item.name === trimmedName)

  // 칩으로 다른 프로필을 불러오면 이름칸도 그 프로필 이름으로 맞춘다(그대로 저장하면 덮어쓰기).
  useEffect(() => {
    const active = profiles.find((item) => item.id === activeProfileId)
    setName(active ? active.name : '')
    // 이름을 직접 고치는 중에는 건드리지 않는다 — 프로필 선택이 바뀔 때만 맞춘다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfileId])

  const saveCurrent = () => {
    if (!trimmedName || !saved) return
    onSaveProfile(trimmedName)
  }

  return (
    <section className="profile-panel" aria-label="내 조건 자가진단">
      <div className="section-heading">
        <div>
          <h2>내 조건 (자가진단)</h2>
        </div>
        <span className="tabular">{saved ? `${total.toLocaleString()}건 판정` : '입력 전'}</span>
      </div>
      <p className="profile-lead">
        예비창업자·기창업자·소상공인·중장년 누구나 생년월일(또는 만 나이)·지역·사업자등록·재직 여부를 넣으면 <strong>만 나이와 업력이 자동 계산</strong>되고, 공고마다 <strong>지원 가능 / 요건 미충족 / 공고문 확인 필요</strong> 배지가 붙습니다. 입력값은 이 브라우저에만 저장되고 서버로 보내지 않습니다.
      </p>

      <div className="profile-book">
        <div className="profile-book-head">
          <h3>이름별 내 조건</h3>
          <p>이름을 넣어 저장해 두면 칩을 한 번 눌러 다른 사람 조건으로 바로 바꿔 볼 수 있습니다. 저장한 프로필도 이 브라우저에만 남습니다.</p>
        </div>
        <div className="profile-book-form">
          <label>
            프로필 이름
            <input
              className="profile-name"
              type="text"
              value={name}
              maxLength={16}
              placeholder="예: 현석, 테스트기창업"
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  saveCurrent()
                }
              }}
            />
          </label>
          <button className="outline-button save-profile" onClick={saveCurrent} disabled={!trimmedName || !saved}>
            {existing ? '덮어쓰기' : '현재 조건 저장'}
          </button>
        </div>
        {profiles.length ? (
          <div className="profile-chips" role="group" aria-label="저장한 내 조건 프로필">
            {profiles.map((item) => {
              const active = item.id === activeProfileId
              const memo = [item.profile.business === '기창업' ? '기창업' : item.profile.business === '예비창업' ? '예비창업' : '', item.profile.sido]
                .filter(Boolean)
                .join(' · ')
              return (
                <span className={`profile-chip${active ? ' active' : ''}`} key={item.id} data-profile-id={item.id} data-profile-name={item.name}>
                  <button type="button" className="profile-chip-button" aria-pressed={active} title={`${item.name} 조건 불러오기`} onClick={() => onSelectProfile(item.id)}>
                    <span className="profile-chip-name">{item.name}</span>
                    <span className="profile-chip-meta">{memo || '조건'}</span>
                  </button>
                  <button type="button" className="profile-chip-remove" aria-label={`${item.name} 삭제`} title={`${item.name} 삭제`} onClick={() => onDeleteProfile(item.id)}>
                    ×
                  </button>
                </span>
              )
            })}
          </div>
        ) : (
          <p className="profile-book-empty">저장한 프로필이 없습니다. 위에 이름을 넣고 저장해 보세요.</p>
        )}
      </div>

      <div className="profile-grid">
        <label>
          생년월일
          <input
            className="profile-birth"
            type="date"
            value={profile.birthDate}
            max={baseISO}
            onChange={(event) => onChange({ birthDate: event.target.value, ...(event.target.value ? { ageYears: '' } : {}) })}
          />
        </label>
        <label>
          만 나이 (생년월일 없이)
          <input
            className="profile-age-years"
            type="number"
            inputMode="numeric"
            min={14}
            max={99}
            placeholder="예: 23"
            value={profile.ageYears}
            onChange={(event) => onChange({ ageYears: event.target.value.replace(/[^0-9]/g, '').slice(0, 2) })}
          />
        </label>
        <label>
          기준일 (선택)
          <input className="profile-base" type="date" value={profile.baseDate} onChange={(event) => onChange({ baseDate: event.target.value })} />
        </label>
        <label>
          시·도
          <select className="profile-sido" value={profile.sido} onChange={(event) => onChange({ sido: event.target.value })}>
            <option value="">선택</option>
            {SIDO_OPTIONS.map((region) => (
              <option key={region} value={region}>
                {region}
              </option>
            ))}
          </select>
        </label>
        <label>
          시·군·구
          <input
            className="profile-sigungu"
            type="text"
            value={profile.sigungu}
            placeholder="예: 양주시"
            onChange={(event) => onChange({ sigungu: event.target.value })}
          />
        </label>
        <label>
          사업자등록
          <select className="profile-business" value={profile.business} onChange={(event) => onChange({ business: event.target.value as BusinessStatus, ...(event.target.value === '기창업' ? {} : { openDate: '' }) })}>
            <option value="">선택</option>
            <option value="예비창업">예비창업 (사업자 없음)</option>
            <option value="기창업">기창업 (사업자 있음)</option>
          </select>
        </label>
        {profile.business === '기창업' && (
          <label>
            개업일
            <input className="profile-open" type="date" value={profile.openDate} onChange={(event) => onChange({ openDate: event.target.value })} />
          </label>
        )}
        <label>
          재직 여부
          <select className="profile-employment" value={profile.employment} onChange={(event) => onChange({ employment: event.target.value as EmploymentStatus })}>
            <option value="">선택</option>
            <option value="미취업">미취업</option>
            <option value="재직중">4대보험 재직중</option>
          </select>
        </label>
        <label>
          올해 선정 이력
          <select
            className="profile-selection"
            value={profile.selectedProgram}
            onChange={(event) => onChange({ selectedProgram: event.target.value as SelectionHistory })}
          >
            <option value="">선택</option>
            <option value="없음">없음</option>
            <option value="있음">중앙정부·공공기관 창업사업화 선정됨</option>
          </select>
        </label>
      </div>

      <div className="age-result" aria-live="polite">
        {age ? (
          <div className="age-line">
            <span>만 나이</span>
            <strong className="age-years" data-years={age.years}>
              만 {age.years}세
            </strong>
            <span className="age-meta">
              {age.baseISO} 기준 · {age.birthISO}생 · 생일 {age.birthdayPassed ? '지남' : '전'} · {age.months}개월 {age.days}일째
            </span>
          </div>
        ) : profile.ageYears ? (
          <div className="age-line">
            <span>만 나이</span>
            <strong className="age-years" data-years={profile.ageYears}>
              만 {profile.ageYears}세
            </strong>
            <span className="age-meta">직접 입력값 · 생년월일을 넣으면 생일까지 계산합니다</span>
          </div>
        ) : (
          <div className="age-line muted">
            <span>만 나이</span>
            <strong className="age-years">생년월일 입력 시 자동 계산</strong>
          </div>
        )}
        {profile.business === '기창업' && (
          <div className="age-line">
            <span>업력</span>
            <strong className="business-age">{businessAge ? formatBusinessAge(businessAge) : '개업일 입력 시 자동 계산'}</strong>
            {businessAge && !businessAge.future && <span className="age-meta">{businessAge.openISO} 개업 기준</span>}
          </div>
        )}
      </div>

      {age && (
        <details className="cutoff-box" open>
          <summary>연령 기준(만 나이)으로 내 위치 확인</summary>
          <table className="cutoff-table">
            <thead>
              <tr>
                <th>공고 기준</th>
                <th>내 해당 여부</th>
                <th>기준 출생일</th>
              </tr>
            </thead>
            <tbody>
              {AGE_LIMITS.map((limit) => {
                const cutoff = cutoffBirthDate(limit, age.baseISO)
                const ok = age.years <= limit
                return (
                  <tr key={limit} data-limit={limit} data-ok={ok}>
                    <td>만 {limit}세 이하</td>
                    <td className={ok ? 'cutoff-ok' : 'cutoff-fail'}>{ok ? '충족' : '초과'}</td>
                    <td className="tabular">{cutoff} 이후 출생</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="detail-note">
            공고마다 기준일(공고일·접수 마감일)과 만 나이 계산 방식이 다릅니다. 생일이 지나지 않았으면 한 살 적게 계산되는 것이 만 나이입니다. 위 표는 기준일 {age.baseISO} 기준입니다.
          </p>
        </details>
      )}

      {saved ? (
        <p className="elig-summary">
          내 조건 기준: 지원 가능 <strong className="count-ok">{counts['지원 가능'].toLocaleString()}</strong> · 요건 미충족{' '}
          <strong className="count-fail">{counts['요건 미충족'].toLocaleString()}</strong> · 공고문 확인 필요{' '}
          <strong className="count-check">{counts['공고문 확인 필요'].toLocaleString()}</strong>
          <em>‘요건 미충족’은 공고 데이터에 기준이 명시된 경우에만 표시하고, 기준이 없거나 애매하면 ‘공고문 확인 필요’로 둡니다.</em>
        </p>
      ) : (
        <p className="elig-summary muted">내 조건을 입력하면 각 공고에 3단계 판정 배지가 자동으로 붙습니다. (입력 전에는 배지를 표시하지 않습니다)</p>
      )}

      <div className="profile-actions">
        {onOpenStep && (
          <button className="primary-button" onClick={onOpenStep}>
            스텝형으로 진단하기
          </button>
        )}
        <button className="outline-button" onClick={onReset} disabled={!saved}>
          내 조건 초기화
        </button>
      </div>
    </section>
  )
}
