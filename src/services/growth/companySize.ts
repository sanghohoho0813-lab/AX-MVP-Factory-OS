/**
 * v6.0 기업규모 판정과 공식 자격(G6 · 기준서 FINAL 2 · FINAL 3 · Q35 · Q36).
 *
 * - 중소기업 / 소기업 / 소상공인을 서로 배타적인 한 칸으로 두지 않는다 — smeStatus · smallEnterpriseStatus · microBusinessStatus · 확인서 분류를 따로.
 * - 소상공인 = 소기업이면서 상시근로자 요건(광업 · 제조업 · 건설업 · 운수업 10명 미만 · 그 밖의 업종 5명 미만 — L11 · L12).
 *   직원 총원 · 4대보험 숫자만으로 확정하지 않는다(법정 상시근로자로 확인된 값만).
 * - 업종별 소기업 매출 기준(중소기업기본법 시행령 별표)은 아직 전문 검증 전 — 이 파일은 표를 갖고 있지 않다. 확인서 · 검증된 판정이 없으면 UNKNOWN.
 * - 확인서(중소기업확인서)는 고객 · 담당자가 확인한 것만. 만료 · 현황과 충돌이면 UNKNOWN(재확인).
 * - 정책금융 기관 후보: **명시적인 공식 제외조건만** INELIGIBLE. 경험칙으로 탈락 확정 금지 · 1인 제조업을 직원 수만으로 제외 금지.
 *   후보 = 신청 · 승인 보장이 아니다. 고객 화면에 그대로 보내지 않는다(모두 담당자 승인함 — REVIEW_REQUIRED).
 */

export type Tri = 'YES' | 'NO' | 'UNKNOWN'
/** 주된 업종 묶음 — 광업 · 제조업 · 건설업 · 운수업(10명 미만 기준) / 그 밖(5명 미만) / 모름 */
export type IndustryClass = 'mfg_like' | 'other' | null

export type CertificateClass = '소기업(소상공인)' | '소기업' | '중기업' | '기타'

export interface SizeCertificate {
  classification: CertificateClass
  /** 발급일 · 유효기간 끝(YYYY-MM-DD) */
  issuedAt: string
  validTo: string
  /** 고객 · 담당자가 원문과 맞춰 확인했는가(서류 읽기 결과만으로는 false) */
  confirmed: boolean
}

export interface SizeInput {
  industryClass: IndustryClass
  /** 법정 산정으로 확인된 상시근로자 수 — 모르면 null(0 과 다르다) */
  ordinaryEmployees: number | null
  /** 위 숫자가 법정 상시근로자 산정으로 확인됐는가(총원 · 4대보험 숫자만이면 false) */
  employeesConfirmed: boolean
  certificate: SizeCertificate | null
  /** 업종별 소기업 매출 기준 판정 — 검증된 표 · 담당자 확인이 있을 때만 YES/NO, 아니면 UNKNOWN */
  smallByRevenue: Tri
  today: string
}

export type CertificateState = 'none' | 'valid' | 'expired' | 'unconfirmed' | 'conflict'

export interface SizeResult {
  smeStatus: Tri
  smallEnterpriseStatus: Tri
  microBusinessStatus: Tri
  certificateClassification: CertificateClass | null
  certificateState: CertificateState
  /** 사람이 읽는 까닭(내부 화면용) */
  reasons: string[]
}

/** 업태 · 종목 글 → 주된 업종 묶음(둘 다 걸리거나 모르면 null — 짐작하지 않는다) */
export function industryClassOf(text: string): IndustryClass {
  const t = (text || '').replace(/\s+/g, '')
  if (!t) return null
  const mfg = /제조|광업|건설|운수|운송|화물/.test(t)
  const other = /도매|소매|도소매|서비스|음식|숙박|정보통신|소프트웨어|교육|부동산|금융|보건|예술|컨설팅|광고|출판/.test(t)
  if (mfg && !other) return 'mfg_like'
  if (other && !mfg) return 'other'
  return null
}

/** 상시근로자 기준선 — 업종을 모르면 null */
export function microThreshold(c: IndustryClass): number | null {
  return c === 'mfg_like' ? 10 : c === 'other' ? 5 : null
}

/** 직원 요건만 따로 본다 — 확인된 숫자 · 업종 묶음이 있어야 YES/NO */
function employeeTest(input: SizeInput): Tri {
  const n = input.ordinaryEmployees
  if (n == null || !input.employeesConfirmed || n < 0) return 'UNKNOWN'
  const th = microThreshold(input.industryClass)
  if (th != null) return n < th ? 'YES' : 'NO'
  // 업종을 몰라도: 10명 이상이면 어느 기준으로도 넘음 · 5명 미만이면 어느 기준으로도 맞음
  if (n >= 10) return 'NO'
  if (n < 5) return 'YES'
  return 'UNKNOWN'
}

export function classifySize(input: SizeInput): SizeResult {
  const reasons: string[] = []
  const cert = input.certificate
  let certificateState: CertificateState = 'none'
  let certClass: CertificateClass | null = null
  if (cert) {
    certClass = cert.classification
    if (!cert.confirmed) certificateState = 'unconfirmed'
    else if (!cert.validTo || cert.validTo < input.today) certificateState = 'expired'
    else certificateState = 'valid'
  }
  const emp = employeeTest(input)

  let small: Tri = input.smallByRevenue
  let sme: Tri = small === 'YES' ? 'YES' : 'UNKNOWN'
  let micro: Tri

  if (certificateState === 'valid' && cert) {
    sme = cert.classification === '기타' ? 'UNKNOWN' : 'YES'
    small = cert.classification === '소기업' || cert.classification === '소기업(소상공인)' ? 'YES' : cert.classification === '중기업' ? 'NO' : small
    reasons.push(`중소기업확인서(${cert.classification} · ${cert.validTo}까지)`)
  } else if (certificateState === 'expired') reasons.push('중소기업확인서 만료 — 다시 확인 필요')
  else if (certificateState === 'unconfirmed') reasons.push('중소기업확인서 읽은 값 확인 전 — 판정에 쓰지 않음')

  if (small === 'NO') micro = 'NO'
  else if (emp === 'NO') micro = 'NO'
  else if (small === 'YES' && emp === 'YES') micro = 'YES'
  else micro = 'UNKNOWN'

  // 확인서가 '소기업(소상공인)' 인데 확인된 상시근로자가 기준 이상이면 충돌 → 재확인
  if (certificateState === 'valid' && cert?.classification === '소기업(소상공인)' && emp === 'NO') {
    certificateState = 'conflict'
    micro = 'UNKNOWN'
    reasons.push('확인서는 소상공인인데 상시근로자가 기준 이상 — 다시 확인 필요')
  }
  if (input.ordinaryEmployees != null && !input.employeesConfirmed) reasons.push('직원 수가 법정 상시근로자로 확인되지 않음')
  if (input.industryClass == null) reasons.push('주된 업종 묶음을 모름')
  if (small === 'UNKNOWN') reasons.push('소기업 여부(업종별 매출 기준) 확인 전')
  return { smeStatus: sme, smallEnterpriseStatus: small, microBusinessStatus: micro, certificateClassification: certClass, certificateState, reasons }
}

/* ------------------------------------------------------------------ */
/* 정책금융 기관 후보(FINAL 3) — 공식 제외만 INELIGIBLE                    */
/* ------------------------------------------------------------------ */

export type Eligibility = 'ELIGIBLE_PRECHECK' | 'INELIGIBLE' | 'UNKNOWN' | 'NOT_YET' | 'CLOSED'
export type FundingAgency = 'kodit' | 'kodit_startup' | 'kibo' | 'regional' | 'kosmes' | 'semas' | 'bank'

export const AGENCY_LABEL: Record<FundingAgency, string> = {
  kodit: '신보 일반',
  kodit_startup: '신보 스타트업',
  kibo: '기보',
  regional: '지역신보',
  kosmes: '중진공',
  semas: '소진공',
  bank: '은행',
}

/** 혁신성장 분야 — 자체 선언만으로 확정 금지(FINAL 2) */
export type InnovationStatus = 'SELF_REPORTED' | 'EVIDENCE_COLLECTED' | 'INTERNAL_REVIEWED' | 'AGENCY_CONFIRMED' | 'REJECTED' | 'UNKNOWN'

export interface FundingInput {
  size: SizeResult
  industryClass: IndustryClass
  innovation: InnovationStatus
  /** 체납 · 연체 · 완전자본잠식 · 최근 부결 같은 위험 신호를 담당자가 적었는가 — 공식 제외와 별개로 승인함으로 */
  riskSignals: string[]
}

export interface FundingCandidate {
  agency: FundingAgency
  eligibility: Eligibility
  /** 고객 공개 등급 — 기관별 후보는 늘 담당자 승인 필요 */
  publication: 'REVIEW_REQUIRED'
  reasons: string[]
}

export function fundingCandidates(input: FundingInput): FundingCandidate[] {
  const { size } = input
  const risk = input.riskSignals.length ? [`위험 신호 확인 필요: ${input.riskSignals.join(' · ')}`] : []
  const base = (agency: FundingAgency, eligibility: Eligibility, reasons: string[]): FundingCandidate => ({ agency, eligibility, publication: 'REVIEW_REQUIRED', reasons: [...reasons, ...risk] })
  const smePre: Eligibility = size.smeStatus === 'YES' ? 'ELIGIBLE_PRECHECK' : 'UNKNOWN'
  const out: FundingCandidate[] = [
    base('kodit', smePre, ['상품별 요건 · 매출 · 재무 검토 필요(공식 매출 하한 없음 — 경험칙으로 제외하지 않음)']),
    base('kodit_startup', smePre, ['기술성 · 사업성 중심 별도 평가 — 일반지점과 구분']),
    base('kibo', smePre, ['기술 · 사업화 증빙 확인 필요']),
    base('regional', smePre, ['지역 · 상품별 자격 확인(인원수만으로 제외하지 않음)']),
  ]
  // 소진공 — 소상공인 자격이 공식 요건. 소상공인 아님이 '확인' 됐을 때만 제외.
  if (size.microBusinessStatus === 'NO') out.push(base('semas', 'INELIGIBLE', ['소상공인 아님(확인된 상시근로자 · 규모 기준) — 공식 자격 요건']))
  else if (size.microBusinessStatus === 'YES') out.push(base('semas', 'ELIGIBLE_PRECHECK', ['소상공인 확인 — 자금별 세부 조건 · 상환능력 검토 필요']))
  else out.push(base('semas', 'UNKNOWN', ['소상공인 여부 확인 전']))
  // 중진공 — 소상공인이라도 제조업 · 혁신성장 · 자금별 예외가 있다 → 규모만으로 제외하지 않는다(1인 제조업 포함)
  if (size.microBusinessStatus === 'YES') {
    const why = input.industryClass === 'mfg_like'
      ? '소상공인 제조업 — 자금별 예외 대상 확인(직원 수만으로 제외 금지)'
      : input.innovation === 'AGENCY_CONFIRMED'
        ? '소상공인 · 혁신성장 분야 기관 확인 — 자금별 예외 확인'
        : '소상공인 제한 — 혁신성장 · 자금별 예외 여부 확인 필요(자체 체크로 확정 금지)'
    out.push(base('kosmes', 'UNKNOWN', [why]))
  } else out.push(base('kosmes', smePre, ['자금별 자격 · 정책우선도 평가 확인 필요']))
  out.push(base('bank', 'UNKNOWN', ['은행 상품별 조건 — 공식 출처 없음']))
  return out
}

/* ------------------------------------------------------------------ */
/* 매출 증가 재검토(I33) — 전년 동기간 비교 · 10% 후보 · 20% 우선          */
/* ------------------------------------------------------------------ */

export interface RevenuePeriod {
  amount: number | null
  /** 'YYYY-MM' 시작 · 끝 */
  from: string
  to: string
  /** 확정(신고 · 결산)인가 — 가결산과 섞지 않는다 */
  final: boolean
}

export type GrowthEvent = 'priority20' | 'candidate10' | 'none' | 'unknown'

/** 같은 길이 · 1년 차이 기간 · 같은 확정 여부 · 전년 0/누락 아님 → 증가율. 아니면 unknown(확정 금지) */
export function revenueGrowthEvent(prev: RevenuePeriod | null, curr: RevenuePeriod | null, candidate = 0.1, priority = 0.2): { event: GrowthEvent; rate: number | null; reason: string } {
  if (!prev || !curr || prev.amount == null || curr.amount == null) return { event: 'unknown', rate: null, reason: '비교할 매출이 없음' }
  if (prev.amount <= 0) return { event: 'unknown', rate: null, reason: '전년 동기간 매출이 0 — 증가율을 확정하지 않음' }
  if (prev.final !== curr.final) return { event: 'unknown', rate: null, reason: '가결산과 확정 매출을 섞어 비교하지 않음' }
  const shift = (ym: string) => {
    const [y, m] = ym.split('-').map(Number)
    return `${y + 1}-${String(m).padStart(2, '0')}`
  }
  if (!/^\d{4}-\d{2}$/.test(prev.from + '') || shift(prev.from) !== curr.from || shift(prev.to) !== curr.to) return { event: 'unknown', rate: null, reason: '전년 동기간이 아님(기간 불일치)' }
  const rate = (curr.amount - prev.amount) / prev.amount
  const event: GrowthEvent = rate >= priority ? 'priority20' : rate >= candidate ? 'candidate10' : 'none'
  return { event, rate, reason: `전년 동기간 대비 ${Math.round(rate * 1000) / 10}%` }
}
