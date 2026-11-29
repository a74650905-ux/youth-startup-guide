/** 브라우저 localStorage 저장소 — 서버 없이 북마크·준비 서류 체크를 영구 보관한다. */
import type { Notice } from './models'

export type Bookmark = {
  source: string
  noticeId: string
  title: string
  deadline: string
  payload: string
  savedAt: number
}

const BOOKMARK_KEY = 'ysa.bookmarks.v1'
const CHECKLIST_KEY = 'startup-checklist'
const PROFILE_KEY = 'ysa.profile.v1'
const SETTLEMENT_KEY = 'ysa.settlementChecklist.v1'
export const bookmarkKey = (source: string, noticeId: string) => `${source}:${noticeId}`

const safeParse = <T,>(raw: string | null, fallback: T): T => {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export const readBookmarks = (): Bookmark[] => {
  try {
    const list = safeParse<Bookmark[]>(localStorage.getItem(BOOKMARK_KEY), [])
    return Array.isArray(list) ? list.filter((item) => item && item.source && item.noticeId) : []
  } catch {
    return []
  }
}

export const writeBookmarks = (items: Bookmark[]) => {
  try {
    localStorage.setItem(BOOKMARK_KEY, JSON.stringify(items))
  } catch {
    /* 저장 공간이 없거나 막힌 경우 */
  }
}

export const addBookmark = (notice: Notice): Bookmark[] => {
  const next = readBookmarks().filter((item) => bookmarkKey(item.source, item.noticeId) !== bookmarkKey(notice.source, notice.noticeId))
  next.unshift({
    source: notice.source,
    noticeId: notice.noticeId,
    title: notice.title,
    deadline: notice.deadline,
    payload: JSON.stringify(notice),
    savedAt: Date.now(),
  })
  writeBookmarks(next)
  return next
}

export const removeBookmark = (source: string, noticeId: string): Bookmark[] => {
  const next = readBookmarks().filter((item) => bookmarkKey(item.source, item.noticeId) !== bookmarkKey(source, noticeId))
  writeBookmarks(next)
  return next
}

/** 마감일 오름차순(일정 없음은 뒤로), 같은 날짜면 최근 저장 순. */
export const sortBookmarks = (items: Bookmark[]) =>
  [...items].sort((a, b) => {
    const left = a.deadline || '9999-12-31'
    const right = b.deadline || '9999-12-31'
    if (left !== right) return left < right ? -1 : 1
    return b.savedAt - a.savedAt
  })

export const readChecklist = (): Record<string, boolean> => {
  try {
    const value = safeParse<Record<string, boolean>>(localStorage.getItem(CHECKLIST_KEY), {})
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

export const writeChecklist = (tasks: Record<string, boolean>) => {
  try {
    localStorage.setItem(CHECKLIST_KEY, JSON.stringify(tasks))
  } catch {
    /* noop */
  }
}

/** '내 조건' 자가진단 프로필 — 이 브라우저에만 저장한다. */
export const readProfile = <T extends object>(fallback: T): T => {
  try {
    const value = safeParse<T | null>(localStorage.getItem(PROFILE_KEY), null)
    return value && typeof value === 'object' ? { ...fallback, ...value } : fallback
  } catch {
    return fallback
  }
}

export const writeProfile = (profile: object) => {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  } catch {
    /* noop */
  }
}

/** '합격 후 정산·집행 체크리스트' — 일반 준비 서류 체크와 따로 보관한다. */
export const readSettlement = (): Record<string, boolean> => {
  try {
    const value = safeParse<Record<string, boolean>>(localStorage.getItem(SETTLEMENT_KEY), {})
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

export const writeSettlement = (tasks: Record<string, boolean>) => {
  try {
    localStorage.setItem(SETTLEMENT_KEY, JSON.stringify(tasks))
  } catch {
    /* noop */
  }
}
