/**
 * 중앙 성장관리 — 정책금융 기관 비교(내부 · 담당자만).
 *
 * 공식 자격(companySize.ts fundingCandidates — 명시적인 공식 제외만 INELIGIBLE)과 실무 적합성(HIGH · MEDIUM · LOW · UNKNOWN)을 따로 낸다.
 *  - '공식적으로 불가' 와 '실무상 어려움' 을 섞지 않는다 — 공식 제외가 아닌 기관은 실무 적합성이 낮아도 후보 목록에서 빼지 않는다.
 *  - 기관별 경험 숫자(매출 신호 · 증빙 개월 · 신용점수 주의선)는 이 파일 · 화면 번들에 없다 — DB(growth_practice_params · 성장관리 권한자만 읽음)에서 받아 넣는다.
 *    값이 없으면 실무 적합성은 모두 UNKNOWN(짐작하지 않는다).
 *  - 결과는 내부 화면 · 담당자 승인함 전용이다. 고객 화면에 기관별 전략 · 예상 한도 · 승인 가능성을 내보내지 않는다.
 *  - 기존 차입 · 진행 중 신청은 숨기지 않고 그대로 적는다. 심사 회피 · 동시 접수 자동화 · 약정일로 조회를 피하는 방법은 만들지 않는다.
 */
import { AGENCY_LABEL, fundingCandidates, type Eligibility, type FundingAgency, type FundingInput, type IndustryClass, type Tri } from './companySize'

export type PracticeFit = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'

/** DB 에서 받는 실무 기준값(원 · 개월 · 점) — 열쇠 이름만 코드에 있다 */
export type PracticeParams = Partial<Record<
  | 'kodit_general_revenue_signal'
  | 'high_revenue_compare'
  | 'large_mfg_revenue'
  | 'tech_mid_revenue'
  | 'service_band_min'
  | 'service_band_max'
  | 'regional_evidence_months'
  | 'semas_evidence_months'
  | 'credit_warn'
  | 'credit_warn_strong'
  | 'interest_coverage_warn',
  number
>>

/** 기술 · 사업화 증빙(I34) — 하나만으로 만능 아님 · 계약/실행/입금과 의향/MOU 를 가른다 */
export type EvidenceKind = 'order' | 'purchase_order' | 'delivery' | 'contract' | 'revenue' | 'deposit' | 'export' | 'patent' | 'patent_application' | 'demonstration' | 'mvp' | 'research_lab' | 'venture' | 'mou'
export const EVIDENCE_LABEL: Record<EvidenceKind, string> = {
  order: '수주', purchase_order: '발주서', delivery: '납품', contract: '계약', revenue: '매출', deposit: '입금', export: '수출',
  patent: '등록 특허', patent_application: '특허 출원', demonstration: '실증', mvp: 'MVP', research_lab: '연구조직', venture: '벤처확인', mou: 'MOU · 의향서',
}
/** 실행된 증빙(계약 · 납품 · 입금 등)과 의향(MOU)을 가른다 */
const EXECUTED: ReadonlySet<EvidenceKind> = new Set(['order', 'purchase_order', 'delivery', 'contract', 'revenue', 'deposit', 'export'])
const TECH: ReadonlySet<EvidenceKind> = new Set(['patent', 'patent_application', 'demonstration', 'mvp', 'research_lab', 'venture'])

export interface ExistingFunding {
  /** 이미 쓰는 보증 · 대출 기관(업체 기록에 적힌 것만) */
  agencies: FundingAgency[]
  /** 진행 중인 신청(기관) — 숨기지 않고 고지 대상 */
  pending: FundingAgency[]
}

export interface PracticeInput {
  official: FundingInput
  /** 연 매출(원) — 모르면 null(0 과 다르다) */
  revenueWon: number | null
  /** 매출이 확정값인가(추정 · 입력만이면 false) */
  revenueConfirmed: boolean
  industryClass: IndustryClass
  /** 도소매 위주인가 — 모르면 UNKNOWN */
  wholesaleRetail: Tri
  evidence: EvidenceKind[]
  existing: ExistingFunding
  /** 오늘(YYYY-MM-DD) — 1~10월 집중 · 11~12월 다음 해 준비 */
  today: string
}

export interface AgencyView {
  agency: FundingAgency
  label: string
  /** 공식 자격 — 공식 제외만 INELIGIBLE */
  official: Eligibility
  /** 실무 적합성 — 내부 경험(공식 아님) */
  practice: PracticeFit
  reasons: string[]
}

export interface PracticeResult {
  agencies: AgencyView[]
  /** 이 업체가 어느 상황 줄에 가까운가(내부 설명) */
  situation: string
  /** 담당자가 꼭 볼 것 — 기존 차입 고지 · 동시 진행 · 시기 */
  notes: string[]
  /** 판단에 더 필요한 자료(짐작하지 않고 요청) */
  needs: string[]
}

const has = (list: readonly EvidenceKind[], set: ReadonlySet<EvidenceKind>) => list.some((x) => set.has(x))

/** 시기(I32) — 1~10월 검토 집중 · 11~12월 다음 해 준비(실제 열린 공고가 있으면 연중 검토) */
export function fundingSeason(today: string): 'focus' | 'prepare_next' {
  const m = Number(today.slice(5, 7))
  return m >= 11 ? 'prepare_next' : 'focus'
}

export function fundingPractice(input: PracticeInput, params: PracticeParams | null): PracticeResult {
  const official = new Map(fundingCandidates(input.official).map((c) => [c.agency, c]))
  const p = params ?? {}
  const known = !!params && Object.keys(params).length > 0
  const rev = input.revenueWon
  const tech = has(input.evidence, TECH)
  const executed = has(input.evidence, EXECUTED)
  const mouOnly = input.evidence.length > 0 && input.evidence.every((x) => x === 'mou')
  const fit = new Map<FundingAgency, { fit: PracticeFit; why: string[] }>()
  const set = (a: FundingAgency, f: PracticeFit, why: string) => {
    const cur = fit.get(a)
    const rank: Record<PracticeFit, number> = { HIGH: 3, MEDIUM: 2, LOW: 1, UNKNOWN: 0 }
    if (!cur || rank[f] > rank[cur.fit]) fit.set(a, { fit: f, why: [...(cur?.why ?? []), why] })
    else cur.why.push(why)
  }
  const needs: string[] = []
  const notes: string[] = []
  let situation = '정보 부족 — 매출 · 업종 · 증빙을 받은 뒤 비교'

  if (!known) {
    notes.push('실무 기준값(내부)을 읽지 못해 실무 적합성은 모두 모름으로 둡니다 — 공식 자격만 봅니다')
  } else if (rev == null) {
    needs.push('최근 3년 재무제표 또는 부가세 과세표준증명(매출)')
  } else {
    const n = (k: keyof PracticeParams) => (typeof p[k] === 'number' ? (p[k] as number) : null)
    const high = n('high_revenue_compare')
    const large = n('large_mfg_revenue')
    const techMid = n('tech_mid_revenue')
    const sMin = n('service_band_min')
    const sMax = n('service_band_max')
    const koditSig = n('kodit_general_revenue_signal')
    if (rev <= 0 && tech) {
      situation = '무매출 기술창업'
      for (const a of ['kibo', 'kosmes', 'kodit_startup'] as const) set(a, 'HIGH', '무매출 기술창업 — 기술 · 사업화 증빙 중심 검토 후보')
      for (const a of ['regional', 'semas'] as const) set(a, 'LOW', '매출 증빙이 없어 실무상 어려움(공식 무조건 제외 아님)')
    } else if (large != null && rev >= large && input.industryClass === 'mfg_like') {
      situation = '매출이 큰 제조업'
      set('kodit', 'HIGH', '신보 · 기보 조건 비교(보증료 · 금리 · 기간 · 담보 · 상환부담)')
      set('kibo', 'HIGH', '신보 · 기보 조건 비교')
      set('kosmes', 'MEDIUM', '중진공 자금별 자격 확인')
    } else if (high != null && rev >= high) {
      situation = '매출 규모가 큰 편'
      set('kodit', 'HIGH', '신보 일반 우선 검토(재무 양호 확인 전제)')
      if (tech) set('kibo', 'MEDIUM', '기술 증빙이 있어 기보도 비교')
      set('kosmes', 'MEDIUM', '중진공 자격 · 예외 확인')
    } else if (tech && techMid != null && rev <= techMid) {
      situation = '매출이 작은 기술기업'
      set('kibo', 'HIGH', '기술 · 사업성 기반 검토')
      set('kosmes', 'HIGH', '기술기업 · 정책우선도 검토')
      set('semas', 'MEDIUM', '소상공인 자격이면 소진공도')
      set('kodit_startup', 'MEDIUM', '신보 스타트업(일반지점과 구분)')
    } else if (!tech && sMin != null && sMax != null && rev >= sMin && rev <= sMax) {
      situation = '매출이 작은 일반 서비스 · 유통'
      set('regional', 'HIGH', '지역신보 — 상품별 자격(인원수만으로 제외 금지)')
      set('semas', 'HIGH', '소진공 — 소상공인 자격이면')
    } else {
      situation = '일반'
    }
    if (input.wholesaleRetail === 'YES') {
      set('regional', 'HIGH', '도소매 — 지역신보 · 소진공 우선 검토')
      set('semas', 'HIGH', '도소매 — 소진공(소상공인 자격이면)')
      if (!tech) set('kibo', 'LOW', '기술사업 증거가 없는 단순 도소매는 실무 적합성 낮음(공식 대상 여부는 따로)')
    }
    if (koditSig != null) {
      if (rev >= koditSig) set('kodit', 'HIGH', '신보 일반 — 매출 규모가 경험상 준비도 신호(공식 하한 아님)')
      else set('kodit', 'LOW', '신보 일반 — 매출이 경험상 신호보다 작음(공식 하한 아님 · 제외하지 않음)')
    }
    if (!input.revenueConfirmed) notes.push('매출이 확정값이 아닙니다(추정 · 입력) — 신고 · 결산 자료로 확인한 뒤 비교')
  }
  // 증빙(I34) — 하나만으로 만능 아님
  if (tech && !executed) notes.push('기술 증빙은 있지만 실제 계약 · 납품 · 매출 증빙이 없습니다 — 실행된 증빙을 함께 확인')
  if (mouOnly) notes.push('MOU · 의향서만 있습니다 — 계약 · 실행과 가르고, 개수만 늘리지 않습니다')
  // 기존 차입 · 진행 중 신청 — 숨기지 않는다
  if (input.existing.agencies.length) {
    notes.push(`기존 이용 기관(${input.existing.agencies.map((a) => AGENCY_LABEL[a]).join(' · ')}) — 잔액 · 만기 · 전환 · 병행 조건은 기관 확인 뒤 확정(기존 재단 이용만으로 다른 기관을 막지 않음)`)
    if (input.existing.agencies.includes('regional')) {
      set('semas', 'MEDIUM', '지역신보 기존 이용 — 소진공 · 중진공 자금별 검토')
      set('kosmes', 'MEDIUM', '지역신보 기존 이용 — 중진공 자금별 검토')
    }
  }
  if (input.existing.pending.length) notes.push(`진행 중 신청(${input.existing.pending.map((a) => AGENCY_LABEL[a]).join(' · ')}) — 다른 기관 신청 때 그대로 고지 · 동시 약정은 기관 확인 뒤에만`)
  notes.push('직접대출 · 보증부대출 · 대리대출 복수 검토는 가능성 조사까지 — 실제 동시 신청 · 약정은 각 기관의 중복 · 총한도 · 동일 목적 조건을 확인한 뒤')
  if (fundingSeason(input.today) === 'prepare_next') notes.push('11~12월 — 신규 조달은 보통 어렵고 다음 해 자금 계획 · 가결산 · 재무 정비 시기(실제 열린 추가 공고가 있으면 그대로 검토)')
  if (input.official.riskSignals.length) notes.push(`위험 신호(${input.official.riskSignals.join(' · ')}) — 공식 제외와 별개로 담당자 검토 · 해소 확인`)

  const agencies: AgencyView[] = (Object.keys(AGENCY_LABEL) as FundingAgency[]).map((agency) => {
    const off = official.get(agency)
    const pf = fit.get(agency)
    return {
      agency,
      label: AGENCY_LABEL[agency],
      official: off?.eligibility ?? 'UNKNOWN',
      practice: !known ? 'UNKNOWN' : pf?.fit ?? 'UNKNOWN',
      reasons: [...(off?.reasons ?? []), ...(pf?.why ?? [])],
    }
  })
  return { agencies, situation, notes, needs }
}

/** 업체 기록에 적힌 보증 · 대출 기관 글 → 기관(모르면 빼고 짐작하지 않는다) */
export function agenciesInText(text: string): FundingAgency[] {
  const t = (text || '').replace(/\s+/g, '')
  const out: FundingAgency[] = []
  if (/지역신보|신용보증재단|재단보증/.test(t)) out.push('regional')
  if (/신보|신용보증기금/.test(t.replace(/지역신보/g, ''))) out.push('kodit')
  if (/기보|기술보증기금/.test(t)) out.push('kibo')
  if (/중진공|중소벤처기업진흥공단/.test(t)) out.push('kosmes')
  if (/소진공|소상공인시장진흥공단/.test(t)) out.push('semas')
  return out
}
