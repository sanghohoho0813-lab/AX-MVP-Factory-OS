/**
 * 회차 일정 — 입사일 + 프로그램 회차표 → 신청 가능일·D-day.
 *
 * 원본에서 직원 저장 시 회차를 복사하던 규칙(3845 줄: rounds 에 isPaid:false, received:0 덧붙임)과
 * 대시보드 DdayAlerts(1251~1291 줄)·위험도 랭킹(1397~1416 줄)의 회차 날짜 계산(addMo + getDday)을 그대로 쓴다.
 */

import { addMo, formatDday, getDdayFrom } from './dates'
import { claimDeadlineOf, type ClaimDeadline } from './claimRules'
import { leaveRoundPlan, type LeaveProgramId, type LeaveRoundPlan } from './leaveRounds'
import type { Program, ProgramRound } from './programs'

export interface EmployeeRound extends ProgramRound {
  isPaid: boolean
  received: number
  expectedAmount?: number
  /** 지급 확인한 날 YYYY-MM-DD — 월별 수령 집계에 쓴다 (D-92) */
  paidDate?: string
  /** 입금 메모 (D-92) */
  note?: string
}

/** 프로그램 회차표를 직원 회차로 복사 (원본 save() 와 같이 isPaid:false, received:0) */
export function buildRounds(program: Pick<Program, 'rounds'>): EmployeeRound[] {
  return JSON.parse(JSON.stringify(program.rounds || [])).map((r: ProgramRound) => ({ ...r, isPaid: false, received: 0 }))
}

/** 회차 신청 가능일 = 입사일 + month 개월 */
export function roundDate(startDate: string, round: Pick<ProgramRound, 'month'>): string {
  return addMo(startDate, round.month)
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
