import { useMemo } from 'react'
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
  UserProfile,
} from '../lib/profile'

type Props = {
  profile: UserProfile
  counts: EligibilityCounts
  onChange: (patch: Partial<UserProfile>) => void
  onReset: () => void
}

/** 시·도 목록 (17개 시·도) */
const SIDO_OPTIONS = REGION_OPTIONS

/** '내 조건' 자가진단 패널 — 만 나이·업력 자동 계산 + 프로필 저장 */
export function ProfilePanel({ profile, counts, onChange, onReset }: Props) {
  const baseISO = resolveBaseDate(profile.baseDate)
  const age = useMemo(() => (profile.birthDate ? calcAge(profile.birthDate, baseISO) : null), [profile.birthDate, baseISO])
  const businessAge = useMemo(() => (profile.openDate ? calcBusinessAge(profile.openDate, baseISO) : null), [profile.openDate, baseISO])
  const saved = Boolean(profile.birthDate || profile.sido || profile.sigungu || profile.business || profile.employment || profile.openDate)
  const total = counts['지원 가능'] + counts['요건 미충족'] + counts['공고문 확인 필요']

  return (
    <section className="profile-panel" aria-label="내 조건 자가진단">
      <div className="section-heading">
        <div>
          <p className="eyebrow">MY CONDITIONS</p>
          <h2>내 조건 (자가진단)</h2>
        </div>
        <span className="tabular">{saved ? `${total.toLocaleString()}건 판정` : '입력 전'}</span>
      </div>
      <p className="profile-lead">
        생년월일·지역·사업자등록·재직 여부를 넣으면 <strong>만 나이와 업력이 자동 계산</strong>되고, 공고마다 <strong>지원 가능 / 요건 미충족 / 공고문 확인 필요</strong> 배지가 붙습니다. 입력값은 이 브라우저에만 저장되고 서버로 보내지 않습니다.
      </p>

      <div className="profile-grid">
        <label>
          생년월일
          <input
            className="profile-birth"
            type="date"
            value={profile.birthDate}
            max={baseISO}
            onChange={(event) => onChange({ birthDate: event.target.value })}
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
          <summary>2026년 청년 기준(만 나이)으로 내 위치 확인</summary>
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
        <button className="outline-button" onClick={onReset} disabled={!saved}>
          내 조건 초기화
        </button>
      </div>
    </section>
  )
}
