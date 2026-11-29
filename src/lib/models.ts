export type Notice = {
  id: string
  source: '기업마당' | 'K-Startup'
  noticeId: string
  title: string
  region: string
  category: string
  target: string
  benefit: string
  preferred: string
  deadline: string
  period: string
  body: string
  agency: string
  department: string
  integratedName: string
  link: string
  recruitmentStatus: string
  contact: string
  applyMethod: string
  hashTags: string
}

export type Space = {
  id: string
  name: string
  type: string
  region: string
  address: string
  count: string
  intro: string
  homepage: string
  building: string
  postalCode: string
  latitude: string
  longitude: string
}

type DataRow = Record<string, unknown>

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : value === null || value === undefined ? '' : String(value).trim())

export const stripHtml = (value = '') =>
  value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()

const dateFromText = (value = '') => {
  const matched = value.match(/(20\d{2})[.\-/]?(\d{2})[.\-/]?(\d{2})/g)
  const last = matched && matched.length ? matched[matched.length - 1] : undefined
  if (!last) return ''
  const digits = last.replace(/\D/g, '')
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`
}

const formatKDate = (value = '') => {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 8 ? `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}` : value
}

const regionFromText = (value = '') =>
  value.match(/(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/)?.[1] || '전국'

/**
 * 지원 분야 분류. 공고 제목·해시태그·본문을 함께 보고 고른다.
 * 기업마당의 `pldirSportRealmLclasCodeNm` 은 대부분 "창업" 하나뿐이라
 * 그것만 쓰면 모든 카드가 같은 분야로 몰린다.
 */
const categoryFromText = (value = '') => {
  if (/R&D|연구개발|기술개발|특허|실증|시제품|AI|인공지능|바이오|로봇/.test(value)) return 'R&D·기술'
  if (/자금|금융|융자|보증|투자|정책자금|펀드|보조금|지원금|사업비/.test(value)) return '자금·금융'
  if (/교육|멘토링|컨설팅|아카데미|캠프|역량|강좌|연수/.test(value)) return '교육·멘토링'
  if (/입주|공간|센터|보육|오피스|메이커|팩토리/.test(value)) return '공간'
  if (/수출|판로|마케팅|홍보|전시|박람회|유통|사업화|경영|디지털|브랜딩/.test(value)) return '사업화'
  if (/창업/.test(value)) return '창업지원'
  return '기타'
}

const summaryFromText = (value = '') => {
  const clean = stripHtml(value)
  return clean.length > 170 ? `${clean.slice(0, 170)}…` : clean
}

export const normalizeRows = (rows: unknown): Record<string, string>[] =>
  Array.isArray(rows)
    ? rows.flatMap((item: DataRow) => {
        if (!item || typeof item !== 'object') return []
        const nested = item.data
        if (Array.isArray(nested)) {
          return nested.map((value) => Object.fromEntries(Object.entries(value as DataRow).map(([key, value]) => [key, text(value)])))
        }
        const source = nested && typeof nested === 'object' ? { ...item, ...(nested as DataRow) } : item
        return [Object.fromEntries(Object.entries(source as DataRow).map(([key, value]) => [key, text(value)]))]
      })
    : []

export const mapBusiness = (row: Record<string, string>): Notice => {
  const period = row.reqstBeginEndDe || row.reqstDt || ''
  const body = stripHtml(row.bsnsSumryCn || row.description_17 || row.description || '')
  const hashTags = row.hashTags || ''
  const title = row.pblancNm || row.title_12 || row.title || '지원사업 공고'
  return {
    id: `business-${row.pblancId || row.seq || title}`,
    source: '기업마당',
    noticeId: row.pblancId || row.seq || title || 'business-notice',
    title,
    region: regionFromText(`${title} ${row.jrsdInsttNm || ''} ${row.author || ''} ${hashTags}`),
    category: categoryFromText(`${hashTags} ${title} ${row.pblancNm || ''} ${body.slice(0, 300)}`),
    target: row.trgetNm || '공고문에서 지원 대상을 확인해 주세요.',
    benefit: summaryFromText(body),
    preferred: row.excInsttNm ? `수행기관: ${row.excInsttNm}` : '세부 공고문 확인',
    deadline: dateFromText(period) || dateFromText(row.creatPnttm || ''),
    period,
    body,
    agency: row.jrsdInsttNm || row.author || '기업마당',
    department: '',
    integratedName: '',
    link: row.pblancUrl || row.link_13 || row.link || '',
    recruitmentStatus: '',
    contact: row.refrncNm || '',
    applyMethod: stripHtml(row.reqstMthPapersCn || ''),
    hashTags,
  }
}

export const mapKstartup = (row: Record<string, string>): Notice => {
  const start = formatKDate(row.pbanc_rcpt_bgng_dt || '')
  const end = formatKDate(row.pbanc_rcpt_end_dt || '')
  const body = stripHtml(row.pbanc_ctnt || '')
  const methods = [row.aply_mthd_onli_rcpt_istc, row.aply_mthd_vst_rcpt_istc, row.aply_mthd_pssr_rcpt_istc, row.aply_mthd_fax_rcpt_istc, row.aply_mthd_etc_istc]
    .filter(Boolean)
    .join(' · ')
  return {
    id: `kstartup-${row.pbanc_sn || row.biz_pbanc_nm || 'notice'}`,
    source: 'K-Startup',
    noticeId: row.pbanc_sn || row.biz_pbanc_nm || 'kstartup-notice',
    title: row.biz_pbanc_nm || row.intg_pbanc_biz_nm || '지원사업 공고',
    region: regionFromText(row.supt_regin || ''),
    category: categoryFromText(`${row.supt_biz_clsfc || ''} ${row.biz_pbanc_nm || ''} ${body.slice(0, 300)}`),
    target: row.aply_trgt_ctnt || row.aply_trgt || '지원 대상 정보 확인 필요',
    benefit: summaryFromText(body),
    preferred: [row.biz_trgt_age, row.biz_enyy, row.prfn_matr].filter(Boolean).join(' · ') || '세부 공고문 확인',
    deadline: dateFromText(row.pbanc_rcpt_end_dt || ''),
    period: start && end ? `${start} ~ ${end}` : end || start,
    body,
    agency: row.pbanc_ntrp_nm || row.sprv_inst || '창업진흥원',
    department: row.biz_prch_dprt_nm || '',
    integratedName: row.intg_pbanc_biz_nm || '',
    link: row.detl_pg_url || row.biz_aply_url || row.biz_gdnc_url || '',
    recruitmentStatus: row.rcrt_prgs_yn === 'Y' ? '모집중' : row.rcrt_prgs_yn === 'N' ? '모집마감' : '',
    contact: row.prch_cnpl_no || '',
    applyMethod: methods,
    hashTags: '',
  }
}

export const mapSpace = (row: Record<string, string>): Space => ({
  id: row.cntr_id || row.id || `${row.cntr_nm}-${row.addr}`,
  name: row.cntr_nm || '등록 창업공간',
  type: row.cntr_type_nm || '센터 유형 확인 필요',
  region: regionFromText(row.regin_clss || row.addr || ''),
  address: row.addr || '주소 정보 준비 중',
  count: row.spce_cnt || '정보 없음',
  intro: stripHtml(row.cntr_intrd_type_nm || ''),
  homepage: row.hmpg || '',
  building: row.buld_nm || '',
  postalCode: row.pstno || '',
  latitude: row.latde || '',
  longitude: row.lgtde || '',
})
