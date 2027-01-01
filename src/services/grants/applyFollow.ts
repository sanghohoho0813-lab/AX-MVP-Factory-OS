/**
 * 신청한 뒤 챙기기 (D-1032) — 접수했는지 · 결과가 나왔는지 · 돈이 들어왔는지를 때가 되면 묻는다.
 *
 * 신청 건은 마감 전까지만 오늘 화면에 올라왔다. 접수한 뒤에는 아무도 묻지 않아 결과를 놓치고,
 * 선정된 뒤 돈이 들어온 것을 적지 않으면 '입금되면 받기로 한' 성공보수가 끝까지 '조건 대기' 로 남았다.
 *
 *   submit  신청 마감이 지났는데 아직 준비 중 — 냈는지 · 안 냈는지(D-1080 마감 없이 여는 날만 있는 소상공인 자금은 연 지 사흘 뒤)
 *   round   D-1080 중진공은 매월 초에 다시 받는다 — 준비 중인데 신청하는 날이 비어 있으면 새 달 첫 열흘에 이번 달에 낼지
 *   result  결과 발표일이 됐거나(모르면 접수한 지 30일) — 선정 · 탈락 · 아직
 *   paid    선정 뒤 2주가 지났는데 들어온 돈을 안 적음 — 들어왔는지
 *   agree   D-1098 협약 마감이 됐는데 맺었다고 안 적음 — 맺었는지
 *   dates   D-1098 지원사업에 선정됐는데 사업기간이 언제 끝나는지 안 적음 — 적어야 결과보고 · 정산을 챙긴다
 *   closed  D-1098 결과보고 · 정산 마감이 됐는데 끝났다고 안 적음 — 끝났는지
 *
 * 묻기만 한다 — 저절로 바꾸지 않는다. 답은 확인함(decisions)이 받아 여기 함수로 적는다. 손으로 적은 정책자금 건도 같이 본다.
 */
import { feeFamily } from '../feeParts'
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { isGrantApp, isGrantBookmark } from '../../types/clientOps'
import { localDateOf } from '../../lib/appClock'
import { withFunding } from '../clientOpsService'
import { withApplyExecuted, withApplyResult } from './grantApply'
import { isLoanApp } from './afterShape'

export type ApplyAskKind = 'submit' | 'round' | 'result' | 'paid' | 'agree' | 'dates' | 'closed'
export interface ApplyAsk {
  kind: ApplyAskKind
  app: FundingApplication
  /** 기준이 되는 날 — 마감일 · 발표일(모르면 접수한 날) · 결과 나온 날 */
  on: string
  /** 그날부터 지난 날 수 */
  days: number
}

/** 발표일을 모르는 건은 접수한 지 이만큼 지나면 묻는다 */
export const RESULT_ASK_DAYS = 30
/** D-1080 여는 날만 있는 자금은 연 지 이만큼 지나면 냈는지 묻는다 */
export const OPEN_ASK_DAYS = 3
/** 선정 · 승인된 뒤 이만큼 지나면 돈이 들어왔는지 묻는다 */
export const PAID_ASK_DAYS = 14
/** 선정된 지 이보다 오래된 건은 들추지 않는다 */
const PAID_ASK_MAX = 365

const isYmd = (v: string | null | undefined): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const dayOf = (v: string | null | undefined): string => {
  if (!v) return ''
  if (isYmd(v)) return v
  const d = localDateOf(v)
  return isYmd(d) ? d : ''
}

/**
 * 들어온 돈을 더 적을 것이 남았나 — 이미 적었거나, 이 건의 성공보수를 이미 받았으면 끝난 일이다.
 * 손으로 적은 정책자금 건은 성공보수와 이어져 있지 않다 — '정책자금이 들어오면' 받기로 한 돈을 모두 받았거나 조건을 채웠다고 적었으면 들어온 것이다.
 */
const paidOpen = (record: Pick<ClientOpsRecord, 'fees'>, a: FundingApplication): boolean => {
  if (a.status !== 'selected' || (typeof a.executedAmount === 'number' && a.executedAmount > 0)) return false
  if (a.successFeeId) {
    // D-1039 일부만 받은 성공보수는 아직 끝난 일이 아니다
    const family = feeFamily(record.fees, a.successFeeId)
    return !(family.length > 0 && family.every((f) => !!f.receivedAt))
  }
  const waits = isGrantApp(a) ? [] : record.fees.filter((f) => !!f.conditionKind?.startsWith('funding_'))
  return !(waits.length > 0 && waits.every((f) => !!f.receivedAt || !!f.conditionMetAt))
}

function askOf(record: Pick<ClientOpsRecord, 'fees'>, a: FundingApplication, today: string): ApplyAsk | null {
  if (a.status === 'watching' || a.status === 'preparing') {
    // 도전 체크만 한 공고는 마감이 지나면 조용히 내려놓는다(D-157)
    if (isGrantBookmark(a)) return null
    if (isYmd(a.applyDueDate)) return a.applyDueDate < today ? { kind: 'submit', app: a, on: a.applyDueDate, days: daysBetween(a.applyDueDate, today) } : null
    if (!a.fund) return null
    if (isYmd(a.applyOpenDate)) {
      const days = daysBetween(a.applyOpenDate, today)
      return days >= OPEN_ASK_DAYS ? { kind: 'submit', app: a, on: a.applyOpenDate, days } : null
    }
    // 건을 만든 달에는 묻지 않는다(방금 준비를 시작했다) · 여섯 달 넘게 그대로면 지금 이야기가 아니다
    const made = dayOf(a.createdAt)
    if (a.fund.org !== 'kosme' || !made || made.slice(0, 7) >= today.slice(0, 7) || Number(today.slice(8, 10)) > 10 || daysBetween(dayOf(a.updatedAt) || made, today) > 183) return null
    return { kind: 'round', app: a, on: `${today.slice(0, 7)}-01`, days: 0 }
  }
  if (a.status === 'submitted' || a.status === 'reviewing') {
    if (isYmd(a.resultDueDate)) return a.resultDueDate <= today ? { kind: 'result', app: a, on: a.resultDueDate, days: daysBetween(a.resultDueDate, today) } : null
    const sent = dayOf(a.submittedAt) || dayOf(a.updatedAt)
    if (!sent) return null
    const days = daysBetween(sent, today)
    return days >= RESULT_ASK_DAYS ? { kind: 'result', app: a, on: sent, days } : null
  }
  if (paidOpen(record, a)) {
    const on = dayOf(a.resultAt) || dayOf(a.updatedAt)
    if (!on) return null
    const days = daysBetween(on, today)
    return days >= PAID_ASK_DAYS && days <= PAID_ASK_MAX ? { kind: 'paid', app: a, on, days } : null
  }
  return null
}

/** 선정된 뒤 이만큼 지나도록 사업기간을 안 적었으면 묻는다 · 오래전 것은 들추지 않는다 */
export const DATES_ASK_DAYS = 10
const DATES_ASK_MAX = 150
/** 결과보고 · 정산 마감이 이보다 오래 지난 것은 묻지 않는다 */
const CLOSED_ASK_MAX = 200

/** D-1098 선정된 뒤 — 협약 · 사업기간 · 결과보고(융자는 묻지 않는다 · 갚는 돈인지 모르는 건도) */
function afterAskOf(a: FundingApplication, today: string): ApplyAsk | null {
  if (a.status !== 'selected' || a.after?.closedOn || isLoanApp(a) !== false) return null
  const f = a.after ?? {}
  if (isYmd(f.reportBy) && f.reportBy <= today) {
    const days = daysBetween(f.reportBy, today)
    return days <= CLOSED_ASK_MAX ? { kind: 'closed', app: a, on: f.reportBy, days } : null
  }
  if (isYmd(f.agreeBy) && !f.agreedOn && f.agreeBy <= today) return { kind: 'agree', app: a, on: f.agreeBy, days: daysBetween(f.agreeBy, today) }
  if (isYmd(f.endOn) && (isYmd(f.reportBy) || f.endOn > today)) return null
  // 사업이 끝났는데 결과보고 마감을 모르거나 · 선정된 지 한참인데 언제 끝나는지 모른다
  const on = isYmd(f.endOn) ? f.endOn : dayOf(a.resultAt)
  if (!on) return null
  const days = daysBetween(on, today)
  return days >= (isYmd(f.endOn) ? 0 : DATES_ASK_DAYS) && days <= DATES_ASK_MAX ? { kind: 'dates', app: a, on, days } : null
}

/** 이 업체에 지금 물을 것 — 오래 기다린 것부터(확인함이 이 함수로 묻는다) */
export function applyAsks(record: Pick<ClientOpsRecord, 'fundingApplications' | 'fees'>, today: string): ApplyAsk[] {
  return record.fundingApplications
    .flatMap((a) => [askOf(record, a, today), afterAskOf(a, today)])
    .filter((v): v is ApplyAsk => v !== null)
    .sort((a, b) => b.days - a.days)
}

export interface ApplyAnswer {
  ask: ApplyAskKind
  appId: string
  /** result 에서 고른 것 */
  result?: 'selected' | 'rejected' | ''
  /** paid 에서 들어온 돈 — 확정 금액 그대로일 때만 */
  amount?: number | null
}

/**
 * 답을 신청 건에 적는다. 누른 그 순간 다시 봐서 그 사이 상태가 바뀌었으면 건드리지 않는다(같은 기록을 돌려준다).
 * 접수한 날은 모른다 — 마감 전에 냈을 테니 마감일로 적는다(오늘로 적으면 마감 뒤에 낸 것이 된다).
 */
export function withApplyAnswer(record: ClientOpsRecord, v: ApplyAnswer, answer: 'yes' | 'no', today: string): ClientOpsRecord {
  const ask = applyAsks(record, today).find((x) => x.app.id === v.appId && x.kind === v.ask)
  if (!ask) return record
  if (v.ask === 'round' || v.ask === 'dates') return record
  if (v.ask === 'agree') return answer === 'yes' ? withFunding(record, v.appId, { after: { ...ask.app.after, agreedOn: ask.on } }) : record
  if (v.ask === 'closed') return answer === 'yes' ? withFunding(record, v.appId, { after: { ...ask.app.after, closedOn: today } }) : record
  if (v.ask === 'submit') {
    if (answer === 'yes') return withFunding(record, v.appId, { status: 'submitted', submittedAt: ask.app.submittedAt ?? ask.on })
    if (!ask.app.fund) return withFunding(record, v.appId, { status: 'given_up' })
    // D-1080 못 냈어도 준비는 이어진다 — 중진공은 지난 날짜를 비워 다음 달 초에 다시 묻고, 여는 날만 있는 자금은 그대로(2주 뒤 다시)
    return isYmd(ask.app.applyDueDate) ? withFunding(record, v.appId, { applyDueDate: '', applyOpenDate: undefined }) : record
  }
  if (answer === 'no') return record
  if (v.ask === 'result') return v.result === 'selected' || v.result === 'rejected' ? withApplyResult(record, v.appId, v.result) : record
  return typeof v.amount === 'number' && v.amount > 0 ? withApplyExecuted(record, v.appId, v.amount, today).record : record
}
