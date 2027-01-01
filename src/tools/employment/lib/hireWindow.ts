/**
 * 입사일로 보는 '지금 새로 신청할 수 있나' (D-137).
 *
 * 대표: "입사한 지 몇 년 지났는데 대상자라고 뜨는 건 옳지 않다. 청년일자리도약장려금은 입사 3개월 이내까지 봐주는 예외가 있다."
 *
 * 신규 채용 지원금은 대부분 '채용 전에 참여신청 · 약정' 이 원칙이라, 이미 오래 다닌 직원은 새로 신청할 수 없다.
 * 지원금마다 입사일부터 새로 신청할 수 있는 기간을 한 표에 두고, 명부 진단 · 직원 자격요건이 같은 표를 읽는다.
 *  - enrollMonths: 입사 후 몇 개월 안에 참여신청(첫 신청)을 해야 하나. 0 = 채용 전 약정 · 승인이 있어야 함(이미 채용한 직원은 새로 신청 불가)
 *  - null        = 입사일과 상관없는 지원금(계속고용 · 육아휴직 등)
 *  - confirmed   = 대표가 확인했거나 공식 문서(claimRules.ts 의 출처)로 확인한 기준인가(false 면 화면에 ★)
 * 고용촉진장려금은 '참여신청' 이 아니라 '첫 지급 신청' 의 기한이다 — 고용한 날에 따라 12개월 · 1년 6개월(2026.7.1 부터 고용)로 갈린다.
 * 개월 수는 claimRules.ts 한 표에서 읽는다(여기 숫자는 그 표를 못 읽을 때의 기본값).
 * 이미 참여신청을 해 둔 직원(진행 중)은 이 기간과 상관없이 회차대로 받는다 — 그건 회차 일정 화면의 일이다.
 */
import { addMo, parseYMD, toYMD, ymdString } from './dates'
import { claimRuleOf, claimWindowFor, dayBefore } from './claimRules'

export interface HireWindowRule {
  enrollMonths: number | null
  /** 사람이 읽는 기준 한 줄 */
  basis: string
  confirmed: boolean
}

export const HIRE_WINDOWS: Record<string, HireWindowRule> = {
  youth_jump: { enrollMonths: 3, basis: '채용 전 참여신청이 원칙 — 예외로 입사 후 3개월 안까지', confirmed: true },
  emp_promo: { enrollMonths: 12, basis: '고용한 날부터 12개월(2026.7.1 부터 고용한 근로자는 1년 6개월) 안에 첫 신청', confirmed: true },
  senior_intern: { enrollMonths: 0, basis: '한국노인인력개발원 사전 약정 · 승인 후 채용해야 함', confirmed: false },
  saeil_women: { enrollMonths: 0, basis: '새일센터 연계 · 인턴 약정 후 채용해야 함', confirmed: false },
  work_exp: { enrollMonths: 0, basis: '운영기관 참여 승인 후 일경험 시작', confirmed: false },
  senior_continue: { enrollMonths: null, basis: '정년에 이른 직원을 계속 고용할 때 — 입사일과 상관없음', confirmed: false },
}

/** 청년도약 — 이날부터의 채용분은 사업 지침을 아직 확인하지 못했다(새 지침이 나오면 한 해 뒤로) */
export const YOUTH_RULE_KNOWN_UNTIL = '2027-01-01'

/** 청년일자리도약장려금 참여 기업 — 피보험자 5인 이상 우선지원대상기업(일부 업종 1인 이상 예외) ★ 공고 확인 */
export const YOUTH_JUMP_MIN_INSURED = 5
/** 정규직 전환 지원 — 5인 미만은 제외 · 30인 이상은 우선지원대상 · 중견기업이 비정규직 청년을 바꿀 때만(2027년 참여신청부터 · 공고 제2026-680호) */
export const CONVERT_MIN = 5
export const CONVERT_SMALL_MAX = 30
export const CONVERT_YOUTH = { min: 15, max: 34 }

export type HireWindowState =
  /** 입사일과 상관없는 지원금 */
  | 'na'
  /** 입사일을 모름 · 그 해 지침을 아직 모름 — 판단하지 않는다 */
  | 'unknown'
  /** 아직 새로 신청할 수 있다 */
  | 'open'
  /** 새로 신청할 기간이 지났다 */
  | 'closed'
  /** 채용 전 약정이 있어야 하는 지원금 — 이미 채용한 직원은 새로 신청 불가 */
  | 'preOnly'

export interface HireWindow {
  state: HireWindowState
  /** 입사 후 꽉 찬 개월 */
  monthsSinceHire: number | null
  /** 새로 신청할 수 있는 마지막 날(YYYY-MM-DD) — open/closed 일 때 */
  deadline: string
  /** 남은 날(open 일 때) */
  daysLeft: number | null
  basis: string
  confirmed: boolean
  /** 무슨 기한인가 — 청년도약은 '참여신청', 고용촉진은 '첫 신청'(참여신청 절차가 없다) */
  label: string
  /** 기한이 입사 후 몇 개월인가(open/closed 일 때) */
  months: number | null
  /** 화면에 그대로 쓰는 한 줄 */
  text: string
}

/** 이 지원금 · 이 입사일의 새 신청 기한(개월)과 기준 한 줄 — 고용촉진은 고용한 날로 갈린다 */
function enrollRuleFor(programKey: string, rule: HireWindowRule, hireYmd: string): { months: number | null; basis: string; firstClaim: boolean } {
  const cw = hireYmd ? claimWindowFor(programKey, hireYmd) : null
  if (cw && cw.rounds === 'first' && cw.count === 'fromBase') return { months: cw.months, basis: cw.text, firstClaim: true }
  // 참여신청 기한(채용 뒤 n개월)은 규칙표의 값을 읽는다 — 숫자를 두 곳에 두지 않는다
  const part = claimRuleOf(programKey)?.participate
  if (part?.kind === 'within') return { months: part.months, basis: rule.basis, firstClaim: false }
  return { months: rule.enrollMonths, basis: rule.basis, firstClaim: false }
}

/** 기한 이름 — 참여신청 절차가 없는 지원금(고용촉진)은 '첫 신청' */
export function enrollLabelOf(programKey: string): string {
  return programKey === 'emp_promo' ? '첫 신청' : '참여신청'
}

function dayNo(ds: string): number | null {
  const p = parseYMD(ds)
  return p ? Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86400000) : null
}

/** 입사일 → 오늘까지 꽉 찬 개월(입사일이 오늘보다 뒤면 0) */
export function fullMonthsSince(hireDate: string, today: string): number | null {
  const h = parseYMD(hireDate)
  const t = parseYMD(today)
  if (!h || !t) return null
  let m = (t.y - h.y) * 12 + (t.m - h.m)
  // 그 달에 입사일과 같은 날이 없으면(1/31 → 2/28) 말일을 지나면 한 달로 본다
  const lastDay = new Date(t.y, t.m, 0).getDate()
  if (t.d < Math.min(h.d, lastDay)) m -= 1
  return Math.max(0, m)
}

/**
 * 이 지원금을 이 직원(입사일)으로 **지금 새로** 신청할 수 있나.
 * 기한 = 입사일 + enrollMonths 개월(그 달에 같은 날이 없으면 말일) — 그날까지는 open.
 */
export function hireWindowOf(programKey: string, hireDate: string | null | undefined, today: Date | string): HireWindow {
  const rule = HIRE_WINDOWS[programKey]
  const todayYmd = toYMD(today)
  const label = enrollLabelOf(programKey)
  const base0 = { basis: rule?.basis ?? '', confirmed: rule?.confirmed ?? false, label, months: null as number | null }
  if (!rule || rule.enrollMonths === null) return { state: 'na', monthsSinceHire: null, deadline: '', daysLeft: null, text: '', ...base0 }
  const hd = toYMD(hireDate)
  if (!hd || !todayYmd) return { state: 'unknown', monthsSinceHire: null, deadline: '', daysLeft: null, text: '입사일을 알아야 신청 기한을 봅니다', ...base0 }
  const er = enrollRuleFor(programKey, rule, hd)
  const enrollMonths = er.months ?? 0
  // D-1091 청년도약 2027년 채용분은 아직 그 해 지침이 없다 — 작년 기준으로 '안에 신청하세요' 라고는 알리되, 지났다고 막지는 않는다
  const noRuleYet = programKey === 'youth_jump' && hd >= YOUTH_RULE_KNOWN_UNTIL
  const confirmed = rule.confirmed && !noRuleYet
  const basis = noRuleYet ? `${hd.slice(0, 4)}년 채용분은 새 지침 전이라 ${Number(YOUTH_RULE_KNOWN_UNTIL.slice(0, 4)) - 1}년 기준(${er.basis})으로 봤어요` : er.basis
  const base = { ...base0, confirmed, basis, months: enrollMonths > 0 ? enrollMonths : null }
  const months = fullMonthsSince(hd, todayYmd)
  const star = confirmed ? '' : ' ★확인'
  if (enrollMonths === 0) {
    // 채용 전 약정 — 입사일이 앞날(채용 예정)이면 아직 할 수 있다
    const future = (dayNo(hd) ?? 0) > (dayNo(todayYmd) ?? 0)
    if (future) return { state: 'open', monthsSinceHire: 0, deadline: hd, daysLeft: (dayNo(hd) ?? 0) - (dayNo(todayYmd) ?? 0), text: `채용 전에 약정 · 승인부터(${hd} 입사 예정)${star}`, ...base }
    return { state: 'preOnly', monthsSinceHire: months, deadline: '', daysLeft: null, text: `이미 채용한 직원 — ${er.basis}${star}`, ...base }
  }
  // '고용한 날부터 n개월 이내'(고용촉진 첫 신청)는 첫날을 넣어 세는지 문서에 없다 — 알리는 날은 하루 앞(보수적) · 닫힘은 n개월 되는 날이 지난 뒤에만
  const last = addMo(hd, enrollMonths)
  const deadline = er.firstClaim ? dayBefore(last) : last
  const lastLeft = (dayNo(last) ?? 0) - (dayNo(todayYmd) ?? 0)
  const left = Math.max(0, (dayNo(deadline) ?? 0) - (dayNo(todayYmd) ?? 0))
  if (lastLeft >= 0) return { state: 'open', monthsSinceHire: months, deadline, daysLeft: left, text: `신청 기한 ${deadline}까지(D-${left}) — ${basis}${star}`, ...base }
  if (noRuleYet) return { state: 'unknown', monthsSinceHire: months, deadline, daysLeft: null, text: `입사 ${months}개월 — ${basis} · 그 기준으로는 ${deadline} 지남 · 새 지침으로 확인${star}`, ...base }
  return { state: 'closed', monthsSinceHire: months, deadline, daysLeft: null, text: `입사 ${months}개월 — 신청 기한(${deadline}) 지남 · ${er.basis}${star}`, ...base }
}

/** 새로 신청할 수 없는가(기한 지남 · 사전 약정 필요) */
export function hireWindowBlocks(w: HireWindow): boolean {
  return w.state === 'closed' || w.state === 'preOnly'
}

/** 오늘(현지) — 테스트에서 기준일을 넘길 수 있게 문자열로 */
export function todayYmdLocal(now: Date = new Date()): string {
  return ymdString({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() })
}

/** 진행 상태가 아직 '준비'(참여신청 전)인가 — 비었으면 준비로 본다 */
export function notEnrolledYet(status: string | null | undefined): boolean {
  return !status || status === 'preparing'
}

/**
 * D-138: 등록해 둔 직원의 참여신청 기한 — 아직 '준비' 인 직원만 본다(참여 중이면 회차 일정의 일).
 * 입사일과 상관없는 지원금 · 입사일 모름이면 null.
 */
export function enrollWindowOf(programId: string, hireDate: string | null | undefined, status: string | null | undefined, today: Date | string): HireWindow | null {
  if (!notEnrolledYet(status)) return null
  const w = hireWindowOf(programId, hireDate, today)
  return w.state === 'na' || w.state === 'unknown' ? null : w
}

/** 화면 한 줄 — '참여신청 D-12(11/03까지)' · '참여신청 기한 지남' · '채용 전 약정 필요' (고용촉진은 '첫 신청 …') */
export function enrollBadgeText(w: HireWindow): string {
  const label = w.label || '참여신청'
  if (w.state === 'closed') return `${label} 기한 지남`
  if (w.state === 'preOnly') return '채용 전 약정 필요'
  if (w.state === 'open' && w.daysLeft != null) return `${label} D-${w.daysLeft} (${w.deadline.slice(5).replace('-', '/')}까지)`
  return ''
}

/** 알림 한 줄의 꼬리 — '(입사 후 3개월)' · '(입사 후 1년 6개월)' */
export function enrollSpanText(w: HireWindow): string {
  if (w.months == null) return ''
  const y = Math.floor(w.months / 12)
  const m = w.months % 12
  const span = y > 0 ? `${y}년${m ? ` ${m}개월` : ''}` : `${m}개월`
  return `(입사 후 ${span})`
}
