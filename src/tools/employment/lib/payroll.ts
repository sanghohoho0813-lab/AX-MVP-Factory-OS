/**
 * 급여 계산 — 원본 WageCalc 의 useMemo 본문(SubsidyApp.jsx 530~566 줄)을 순수 함수로 뽑았다.
 * 원본 화면(orig/SubsidyApp.jsx 급여 계산기)도 이 함수를 그대로 쓴다 — 계산은 한 곳에만 있다.
 *
 * D-136: 요율이 2025년 값이었는데 '2026년 기준' 이라고 적혀 있었다. 아래 한 묶음(RATES_2026)으로 모았다.
 * 소득세는 근로소득 간이세액표(소득세법 시행령 별표 2 · 2026.2.27 개정)의 금액 그대로(D-1091 withholdingTable.ts — 표 7,106칸과 원 단위로 같음).
 *   예전에는 연말정산 식으로 어림해 표보다 한 달 몇 천 ~ 몇 만 원 적게 나왔다.
 * 요율은 '몇 월분 급여인가' 로 고른다(asOf) — 12월분을 1월에 주면 12월분 요율(국민연금 · 건강보험은 그 달 몫의 보험료 · 최저임금은 일한 날).
 */

import { bosuFloorOn, minWageOn } from './constants'
import { withholdingTax } from './withholdingTable'
import { monthlyHoursOf } from './eligibility'
import { todayLocalDate } from '../../../lib/appClock'

/* ── 2026 기준 — 고시 확인 필요 ────────────────────────────────────────
 * 국민연금: 보험료율 9.5%(근로자·사업주 각 4.75%, 2026년부터 — 연금개혁), 기준소득월액 상한 · 하한은 해마다 7월 — 2026.7~ 659만 · 41만(그 전 637만 · 40만 · D-331 pensionBaseLimits)
 * 건강보험: 7.19%(근로자·사업주 각 3.595%)
 * 장기요양: 건강보험료 × 13.14%
 * 고용보험: 실업급여 근로자·사업주 각 0.9% + 사업주만 고용안정·직업능력개발 0.25%(150인 미만 기준)
 * 산재보험: 업종마다 다르다 — 기본 1.43% 로 두고 화면에 ★확인 표시
 */
export const RATES_2026 = {
  label: '2026 기준 — 고시 확인 필요',
  pensionEach: 0.0475,
  /** D-331 2026-07 부터(2027-06 까지) 659만 · 41만 — 그 전(2025-07 ~ 2026-06)은 637만 · 40만. 날짜로 고르는 것은 pensionBaseLimits */
  pensionBaseCap: 6590000,
  pensionBaseFloor: 410000,
  healthEach: 0.03595,
  careOfHealth: 0.1314,
  employEach: 0.009,
  /** 고용안정·직업능력개발(사업주만) — 150인 미만. 150인 이상은 0.45~0.85% */
  employStabilityEr: 0.0025,
  /** 산재 — 업종별. 기본값일 뿐이다 ★ */
  injuryEr: 0.0143,
} as const

export interface PayRates {
  label: string
  pensionEach: number
  pensionBaseCap: number
  pensionBaseFloor: number
  healthEach: number
  careOfHealth: number
  employEach: number
  employStabilityEr: number
  injuryEr: number
}

/* ── D-1076 2027 기준(2027.1.1 ~) — 법령 · 고시 원문으로 확인(2027-01-01) ─────────
 * 국민연금: 10.0%(각 5.0%) — 국민연금법 부칙(법률 제20903호) 제4조① '2027년은 1만분의 500' · 상 · 하한 659만 · 41만은 2027년 6월분까지(복지부고시 제2026-31호)
 * 건강보험: 7.19%(각 3.595%) 그대로 — 국민건강보험법 시행령 제44조① · 보수월액보험료 상한 9,431,580원 · 하한 20,160원(노사 합 · 복지부고시 제2026-280호)
 * 장기요양: 건강보험료의 13.90%(보수의 0.9994%) — 노인장기요양보험법 시행령 제4조(대통령령 제37003호)
 * 고용보험: 실업급여 2.0%(각 1.0%) · 고용안정 0.25%(150명 미만) 그대로 — 징수법 시행령 제12조①(대통령령 제37053호)
 * 산재: 업종마다 다르다 — 기본값은 업종 평균 1.47%(출퇴근재해 0.06% 포함 · 고용노동부고시 제2026-88호 보도자료)
 */
export const RATES_2027: PayRates = {
  label: '2027 기준 — 법령 · 고시 확인(2027.1.1)',
  pensionEach: 0.05,
  pensionBaseCap: 6590000,
  pensionBaseFloor: 410000,
  healthEach: 0.03595,
  careOfHealth: 0.139,
  employEach: 0.01,
  employStabilityEr: 0.0025,
  injuryEr: 0.0147,
}

/** 2027년 건강보험 보수월액보험료 상 · 하한(한쪽 몫) — 2026년 값은 확인하지 않아 걸지 않는다 */
const HEALTH_LIMIT_2027 = { cap: 4715790, floor: 10080 }

/** 그 달 몫 급여에 쓰는 요율(asOf = 몇 월분인가 · 준 날이 아니다) — 2026년까지는 2026 표, 2027년부터 2027 표(새해 고시가 나오면 한 줄 더) */
export function payRatesOn(asOf: string): PayRates {
  return asOf >= '2027-01-01' ? RATES_2027 : RATES_2026
}

/** 옛 이름 (다른 곳에서 읽을 수 있어 남긴다) */
export const PENSION_BASE_CAP = RATES_2026.pensionBaseCap
export const RATE_PENSION = RATES_2026.pensionEach
export const RATE_HEALTH = RATES_2026.healthEach
export const RATE_CARE_OF_HEALTH = RATES_2026.careOfHealth
export const RATE_EMPLOY = RATES_2026.employEach
export const RATE_EMPLOY_STABILITY_ER = RATES_2026.employStabilityEr
export const RATE_INJURY_ER = RATES_2026.injuryEr

/** 화면 표시용 요율 글자 (계산과 같은 숫자에서 만든다) */
const pct = (r: number) => `${Math.round(r * 100000) / 1000}%`
const labelsOf = (r: PayRates, note: string) => ({
  pension: pct(r.pensionEach),
  health: pct(r.healthEach),
  care: `건보×${pct(r.careOfHealth)}`,
  employ: pct(r.employEach),
  employStability: `${pct(r.employStabilityEr)} (150인 미만)`,
  injury: `업종별 — 기본 ${pct(r.injuryEr)}(★확인)`,
  note,
  incomeTax: '간이세액표(8~20세 자녀 공제 전)',
})
export const RATE_LABELS = labelsOf(RATES_2026, '★ 2026년 요율 기준 · 고시로 확인')
const RATE_LABELS_2027 = labelsOf(RATES_2027, '2027년 1월분 급여부터의 요율 · 국민연금 상한은 7월에 다시 바뀌어요')
/** 그날 급여에 쓴 요율 글자 */
export function rateLabelsOn(asOf: string): typeof RATE_LABELS {
  return payRatesOn(asOf) === RATES_2027 ? RATE_LABELS_2027 : RATE_LABELS
}

export interface PayrollResult {
  hourlyWage: number
  monthlyHours: number
  minMonthly: number
  isAboveMin: boolean
  isAboveFloor: boolean
  gap: number
  pension_ee: number
  health_ee: number
  care_ee: number
  employ_ee: number
  total4_ee: number
  pension_er: number
  health_er: number
  care_er: number
  employ_er: number
  /** 고용안정·직업능력개발 (사업주만) */
  employStab_er: number
  injury_er: number
  total4_er: number
  incomeTax: number
  localTax: number
  totalDeduct: number
  netPay: number
  totalEmployerCost: number
}

/**
 * D-331 국민연금 기준소득월액 상 · 하한 — 해마다 7월에 바뀐다(A값 변동률 반영).
 *  2025-07 ~ 2026-06: 637만 · 40만 / 2026-07 ~ 2027-06: 659만 · 41만. 예전에는 637만 · 40만 하나라 7월 뒤 고소득 대표의 연금이 적게 나왔다.
 */
export function pensionBaseLimits(asOf: string): { cap: number; floor: number } {
  return asOf >= '2026-07-01' ? { cap: RATES_2026.pensionBaseCap, floor: RATES_2026.pensionBaseFloor } : { cap: 6370000, floor: 400000 }
}

export function computePayroll(monthlyPay: number, weeklyHours: number, dependents: number, asOf: string = todayLocalDate()): PayrollResult | null {
  const raw = Number(monthlyPay)
  // 음수·글자는 0 으로 본다
  const monthly = Number.isFinite(raw) && raw > 0 ? raw : 0
  if (!monthly) return null
  const R = payRatesOn(asOf)
  const wage = minWageOn(asOf)
  const mh = monthlyHoursOf(weeklyHours)
  const hourlyWage = Math.floor(monthly / mh)
  const minMonthly = wage.hourly * mh
  // 4대보험 근로자 (원 단위 반올림 근사 ★ 실제 고지는 절사 규칙이 있다)
  const lim = pensionBaseLimits(asOf)
  const pensionBase = Math.min(Math.max(monthly, lim.floor), lim.cap)
  const pension_ee = Math.round(pensionBase * R.pensionEach)
  const healthRaw = Math.round(monthly * R.healthEach)
  const health_ee = R === RATES_2027 ? Math.min(Math.max(healthRaw, HEALTH_LIMIT_2027.floor), HEALTH_LIMIT_2027.cap) : healthRaw
  const care_ee = Math.round(health_ee * R.careOfHealth)
  const employ_ee = Math.round(monthly * R.employEach)
  const total4_ee = pension_ee + health_ee + care_ee + employ_ee
  // 4대보험 사업주
  const pension_er = pension_ee
  const health_er = health_ee
  const care_er = care_ee
  const employ_er = Math.round(monthly * R.employEach)
  const employStab_er = Math.round(monthly * R.employStabilityEr)
  const injury_er = Math.round(monthly * R.injuryEr)
  const total4_er = pension_er + health_er + care_er + employ_er + employStab_er + injury_er
  // 소득세 — 간이세액표 금액(100%) · 지방소득세는 그 10%(10원 미만 버림)
  const incomeTax = withholdingTax(monthly, dependents)
  const localTax = Math.floor(incomeTax / 100) * 10
  return {
    hourlyWage: hourlyWage,
    monthlyHours: mh,
    minMonthly: minMonthly,
    isAboveMin: monthly >= minMonthly,
    isAboveFloor: monthly >= bosuFloorOn(asOf),
    gap: hourlyWage - wage.hourly,
    pension_ee: pension_ee,
    health_ee: health_ee,
    care_ee: care_ee,
    employ_ee: employ_ee,
    total4_ee: total4_ee,
    pension_er: pension_er,
    health_er: health_er,
    care_er: care_er,
    employ_er: employ_er,
    employStab_er: employStab_er,
    injury_er: injury_er,
    total4_er: total4_er,
    incomeTax: incomeTax,
    localTax: localTax,
    totalDeduct: total4_ee + incomeTax + localTax,
    netPay: monthly - total4_ee - incomeTax - localTax,
    totalEmployerCost: monthly + total4_er,
  }
}
