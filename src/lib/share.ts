/** 화면의 목록·사업계획서를 텍스트로 복사하거나 인쇄(PDF 저장)하는 도우미. */

/** 클립보드 복사 — 최신 API가 막힌 브라우저는 textarea + execCommand 로 대신한다. */
export const copyText = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 권한이 없으면 아래 폴백 */
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '-1000px'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

/**
 * 인쇄(PDF 저장). `body[data-print="..."]` 로 인쇄 대상을 지정하면
 * @media print 스타일이 그 영역만 남기고 나머지를 숨긴다.
 */
export const printTarget = (target?: string) => {
  const body = document.body
  if (target) body.setAttribute('data-print', target)
  const cleanup = () => {
    body.removeAttribute('data-print')
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  try {
    window.print()
  } finally {
    // afterprint 를 지원하지 않는 브라우저에서도 인쇄 뒤 화면이 돌아오게 한다.
    setTimeout(cleanup, 1500)
  }
}
