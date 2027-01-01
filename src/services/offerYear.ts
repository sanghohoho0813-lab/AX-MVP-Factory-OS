/**
 * D-1113 제안서의 '앞으로 1년' — 무엇을 적었고(고객이 받은 그대로) · 계약한 뒤 그 날을 어디서 챙기는가.
 *
 *  - 적은 그대로 제안 칸에 남긴다(열쇠 · 날 · 글). 고객이 받은 종이와 뒤에 챙기는 날이 달라지지 않게 — 다시 세지 않는다.
 *  - 매달 받는 일이면 '챙겨 드립니다'(careWord), 한 번 하는 일이면 '미리 알아 두실 날' — 맡지 않은 일을 해 드린다고 적지 않는다.
 *  - 계약한 제안의 날은 일정 · 월간 알림 · 만나기 전 한 장이 읽는다(promisedDays). 계약 전에는 아무 데도 안 나온다.
 * 가벼운 파일 — 고르는 쪽(1년 일정표를 세는 일)은 offerYearPick 이 한다.
 */
import { contractStageOf, type ClientOpsRecord, type OfferYearRow, type SalesProposal } from '../types/clientOps'
import { careWord } from './careWord'
import { isRhythm, sortYear } from './offerYearShape'
import { lastWorkday, workdayFrom } from './workday'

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
 * 계약할 때 — 매달 받는 일을 그대로 계약했으면 그날부터 약속이다(창에서 매달 줄을 뺐으면 아니다).
 * fresh: 되돌렸거나 끝냈거나 떠났던 고객의 새 계약 — 앞 계약에서 드린 약속은 여기서 끝난다. current: 지금 제안이 이번 계약의 것.
 */
export function withYearPromise(record: ClientOpsRecord, o: { from: string; monthly: boolean; fresh: boolean; current: boolean }): ClientOpsRecord {
  const s = record.sales
  if (!s) return record
  const off = ({ yearFrom: _, ...p }: SalesProposal): SalesProposal => p
  const proposal = s.proposal && o.current ? (o.monthly && s.proposal.year?.length ? { ...s.proposal, yearFrom: o.from } : off(s.proposal)) : s.proposal
  const pastProposals = o.fresh ? s.pastProposals?.map(off) : s.pastProposals
  return { ...record, sales: { ...s, ...(proposal ? { proposal } : {}), ...(pastProposals ? { pastProposals } : {}) } }
}

type PromiseBase = Pick<ClientOpsRecord, 'sales' | 'status' | 'contract' | 'fees'> & Partial<Pick<ClientOpsRecord, 'archivedAt'>>

/**
 * 지금도 살아 있는 약속 — 챙겨 드리기로 계약한 날들. 일정 · 월간 알림 · 만나기 전 한 장 · 안부 줄이 모두 이 함수로 읽는다.
 * 계약 중이 아니거나(되돌림 · 끝남 · 이탈 · 보관) 계약 기간이 끝났거나 매달 받기를 그만뒀으면 없다 · 마지막으로 받는 달이나 계약이 끝나는 날 뒤의 것도 뺀다.
 * 추가 계약을 제안해도 앞 계약의 약속은 남는다(계약한 제안은 pastProposals 로 옮겨진다).
 */
export function promisedDays(record: PromiseBase, today: string): (OfferYearRow & { from: string })[] {
  const s = record.sales
  if (contractStageOf(record.status) !== 'signed' || s?.stage === 'lost' || record.archivedAt) return []
  const end = record.contract.endsAt ?? ''
  const lastYm = record.fees.flatMap((f) => (f.monthly && DAY.test(f.dueDate) ? [f.dueDate.slice(0, 7)] : [])).sort().at(-1) ?? ''
  if ((end && end < today) || lastYm < today.slice(0, 7)) return []
  const out: (OfferYearRow & { from: string })[] = []
  for (const p of [s?.proposal, ...(s?.pastProposals ?? [])]) {
    if (p?.status !== '계약 완료' || !p.yearFrom) continue
    for (const r of p.year ?? []) {
      if (!isRhythm(r) && (r.on.slice(0, 7) > lastYm || (end && r.on > end.slice(0, r.on.length)))) continue
      const same = out.find((o) => o.key === r.key)
      // 같은 약속을 두 번 드렸으면 글 · 날은 나중 것, 센 날은 처음 드린 날부터
      if (same) same.from = same.from < p.yearFrom ? same.from : p.yearFrom
      else out.push({ ...r, from: p.yearFrom })
    }
  }
  return sortYear(out)
}

/** 날짜 없는 약속을 드린 날 — 지금은 약속이 아니면 '' */
export const promisedSince = (record: PromiseBase, key: string, today: string): string => promisedDays(record, today).find((r) => r.key === key)?.from ?? ''

/** 일정에 놓을 날 — 달만 아는 것은 그 달 첫 평일, 이미 지났으면 그 달의 마지막 평일까지는 아직 할 일이다 */
export function promiseDate(on: string, today: string): string {
  if (on.length !== 7) return on
  const first = workdayFrom(`${on}-01`)
  return first < today && on >= today.slice(0, 7) ? lastWorkday(on) : first
}
