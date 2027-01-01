import type { Industry } from '../types'
import type { Option } from './options'
import { bizKindsOf, type BizKind } from '../../../services/bizKind'

/**
 * D-1100 창업감면 대상 업종 — 조세특례제한법 제6조 제3항의 열여덟 가지 그대로(법률 제16835호 · 2020.1.1 이후 창업).
 *  목록에 적힌 업종만 대상이다. 예전 화면은 제조 · 정보통신 · 음식점만 '대상' 으로 알고 건설 · 물류 · 미용 · 청소 · 헬스장 · 요양은 모두 '업종 확인 필요' 로 두었고,
 *  카페 · 호프는 '음식점업' 으로 읽어 대상이라고 했다(표준산업분류에서 음식점업과 '주점 및 비알코올 음료점업' 은 다른 갈래다).
 *
 *  eligible : 목록에 그대로 적힌 업종(그래도 업종코드 ★확인은 늘 같이 적는다)
 *  partial  : 같은 이름 안에 대상인 것과 아닌 것이 섞여 있다 — 무엇인지 더 물어야 한다
 *  excluded : 목록에 없거나 빠진다고 적힌 업종
 *  unknown  : 기타 · 빈칸 · 이 판정기가 모르는 값
 *
 * 취득세 · 재산세 창업감면의 업종(지방세특례제한법 제58조의3 제4항 — 2027.1.1 시행본)은 다른 목록이다(local).
 *  음식점 · 통신판매 · 미용 · 수리 · 복지 · 운동시설은 소득세 · 법인세 감면 대상이어도 그 목록에는 없다 — 예전 화면은 두 목록이 같다고 보았다.
 */
export type IndustryClass = 'eligible' | 'partial' | 'excluded' | 'unknown'

interface Row {
  value: Industry
  label: string
  cls: IndustryClass
  /** 처음부터 보이는 여덟 가지 — 나머지는 [다른 업종 보기] 로 */
  first?: true
  /** 세액감면 기준 줄의 까닭 */
  note: string
  /** ★ 확인할 것 — 없으면 안 적는다 */
  ask?: string
  /** 취득세 · 재산세 창업감면 업종 목록(지특법 §58의3 ④) — yes 있음 · some 세부 업종에 따라 · 없으면 목록에 없음 */
  local?: 'yes' | 'some'
}

export const INDUSTRY_ROWS: readonly Row[] = [
  { value: 'manufacturing', label: '제조업', cls: 'eligible', first: true, local: 'yes', note: '제조업은 조특법 제6조 제3항 제2호의 대상 업종입니다.' },
  { value: 'construction', label: '건설 · 인테리어', cls: 'eligible', first: true, local: 'yes', note: '건설업(실내건축 · 전기 · 설비 공사 포함)은 조특법 제6조 제3항 제4호의 대상 업종입니다.' },
  { value: 'ict', label: '정보통신업', cls: 'eligible', first: true, local: 'yes', note: '정보통신업은 제8호의 대상 업종입니다 — 비디오물 감상실 · 뉴스제공 · 가상자산 매매는 빠집니다.' },
  { value: 'restaurant', label: '음식점업', cls: 'eligible', first: true, note: '음식점업은 제7호의 대상 업종입니다 — 커피전문점과 주점은 음식점업에 들지 않고, 음식을 직접 조리해 그 매출이 더 커야 합니다.' },
  {
    value: 'wholesale_retail', label: '도소매업', cls: 'partial', first: true,
    note: '도소매업은 통신판매업만 감면 대상입니다. 일반 도매·소매는 대상이 아니어서 세부 업종 확인이 필요합니다.',
    ask: '도소매업은 통신판매업(온라인 판매)만 감면 대상입니다. 일반 도매·소매는 대상이 아닙니다 — ★확인',
  },
  { value: 'consulting', label: '컨설팅 · 디자인', cls: 'eligible', first: true, local: 'some', note: '전문 · 과학 · 기술 서비스업은 제10호의 대상 업종입니다 — 변호사 · 세무사 · 건축사사무소 등 여덟 가지만 빠집니다.' },
  { value: 'beauty', label: '미용실 · 네일', cls: 'eligible', first: true, note: '이용 및 미용업은 제14호의 대상 업종입니다.' },
  { value: 'logistics', label: '화물 · 물류', cls: 'eligible', first: true, local: 'yes', note: '물류산업은 제6호의 대상 업종입니다(시행령에 적힌 화물운송 · 보관 · 포장 등).' },

  { value: 'online_sales', label: '온라인 판매', cls: 'eligible', note: '통신판매업은 제5호의 대상 업종입니다 — 매장 판매가 더 크면 도소매업으로 봅니다.', ask: '온라인으로 파는 통신판매업이 주된 업종이어야 합니다 — 매장 · 도매 매출이 더 크면 대상이 아닙니다 — ★확인' },
  { value: 'facility', label: '청소 · 시설관리', cls: 'eligible', local: 'some', note: '사업시설 관리 · 조경 · 사업 지원 서비스업은 제11호의 대상 업종입니다(장비 · 차량 임대는 아님).' },
  { value: 'sports_arts', label: '운동시설 · 공연', cls: 'eligible', local: 'some', note: '예술 · 스포츠 · 여가 서비스업은 제13호의 대상 업종입니다(헬스장 · 골프연습장 · 당구장 · 볼링장 · 공연장) — 자영예술가 · 오락장 · 수상오락 · 사행시설 · 그 밖의 오락은 빠집니다.', ask: '운동을 가르치는 곳(태권도장 · 교습)은 교육 서비스업이라 대상이 아닙니다 — 시설을 운영하는 곳인지 ★확인' },
  { value: 'welfare', label: '요양 · 어린이집', cls: 'eligible', note: '사회복지 서비스업은 제12호 · 노인복지시설은 제17호의 대상 업종입니다.' },
  { value: 'repair', label: '수리 · 자동차정비', cls: 'eligible', note: '개인 및 소비용품 수리업은 제14호의 대상 업종입니다(가전 · 휴대폰 · 컴퓨터 수리 · 자동차 정비).' },
  { value: 'waste', label: '폐기물 · 재활용', cls: 'eligible', local: 'yes', note: '수도 · 하수 · 폐기물 처리 · 원료 재생업은 제3호의 대상 업종입니다.' },
  { value: 'mining', label: '광업', cls: 'eligible', local: 'yes', note: '광업은 제1호의 대상 업종입니다.' },
  {
    value: 'professional', label: '그 밖의 전문서비스', cls: 'partial', local: 'some',
    note: '전문서비스업은 세부 업종에 따라 대상/제외가 나뉩니다. 변호사·변리사·법무사·회계사·세무사·수의사·행정사·건축설계 등은 제외되므로 세부 업종 확인이 필요합니다.',
    ask: '전문서비스업 중 변호사·변리사·법무사·회계사·세무사·수의사·행정사·건축설계 등은 감면 대상이 아닙니다 — ★확인',
  },
  { value: 'voc_school', label: '직업 · 기술 학원', cls: 'partial', local: 'some', note: '학원은 직업기술 분야를 가르치는 학원과 직업능력개발훈련시설만 대상입니다(제15호).', ask: '학원은 직업기술 분야를 가르치는 학원 · 직업훈련기관만 감면 대상입니다 — 등록증의 교습 분야 ★확인' },
  { value: 'tour_lodging', label: '관광호텔', cls: 'partial', local: 'some', note: '숙박은 관광진흥법의 관광숙박업으로 등록한 곳만 대상입니다(제16호).', ask: '숙박은 관광숙박업으로 등록한 곳만 감면 대상입니다 — 관광사업 등록증 ★확인' },

  { value: 'cafe_bar', label: '카페 · 주점', cls: 'excluded', note: '커피전문점 · 주점은 음식점업이 아니라 주점 및 비알코올 음료점업이라 대상 업종이 아닙니다.', ask: '커피전문점 · 주점은 창업감면의 음식점업에 들지 않습니다 — 음식을 만들어 파는 것이 더 크면 업종코드부터 ★확인' },
  { value: 'licensed_pro', label: '변호사 · 세무사 등', cls: 'excluded', note: '변호사 · 변리사 · 법무사 · 회계사 · 세무사 · 수의 · 행정사 · 건축사사무소는 제10호에서 빠진다고 적혀 있습니다.' },
  { value: 'medical', label: '병의원 · 약국', cls: 'excluded', note: '병의원(보건업) · 약국은 대상 업종 목록에 없습니다.' },
  { value: 'hagwon', label: '학원 · 태권도장', cls: 'excluded', note: '직업기술 분야가 아닌 학원 · 태권도장 · 온라인 교육은 교육 서비스업이라 대상 업종 목록에 없습니다.' },
  { value: 'lodging', label: '모텔 · 펜션', cls: 'excluded', note: '관광숙박업이 아닌 숙박업은 대상 업종 목록에 없습니다.' },
  { value: 'rental', label: '장비 · 차량 임대', cls: 'excluded', note: '임대업은 제11호(사업시설 관리 · 사업 지원)에 들지 않습니다.' },
  { value: 'personal', label: '세탁 · 예식 · 마사지', cls: 'excluded', note: '세탁 · 예식 · 장례 · 목욕 · 마사지는 대상 업종 목록에 없습니다.' },
  { value: 'game_room', label: 'PC방 · 노래방', cls: 'excluded', note: '오락장 운영업과 그 밖의 오락 서비스업은 제13호에서 빠진다고 적혀 있습니다.' },
  { value: 'passenger', label: '택시 · 버스', cls: 'partial', local: 'some', note: '물류산업에는 육상 운송업이 들어갑니다(시행령 제5조 제7항) — 사람을 태우는 운송도 되는지는 세무사 확인이 필요합니다.', ask: '사람을 태우는 운송업이 물류산업에 드는지는 해석을 확인하지 못했습니다 — ★확인' },
  { value: 'farming', label: '농업 · 축산', cls: 'excluded', note: '농업 · 축산 · 어업은 대상 업종 목록에 없습니다.' },
  { value: 'energy', label: '발전(태양광)', cls: 'excluded', note: '전기 · 가스 공급업(발전)은 대상 업종 목록에 없습니다.' },
  { value: 'real_estate', label: '부동산업', cls: 'excluded', note: '부동산업은 대상 업종 목록에 없습니다.' },
  {
    value: 'finance_insurance', label: '금융/보험업', cls: 'excluded',
    note: '금융·보험업은 정보통신을 활용한 금융서비스 일부만 대상입니다(제9호).',
    ask: '금융·보험업은 감면 대상이 아닌 것이 원칙입니다. 정보통신을 활용한 금융서비스 일부만 예외라 ★확인',
  },
  { value: 'etc', label: '기타', cls: 'unknown', note: '업종코드에 따라 대상 여부가 달라지므로 주업종 코드 확인이 필요합니다.' },
]

const ROW = new Map<string, Row>(INDUSTRY_ROWS.map((r) => [r.value, r]))
export const industryRow = (industry: string): Row | null => ROW.get(industry) ?? null
export const industryClassOf = (industry: string): IndustryClass => ROW.get(industry)?.cls ?? 'unknown'
/** 취득세 · 재산세 창업감면 업종 목록에 있나 — no 면 소득세 감면 대상이어도 지방세 쪽은 아니다 */
export const localClassOf = (industry: string): 'yes' | 'some' | 'no' | 'unknown' => {
  const r = ROW.get(industry)
  return !r || r.cls === 'unknown' ? 'unknown' : (r.local ?? 'no')
}

export const INDUSTRIES: Option<Industry>[] = INDUSTRY_ROWS.map(({ value, label }) => ({ value, label }))
/** 처음에 보이는 것 — 여덟 + 이미 고른 것 */
export const firstIndustries = (picked: string): Option<Industry>[] => INDUSTRY_ROWS.filter((r) => r.first || r.value === picked).map(({ value, label }) => ({ value, label }))

/** 업종 때문에 단정하지 못하는 이유 (★ 세무사 확인) — 없으면 null */
export function industryAlertOf(industry: string): string | null {
  const r = ROW.get(industry)
  if (!r || r.cls === 'unknown') return '업종 확인 필요 — 주업종 코드가 감면 대상 업종(조특법 §6③)에 있는지 ★확인'
  return r.ask ?? null
}

/** 업종 갈래 → 판정기 값(같은 이름) */
const VALUE: Record<BizKind, Industry> = {
  manufacturing: 'manufacturing', mining: 'mining', construction: 'construction', waste: 'waste', energy: 'energy', farming: 'farming',
  wholesale_retail: 'wholesale_retail', online_sales: 'online_sales', logistics: 'logistics', passenger: 'passenger',
  restaurant: 'restaurant', cafe_bar: 'cafe_bar', lodging: 'lodging', tour_lodging: 'tour_lodging',
  ict: 'ict', finance_insurance: 'finance_insurance', real_estate: 'real_estate',
  consulting: 'consulting', licensed_pro: 'licensed_pro', professional: 'professional',
  facility: 'facility', rental: 'rental', welfare: 'welfare', medical: 'medical', voc_school: 'voc_school', hagwon: 'hagwon',
  sports_arts: 'sports_arts', game_room: 'game_room', repair: 'repair', beauty: 'beauty', personal: 'personal',
}

/**
 * 업종 글 → 판정기가 쓰는 값. 여러 업종이 적혀 있으면 —
 *  · 대상 업종이 있고 나머지가 대상이거나 더 확인할 것이면 대상 쪽(제조 · 도매 → 제조업)
 *  · 대상인 것과 아닌 것이 섞였으면 비워 둔다(감면은 대상 업종에서 난 소득만 — 무엇이 주된 일인지 사람이 고른다)
 */
export function startupIndustryOf(...texts: (string | null | undefined)[]): Industry | '' {
  const vs = bizKindsOf(...texts).map((k) => VALUE[k])
  if (!vs.length) return ''
  const by = (c: IndustryClass) => vs.filter((v) => industryClassOf(v) === c)
  const ok = by('eligible')
  const no = by('excluded')
  const some = by('partial')
  if (ok.length) return no.length ? '' : ok[0]
  return some[0] ?? no[0] ?? ''
}

/** 예전에 업종 글을 읽던 낱말표(2026년까지) — 저장된 값이 사람이 고른 것인지 저절로 들어간 것인지 가를 때만 쓴다 */
const OLD_WORDS: [Industry, string[]][] = [
  ['real_estate', ['부동산', '건물임대', '주택임대', '상가임대', '토지임대', '분양']],
  ['finance_insurance', ['금융', '보험', '대부', '투자자문', '신탁']],
  ['manufacturing', ['제조', '생산', '가공', '공장']],
  ['ict', ['정보통신', 'IT', '소프트웨어', 'SW', '플랫폼', '앱', '시스템', '개발']],
  ['professional', ['전문', '컨설팅', '엔지니어링', '설계', '연구']],
  ['wholesale_retail', ['도소매', '도매', '소매', '유통', '판매', '무역']],
  ['restaurant', ['음식', '식당', '외식', '카페']],
]
const oldRead = (text: string | null | undefined): Industry | '' => {
  const t = (text ?? '').replace(/\s/g, '')
  return (t && OLD_WORDS.find(([, words]) => words.some((w) => t.includes(w)))?.[0]) || ''
}
/** 예전 화면이 이 업체로 열렸을 때 저절로 넣던 업종(업종 → 종목 → 업태 차례) */
export const oldIndustryOf = (r: { industry?: string | null; businessItem?: string | null; businessCategory?: string | null }): Industry | '' => oldRead(r.industry) || oldRead(r.businessItem) || oldRead(r.businessCategory)

/** 예전 화면의 업종 목록에 없던 이름 — 사람이 가장 가까운 것을 골랐어도(카페 → 음식점업) 더 정확한 이름으로 */
const FINER: Partial<Record<Industry, Industry[]>> = { restaurant: ['cafe_bar'], professional: ['consulting', 'licensed_pro'], wholesale_retail: ['online_sales'] }

/**
 * 저장된 업종을 지금 읽은 것으로 바꿀까 — 사람이 새 화면에서 고른 적이 없을 때만 부른다.
 * 업체로 열기만 해도 답이 저장돼, '커피전문점' 이 예전 낱말표대로 '전문서비스' 로, '임대업' 이 '부동산업' 으로 남아 있을 수 있다.
 * 저장된 값이 예전에 저절로 들어가던 값 그대로면(was) 지금 읽은 것으로, '기타' 도 마찬가지로 바꾼다. 사람이 다르게 고른 것은 그대로 둔다.
 */
export function finerIndustry(saved: string, known: string, was: string): Industry | null {
  if (!known || saved === known) return null
  const finer = FINER[saved as Industry]?.includes(known as Industry) ?? false
  return saved === 'etc' || finer || (!!saved && saved === was) ? (known as Industry) : null
}
