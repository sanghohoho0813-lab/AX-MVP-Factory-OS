/**
 * D-1113 제안서의 '앞으로 1년' — 무엇을 적었고(고객이 받은 그대로) · 계약한 뒤 그 날을 어디서 챙기는가.
 *
 *  - 적은 그대로 제안 칸에 남긴다(열쇠 · 날 · 글). 고객이 받은 종이와 뒤에 챙기는 날이 달라지지 않게 — 다시 세지 않는다.
 *  - 매달 받는 일이면 '챙겨 드립니다'(careWord), 한 번 하는 일이면 '미리 알아 두실 날' — 맡지 않은 일을 해 드린다고 적지 않는다.
 *  - 계약한 제안의 날은 일정 · 월간 알림 · 만나기 전 한 장이 읽는다(promisedDays). 계약 전에는 아무 데도 안 나온다.
 * 가벼운 파일 — 고르는 쪽(1년 일정표를 세는 일)은 offerYearPick 이 한다.
 */
import { localDateOf } from '../lib/appClock'
import { contractStageOf, type ClientOpsRecord, type OfferYearRow, type SalesProposal } from '../types/clientOps'
import { careWord } from './careWord'
import { businessTypeOf } from './clientOrder'
import { workNameKey } from './contractWork'
import { usableFactValue } from './customerFacts'
import { settleMonthOf } from './fiscalMonth'
import { monthlyName, termMonths } from './monthlyFee'
import { isRhythm, sortYear } from './offerYearShape'
import { lastWorkday, workdayFrom } from './workday'
import { filingDate, legalDay, yearDatesOf } from './yearDates'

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

type PromiseBase = Pick<ClientOpsRecord, 'sales' | 'status' | 'contract' | 'fees'> & Partial<ClientOpsRecord>

/** 매달 받는 돈 한 묶음 — 이름과 마지막으로 받는 달 */
interface Series {
  id: string
  key: string
  lastYm: string
}
function seriesOf(record: PromiseBase): Series[] {
  const by = new Map<string, Series>()
  for (const f of record.fees) {
    if (!f.monthly || !DAY.test(f.dueDate)) continue
    // 석 달 · 한 해 치를 먼저 받았으면 그 치가 끝나는 달까지가 약속이다
    const end = termMonths(f)[1]
    const ym = end > f.dueDate.slice(0, 7) ? end : f.dueDate.slice(0, 7)
    const had = by.get(f.monthly)
    if (!had) by.set(f.monthly, { id: f.monthly, key: workNameKey(monthlyName(f.label)), lastYm: ym })
    else if (ym > had.lastYm) had.lastYm = ym
  }
  return [...by.values()]
}
/** 이 제안의 매달 받는 일로 걸린 돈 — 계약할 때 넣은 묶음이거나 이름이 같은 묶음(그만 받았다 같은 이름으로 다시 받는 것도) */
function seriesFor(p: SalesProposal, all: readonly Series[]): Series[] {
  const names = new Set((p.lines ?? []).flatMap((l) => (l.monthly && !l.opt ? [workNameKey(l.name)] : [])))
  return all.filter((s) => p.yearOn?.includes(s.id) || names.has(s.key))
}
const until = (list: readonly Series[]): string => list.map((s) => s.lastYm).sort().at(-1) ?? ''

/**
 * 계약할 때 — 매달 받는 일을 그대로 계약했으면 그날부터 약속이다(창에서 매달 줄을 뺐으면 아니다). on: 이번에 넣은 매달 받는 돈의 묶음.
 * fresh: 되돌렸거나 끝냈거나 떠났던 고객의 새 계약 — 앞 계약에서 드린 약속은 여기서 끝난다. current: 지금 제안이 이번 계약의 것.
 * 같은 제안을 되돌렸다가 다시 계약했는데 그때 넣은 매달 돈이 그대로 이어지면 약속도 이어진다(창에는 그 줄이 다시 나오지 않는다).
 */
export function withYearPromise(record: ClientOpsRecord, o: { from: string; on: readonly string[]; fresh: boolean; current: boolean; was?: SalesProposal }): ClientOpsRecord {
  const s = record.sales
  if (!s) return record
  const off = ({ yearFrom: _f, yearOn: _o, ...p }: SalesProposal): SalesProposal => p
  const keep = (p: SalesProposal): boolean => o.on.length > 0 || (!!o.was?.yearFrom && until(seriesFor(p, seriesOf(record))) >= o.from.slice(0, 7))
  const proposal = s.proposal && o.current ? (s.proposal.year?.length && keep(s.proposal) ? { ...s.proposal, yearFrom: o.from, yearOn: [...new Set([...(o.was?.yearOn ?? []), ...o.on])] } : off(s.proposal)) : s.proposal
  const pastProposals = o.fresh ? s.pastProposals?.map(off) : s.pastProposals
  return { ...record, sales: { ...s, ...(proposal ? { proposal } : {}), ...(pastProposals ? { pastProposals } : {}) } }
}

/**
 * 이 제안을 챙겨 드리기로 한 날 — 약속이 아니면 ''.
 * 계약 완료 창을 거치지 않고 단계만 옮겼거나 수금 계획으로 계약한 곳은 표시가 없다 — 그 제안을 보낸 뒤 계약으로 옮겼고 매달 받는 돈이 있으면 같은 약속이다.
 */
function promisedFrom(record: PromiseBase, p: SalesProposal, current: boolean): string {
  const s = record.sales
  const moved = (s?.history ?? []).filter((h) => h.to === 'contracted').map((h) => localDateOf(h.at)).sort().at(-1) ?? ''
  if (p.status === '계약 완료') {
    if (!p.yearFrom) return ''
    // 되돌렸다가 단계만 다시 옮겼으면 그날부터
    const undone = (s?.history ?? []).some((h) => h.from === 'contracted' && localDateOf(h.at) >= (p.yearFrom ?? ''))
    return undone && moved > p.yearFrom ? moved : p.yearFrom
  }
  if (!current || p.status === '보류' || !p.lines?.some((l) => l.monthly && !l.opt) || !moved || moved < p.at || (s?.pastProposals ?? []).some((x) => x.status === '계약 완료')) return ''
  return moved
}

const KIND = /^(?:yd:(meet|again|close|mid)\b|(?:tx|yd):(filing)$)/
/** 결산월을 따라 움직이는 날의 종류 — 아니면 '' */
export const settleKind = (key: string): string => {
  const m = KIND.exec(key)
  return m ? (m[1] ?? m[2]) : ''
}
/** 결산월을 나중에 알았으면 그 회사의 달로 — 12월로 보고 적은 '3월 주주총회' 가 9월이 맞는 회사에 그대로 나가지 않게. 글은 고객이 받은 그대로 */
function onSettle(record: PromiseBase, rows: readonly OfferYearRow[], from: string): OfferYearRow[] {
  if (!rows.some((r) => settleKind(r.key)) || businessTypeOf(record as ClientOpsRecord) !== 'corporation') return [...rows]
  const full = record as ClientOpsRecord
  const settle = settleMonthOf(full)
  if (!settle) return [...rows]
  const born = usableFactValue(full, 'establishedAt')
  const start = `${[from, ...rows.filter((r) => !isRhythm(r)).map((r) => `${r.on.slice(0, 7)}-01`)].sort()[0].slice(0, 7)}-01`
  const now = yearDatesOf({ type: 'corporation', companyName: record.companyName ?? '', industry: '', establishedAt: born, vatSeen: true, vatFreeSeen: false, settle }, start, `${Number(from.slice(0, 4)) + 2}-01`)
    .map((d) => ({ key: `yd:${d.id}`, on: d.date || d.month }))
  return rows.map((r) => {
    const kind = settleKind(r.key)
    if (!kind) return r
    if (kind === 'filing') {
      const date = filingDate('corporation', start, born, settle).date
      return date.slice(0, r.on.length) === r.on ? r : { ...r, on: date < from ? filingDate('corporation', from, born, settle).date : date }
    }
    if (now.some((d) => d.key === r.key && d.on.slice(0, 7) === r.on.slice(0, 7))) return r
    const next = now.find((d) => settleKind(d.key) === kind && d.on >= from.slice(0, d.on.length))
    return next ? { ...r, ...next } : r
  })
}

/**
 * 지금도 살아 있는 약속 — 챙겨 드리기로 계약한 날들. 일정 · 월간 알림 · 만나기 전 한 장 · 안부 줄이 모두 이 함수로 읽는다.
 * 계약 중이 아니거나(되돌림 · 끝남 · 이탈 · 보관) 계약 기간이 끝났거나 그 일의 매달 받기를 그만뒀으면 없다 · 마지막으로 받는 달이나 계약이 끝나는 날 뒤의 것도 뺀다.
 * 추가 계약을 제안해도 앞 계약의 약속은 남는다(계약한 제안은 pastProposals 로 옮겨진다).
 */
export function promisedDays(record: PromiseBase, today: string): (OfferYearRow & { from: string })[] {
  const s = record.sales
  if (contractStageOf(record.status) !== 'signed' || s?.stage === 'lost' || record.archivedAt) return []
  const end = record.contract.endsAt ?? ''
  const given = [s?.proposal, ...(s?.pastProposals ?? [])].flatMap((p) => (p?.year?.length ? [p] : []))
  if (!given.length || (end && end < today)) return []
  const series = seriesOf(record)
  const out: (OfferYearRow & { from: string })[] = []
  for (const p of given) {
    const from = promisedFrom(record, p, p === s?.proposal)
    if (!from) continue
    // 다른 일로 받는 매달 돈이 남아 있다고 그만둔 일의 약속까지 살아 있는 것은 아니다 — 이름을 다르게 적은 첫 계약만 있는 돈 모두로
    const mine = seriesFor(p, series)
    const lastYm = until(mine.length || p.status === '계약 완료' ? mine : series)
    if (!lastYm || lastYm < today.slice(0, 7)) continue
    for (const r of onSettle(record, p.year ?? [], from)) {
      if (!isRhythm(r) && (r.on.slice(0, 7) > lastYm || (end && r.on > end.slice(0, r.on.length)))) continue
      const same = out.find((o) => o.key === r.key)
      // 같은 약속을 두 번 드렸으면 글 · 날은 나중 것, 센 날은 처음 드린 날부터
      if (same) same.from = same.from < from ? same.from : from
      else out.push({ ...r, from })
    }
  }
  return sortYear(out)
}

/** 날짜 없는 약속을 드린 날 — 지금은 약속이 아니면 '' */
export const promisedSince = (record: PromiseBase, key: string, today: string): string => promisedDays(record, today).find((r) => r.key === key)?.from ?? ''

/** 달만 아는 신고 · 납부의 마지막 날 — 부가세는 25일, 나머지는 그 달 말일(쉬는 날이면 다음 영업일) */
const officeLast = (key: string, ym: string): string => (/^yd:vat/.test(key) ? legalDay(`${ym}-25`) : /^(?:tx|yd):filing$|^yd:mid/.test(key) ? legalDay(new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).toISOString().slice(0, 10)) : '')

/** 일정에 놓을 날 — 달만 아는 것은 그 달 첫 평일, 이미 지났으면 그 달의 마지막 평일까지는 아직 할 일이다(신고는 그 달의 신고 마지막 날까지) */
export function promiseDate(on: string, today: string, key = ''): string {
  if (on.length !== 7) return on
  const first = workdayFrom(`${on}-01`)
  const last = officeLast(key, on) || lastWorkday(on)
  return first < today && on >= today.slice(0, 7) ? last : first
}
