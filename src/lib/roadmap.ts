/**
 * 연간 주요 지원사업 일정(로드맵).
 *
 * 시기는 해마다 기관 사정으로 바뀐다. 그래서 '통상 이맘때 공고가 나온다'는 안내로만 쓰고,
 * 금액·자격은 단정하지 않는다(공고 원문 확인). 링크는 공고를 찾는 공식 창구다.
 */

export type RoadmapItem = {
  id: string
  /** 화면에 보여 줄 시기 */
  months: string
  /** 정렬·'지금 시기' 강조에 쓰는 시작 월 (1~12) */
  monthStart: number
  /** 강조에 쓰는 끝 월 */
  monthEnd: number
  name: string
  org: string
  who: string
  /** 준비할 것·주의점 */
  note: string
  link: string
  linkLabel: string
  category: '사업화 자금' | '입주·공간' | '정책자금' | '교육·멘토링' | '지자체'
}

export const ROADMAP: RoadmapItem[] = [
  {
    id: 'youth-school',
    months: '1~2월',
    monthStart: 1,
    monthEnd: 2,
    name: '청년창업사관학교',
    org: '중소벤처기업부 · 창업진흥원',
    who: '만 39세 이하 예비창업자·업력 3년 이하 창업기업',
    note: '입주 공간과 사업화 자금을 함께 주는 대신 주 20시간 이상 출석·권역 이동 불가 조건이 붙습니다. 신청 전에 거주지와 권역을 확인하세요.',
    link: 'https://www.k-startup.go.kr',
    linkLabel: 'K-Startup 공고',
    category: '입주·공간',
  },
  {
    id: 'semas-fund',
    months: '연중(분기별)',
    monthStart: 1,
    monthEnd: 12,
    name: '소상공인 정책자금',
    org: '소상공인시장진흥공단',
    who: '소상공인·예비창업자(업종·매출 기준 확인)',
    note: '보조금이 아니라 융자입니다. 갚아야 하는 돈이므로 이자·상환 기간을 먼저 계산하세요.',
    link: 'https://www.semas.or.kr',
    linkLabel: '소상공인시장진흥공단',
    category: '정책자금',
  },
  {
    id: 'pre-startup',
    months: '2~3월',
    monthStart: 2,
    monthEnd: 3,
    name: '예비창업패키지',
    org: '중소벤처기업부 · 창업진흥원',
    who: '사업자등록이 없는 예비창업자',
    note: '공고일과 신청자격 기준일이 다릅니다. 기준일(폐업·해산 이력)과 신청 제외 대상을 공고문에서 먼저 확인하세요.',
    link: 'https://www.k-startup.go.kr',
    linkLabel: 'K-Startup 공고',
    category: '사업화 자금',
  },
  {
    id: 'early-startup',
    months: '3~4월',
    monthStart: 3,
    monthEnd: 4,
    name: '초기창업패키지',
    org: '중소벤처기업부 · 창업진흥원',
    who: '업력 3년 이내 초기창업기업',
    note: '자부담이 붙는 사업이 많습니다. 지원금과 자부담 비율을 함께 보고 지원 규모를 판단하세요.',
    link: 'https://www.k-startup.go.kr',
    linkLabel: 'K-Startup 공고',
    category: '사업화 자금',
  },
  {
    id: 'leap-startup',
    months: '4~5월',
    monthStart: 4,
    monthEnd: 5,
    name: '창업도약패키지',
    org: '중소벤처기업부 · 창업진흥원',
    who: '업력 3~7년 도약기 기업',
    note: '매출·투자 실적을 보는 사업이 많습니다. 최근 3년 실적표를 미리 준비해 두면 접수가 빠릅니다.',
    link: 'https://www.k-startup.go.kr',
    linkLabel: 'K-Startup 공고',
    category: '사업화 자금',
  },
  {
    id: 'startup-center-univ',
    months: '5~6월',
    monthStart: 5,
    monthEnd: 6,
    name: '창업중심대학 · 창업혁신 R&D',
    org: '중소벤처기업부 · 창업진흥원',
    who: '기술 아이디어를 가진 창업기업·예비창업자',
    note: 'R&D 과제는 사업계획서의 기술 설명 비중이 큽니다. 시제품·실증 계획을 구체적으로 적어야 합니다.',
    link: 'https://www.k-startup.go.kr',
    linkLabel: 'K-Startup 공고',
    category: '사업화 자금',
  },
  {
    id: 'wbiz',
    months: '연중(공고별)',
    monthStart: 3,
    monthEnd: 11,
    name: '여성기업 지원사업 · WBIZ',
    org: '여성기업종합지원센터',
    who: '여성 대표자 기업·예비 여성창업자',
    note: '지역센터별로 교육·판로·컨설팅 프로그램이 다릅니다. 가까운 지역센터 일정을 직접 확인하세요.',
    link: 'https://www.wbiz.or.kr/biz/center.do',
    linkLabel: 'WBIZ 지역센터',
    category: '교육·멘토링',
  },
  {
    id: 'summer-local',
    months: '7~8월',
    monthStart: 7,
    monthEnd: 8,
    name: '지자체 청년창업 지원 · 하반기 추가모집',
    org: '시·도 · 시·군·구',
    who: '지역 거주 청년창업자(지역별 상이)',
    note: '거주지가 아니라 사업장 소재지를 보는 경우가 많습니다. 지역 공고를 따로 검색해 보세요.',
    link: 'https://www.bizinfo.go.kr',
    linkLabel: '기업마당 공고',
    category: '지자체',
  },
  {
    id: 'rechallenge',
    months: '9~10월',
    monthStart: 9,
    monthEnd: 10,
    name: '재창업(재도전) · 하반기 사업화 지원',
    org: '중소벤처기업부 · 창업진흥원',
    who: '폐업 이력이 있는 재창업자·기창업자',
    note: '폐업 사유·채무 정리 상태를 확인합니다. 재창업 이력이 있으면 신청 제외 대상 여부를 먼저 보세요.',
    link: 'https://www.k-startup.go.kr',
    linkLabel: 'K-Startup 공고',
    category: '사업화 자금',
  },
  {
    id: 'ministry',
    months: '10~11월',
    monthStart: 10,
    monthEnd: 11,
    name: '부처별 창업지원(문체부·과기부·농림부 등)',
    org: '각 부처 · 전문기관',
    who: '분야별 아이디어 보유자',
    note: '일반 창업사업과 달리 분야(콘텐츠·기술·농업) 자격이 따로 있습니다. 내 업종이 대상인지 확인하세요.',
    link: 'https://www.bizinfo.go.kr',
    linkLabel: '기업마당 공고',
    category: '사업화 자금',
  },
  {
    id: 'next-year',
    months: '11~12월',
    monthStart: 11,
    monthEnd: 12,
    name: '다음 해 예산 확정 · 통합공고',
    org: '중소벤처기업부 · 창업진흥원',
    who: '모든 창업자',
    note: '내년 사업 규모와 일정이 이때 공개됩니다. 관심 사업의 공고 시기를 미리 달력에 넣어 두면 놓치지 않습니다.',
    link: 'https://www.k-startup.go.kr',
    linkLabel: 'K-Startup 통합공고',
    category: '교육·멘토링',
  },
]

/** 지금(월 기준) 준비할 시기인 항목 */
export const isCurrentSeason = (item: RoadmapItem, month: number) => month >= item.monthStart && month <= item.monthEnd

export const ROADMAP_DISCLAIMER =
  '시기는 해마다 기관 사정으로 달라집니다. 여기 적힌 달은 “통상 이맘때 공고가 나온다”는 준비용 안내이고, 실제 접수 기간·지원 규모·자격은 반드시 공고 원문에서 확인하세요.'
