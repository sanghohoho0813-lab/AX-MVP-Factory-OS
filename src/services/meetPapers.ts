/**
 * D-1137 만나서 보여 드릴 것 — 이 고객에게 지금 보여 드릴 수 있는 고객용 종이(있는 것만).
 *
 *  - 새로 만들지 않는다: 성과 보고서 · 결산 비교 · 올해 목표 · 제안서처럼 이미 있는 종이를 만날 때 한 번에 넘겨 보게 모으기만 한다.
 *  - 내용이 없는 종이는 내밀지 않는다(빈 보고서를 고객 앞에서 여는 일이 없게).
 *  - 금액이 들어 있는 것 · 아직 안 드린 것은 표시한다 — 고객 앞에서 열기 전에 내가 고른다.
 */
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { buildClientReport, reportPeriods, type ClientReport } from './clientReport'
import { buildFinSheet } from './finCompare'
import { savedRenew } from './renewOffer'
import { hasNewOffer } from './salesContract'
import { savedOffer } from './offerSheet'
import type { SubsidyBook } from './subsidyIncome'
import { goalPaper } from './yearGoals'

export type PaperKey = 'intro' | 'report' | 'fin' | 'goals' | 'diagnosis' | 'plan' | 'offer' | 'renew'
export interface PaperChoice {
  key: PaperKey
  title: string
  /** 처음에 켜 둘까 */
  on: boolean
  /** 고르기 전에 알아 둘 것 — 내 화면에만 */
  note?: string
}

/** 보고서에 적을 것이 있나 — 확보한 자금 · 끝낸 일 · 이룬 목표 · 하는 일 가운데 하나라도 */
export const reportHasBody = (r: ClientReport): boolean => r.money.length > 0 || r.done.length > 0 || r.goals.length > 0 || r.inProgress.length > 0

export function meetReport(record: ClientOpsRecord, today: string, subsidy?: SubsidyBook): ClientReport {
  const first = buildClientReport(record, today, reportPeriods(record, today).first, undefined, subsidy)
  if (reportHasBody(first)) return first
  // 1 · 2월에는 지난해 보고서부터인데, 지난해에 한 일이 없으면 올해 것으로
  const year = buildClientReport(record, today, 'year', undefined, subsidy)
  return reportHasBody(year) ? year : first
}

/** 목표 종이에 쓸 해 — 올해 것이 없으면 다음 해 것(연말에 미리 정한 것) */
export function goalPaperYear(record: ClientOpsRecord, today: string): number {
  const y = Number(today.slice(0, 4))
  return [y, y + 1].find((n) => goalPaper(record, n).rows.length > 0) ?? 0
}

export interface PaperOpts {
  /** 외부 구독 고객 계정 — 진단서 · 1년 일정표는 닫혀 있다 */
  customer: boolean
  /** 만들어 둔 내 소개가 있나 */
  intro: boolean
  /** 받은 고용지원금 — 그것만 있는 고객도 성과 보고서가 있다 */
  subsidy?: SubsidyBook
}

export function paperChoices(record: ClientOpsRecord, today: string, o: PaperOpts): PaperChoice[] {
  const stage = contractStageOf(record.status)
  const signed = stage === 'signed'
  const met = (record.sales?.meetings ?? []).length > 0
  const out: PaperChoice[] = []
  // 일을 마친 고객은 나를 이미 안다 — 소개는 계약 전에만
  if (stage === 'pre' && o.intro) out.push({ key: 'intro', title: '내 소개', on: !met })
  if (stage !== 'pre' && reportHasBody(meetReport(record, today, o.subsidy))) out.push({ key: 'report', title: '성과 보고서', on: true })
  const fin = buildFinSheet(record)
  if (fin) out.push({ key: 'fin', title: `${fin.years[fin.years.length - 1].year}년 결산 비교`, on: true })
  const goalsIn = goalPaperYear(record, today)
  if (goalsIn) out.push({ key: 'goals', title: `${goalsIn}년 함께 이룰 것`, on: true })
  if (!o.customer) {
    out.push({ key: 'diagnosis', title: '맞춤 진단서', on: stage === 'pre' })
    out.push({ key: 'plan', title: '앞으로 1년 일정', on: signed })
  }
  const offer = savedOffer(record)
  if (offer?.lines?.length && (!signed || hasNewOffer(record))) out.push({ key: 'offer', title: signed ? '추가 제안서' : '제안서', on: !signed, note: '금액이 들어 있어요' })
  const renew = savedRenew(record)
  if (signed && renew) out.push({ key: 'renew', title: '재계약 제안서', on: false, note: '새 금액이 들어 있어요' })
  return out
}
