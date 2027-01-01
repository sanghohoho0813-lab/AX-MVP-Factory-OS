/**
 * D-1113 제안서의 '앞으로 1년' — 무엇을 적었고(고객이 받은 그대로) · 계약한 뒤 그 날을 어디서 챙기는가.
 *
 *  - 적은 그대로 제안 칸에 남긴다(열쇠 · 날 · 글). 고객이 받은 종이와 뒤에 챙기는 날이 달라지지 않게 — 다시 세지 않는다.
 *  - 매달 받는 일이면 '챙겨 드립니다'(careWord), 한 번 하는 일이면 '미리 알아 두실 날' — 맡지 않은 일을 해 드린다고 적지 않는다.
 *  - 계약한 제안의 날은 일정 · 월간 알림 · 만나기 전 한 장이 읽는다(promisedDays). 계약 전에는 아무 데도 안 나온다.
 * 가벼운 파일 — 고르는 쪽(1년 일정표를 세는 일)은 offerYearPick 이 한다.
 */
import type { ClientOpsRecord, OfferYearRow } from '../types/clientOps'
import { careWord } from './careWord'
import { isRhythm, sortYear } from './offerYearShape'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const YM = /^\d{4}-\d{2}$/

/** '3월 31일' · '11월' · '매달' — 해가 다르면 '2028년 3월 31일' */
export function yearWhen(on: string, today: string): string {
  if (!DAY.test(on) && !YM.test(on)) return on
  const year = on.slice(0, 4) === today.slice(0, 4) ? '' : `${on.slice(0, 4)}년 `
  return `${year}${Number(on.slice(5, 7))}월${DAY.test(on) ? ` ${Number(on.slice(8, 10))}일` : ''}`
}
const past = (on: string, today: string): boolean => (DAY.test(on) ? on < today : YM.test(on) && on < today.slice(0, 7))

export const yearText = (r: OfferYearRow, monthly: boolean): string => (isRhythm(r) || !monthly ? r.text : (r.care ?? careWord(r.text)))

export interface OfferYearDoc {
  title: string
  rows: { key: string; when: string; text: string }[]
}

/** 종이 · 카톡에 실을 모양 — 지난 날은 빼고, 매달 받는 일이 없으면 날짜 없는 약속도 뺀다 */
export function offerYearDoc(rows: readonly OfferYearRow[] | undefined, monthly: boolean, today: string): OfferYearDoc {
  const live = sortYear(rows ?? []).filter((r) => !past(r.on, today) && (monthly || !isRhythm(r)))
  return {
    title: monthly ? '앞으로 1년, 이렇게 챙겨 드립니다' : '앞으로 1년, 미리 알아 두실 날',
    rows: live.map((r) => ({ key: r.key, when: yearWhen(r.on, today), text: yearText(r, monthly) })),
  }
}

/**
 * 계약한 제안에서 챙겨 드리기로 한 날 — 매달 받는 일로 계약한 것만('미리 알아 두실 날' 은 약속이 아니다).
 * 추가 계약을 제안해도 앞 계약의 약속은 남는다(계약한 제안은 pastProposals 로 옮겨진다).
 */
export function promisedDays(record: Pick<ClientOpsRecord, 'sales'>): OfferYearRow[] {
  const s = record.sales
  const all = [s?.proposal, ...(s?.pastProposals ?? [])].filter((p) => p?.status === '계약 완료' && p.lines?.some((l) => l.monthly))
  const out: OfferYearRow[] = []
  for (const p of all) for (const r of p?.year ?? []) if (!out.some((o) => o.key === r.key)) out.push(r)
  return sortYear(out)
}

/** 날짜 없는 약속이 아직 이어지는가 — 계약 기간이 끝났거나 매달 받기를 그만둔 고객에게는 묻지 않는다 */
export function promisedRhythm(record: Pick<ClientOpsRecord, 'sales' | 'contract' | 'fees'>, key: string, today: string): boolean {
  if (!promisedDays(record).some((r) => r.key === key)) return false
  if (record.contract.endsAt && record.contract.endsAt < today) return false
  const months = record.fees.filter((f) => f.monthly && f.dueDate)
  const edge = new Date(`${today}T00:00:00Z`)
  edge.setUTCDate(edge.getUTCDate() - 40)
  return !months.length || months.some((f) => f.dueDate >= edge.toISOString().slice(0, 10))
}
