/**
 * 회차 일정 — 입사일 + 프로그램 회차표 → 신청 가능일·D-day.
 *
 * 원본에서 직원 저장 시 회차를 복사하던 규칙(3845 줄: rounds 에 isPaid:false, received:0 덧붙임)과
 * 대시보드 DdayAlerts(1251~1291 줄)·위험도 랭킹(1397~1416 줄)의 회차 날짜 계산(addMo + getDday)을 그대로 쓴다.
 */

import { addMo, formatDday, getDdayFrom } from './dates'
import { claimDeadlineOf, claimRuleOf, dayBefore, endWindowExpiresOn, type ClaimDeadline } from './claimRules'
import { leaveRoundPlan, REST_LABEL, type LeaveProgramId, type LeaveRoundPlan } from './leaveRounds'
import { coverRoundPlan, HANDOVER_LABEL, isCoverProgram, type CoverProgramId, type CoverRoundPlan } from './coverRounds'
import type { Program, ProgramRound } from './programs'

export interface EmployeeRound extends ProgramRound {
  isPaid: boolean
  received: number
  expectedAmount?: number
  /** 지급 확인한 날 YYYY-MM-DD — 월별 수령 집계에 쓴다 (D-92) */
  paidDate?: string
  /** 입금 메모 (D-92) */
  note?: string
  /** D-992 실제 기간으로 만든 회차의 신청 가능일(YYYY-MM-DD) — 있으면 '입사일 + month 개월' 대신 이 날(육아휴직 · 단축을 끝날과 함께 등록한 직원) */
  date?: string
}

/** 프로그램 회차표를 직원 회차로 복사 (원본 save() 와 같이 isPaid:false, received:0) */
export function buildRounds(program: Pick<Program, 'rounds'>): EmployeeRound[] {
  return JSON.parse(JSON.stringify(program.rounds || [])).map((r: ProgramRound) => ({ ...r, isPaid: false, received: 0 }))
}

/**
 * 회차 신청 가능일 = 회차에 적힌 날(D-992 — 끝날과 함께 등록한 육아 회차) · 없으면 입사일 + month 개월(예전 그대로).
 * 원본 화면 · 모듈 어디서 회차 날짜를 읽든 이 함수 하나로 — 날짜가 없는 회차는 예전과 한 글자도 다르지 않다.
 */
export function roundDate(startDate: string, round: Pick<ProgramRound, 'month'> & { date?: string | null }): string {
  const d = String(round.date ?? '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  return addMo(startDate, round.month)
}

/**
 * D-993 등록한 직원 회차의 신청기한 — 끝날과 함께 등록한 육아휴직 · 단축(D-1006 대체인력 · 업무분담도)의 날짜 회차는 기한 표의 endWindow
 * (휴직 중 몫 = 끝난 날부터 · 나머지 절반 = 그 뒤 기간 — 회차 일정 탭 · 설계서와 같은 값 `endWindowExpiresOn`), 그 밖은 예전 그대로 `claimDeadlineOf`.
 * 날짜 회차가 아니거나 끝날을 모르면 육아 지원금은 예전처럼 '모름'(만료라고 단정하지 않는다).
 */
export function employeeRoundClaim(
  emp: { programId: string; startDate?: string | null; hireDate?: string | null; leaveEndDate?: string | null },
  index: number,
  round: Pick<ProgramRound, 'month'> & { date?: string | null; label?: string },
): ClaimDeadline {
  const id = emp.programId
  const isDay = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ''))
  if ((id === 'parental_leave' || id === 'parental_reduce') && isDay(round.date) && isDay(emp.leaveEndDate)) {
    const part = round.label === REST_LABEL[id] ? 'rest' : 'during'
    const exp = endWindowExpiresOn(id, emp.leaveEndDate, part)
    return exp ? { date: dayBefore(exp), expiresOn: exp, known: true, text: claimRuleOf(id)?.basis ?? '' } : UNKNOWN_CLAIM
  }
  // D-1006 끝날과 함께 등록한 대체인력 · 업무분담 회차 — 휴직 중 몫은 끝난 날부터 · 복직 뒤 인수인계 1개월 몫은 그 달이 지난 날부터(회차 일정 탭 coverRoundPlan 과 같은 값)
  if (isCoverProgram(id) && isDay(round.date) && isDay(emp.leaveEndDate)) {
    const part = id === 'replace_worker' && round.label === HANDOVER_LABEL ? 'rest' : 'during'
    const exp = endWindowExpiresOn(id, emp.leaveEndDate, part)
    return exp ? { date: dayBefore(exp), expiresOn: exp, known: true, text: claimRuleOf(id)?.basis ?? '' } : UNKNOWN_CLAIM
  }
  return claimDeadlineOf(id, emp.startDate || emp.hireDate || '', { index, month: round.month })
}

/**
 * D-992 원본 화면에서 육아휴직 · 단축 직원을 새로 등록할 때 — 시작일 · 끝나는 날을 받았으면 그 기간의 회차(회차 일정 탭 · 설계서와 같은 leaveRoundPlan).
 * 날이 비었거나 끝날이 앞이면 null(예시 회차 그대로) · 2026년 전 시작 · 30일 미만은 hold(회차 0 · 까닭 한 줄).
 * 이미 등록한 직원의 회차는 이 함수로 다시 만들지 않는다(부르는 쪽 — 받은 금액 · 사람이 고친 회차를 덮지 않게).
 */
export function leaveRegisterRounds(programId: string, start: string | null | undefined, end: string | null | undefined): { rounds: EmployeeRound[]; total: number; hold: boolean; note: string } | null {
  if (programId !== 'parental_leave' && programId !== 'parental_reduce') return null
  const plan = leaveRoundPlan(programId, start, end)
  if (!plan) return null
  return {
    rounds: plan.rounds.map((r) => ({ label: r.label, month: r.month, amount: r.amount, date: r.date, isPaid: false, received: 0 })),
    total: plan.total,
    hold: !!plan.hold,
    note: plan.notes[0] ?? '',
  }
}

/**
 * D-1006 원본 화면에서 대체인력 · 업무분담 직원을 새로 등록할 때 — 시작일 · 직원의 휴가 · 휴직 끝나는 날 · 회사 규모를 받았으면 그 기간의 회차
 * (회차 일정 탭과 같은 coverRoundPlan — 3개월마다 그 몫 전부 · 대체인력은 고르면 복직 뒤 인수인계 1개월).
 * 날이 비었거나 끝날이 앞이거나 규모를 모르면 null(예시 회차 그대로 — 부르는 쪽이 까닭을 알린다) · 2026년 전 시작은 hold(회차 0 · 까닭 한 줄).
 * 이미 등록한 직원의 회차는 이 함수로 다시 만들지 않는다(받은 금액 · 사람이 고친 회차를 덮지 않게).
 */
export function coverRegisterRounds(
  programId: string,
  start: string | null | undefined,
  end: string | null | undefined,
  opts: { small: boolean | null; pay?: number | null; handover?: boolean },
): { rounds: EmployeeRound[]; total: number; hold: boolean; note: string } | null {
  if (!isCoverProgram(programId)) return null
  const plan = coverRoundPlan(programId, start, end, { small: opts.small, pay: opts.pay ?? null, handover: programId === 'replace_worker' && !!opts.handover })
  if (!plan) return null
  return {
    rounds: plan.rounds.map((r) => ({ label: r.label, month: r.month, amount: r.amount, date: r.date, isPaid: false, received: 0 })),
    total: plan.total,
    hold: !!plan.hold,
    note: plan.notes[0] ?? '',
  }
}

export function sumReceived(rounds: readonly EmployeeRound[]): number {
  return rounds.reduce((s, r) => s + (r.isPaid ? r.received || 0 : 0), 0)
}

/** 아직 안 받은 회차의 예정액 (원본 CompanyRiskRanking 의 remaining 과 같은 식) */
export function sumRemaining(rounds: readonly EmployeeRound[]): number {
  return rounds.reduce((s, r) => s + (r.isPaid ? 0 : r.expectedAmount || r.amount || 0), 0)
}

/**
 * 회차의 지금 상태.
 *  - '신청 지연' : 신청 가능일은 지났지만 최종 신청기한은 아직 남았다(또는 최종 기한을 확인하지 못한 지원금) — 지금 신청하면 된다
 *  - '기한 만료' : 최종 신청기한까지 지났다 — 신청해 두지 않았다면 받을 수 없다(이미 신청했는지부터 확인)
 */
export type RoundKind = '지급 완료' | '신청 지연' | '신청 임박' | '신청 예정' | '기한 만료'

export interface ScheduleRow {
  index: number
  label: string
  month: number
  amount: number
  date: string
  dday: number | null
  ddayLabel: string
  kind: RoundKind
  isPaid: boolean
  /** 이 회차의 신청기한(YYYY-MM-DD) — 공식 기준을 확인한 지원금 · 회차만. 모르면 '' */
  claimBy: string
  /** 그 기한까지 남은 날(지났으면 음수) — 모르면 null */
  claimDday: number | null
  /** 이날이 지나면 신청할 수 없는 날(청년도약은 맨 끝 기한) — 모르면 '' */
  expiresOn: string
}

export interface RoundSchedule {
  rows: ScheduleRow[]
  total: number
  received: number
  remaining: number
  /** 신청 가능일이 지났고 아직 신청할 수 있는 회차 수(최종 기한을 모르는 지원금 포함) */
  overdue: number
  next7: number
  nextDday: number | null
  /** 최종 신청기한까지 지난 회차 수 — overdue 에 넣지 않는다 */
  expired: number
}

/** 회차 한 줄의 재료 — 신청 가능일 · 신청기한까지 정해진 것 */
interface ScheduleItem {
  label: string
  month: number
  amount: number
  date: string
  claim: ClaimDeadline
}

const UNKNOWN_CLAIM: ClaimDeadline = { date: '', expiresOn: '', known: false, text: '' }

/** 회차 재료 → 상태 · D-day 표(회차 일정 · 끝날로 센 육아 회차가 같이 쓴다) */
function scheduleOf(items: readonly ScheduleItem[], today: Date, paid?: readonly boolean[]): RoundSchedule {
  let overdue = 0
  let next7 = 0
  let expired = 0
  let nextDday: number | null = null
  const rows: ScheduleRow[] = items.map((r, i) => {
    const isPaid = !!(paid && paid[i])
    const date = r.date
    const dday = date ? getDdayFrom(date, today) : null
    // 최종 신청기한 — 공식 기준을 확인한 지원금만 안다(모르면 '기한 만료' 라고 하지 않는다)
    const claim = r.claim
    const claimDday = claim.known && claim.date ? getDdayFrom(claim.date, today) : null
    // '기한 만료' 는 문서에 '지나면 지원 제외' 라고 적힌 날(expiresOn)이 지났을 때만
    const expireDday = claim.known && claim.expiresOn ? getDdayFrom(claim.expiresOn, today) : null
    const pastClaim = expireDday !== null && expireDday < 0
    let kind: RoundKind = '신청 예정'
    if (isPaid) kind = '지급 완료'
    else if (dday !== null && dday < 0) kind = pastClaim ? '기한 만료' : '신청 지연'
    else if (dday !== null && dday <= 7) kind = '신청 임박'
    if (!isPaid && dday !== null) {
      if (dday < 0) {
        if (pastClaim) expired++
        else overdue++
      } else if (dday <= 7) next7++
      if (dday >= 0 && (nextDday === null || dday < nextDday)) nextDday = dday
    }
    return { index: i, label: r.label, month: r.month, amount: r.amount, date: date, dday: dday, ddayLabel: formatDday(dday), kind: kind, isPaid, claimBy: claim.known ? claim.date : '', claimDday, expiresOn: claim.known ? claim.expiresOn : '' }
  })
  const rounds: EmployeeRound[] = rows.map((r) => ({ month: r.month, amount: r.amount, label: r.label, isPaid: r.isPaid, received: r.isPaid ? r.amount : 0 }))
  return {
    rows: rows,
    total: rounds.reduce((s, r) => s + (r.amount || 0), 0),
    received: sumReceived(rounds),
    remaining: sumRemaining(rounds),
    overdue: overdue,
    next7: next7,
    nextDday: nextDday,
    expired: expired,
  }
}

/**
 * 회차별 신청 가능일·D-day 표. paid 는 회차 index → 받은 회차.
 * "임박" 은 원본 DdayAlerts 기본값(ddayAlert 7일)·위험도 랭킹(next7) 과 같은 7일.
 */
export function roundSchedule(startDate: string, program: Pick<Program, 'rounds'> & { id?: string }, today: Date, paid?: readonly boolean[], opts?: { exactBase?: boolean }): RoundSchedule {
  const items: ScheduleItem[] = buildRounds(program).map((r, i) => {
    const date = startDate ? roundDate(startDate, r) : ''
    const claim = program.id && date ? claimDeadlineOf(program.id, startDate, { index: i, month: r.month }, opts) : UNKNOWN_CLAIM
    return { label: r.label, month: r.month, amount: r.amount, date, claim }
  })
  return scheduleOf(items, today, paid)
}

/**
 * 육아휴직 · 단축을 끝날까지 넣은 회차 표(D-982) — 회차 · 금액 · 신청기한을 실제 기간으로(`leaveRoundPlan`).
 * 날짜가 맞지 않으면 null(화면은 규칙표 예시 회차로). 세지 않는 휴직(2026년 전 · 30일 미만)은 빈 표 + plan.notes.
 */
export function leaveSchedule(id: LeaveProgramId, startDate: string, endDate: string, today: Date, paid?: readonly boolean[]): { schedule: RoundSchedule; plan: LeaveRoundPlan } | null {
  const plan = leaveRoundPlan(id, startDate, endDate)
  if (!plan) return null
  const items: ScheduleItem[] = plan.rounds.map((r) => ({ label: r.label, month: r.month, amount: r.amount, date: r.date, claim: r.claim }))
  return { schedule: scheduleOf(items, today, paid), plan }
}

/**
 * D-1005 대체인력 · 업무분담을 실제 기간으로 센 회차 표 — 시작일 · 휴직(단축) 끝나는 날 · 규모(+ 준 임금 · 수당 · 인수인계)로(`coverRoundPlan`).
 * 날짜가 맞지 않거나 규모를 안 골랐으면 null(화면은 규칙표 예시 회차로). 세지 않는 기간(2026년 전 시작)은 빈 표 + plan.notes.
 */
export function coverSchedule(
  id: CoverProgramId,
  startDate: string,
  endDate: string,
  opts: { small: boolean | null; pay?: number | null; handover?: boolean },
  today: Date,
  paid?: readonly boolean[],
): { schedule: RoundSchedule; plan: CoverRoundPlan } | null {
  const plan = coverRoundPlan(id, startDate, endDate, opts)
  if (!plan) return null
  const items: ScheduleItem[] = plan.rounds.map((r) => ({ label: r.label, month: r.month, amount: r.amount, date: r.date, claim: r.claim }))
  return { schedule: scheduleOf(items, today, paid), plan }
}
