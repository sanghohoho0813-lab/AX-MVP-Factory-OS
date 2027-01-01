/**
 * D-1113 제안서에 넣을 '앞으로 1년' 고르기 — 1년 일정표(buildYearPlan)의 날을 그대로 놓는다. 새로 세지 않는다.
 *
 *  - 판정 · 예상 금액 · 공고는 넣지 않는다(제안서를 쓰는 계정에는 전문 모듈이 닫혀 있고, 신청하기로 한 것처럼 읽힌다).
 *  - 그 회사에만 있는 날(임원 임기 · 확인서 · 특허 · 신청 건)이 먼저. 부가세처럼 누구에게나 있는 날은 고를 수는 있지만 추천하지 않는다.
 */
import type { ClientOpsRecord, OfferYearRow } from '../types/clientOps'
import { RHYTHMS, isRhythm, sortYear } from './offerYearShape'
import { planTitle, sayable } from './renewOffer'
import { buildYearPlan } from './yearPlan'

/** 한 번에 넣는 추천 수 */
export const OFFER_YEAR_BEST = 8
/** 누구에게나 있는 날 가운데 만나서 이야기가 되는 것 */
const TALK = /^(?:tx:filing|yd:filing|yd:meet:|yd:again:|yd:close:)/

/** 고르기 전에 확인해 볼 줄(unsure) — 저장할 때는 떼어 낸다 */
export type OfferYearChoice = OfferYearRow & { unsure?: true }

/** 고를 수 있는 줄 — 매달 받는 일이면 날짜 없는 약속도 */
export function offerYearChoices(record: ClientOpsRecord, today: string, monthly: boolean): OfferYearChoice[] {
  const out: OfferYearChoice[] = monthly ? [...RHYTHMS] : []
  for (const x of buildYearPlan(record, [], [], today).months.flatMap((m) => m.items)) {
    if (x.late || x.kind === 'grant' || x.kind === 'propose') continue
    const t = planTitle(record, x)
    if (!t || !sayable(t.name)) continue
    // 결산월 · 사업자 구분을 몰라 어림한 날은 달까지만 — 고객 종이에 틀린 날짜가 찍히지 않게
    const row: OfferYearChoice = { key: x.id, on: x.approx ? x.month : x.date || x.month, text: t.plain, care: t.text, ...(x.approx ? { unsure: true as const } : {}) }
    if (!out.some((o) => o.key === row.key || (o.on === row.on && o.text === row.text))) out.push(row)
  }
  return sortYear(out)
}

/** 한 번에 넣을 것 — 그 회사만의 날 · 만나서 이야기가 되는 날 · (매달이면) 한 달 한 장 · 석 달마다 만나기 */
export function offerYearBest(rows: readonly OfferYearChoice[]): OfferYearChoice[] {
  const own = rows.filter((r) => r.key.startsWith('ev:')).slice(0, 4)
  const talk = rows.filter((r) => TALK.test(r.key))
  const beat = rows.filter((r) => isRhythm(r) && r.key !== 'rh:rule')
  return sortYear([...beat, ...own, ...talk].slice(0, OFFER_YEAR_BEST))
}
