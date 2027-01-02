/**
 * D-1113 제안서에 넣을 '앞으로 1년' 고르기 — 1년 일정표(buildYearPlan)의 날을 그대로 놓는다. 새로 세지 않는다.
 *
 *  - 판정 · 예상 금액 · 공고는 넣지 않는다(제안서를 쓰는 계정에는 전문 모듈이 닫혀 있고, 신청하기로 한 것처럼 읽힌다).
 *  - 그 회사에만 있는 날(임원 임기 · 확인서 · 특허 · 신청 건)이 먼저. 부가세처럼 누구에게나 있는 날은 고를 수는 있지만 추천하지 않는다.
 */
import type { ClientOpsRecord, OfferYearRow } from '../types/clientOps'
import { isKeepDayOf, keepDays } from './keepRights'
import { settleKind } from './offerYear'
import { RHYTHMS, isRhythm, sortYear } from './offerYearShape'
import { openDoc } from './openDoc'
import { planTitle, sayable } from './renewOffer'
import { buildYearPlan } from './yearPlan'

/** 한 번에 넣는 추천 수 */
export const OFFER_YEAR_BEST = 8
/** 갱신할 확인서 · 인증서 · 허가증 */
const CERT = /^(?!.*(?:납세|완납|소득|득실|사실|가입)).*(?:확인서|인증서|인정서|허가증|면허|지정서)/
/** 누구에게나 있는 날 가운데 만나서 이야기가 되는 것 */
const TALK = /^(?:tx:filing|yd:filing|yd:meet:|yd:again:|yd:close:)/

/** 고르기 전에 확인해 볼 줄(unsure) — 저장할 때는 떼어 낸다 */
export type OfferYearChoice = OfferYearRow & { unsure?: true }

/** 고를 수 있는 줄 — 매달 받는 일이면 날짜 없는 약속도 */
export function offerYearChoices(record: ClientOpsRecord, today: string, monthly: boolean): OfferYearChoice[] {
  const out: OfferYearChoice[] = monthly ? [...RHYTHMS] : []
  const items = buildYearPlan(record, [], [], today).months.flatMap((m) => m.items)
  // 계약 전 고객의 인증 · 특허도 — 일정에는 계약한 뒤에 올라가지만 제안서에는 지금 있어야 이야기가 된다
  const ev = `ev:${record.id}:keep:`
  const keeps = keepDays(record, today, true)
  const end = items.length ? `${Number(today.slice(0, 4)) + 1}${today.slice(4, 7)}` : ''
  for (const k of keeps) if (k.on.slice(0, 7) < end && !items.some((x) => x.id === ev + k.id)) items.push({ id: ev + k.id, month: k.on.slice(0, 7), date: k.on, kind: 'deadline', title: k.title, detail: k.detail, path: '', late: false, approx: false, hard: false })
  for (const x of items) {
    if (x.late || x.kind === 'grant' || x.kind === 'propose') continue
    if (x.id.includes(':doc:')) {
      const label = x.title.replace(/\s*만료$/, '')
      // 직원 서류 · 신용자료 이름은 고객 종이에 적지 않는다 · 다시 신청할 마지막 날이 따로 있으면 만료일은 적지 않는다(그날엔 이미 늦다)
      if (!openDoc(label) || keeps.some((k) => isKeepDayOf(label, k.id))) continue
    }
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
  // 달마다 새로 떼는 증명서는 추천하지 않는다 — 임원 임기 · 인증 갱신 같은 진짜 챙길 일이 밀려난다
  const own = rows.filter((r) => r.key.startsWith('ev:') && (!r.key.includes(':doc:') || CERT.test(r.text))).slice(0, 4)
  const talk = rows.filter((r) => TALK.test(r.key))
  const beat = rows.filter((r) => isRhythm(r) && r.key !== 'rh:rule')
  return sortYear([...beat, ...own, ...talk].slice(0, OFFER_YEAR_BEST))
}

/** 저장해 둔 줄 가운데 지금 일정표와 날이 달라진 것 — 결산월을 나중에 알았거나 기한이 바뀐 것. 고객에게는 저장한 날이 나간다 */
export function movedRows(picked: readonly OfferYearRow[], choices: readonly OfferYearChoice[]): { was: OfferYearRow; now: OfferYearRow }[] {
  return picked.flatMap((was) => {
    const kind = settleKind(was.key)
    // 결산월을 나중에 알면 열쇠까지 바뀐다(3월 주주총회 → 9월 주주총회) — 달이 같으면 해가 바뀐 것일 뿐이다
    const c = isRhythm(was) ? undefined : (choices.find((x) => x.key === was.key) ?? (kind ? choices.find((x) => settleKind(x.key) === kind && x.on.slice(5, 7) !== was.on.slice(5, 7)) : undefined))
    if (!c || c.on === was.on || (kind && c.on.slice(0, 4) !== was.on.slice(0, 4) && c.on.slice(5, 7) === was.on.slice(5, 7))) return []
    const { unsure: _, ...now } = c
    return [{ was, now }]
  })
}
