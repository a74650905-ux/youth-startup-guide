/** 브라우저 localStorage 저장소 — 서버 없이 북마크·준비 서류 체크를 영구 보관한다. */
import type { Notice } from './models'
import { EMPTY_PROFILE, isProfileEmpty, UserProfile } from './profile'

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

/** 이름을 붙여 저장한 '내 조건' 프로필 */
export type SavedProfile = {
  id: string
  name: string
  profile: UserProfile
  updatedAt: number
}

/** 이름별 프로필 목록 + 현재 선택한 프로필 ID */
export type ProfileBook = {
  activeId: string
  items: SavedProfile[]
}

const PROFILES_KEY = 'ysa.profiles.v1'

export const EMPTY_PROFILE_BOOK: ProfileBook = { activeId: '', items: [] }

/**
 * 이름별 프로필 목록을 읽는다.
 * 이전 버전(ysa.profile.v1 하나만 저장)을 쓰던 브라우저는 그 값을 '내 조건' 프로필 하나로 옮겨 호환을 유지한다.
 */
export const readProfileBook = (legacy: UserProfile): ProfileBook => {
  try {
    const stored = safeParse<ProfileBook | null>(localStorage.getItem(PROFILES_KEY), null)
    if (stored && Array.isArray(stored.items)) {
      const items: SavedProfile[] = stored.items
        .filter((item) => item && typeof item.name === 'string' && item.profile && typeof item.profile === 'object')
        .map((item, index) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `profile-${index}`,
          name: item.name.trim().slice(0, 20) || `조건 ${index + 1}`,
          profile: { ...EMPTY_PROFILE, ...item.profile },
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : 0,
        }))
      const activeId = items.some((item) => item.id === stored.activeId) ? stored.activeId : ''
      return { activeId, items }
    }
  } catch {
    /* noop */
  }
  if (!isProfileEmpty(legacy)) {
    return { activeId: 'profile-legacy', items: [{ id: 'profile-legacy', name: '내 조건', profile: legacy, updatedAt: Date.now() }] }
  }
  return EMPTY_PROFILE_BOOK
}

export const writeProfileBook = (book: ProfileBook) => {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(book))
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
