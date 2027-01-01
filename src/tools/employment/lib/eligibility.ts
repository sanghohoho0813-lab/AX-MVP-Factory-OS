/**
 * 채용 진단 엔진 — 원본 diagnoseHiring(SubsidyApp.jsx 496 줄)·checkWage(54 줄)·EligChk 관문(763 줄).
 *
 * 점수·차단 사유·정렬 순서를 원본 그대로 두었다. 결과는 "가능성" 이지 확정이 아니다.
 */

import { bosuFloorFor, bosuFloorOn, eligFor, EXCL, minWageOn } from './constants'
import { hireWindowBlocks, hireWindowOf } from './hireWindow'
import { layoffRuleOf } from './claimRules'
import { YOUTH_MAX_AGE, youthAgeAt, youthByYears, youthLimitLabel } from './dates'
import { DEFAULT_PROGRAMS, programForRegion, type EmpType, type Gender, type Program } from './programs'
import { todayLocalDate } from '../../../lib/appClock'

export type Situation = 'new' | 'retain' | 'childcare'
export type Region = '수도권' | '비수도권'

export interface HiringAnswers {
  situation: Situation
  cats: string[]
  specials: string[]
  age: number | null
  gender: Gender | null
  milMonths: number
  region: Region
  /** 청년도약만의 수도권 · 비수도권(강화 · 옹진 · 가평 · 연천은 비수도권) — 주소를 아는 화면이 넘긴다. 없으면 region */
  youthRegion?: Region | null
  companySize: number | null
  empType: EmpType
  preApply: boolean
  noLayoff: boolean
  aboveFloor: boolean
  youthEligible: boolean
}

export type DiagnosisStatus = 'recommend' | 'maybe' | 'exclude'

export interface DiagnosisRow {
  program: Program
  status: DiagnosisStatus
  score: number
  reasons: string[]
  blockers: string[]
  /** ★ 확인할 것 (D-136) — 있으면 '가능성 높음' 으로 올리지 않는다(capped 일 때) */
  cautions: string[]
}

const STATUS_ORDER: Record<DiagnosisStatus, number> = { recommend: 0, maybe: 1, exclude: 2 }

/** 청년일자리도약장려금 참여 기업 — 피보험자 5인 이상 우선지원대상기업(일부 업종 1인 이상 예외) ★ 공고 확인 */
export const YOUTH_JUMP_MIN_INSURED = 5

/**
 * 5인 미만이어도 청년일자리도약장려금에 참여할 수 있는 기업(기준 피보험자 1인 이상) — 2026년 사업운영 지침.
 * 지침 머리 문장은 '➊∼❿' 라고 적지만 실제로 늘어놓은 것은 아래 여덟 가지다(업력 1년 이상이면 매출 요건도 본다).
 */
export const YOUTH_JUMP_SMALL_EXCEPTIONS: readonly string[] = [
  '지식서비스산업',
  '문화콘텐츠산업',
  '신 · 재생에너지산업',
  '미래유망기업(중앙정부 수상 · 선정 · 인증)',
  '지역주력산업(그 광역자치단체에 있는 기업)',
  '청년 창업기업(창업 때 대표 만 39세 이하 · 개시 7년 이내)',
  '고용위기지역 소재 기업',
  '특별고용지원업종',
]

/**
 * 감원(고용조정) 이력이 이 지원금에 미치는 영향 — 제도마다 다르다.
 *  - 제한 규정이 있는 지원금(청년도약 · 고용촉진 · 대체인력)만 막는 이유로 적는다(기간 · 대상은 claimRules.ts 표)
 *  - 제한 규정이 없다고 확인한 지원금(육아휴직 · 단축 · 업무분담 · 계속고용 · 장애인 · 정규직 전환 등)은 낮추지 않는다
 *  - 확인하지 못한 지원금은 막지 않고 '확인할 것' 한 줄만
 */
export function layoffEffect(programId: string): { blocker: string; caution: string } {
  const rule = layoffRuleOf(programId)
  if (rule.kind === 'restricted') return { blocker: `감원 제한 — ${rule.window}`, caution: '' }
  if (rule.kind === 'unverified') return { blocker: '', caution: '★ 감원 이력 — 이 지원금의 제한 기간 · 대상을 운영기관에 확인' }
  return { blocker: '', caution: '' }
}

/**
 * D-1076 새로 신청을 받지 않는 지원금 — 이미 등록한 직원 · 저장된 표는 그대로 두고 진단에서만 권하지 않는다.
 * (저장된 예전 표로 진단해도 걸리게 표가 아니라 id 로 본다)
 */
export const CLOSED_PROGRAMS: Record<string, string> = {
  // 고용노동부고시 제2026-126호 별표 3 '24.1.1. 이후 신규 지원 종료' · 2027년도 고용창출 · 고용안정장려금 공고(제2026-680호)에도 없다
  job_sharing: '새로 신청을 받지 않아요 — 2024년 1월부터 신규 지원이 끝났어요(고용노동부 고시)',
}

/**
 * D-1091 기간을 정한 계약(계약직)일 때 더 볼 것 — 막지는 않는다.
 *  - 고용촉진장려금: 1년 이상 계약이고 고시(제2026-126호) 별표 2 에 적힌 사람만 → '가능성 높음' 으로 올리지 않는다
 *  - 계속고용장려금: 정년 뒤 재고용 계약이 1년 이상
 */
const TERM_CONTRACT: Record<string, { text: string; capped: boolean }> = {
  emp_promo: { text: '★ 계약직은 1년 이상 계약이고 고시 별표 2 에 적힌 사람(기초생활수급 · 장애인 · 여성가장 · 고령자 2년 초과 계약 등)만 — 이수증과 함께 확인', capped: true },
  senior_continue: { text: '★ 정년 뒤 재고용 계약이 1년 이상인지 확인', capped: false },
}

/** 정규직 전환 지원 — 30인 이상은 우선지원대상 · 중견기업이 비정규직 청년을 바꿀 때만(2027년 참여신청부터 · 공고 제2026-680호) */
export const CONVERT_SMALL_MAX = 30
export const CONVERT_YOUTH = { min: 15, max: 34 }

export function diagnoseHiring(a: HiringAnswers, programs: readonly Program[], today: string = todayLocalDate()): DiagnosisRow[] {
  const results: DiagnosisRow[] = []
  programs.forEach((p0) => {
    // D-334: 비수도권이면 그 지역 금액으로(고령자 계속고용 월 40만)
    const p = programForRegion(p0, a.region)
    // D-1091 기본 지원금의 대상 조건(근로 형태 · 보수 하한)은 지금 규칙표로 — 저장해 둔 예전 표의 조건으로 '안 돼요' 라고 하지 않는다(금액 · 회차는 저장된 그대로)
    const m = (!p.isCustom && DEFAULT_PROGRAMS[p.id]?.match) || p.match || ({} as Program['match'])
    let score = 0
    const reasons: string[] = []
    const blockers: string[] = []
    const cautions: string[] = []
    let capped = false
    if (m.deprecated) {
      results.push({ program: p, status: 'exclude', score: 0, reasons: ['2026년 신규 종료'], blockers: [], cautions: [] })
      return
    }
    if (CLOSED_PROGRAMS[p.id]) {
      results.push({ program: p, status: 'exclude', score: 0, reasons: [], blockers: [CLOSED_PROGRAMS[p.id]], cautions: [] })
      return
    }
    // D-334 계속고용장려금은 정년에 이른 기존 직원을 계속 쓸 때 — 새로 뽑는 사람에게는 대상이 아니다
    //        (예전엔 만 60세 이상 '새 채용' 에도 '가능성 높음' · 설계서 '또는' 에 금액이 나왔다)
    if (p.id === 'senior_continue' && a.situation === 'new' && (a.specials || []).indexOf('정년도달') < 0) {
      results.push({ program: p, status: 'exclude', score: 0, reasons: [], blockers: ['정년에 이른 기존 직원을 계속 고용할 때만 — 새로 뽑는 사람은 대상 아님'], cautions: [] })
      return
    }
    const catHit = (m.cats || []).some((c) => (a.cats || []).indexOf(c) >= 0)
    if (catHit) {
      score += 40
      reasons.push('대상 유형 일치')
    }
    if (m.special && m.special.length) {
      const spHit = m.special.some((s) => (a.specials || []).indexOf(s) >= 0)
      if (spHit) {
        score += 35
        reasons.push('상황 조건 일치')
      }
    }
    if (m.ageMin != null || m.ageMax != null) {
      const age = a.age != null && Number.isFinite(a.age) ? a.age : null
      if (age != null) {
        // D-136: 청년(15~34세 · 병역 가산) 은 자격요건 화면과 같은 규칙(youthByYears)으로 본다
        const youthRule = !!m.milExtend && m.ageMax === YOUTH_MAX_AGE
        let verdict: 'ok' | 'fail' | 'border'
        if (youthRule) {
          verdict = youthByYears(age, a.gender === 'male' ? a.milMonths : 0) || 'fail'
          if (m.ageMin != null && age < m.ageMin) verdict = 'fail'
        } else {
          verdict = 'ok'
          if (m.ageMin != null && age < m.ageMin) verdict = 'fail'
          if (m.ageMax != null && age > m.ageMax) verdict = 'fail'
        }
        if (verdict === 'ok') {
          score += 15
          reasons.push('나이 요건 충족')
        } else if (verdict === 'border') {
          cautions.push('★ 나이 경계 — 생년월일·입사일·복무기간으로 확인')
          capped = true
        } else {
          blockers.push('나이 요건 미충족')
        }
      } else if (catHit) {
        cautions.push('★ 나이 미입력 — 나이 요건 확인')
        capped = true
      }
    }
    if (m.gender && m.gender !== 'any' && a.gender && a.gender !== m.gender) {
      blockers.push(m.gender === 'female' ? '여성 대상 제도' : '성별 요건')
    }
    if (m.empTypes && a.empType) {
      if (m.empTypes.indexOf(a.empType) < 0) blockers.push('채용형태(' + m.empTypes.join('/') + ') 요건')
      else score += 8
      const term = a.empType === '계약직' ? TERM_CONTRACT[p.id] : undefined
      if (term) {
        cautions.push(term.text)
        if (term.capped) capped = true
      }
    }
    if (p.id === 'regular_convert') {
      if (a.companySize != null && a.companySize < 5) blockers.push('피보험자 5인 미만 사업장 제외')
      if (a.companySize != null && a.companySize >= CONVERT_SMALL_MAX) {
        if (today < '2027-01-01') blockers.push(CONVERT_SMALL_MAX + '인 미만 대상')
        else if (a.age != null && (a.age < CONVERT_YOUTH.min || a.age > CONVERT_YOUTH.max)) blockers.push(`30인 이상 회사는 비정규직 청년(만 ${CONVERT_YOUTH.min}~${CONVERT_YOUTH.max}세)을 바꿀 때만`)
        else {
          const ageKnown = a.age != null
          cautions.push(`★ 30인 이상 회사는 우선지원대상 · 중견기업이 비정규직 청년(만 ${CONVERT_YOUTH.min}~${CONVERT_YOUTH.max}세)을 바꿀 때만 — ${ageKnown ? '' : '직원 나이 · '}기업 규모 확인`)
          // 나이를 모르면 '가능성 높음' 이라고 하지 않는다
          if (!ageKnown) capped = true
        }
      }
    } else if (m.companyMax != null && a.companySize != null && a.companySize >= m.companyMax) {
      blockers.push(m.companyMax + '인 미만 대상')
    }
    if (m.companyMin != null && a.companySize != null && a.companySize < m.companyMin) {
      blockers.push(m.companyMin + '인 이상 대상')
    }
    if (m.preApply && a.preApply === false) {
      if (p.id === 'youth_jump') {
        // D-137: 예외는 '입사 후 3개월 안' 뿐 — 그 뒤면 새로 신청할 수 없으니 이유가 아니라 확인할 것
        cautions.push('★ 채용 전에 신청 안 했으면 입사 후 3개월 안에 참여신청 — 지났으면 신청 불가')
        capped = true
      } else {
        blockers.push('사전신청 필수')
      }
    }
    if (m.bosuFloor && a.aboveFloor === false) {
      blockers.push(`월보수 ${bosuFloorFor(p.id, today, today) / 10000}만↑ 필요`)
    }
    if (a.noLayoff === false) {
      // 감원 제한은 제도마다 다르다 — 제한 규정이 있는 지원금만 막고, 없는 지원금은 낮추지 않는다
      const le = layoffEffect(p.id)
      if (le.blocker) blockers.push(le.blocker)
      else if (le.caution) cautions.push(le.caution)
    }
    const youthRegion = a.youthRegion ?? a.region
    if (p.id === 'youth_jump' && youthRegion === '수도권' && a.youthEligible === false) {
      // D-1091 2027년 채용분부터 수도권도 직무역량 프로그램을 수료한 청년이면 대상(고용노동부 발표 2026.12.31) — '안 된다' 고 막지 않는다
      if (today >= '2027-01-01') {
        cautions.push('★ 수도권은 취업애로요건이 있거나 직무역량 프로그램을 수료한 청년만(2027년 채용분부터 · 고용노동부 발표) — 수료 여부를 새 지침으로 확인')
        capped = true
      } else blockers.push('수도권은 취업애로요건 필수')
    }
    if (p.id === 'youth_jump' && youthRegion === '비수도권' && catHit) {
      score += 12
      reasons.push('비수도권: 기업+청년 합산 가능')
    }
    // D-136: 청년도약은 피보험자 5인 이상 우선지원대상기업 (일부 업종 예외) — 확실하지 않으면 올려 주지 않는다
    if (p.id === 'youth_jump') {
      if (a.companySize != null && Number.isFinite(a.companySize)) {
        if (a.companySize < YOUTH_JUMP_MIN_INSURED) {
          cautions.push('★ 피보험자 5인 미만 — 예외 기업(지식서비스 · 문화콘텐츠 · 신재생에너지 · 미래유망 · 지역주력 · 청년 창업 · 고용위기지역 · 특별고용지원업종)인지 확인')
          capped = true
        }
      } else {
        cautions.push('★ 회사 규모 미입력 — 5인 이상 우선지원대상기업인지 확인')
      }
    }
    // D-334: 계속고용장려금 — 60세 이상 비율 · 계속고용제도 운영 기간은 이 화면에서 모른다
    if (p.id === 'senior_continue' && catHit) {
      cautions.push('★ 60세 이상 피보험자 30% 이하 · 정년을 1년 넘게 운영한 회사가 정년 연장 · 폐지 · 재고용을 취업규칙에 넣어 시행했는지 확인')
    }
    let status: DiagnosisStatus
    if (blockers.length > 0 && !catHit && score < 30) status = 'exclude'
    else if (blockers.length > 0) status = 'maybe'
    else if (score >= 55) status = 'recommend'
    else if (score >= 22) status = 'maybe'
    else status = 'exclude'
    if (capped && status === 'recommend') status = 'maybe'
    results.push({ program: p, status: status, score: score, reasons: reasons, blockers: blockers, cautions: cautions })
  })
  results.sort((x, y) => {
    if (STATUS_ORDER[x.status] !== STATUS_ORDER[y.status]) return STATUS_ORDER[x.status] - STATUS_ORDER[y.status]
    return y.score - x.score
  })
  return results
}

/** 입력 글자 → 0 이상 정수. 비었거나 숫자가 아니면 null ('abc' 가 통과하지 않게) */
export function parseCount(v: string | number | null | undefined): number | null {
  if (v == null) return null
  const s = String(v).trim().replace(/,/g, '')
  if (!s) return null
  const n = Number(s)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.floor(n)
}

/**
 * 화면 입력 → 진단 답안. 원본 runDiagnose 가 상황·유형에 따라 cats/specials 를 덧붙이던 규칙 그대로.
 */
export function buildAnswers(input: {
  situation: Situation
  cats: string[]
  specials: string[]
  age: string
  gender: Gender | ''
  milMonths: string
  region: Region
  companySize: string
  empType: EmpType
  preApply: boolean
  noLayoff: boolean
  aboveFloor: boolean
  youthEligible: boolean
}): HiringAnswers {
  const cats = input.cats.slice()
  if (input.situation === 'childcare' && cats.indexOf('육아') < 0) cats.push('육아')
  if (input.situation === 'retain' && cats.indexOf('재직') < 0) cats.push('재직')
  const specials = input.specials.slice()
  if (input.cats.indexOf('여성') >= 0) specials.push('경력단절')
  if (input.cats.indexOf('취약계층') >= 0) specials.push('프로그램이수')
  if (input.cats.indexOf('장애인') >= 0) specials.push('장애')
  return {
    situation: input.situation,
    cats: cats,
    specials: specials,
    age: parseCount(input.age),
    gender: input.gender || null,
    milMonths: parseCount(input.milMonths) || 0,
    region: input.region,
    companySize: parseCount(input.companySize),
    empType: input.empType,
    preApply: input.preApply,
    noLayoff: input.noLayoff,
    aboveFloor: input.aboveFloor,
    youthEligible: input.youthEligible,
  }
}

export interface WageCheck {
  hourlyWage: number
  monthlyHours: number
  minMonthly: number
  minHourly: number
  /** 견준 최저임금의 해 */
  year: number
  isAboveMin: boolean
  isAboveFloor: boolean
  gap: number
}

/** 주 소정근로시간 → 월 소정근로시간(주휴 포함). 40시간 이상은 209시간 */
export function monthlyHoursOf(weeklyHours?: number | null): number {
  const wh = Number(weeklyHours) > 0 ? Number(weeklyHours) : 40
  return wh >= 40 ? 209 : Math.round((wh + (wh >= 15 ? (wh / 40) * 8 : 0)) * 4.345)
}

/**
 * 월급·주 소정근로시간 → 시급 환산과 최저임금·보수하한 비교.
 * D-136: 반올림한 시급으로 비교하지 않는다 — 월급 ≥ 최저시급 × 월 시간 을 그대로 비교한다
 * (2,156,879원 / 209시간 은 반올림하면 10,320원이지만 미달이다). 표시 시급은 버림.
 * D-1076: 최저임금은 그해 값으로(asOf — 기본은 오늘).
 */
export function checkWage(monthlyPay: number | null | undefined, weeklyHours?: number | null, asOf: string = todayLocalDate()): WageCheck | null {
  const pay = Number(monthlyPay)
  if (!Number.isFinite(pay) || pay <= 0) return null
  const mh = monthlyHoursOf(weeklyHours)
  const hourlyWage = Math.floor(pay / mh)
  const wage = minWageOn(asOf)
  const minMonthly = wage.hourly * mh
  return {
    hourlyWage: hourlyWage,
    monthlyHours: mh,
    minMonthly: minMonthly,
    minHourly: wage.hourly,
    year: wage.year,
    isAboveMin: pay >= minMonthly,
    isAboveFloor: pay >= bosuFloorOn(asOf),
    gap: hourlyWage - wage.hourly,
  }
}

export interface YouthGateInput {
  /** 생년월일 YYYY-MM-DD */
  birthDate: string
  gender: Gender | ''
  milMonths: number
  /** 취업애로요건 체크 (id → 체크됨) */
  elig: Record<string, boolean>
  /** 제외요건 확인 (id → "해당 아님" 확인됨). false 면 해당할 수 있음, undefined 면 미확인 */
  excl: Record<string, boolean | undefined>
  /** 입사일 (나이 기준일). 없으면 오늘 */
  hireDate?: string
  /** D-137: 기준일(오늘) — 입사 3개월 신청 기한을 본다. 없으면 오늘 */
  today?: Date | string
  /** D-137: 이미 참여신청을 해 둔 직원(진행 상태가 준비 다음) — 기한과 상관없이 회차대로 */
  enrolled?: boolean
  /** 회사가 있는 곳(youthRegionOf) — 비수도권이면 취업애로요건이 필요 없다. 모르면 수도권처럼 묻는다 */
  region?: Region | null
}

export interface YouthGateResult {
  age: number | null
  ageMonths: number
  maxLabel: string
  ageOk: boolean
  anyElig: boolean
  /** 취업애로요건을 봐야 하는가(비수도권 회사는 아니다) */
  eligNeeded: boolean
  allExclOk: boolean
  failedExcl: string[]
  nearBorder: boolean
  ok: boolean
  hasBirth: boolean
  /** D-137: 입사일로 본 신청 기한 — 지났으면(참여 중이 아니면) ok 가 아니다 */
  hireWindowBlocked: boolean
  hireWindowText: string
}

/**
 * 생년월일을 모를 때 원본 폼이 넣어 두던 자리값.
 * D-215: 더는 '미입력' 으로 보지 않는다 — 직원 창이 빈 칸으로 시작하므로, 이 날짜는 진짜 2000년 1월 1일생이다.
 */
export const BIRTH_PLACEHOLDER = '2000-01-01'

/**
 * 청년도약 자격요건 관문 — 원본 EligChk 의 aOk/anyE/allXok/nearBorder.
 * D-136: 나이는 youthAgeAt(입사일 기준 만 나이, 병역 가산 최대 6년) 하나로 본다 — 채용 진단과 같은 규칙.
 *        생년월일이 비었으면 ok 로 올리지 않는다(D-215: 2000-01-01 도 진짜 날짜로 본다).
 */
export function youthGate(input: YouthGateInput): YouthGateResult {
  const mil = input.gender === 'male' ? input.milMonths : 0
  const ya = youthAgeAt(input.birthDate, input.hireDate || null, mil)
  const aOk = ya.known && ya.ok
  const anyE = eligFor(input.hireDate).some((e) => !!input.elig[e.id])
  const eligNeeded = input.region !== '비수도권'
  const failedX = EXCL.filter((x) => input.excl[x.id] === false)
  const allXok = EXCL.every((x) => input.excl[x.id] === true)
  const has = !!input.birthDate
  const hw = hireWindowOf('youth_jump', input.hireDate || null, input.today ?? new Date())
  const hwBlocked = hireWindowBlocks(hw) && !input.enrolled
  const ok = has && aOk && (anyE || !eligNeeded) && allXok && !hwBlocked
  return {
    age: ya.age,
    ageMonths: ya.totalMonths ?? 0,
    maxLabel: youthLimitLabel(mil),
    ageOk: aOk,
    anyElig: anyE,
    eligNeeded,
    allExclOk: allXok,
    failedExcl: failedX.map((x) => x.label),
    nearBorder: ya.byService,
    ok: ok,
    hasBirth: has,
    hireWindowBlocked: hwBlocked,
    hireWindowText: hw.text,
  }
}
