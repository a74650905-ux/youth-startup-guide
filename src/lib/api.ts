/**
 * 데이터 접근 계층 — GitHub Pages(정적 호스팅) 전용.
 *
 * 1) Cloudflare Workers 프록시가 설정돼 있으면 실시간 data.go.kr 데이터를 쓴다.
 *    주소는 빌드 환경변수 `VITE_PROXY_URL` 또는 화면의 "데이터 연결 설정"에서 넣은
 *    값을 localStorage 에서 읽는다(둘 다 없으면 정적 폴백만 사용).
 * 2) 프록시가 없거나 실패하면 public/fallback-data.json 스냅숏으로 채운다.
 *    → 오프라인·CORS·키 문제로 빈 화면이 되는 일이 없다.
 */

export type FallbackData = {
  schemaVersion?: number
  generatedAt?: string
  counts?: { business?: number; kstartup?: number; spaces?: number }
  business?: { items?: unknown[]; total?: number; source?: string }
  kstartup?: { rows?: unknown[]; total?: number; source?: string }
  spaces?: { rows?: unknown[]; total?: number; source?: string }
}

export type LiveResponse = { ok?: boolean; items?: unknown[]; rows?: unknown[]; total?: number; fetchedAt?: string; message?: string }

const PROXY_STORAGE_KEY = 'ysa.proxyUrl.v1'
// 모바일 브라우저에서는 큰 응답(기업마당 500건 ≈ 1.4MB)이 12초를 넘길 수 있어 여유를 둔다.
const DEFAULT_TIMEOUT = 25000
const FALLBACK_TIMEOUT = 30000
// 기업마당은 한 번에 다 받지 않고 페이지를 나눠 병렬로 받는다(개별 응답을 작게 유지).
const BUSINESS_PAGE_SIZE = 200

export const normalizeProxyUrl = (value: string | null | undefined) => String(value ?? '').trim().replace(/\/+$/, '')

/** 빌드 시 주입된 기본 프록시 주소(.env 의 VITE_PROXY_URL). */
export const envProxyUrl = () => normalizeProxyUrl(import.meta.env.VITE_PROXY_URL as string | undefined)

/**
 * 실제로 사용할 프록시 주소.
 * 화면에서 저장한 값이 있으면 그 값이 우선한다(빈 문자열로 저장하면 실시간 연동을 끈다).
 */
export const getProxyUrl = (): string => {
  try {
    const saved = localStorage.getItem(PROXY_STORAGE_KEY)
    if (saved !== null) return normalizeProxyUrl(saved)
  } catch {
    /* localStorage 를 쓸 수 없는 환경(사생활 보호 모드 등) */
  }
  return envProxyUrl()
}

export const setProxyUrl = (value: string) => {
  try {
    localStorage.setItem(PROXY_STORAGE_KEY, normalizeProxyUrl(value))
  } catch {
    /* 저장 실패는 치명적이지 않다 */
  }
}

export const isProxySaved = () => {
  try {
    return localStorage.getItem(PROXY_STORAGE_KEY) !== null
  } catch {
    return false
  }
}

export const resetProxyUrl = () => {
  try {
    localStorage.removeItem(PROXY_STORAGE_KEY)
  } catch {
    /* noop */
  }
}

export const proxyPath = (proxy: string, path: string) => `${proxy}/api/${path.replace(/^\/+/, '')}`

export async function fetchJson<T>(url: string, timeoutMs = DEFAULT_TIMEOUT): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

let fallbackPromise: Promise<FallbackData | null> | null = null

/** 정적 폴백 JSON. 여러 번 호출해도 파일은 한 번만 받는다. */
export const loadFallback = (): Promise<FallbackData | null> => {
  if (!fallbackPromise) {
    fallbackPromise = fetchJson<FallbackData>(`${import.meta.env.BASE_URL}fallback-data.json`, FALLBACK_TIMEOUT).catch(() => null)
  }
  return fallbackPromise
}

export const loadLiveBusiness = async (proxy: string, size = 500) => {
  // 1순위: 한 번에 전부 받는다(중복·누락 없음, 응답 ≈1.4MB → 타임아웃 25초).
  try {
    const data = await fetchJson<LiveResponse>(proxyPath(proxy, `bizinfo?page=1&size=${size}`), DEFAULT_TIMEOUT)
    const items = Array.isArray(data.items) ? data.items : []
    if (items.length) return items
  } catch {
    /* 느린 회선·저사양 기기에서 큰 응답이 끊기면 아래 분할 재시도로 넘어간다. */
  }

  // 2순위: 200건씩 나눠 병렬 호출. 개별 응답이 작아 느린 환경에서도 들어온다.
  // 페이지 크기는 항상 BUSINESS_PAGE_SIZE 로 같게 두고 마지막에 size 만큼만 잘라 쓴다.
  // (페이지마다 size 를 다르게 주면 page=3&size=100 이 201~300 번을 다시 내려와 100건이 빠짐)
  const pageCount = Math.max(1, Math.ceil(size / BUSINESS_PAGE_SIZE))
  const pages = await Promise.all(
    Array.from({ length: pageCount }, (_, index) =>
      fetchJson<LiveResponse>(proxyPath(proxy, `bizinfo?page=${index + 1}&size=${BUSINESS_PAGE_SIZE}`), DEFAULT_TIMEOUT).catch(() => null),
    ),
  )
  const seen = new Set<string>()
  const merged: unknown[] = []
  for (const item of pages.flatMap((data) => (Array.isArray(data?.items) ? data.items : []))) {
    const key = String((item as { pblancId?: unknown })?.pblancId ?? '')
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    merged.push(item)
  }
  if (!merged.length && pages.every((data) => data === null)) {
    throw new Error('기업마당 데이터를 받지 못했습니다.')
  }
  return merged.slice(0, size)
}

export const loadLiveKstartup = async (proxy: string, size = 300) => {
  const data = await fetchJson<LiveResponse>(proxyPath(proxy, `kstartup?page=1&size=${size}`))
  return Array.isArray(data.rows) ? data.rows : []
}

export const loadLiveSpaces = async (proxy: string, size = 500) => {
  const data = await fetchJson<LiveResponse>(proxyPath(proxy, `spaces?page=1&size=${size}`))
  return Array.isArray(data.rows) ? data.rows : []
}

/** 프록시 연결 시험. 성공하면 { ok: true, message } 를 돌려준다. */
export const testProxyUrl = async (proxy: string) => {
  const target = normalizeProxyUrl(proxy)
  if (!target) return { ok: false, message: '주소가 비어 있습니다.' }
  if (!/^https:\/\//i.test(target) && !/^http:\/\/localhost(:\d+)?$/i.test(target)) {
    return { ok: false, message: 'https:// 로 시작하는 Worker 주소를 넣어 주세요.' }
  }
  try {
    const health = await fetchJson<{ ok?: boolean; keyConfigured?: boolean }>(proxyPath(target, 'health'), 8000)
    if (!health?.keyConfigured) {
      return { ok: false, message: 'Worker 는 응답했지만 DATA_GO_KR_KEY 시크릿이 없습니다.' }
    }
    const business = await fetchJson<LiveResponse>(proxyPath(target, 'bizinfo?page=1&size=1'), 15000)
    const count = Array.isArray(business.items) ? business.items.length : 0
    if (!count) return { ok: false, message: 'Worker 는 응답했지만 공고 데이터가 비어 있습니다.' }
    return { ok: true, message: `연결 성공 · 기업마당 전체 ${business.total ?? count}건` }
  } catch (error) {
    return { ok: false, message: `연결 실패: ${error instanceof Error ? error.message : String(error)}` }
  }
}
