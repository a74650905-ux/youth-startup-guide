/**
 * 청년창업 매칭 - data.go.kr 프록시 Worker (Cloudflare Workers)
 *
 * GitHub Pages(정적 호스팅)에서는 data.go.kr 을 직접 호출할 수 없다.
 *  - 인증키가 브라우저에 노출된다.
 *  - data.go.kr 게이트웨이가 CORS 헤더를 주지 않는다.
 * 그래서 이 Worker가 키를 숨긴 채 대신 호출하고, CORS 헤더를 붙여 JSON으로 돌려준다.
 *
 * 라우트
 *   GET /api/health                상태 확인 (키 설정 여부만 알려 준다)
 *   GET /api/bizinfo?page=1&size=100    중소벤처기업부 중소기업 지원사업 공고(기업마당)
 *   GET /api/kstartup?page=1&size=100   창업진흥원 K-Startup 지원사업 공고
 *   GET /api/spaces?page=1&size=100     창업진흥원 창업공간플랫폼 등록센터 목록
 *
 * 환경변수
 *   DATA_GO_KR_KEY    (필수, secret) data.go.kr 서비스키 — Decoding(원문) 키를 넣는다.
 *   ALLOWED_ORIGINS   (선택) 쉼표로 구분한 허용 오리진. 비우면 "*".
 *                     예: "https://myid.github.io,http://localhost:5173"
 *   UPSTREAM_TIMEOUT_MS (선택) 기본 12000
 */

const UPSTREAM = {
  bizinfo: {
    url: 'https://apis.data.go.kr/1421000/bizinfo/pblancBsnsService',
    format: 'xml',
  },
  kstartup: {
    url: 'https://apis.data.go.kr/B552735/kisedKstartupService02/getAnnouncementInformation02',
    format: 'json',
  },
  spaces: {
    url: 'https://apis.data.go.kr/B552735/kisedSlpService/getCenterList',
    format: 'json',
  },
}

const MAX_PAGE_SIZE = 500
const CACHE_SECONDS = 600

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const headers = corsHeaders(request, env)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers })
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json({ ok: false, error: 'method_not_allowed' }, 405, headers)
    }

    const segments = url.pathname.split('/').filter(Boolean)
    if (segments[0] !== 'api') {
      return json(
        {
          ok: true,
          service: 'youth-startup-proxy',
          routes: ['/api/health', '/api/bizinfo', '/api/kstartup', '/api/spaces'],
        },
        200,
        headers,
      )
    }

    const route = segments[1] || ''
    if (route === 'health' || route === '') {
      return json(
        {
          ok: true,
          keyConfigured: Boolean(env.DATA_GO_KR_KEY),
          routes: ['/api/bizinfo', '/api/kstartup', '/api/spaces'],
          time: new Date().toISOString(),
        },
        200,
        headers,
      )
    }

    const upstream = UPSTREAM[route]
    if (!upstream) {
      return json({ ok: false, error: 'not_found', path: url.pathname }, 404, headers)
    }
    if (!env.DATA_GO_KR_KEY) {
      return json(
        { ok: false, error: 'missing_key', message: 'DATA_GO_KR_KEY secret 이 설정되지 않았습니다.' },
        500,
        headers,
      )
    }

    const page = clampInt(url.searchParams.get('page'), 1, 1, 10000)
    const size = clampInt(url.searchParams.get('size'), 100, 1, MAX_PAGE_SIZE)

    // 같은 요청은 엣지 캐시에서 재사용한다(공공데이터 호출 한도·응답 속도 보호).
    const cacheKey = new Request(`${url.origin}/__cache${url.pathname}?page=${page}&size=${size}`, {
      method: 'GET',
    })
    const cache = typeof caches !== 'undefined' ? caches.default : null
    if (cache) {
      const cached = await cache.match(cacheKey)
      if (cached) {
        const body = await cached.text()
        return new Response(body, { status: 200, headers: { ...headers, 'X-Proxy-Cache': 'HIT' } })
      }
    }

    try {
      const result = await callUpstream(route, upstream, env, page, size)
      const payload = JSON.stringify(result)
      if (cache && result.ok !== false) {
        const cachedResponse = new Response(payload, {
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${CACHE_SECONDS}` },
        })
        ctx.waitUntil(cache.put(cacheKey, cachedResponse))
      }
      return new Response(payload, {
        status: 200,
        headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'X-Proxy-Cache': 'MISS' },
      })
    } catch (error) {
      return json(
        {
          ok: false,
          error: 'upstream_failed',
          message: error instanceof Error ? error.message : String(error),
          route,
        },
        502,
        headers,
      )
    }
  },
}

async function callUpstream(route, upstream, env, page, size) {
  const timeout = clampInt(env.UPSTREAM_TIMEOUT_MS, 12000, 1000, 30000)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    let target
    if (route === 'bizinfo') {
      target = `${upstream.url}?serviceKey=${encodeURIComponent(env.DATA_GO_KR_KEY)}&pageNo=${page}&numOfRows=${size}`
    } else {
      target = `${upstream.url}?serviceKey=${encodeURIComponent(env.DATA_GO_KR_KEY)}&page=${page}&perPage=${size}&returnType=json`
    }

    const response = await fetch(target, {
      method: 'GET',
      headers: { Accept: upstream.format === 'xml' ? 'application/xml' : 'application/json', 'User-Agent': 'youth-startup-pages-proxy/1.0' },
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new Error(`data.go.kr HTTP ${response.status}`)
    }
    const text = await response.text()
    const fetchedAt = new Date().toISOString()

    if (upstream.format === 'xml') {
      const parsed = parseBizinfoXml(text)
      return {
        ok: parsed.resultCode === '00' || parsed.resultCode === '',
        source: route,
        page: parsed.page,
        size: parsed.size,
        total: parsed.total,
        resultCode: parsed.resultCode,
        resultMsg: parsed.resultMsg,
        items: parsed.items,
        fetchedAt,
      }
    }

    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      // 게이트웨이가 오류를 XML로 돌려주는 경우가 있다.
      return { ok: false, source: route, error: 'invalid_json', message: text.slice(0, 300), fetchedAt }
    }
    const rows = Array.isArray(payload.data) ? payload.data : Array.isArray(payload.items) ? payload.items : []
    return {
      ok: true,
      source: route,
      page: Number(payload.page ?? page) || page,
      size: Number(payload.perPage ?? size) || size,
      total: Number(payload.totalCount ?? rows.length) || rows.length,
      currentCount: Number(payload.currentCount ?? rows.length) || rows.length,
      rows,
      fetchedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}

/** 기업마당 API는 JSON을 지원하지 않고 XML만 돌려준다. flat item 구조를 객체로 변환한다. */
export function parseBizinfoXml(xml) {
  const source = String(xml).replace(/<!--[\s\S]*?-->/g, '')
  const resultCode = firstTag(source, 'resultCode')
  const resultMsg = firstTag(source, 'resultMsg')
  const page = Number(firstTag(source, 'pageNo')) || 1
  const size = Number(firstTag(source, 'numOfRows')) || 0
  const items = []
  const itemRe = /<item>([\s\S]*?)<\/item>/g
  let match
  while ((match = itemRe.exec(source)) !== null) {
    items.push(parseFlatItem(match[1]))
  }
  const total = Number(firstTag(source, 'totalCount')) || items.length
  return { resultCode, resultMsg, page, size, total, items }
}

function parseFlatItem(body) {
  const row = {}
  const fieldRe = /<([A-Za-z0-9_.:-]+)\s*>([\s\S]*?)<\/\1>/g
  let match
  while ((match = fieldRe.exec(body)) !== null) {
    const name = match[1]
    let value = match[2].trim()
    const cdata = value.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/)
    if (cdata) value = cdata[1]
    else value = decodeEntities(value)
    // XML 응답은 JSON 응답과 이름이 다른 필드가 있다(예: hashtags).
    row[name === 'hashtags' ? 'hashTags' : name] = value
  }
  return row
}

function firstTag(text, name) {
  const match = text.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))
  if (!match) return ''
  const value = match[1].trim()
  const cdata = value.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/)
  return cdata ? cdata[1] : decodeEntities(value)
}

function decodeEntities(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

function clampInt(value, fallback, min, max) {
  const parsed = Number.parseInt(value ?? '', 10)
  if (Number.isNaN(parsed)) return fallback
  return Math.min(Math.max(parsed, min), max)
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || ''
  const allowed = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  let allowOrigin = '*'
  if (allowed.length) {
    allowOrigin = allowed.includes(origin) ? origin : allowed.includes('*') ? '*' : 'null'
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  })
}
