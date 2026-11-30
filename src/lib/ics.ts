/**
 * 공고 마감일을 캘린더 일정(.ics)으로 내보낸다.
 *
 * 서버가 없어도 되는 가장 싼 알림 수단이다. 구글 캘린더·애플 캘린더에 파일을 열면
 * 마감일과 '마감 3일 전' 리마인더가 종일 일정으로 들어간다.
 */
import type { Notice } from './models'

const pad2 = (value: number) => String(value).padStart(2, '0')

const isValidISO = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)

/** YYYY-MM-DD → YYYYMMDD (종일 일정 형식) */
const compactDate = (iso: string) => iso.replace(/-/g, '')

const shiftDays = (iso: string, days: number) => {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

/** iCalendar 텍스트 이스케이프 (역슬래시 → 줄바꿈 → 쉼표 → 세미콜론 순서) */
const escapeText = (value = '') =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')

/** 긴 줄은 75바이트에서 접는다(일부 캘린더 앱이 긴 줄을 잘라 버린다). */
const fold = (line: string) => {
  if (line.length <= 74) return line
  const parts: string[] = []
  let rest = line
  parts.push(rest.slice(0, 74))
  rest = rest.slice(74)
  while (rest.length) {
    parts.push(` ${rest.slice(0, 73)}`)
    rest = rest.slice(73)
  }
  return parts.join('\r\n')
}

const stamp = () => {
  const now = new Date()
  return `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`
}

const event = ({
  uid,
  date,
  summary,
  description,
  alarm,
}: {
  uid: string
  date: string
  summary: string
  description: string
  alarm?: string
}) => {
  const start = compactDate(date)
  const end = compactDate(shiftDays(date, 1))
  const lines = [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp()}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    `TRIGGER:${alarm || 'PT9H'}`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(summary)}`,
    'END:VALARM',
    'END:VEVENT',
  ]
  return lines.map(fold).join('\r\n')
}

const noticeDescription = (notice: Notice) => {
  const parts = [
    `${notice.source} · ${notice.agency}`,
    notice.period ? `접수 기간: ${notice.period}` : '',
    notice.funding.amount || notice.funding.label ? `지원 규모: ${notice.funding.label}` : '',
    `지역: ${notice.nationwide ? '전국(공통)' : notice.region || '공고문 확인'}`,
    notice.link ? `원문: ${notice.link}` : '',
    '내 조건 판정과 상세는 정부지원사업 · 창업 매칭 앱에서 확인하세요.',
  ]
  return parts.filter(Boolean).join('\n')
}

/**
 * 공고 목록 → .ics 문자열.
 * 마감일이 있는 공고마다 ① 마감 3일 전 리마인더(마감이 3일 넘게 남았을 때) ② 마감일 두 일정을 만든다.
 */
export const buildIcs = (notices: Notice[], today: string): string => {
  const events: string[] = []
  notices.forEach((notice) => {
    if (!isValidISO(notice.deadline)) return
    const base = `ysa-${notice.source}-${notice.noticeId}`.replace(/[^\w.@-]/g, '-')
    const reminder = shiftDays(notice.deadline, -3)
    if (reminder > today) {
      events.push(
        event({
          uid: `${base}-d3@youth-startup-guide`,
          date: reminder,
          summary: `[마감 3일 전] ${notice.title}`,
          description: `${noticeDescription(notice)}\n\n마감일: ${notice.deadline} 18:00 (기관별 상이)`,
          alarm: 'PT9H',
        }),
      )
    }
    events.push(
      event({
        uid: `${base}-deadline@youth-startup-guide`,
        date: notice.deadline,
        summary: `[마감] ${notice.title}`,
        description: noticeDescription(notice),
        alarm: 'PT9H',
      }),
    )
  })

  const header = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//youth-startup-guide//정부지원사업 창업 매칭//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:정부지원사업 마감 일정',
  ]
  return [...header, ...events, 'END:VCALENDAR'].join('\r\n')
}

/** .ics 파일을 내려받는다. 브라우저 저장이 막힌 환경이면 false. */
export const downloadIcs = (notices: Notice[], today: string, filename = 'youth-startup-deadlines.ics') => {
  const withDeadline = notices.filter((notice) => isValidISO(notice.deadline))
  if (!withDeadline.length) return false
  try {
    const blob = new Blob([buildIcs(withDeadline, today)], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return true
  } catch {
    return false
  }
}
