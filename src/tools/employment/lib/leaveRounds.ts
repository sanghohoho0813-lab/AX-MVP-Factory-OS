/**
 * 육아휴직 · 육아기 근로시간 단축 — 시작일 · 끝날로 센 회사 지원금 회차(D-982).
 *
 * 회차 일정 탭에 끝날을 넣으면 규칙표의 '12개월 예시' 대신 실제 기간으로 센다. 출산 · 육아 설계서(situationPlan)도 같은 함수로 센다.
 *  - 금액은 childcareRules 한 표(월 지원액 · 휴직 중 몫 · 복직 뒤 n개월 · 최소 일수 · 한도) — 여기에 숫자를 따로 적지 않는다.
 *  - 신청기한은 claimRules endWindow 한 표(종료일부터 12개월 · 나머지는 6개월이 지난 날부터 12개월).
 *  - 3개월마다 그 기간 몫의 절반 · 나머지 절반은 끝난 뒤 6개월 계속 고용하면(고용보험법 시행령 제29조 · 고시 별지 서식 작성방법).
 *  - 한 달이 안 되는 끝 기간은 그 일수를 남은 날이 시작하는 달의 날 수로 나눠 센다(고시 별표 5 ※).
 *  - D-1076 어느 해 표인지는 시작일로(`childcareFor`) — 2027년에 시작하면 특례 · 단축 인센티브가 없고 남성 추가가 월 20만이다(기본 월 30만은 그대로라 회차 금액은 같다).
 *  - 특례(만 12개월 이내 자녀 첫 3개월 월 100만 · 2026년 시작분까지) · 남성 추가 · 단축 인센티브 · 우선지원대상 여부는 이 화면이 모른다 — 기본 월 금액으로 세고 ★ 글로만.
 *  - 세지 않는 것: 2026.1.1 전에 시작한 휴직 · 단축(그해 기준) · 30일보다 짧은 기간 · 끝날이 시작일보다 앞선 것.
 *  - 한도: 육아휴직은 1년 6개월까지 · 단축은 기본 1년까지(그 뒤는 그 직원의 육아휴직 사용을 알아야 해서 ★ — 세지 않는다).
 */

import { CHILDCARE, childcareFor, maleBonusText } from './childcareRules'
import { claimRuleOf, dayBefore, endWindowExpiresOn, type ClaimDeadline } from './claimRules'
import { addDays, daysInMonth, getDdayFrom, localDate, parseYMD, periodEnd, toYMD } from './dates'

export type LeaveProgramId = 'parental_leave' | 'parental_reduce'

export function isLeaveProgram(id: string | null | undefined): id is LeaveProgramId {
  return id === 'parental_leave' || id === 'parental_reduce'
}

const A = CHILDCARE.leave.afterMonths

/** 무엇을 쉬는지 — 화면 글에 쓰는 이름 */
export const LEAVE_WORD: Record<LeaveProgramId, string> = { parental_leave: '휴직', parental_reduce: '단축' }

/** 끝날 칸 이름 */
export const LEAVE_END_LABEL: Record<LeaveProgramId, string> = { parental_leave: '휴직 끝나는 날', parental_reduce: '단축 끝나는 날' }

/** 나머지 절반 회차 이름 — 규칙표 예시 회차(programs.ts halfRounds)와 같은 글 */
export const REST_LABEL: Record<LeaveProgramId, string> = {
  parental_leave: `나머지 절반(복직 ${A}개월 뒤)`,
  parental_reduce: `나머지 절반(단축 끝 ${A}개월 뒤)`,
}

export interface LeaveSpan {
  start: string
  /** 마지막 날(이날까지 쉰다) */
  end: string
  /** 첫날 · 끝날을 넣어 센 날 수 */
  days: number
  /** 꽉 찬 달 수 */
  months: number
  /** 꽉 찬 달 뒤에 남은 날 · 그 남은 날이 시작하는 달의 날 수(별표 5 ※ — 나누는 수) */
  restDays: number
  restMonthDays: number
}

const daysFromTo = (from: string, to: string): number => {
  const d = getDdayFrom(to, localDate(from) ?? new Date(NaN))
  return d ?? 0
}

/** 시작일 · 끝날 → 꽉 찬 달 · 남은 날. 끝날이 시작일보다 앞이거나 날짜가 잘못됐으면 null */
export function leaveSpan(startIn: string | null | undefined, endIn: string | null | undefined): LeaveSpan | null {
  const start = toYMD(startIn)
  const end = toYMD(endIn)
  if (!start || !end || end < start) return null
  let months = 0
  while (months < 600) {
    const e = periodEnd(start, months + 1)
    if (!e || e > end) break
    months++
  }
  const restStart = months === 0 ? start : addDays(periodEnd(start, months), 1)
  const restDays = restStart && restStart <= end ? daysFromTo(restStart, end) + 1 : 0
  const p = parseYMD(restStart || start)!
  return { start, end, days: daysFromTo(start, end) + 1, months, restDays, restMonthDays: daysInMonth(p.y, p.m) }
}

/** 기간을 달 수(소수)로 — 남은 날은 그 달 날 수로 나눈다 */
export function spanMonths(s: Pick<LeaveSpan, 'months' | 'restDays' | 'restMonthDays'>): number {
  return s.months + (s.restDays > 0 ? s.restDays / s.restMonthDays : 0)
}

/** '7개월 10일' · '3개월' · '20일' */
export function spanText(months: number, days: number): string {
  if (months > 0 && days > 0) return `${months}개월 ${days}일`
  if (months > 0) return `${months}개월`
  return `${days}일`
}

/** 지원 한도(개월) — 육아휴직 1년 6개월 · 단축 기본 1년 */
export function leaveLimitMonths(id: LeaveProgramId): number {
  return id === 'parental_leave' ? CHILDCARE.leave.maxMonths : CHILDCARE.reduceMonths.base
}

export interface LeaveRound {
  label: string
  /** 몇 개월째 몫까지(꽉 찬 달) — 나머지 절반은 그 뒤 n개월 */
  month: number
  amount: number
  /** 신청 가능일 — 그 3개월(끝 기간)이 끝난 다음 날 · 나머지는 복직하고 n개월 뒤 */
  date: string
  rest: boolean
  claim: ClaimDeadline
}

const UNKNOWN: ClaimDeadline = { date: '', expiresOn: '', known: false, text: '' }

function claimOf(exp: string, text: string): ClaimDeadline {
  return exp ? { date: dayBefore(exp), expiresOn: exp, known: true, text } : UNKNOWN
}

/**
 * 기간 하나의 회차 — 한도까지만 센다. 30일 · 2026년 전 같은 '세지 않는 것' 은 보지 않는다(그 판단은 `leaveRoundPlan` · 설계서가 한다).
 * 월 금액은 그 지원금의 기본 월 지원액(특례 · 추가 없이).
 */
export function leaveRoundsOf(id: LeaveProgramId, span: LeaveSpan): LeaveRound[] {
  const monthly = id === 'parental_leave' ? CHILDCARE.leave.monthly : CHILDCARE.reduceMonthly
  const share = CHILDCARE.leave.duringShare
  const limit = leaveLimitMonths(id)
  const capped = spanMonths(span) > limit
  // 한도를 넘으면 한도 개월까지(남은 날 없음) — 그 마지막 날까지가 지원 기간
  const counted = capped ? { months: limit, restDays: 0, restMonthDays: span.restMonthDays } : span
  const countedEnd = capped ? periodEnd(span.start, limit) : span.end
  const basis = claimRuleOf(id)?.basis ?? ''
  const duringClaim = claimOf(endWindowExpiresOn(id, span.end, 'during'), basis)
  const restClaim = claimOf(endWindowExpiresOn(id, span.end, 'rest'), basis)

  const chunks: { months: number; frac: number; days: number }[] = []
  for (let done = 0; done < counted.months; done += 3) {
    const m = Math.min(3, counted.months - done)
    chunks.push({ months: done + m, frac: m, days: 0 })
  }
  if (counted.restDays > 0) {
    const f = counted.restDays / counted.restMonthDays
    const last = chunks[chunks.length - 1]
    // 꽉 찬 3개월이 아닌 마지막 회차에 남은 날을 붙인다 — 3개월을 채운 뒤에 남은 날은 따로 한 회차
    if (last && last.frac < 3) {
      last.frac += f
      last.days = counted.restDays
    } else chunks.push({ months: counted.months, frac: f, days: counted.restDays })
  }
  const out: LeaveRound[] = chunks.map((c, i) => {
    const lastDay = c.days > 0 || i === chunks.length - 1 ? countedEnd : periodEnd(span.start, c.months)
    return {
      label: `${i + 1}차(${spanText(c.months, c.days)} · 절반)`,
      month: c.months,
      amount: Math.round(monthly * c.frac * share),
      date: addDays(lastDay, 1),
      rest: false,
      claim: duringClaim,
    }
  })
  const rest = Math.round(monthly * spanMonths(counted) * (1 - share))
  // 복직(단축 끝) 다음 날부터 n개월 계속 고용한 기간이 끝난 다음 날 — 달 끝(8/30 끝 → 다음 해 3/1)에서 하루 이르지 않게
  if (rest > 0) out.push({ label: REST_LABEL[id], month: counted.months + A, amount: rest, date: addDays(periodEnd(addDays(span.end, 1), A), 1), rest: true, claim: restClaim })
  return out
}

export interface LeaveRoundPlan {
  programId: LeaveProgramId
  span: LeaveSpan
  /** 센 기간(한도를 넘으면 한도까지) — 달 수(소수) */
  countedMonths: number
  capped: boolean
  rounds: LeaveRound[]
  total: number
  /** 세지 않은 까닭 — 'before'(2026년 전 시작) · 'short'(30일 미만) · ''(셈) */
  hold: '' | 'before' | 'short'
  /** 화면 · 요약에 붙는 줄(★ 는 확인할 것) */
  notes: string[]
}

/**
 * 회차 일정 탭의 한 장 — 시작일 · 끝날이 둘 다 맞을 때만(아니면 null · 화면은 규칙표 예시 회차 그대로).
 */
export function leaveRoundPlan(id: LeaveProgramId, start: string | null | undefined, end: string | null | undefined): LeaveRoundPlan | null {
  const span = leaveSpan(start, end)
  if (!span) return null
  const rules = childcareFor(span.start)
  const L = rules.leave
  const what = LEAVE_WORD[id]
  const limit = leaveLimitMonths(id)
  const full = spanMonths(span)
  const capped = full > limit
  const countedMonths = capped ? limit : full
  const base = { programId: id, span, countedMonths, capped }
  if (span.start < CHILDCARE.appliesFrom) {
    return {
      ...base,
      rounds: [],
      total: 0,
      hold: 'before',
      notes: [`2026년 전에 시작한 ${what} — 그해 기준${id === 'parental_leave' ? '(특례 금액 등이 달라요)' : ''}이라 이 회차로 세지 않았어요`, '★ 이미 신청했는지 · 신청기한이 남았는지 — 고용24 · 고용센터에서 확인'],
    }
  }
  if (span.days < L.minDays) {
    return {
      ...base,
      rounds: [],
      total: 0,
      hold: 'short',
      notes: [`${what} 기간이 ${span.days}일이에요 — ${L.minDays}일 이상 허용해야 지원금이 나와요${id === 'parental_leave' ? '(출산전후휴가와 겹친 날은 빼고 세요)' : ''}`],
    }
  }
  const rounds = leaveRoundsOf(id, span)
  const notes: string[] = []
  if (span.restDays > 0 && !capped) notes.push(`한 달이 안 되는 끝 기간(${span.restDays}일)은 그 달 날 수(${span.restMonthDays}일)로 나눠 셌어요`)
  if (id === 'parental_leave') {
    if (capped) notes.push(`육아휴직 지원금은 휴직 ${limit}개월(1년 6개월)까지만 — 그 뒤 기간은 세지 않았어요`)
    else if (full > 12) notes.push('★ 1년이 넘는 육아휴직 — 늘어난 휴직(최대 1년 6개월)을 쓸 수 있는 직원인지 확인')
    if (L.special && full >= L.special.months) notes.push(`★ ${L.special.when} 첫 ${L.special.months}개월은 월 ${L.special.monthly / 10_000}만 원 — 이 일정은 기본 월 ${L.monthly / 10_000}만 원으로 셌어요 · ${L.special.blocks}`)
    notes.push(`★ ${maleBonusText(rules, span.end, (w) => `${w / 10_000}만 원`)} — 이 일정에는 넣지 않았어요`)
  } else {
    if (capped) notes.push(`★ 단축 지원은 기본 1년까지 셌어요 — 육아휴직을 안 쓴 기간이 있으면 그 두 배를 더해 최대 ${CHILDCARE.reduceMonths.max / 12}년(그 직원의 육아휴직 사용을 확인)`)
    if (rules.reduceIncentive) notes.push(`★ ${rules.reduceIncentive.when} 월 ${rules.reduceIncentive.monthly / 10_000}만 원 더 — 이 일정에는 넣지 않았어요`)
  }
  // 한도는 그 직원 · 그 자녀 기준 누적 — 이 화면은 이 기간만 안다
  notes.push(`★ 같은 자녀로 이미 쓴 ${id === 'parental_leave' ? '육아휴직' : '단축'}이 있으면 그만큼 지원 한도(${id === 'parental_leave' ? '1년 6개월' : '기본 1년'})에서 빠져요`)
  if (Number(span.end.slice(0, 4)) > rules.knownYear) notes.push(`${rules.knownYear + 1}년 이후 몫은 그해 기준이 나오면 다시 — 지금은 ${rules.knownYear}년 기준으로 본 참고(★)`)
  return { ...base, rounds, total: rounds.reduce((a, r) => a + r.amount, 0), hold: '', notes }
}

/** 회차 일정 꼬리 글 — 신청 가능일을 어떻게 셌는지 */
export function leaveDateRule(id: LeaveProgramId): string {
  const w = LEAVE_WORD[id]
  return `${w} 중 몫은 3개월(마지막은 남은 기간)이 끝난 다음 날, 나머지 절반은 ${id === 'parental_leave' ? '복직하고' : '단축이 끝나고'} ${A}개월이 지난 날부터 신청할 수 있어요.`
}

/** 한도로 잘랐을 때 머리 글에 붙는 말 */
export function leaveCapText(id: LeaveProgramId): string {
  return id === 'parental_leave' ? '휴직 1년 6개월까지' : '단축 기본 1년까지'
}
