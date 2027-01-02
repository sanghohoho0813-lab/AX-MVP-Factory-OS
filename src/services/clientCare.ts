/**
 * 계약 고객 돌봄 (D-155) — 계약하고 나서 조용해진 고객 · 계약 1주년이 다가오는 고객을 먼저 챙긴다.
 *
 *   마지막으로 챙긴 날 = 연락했어요 · 업체 메모 · 미팅 기록 · 업체 기록에 남은 일(업무 · 서류 · 입금 · 지원사업 · 계약 · 도구) 중 가장 최근.
 *     (보관 · 회사 정보 고침은 고객과 닿은 일이 아니라 넣지 않는다)
 *   조용함 — 30일 넘게 챙긴 것이 없으면 '한 달 넘게 조용', 60일 넘으면 급함.
 *   1주년 — 계약일이 해마다 돌아오는 날이 30일 안(지난 7일까지 포함)이면 성과 보고서 드리고 재계약 이야기할 때.
 *     그 날 30일 전부터 [연락했어요] 를 눌렀으면 챙긴 것으로 본다.
 *   [다음에] — 정한 날까지 목록에서 뺀다.
 *   D-684 재계약 — 계약 끝나는 날을 적어 두면 끝나기 30일 전 ~ 끝난 뒤 30일 '재계약 챙길 때'(7일 안이면 급함).
 *     1주년보다 먼저 본다(같은 때 두 줄을 띄우지 않는다). [연락했어요] 는 7일 뒤 다시 · [재계약했어요] 로 끝(contractRenewal).
 *     끝나는 날이 1주년보다 한참 뒤인 계약(2년 계약 등)의 1주년 줄은 '재계약 이야기' 를 빼고 성과 보고서만.
 *
 *   D-1113 석 달마다 뵙기 — 계약한 제안서에 그렇게 적어 드린 고객은 마지막 만남 기록(없으면 계약일)에서 80일이 지나면 '뵐 때'.
 *     만날 약속이 잡혀 있거나 [연락했어요] 를 누른 지 2주 안이면 쉰다.
 *
 *   D-1133 같은 글을 두 번 보내지 않는다 — 안부에는 그 회사에 지금 전할 것 하나(careSay), 재계약 · 뵐 날은 몇 번째 연락인지에 맞는 말. 말한 것은 `care.said` 에 남는다.
 *
 * 규칙 계산이다 — 외부 호출 · LLM 0. 저장은 업체 기록 payload 의 `care` 하나(DB 변경 없음).
 */

import type { ClientOpsRecord } from '../types/clientOps'
import { contractStageOf } from '../types/clientOps'
import { buildClientReport, wonShort } from './clientReport'
import { subsidyLeftText, type SubsidyBook } from './subsidyIncome'
import { withActivity } from './clientOpsActivity'
import type { ContactTouch } from './recontact'
import { brand } from '../brand/brand.config'
import { localDateOf, nowDate } from '../lib/appClock'
import { koCompare } from '../lib/koCompare'
import { RENEWAL_AFTER, RENEWAL_AHEAD, addDay, renewalState, renewalText, renewalEndText } from './contractRenewal'
import { customerWho } from './customerWho'
import { publicName } from './sayName'
import { friendlyDate } from './clientOpsNextAction'
import { josa } from '../lib/josa'
import { greetWordOf, isGreetKey } from './greetMark'
import { isMeetingAppt } from './apptKind'
import { promisedSince } from './offerYear'
import { lastMetOn, metThem } from './metDays'
import { careOpen, careSay, careTimes, sumFresh, sumKey, withSaid, type CareSay } from './careSay'

export const CARE_QUIET_DAYS = 30
export const CARE_URGENT_DAYS = 60
export const CARE_ANNIVERSARY_AHEAD = 30
/** D-1113 석 달마다 뵙기로 한 고객 — 열흘쯤 먼저 날을 잡게 */
export const CARE_MEET_DAYS = 80
const CARE_MEET_REST = 14
export const CARE_ANNIVERSARY_AFTER = 7

export type CareReason = 'quiet' | 'anniversary' | 'renewal'

/** D-684 재계약 줄에서 [연락했어요] · [다음에] 를 누르면 며칠 뒤 다시 보일지 */
export const CARE_RENEWAL_SNOOZE = 7

export interface CareItem {
  clientId: string
  companyName: string
  reason: CareReason
  /** 급함 — 60일 넘게 조용 · 1주년 7일 안(지났어도) */
  urgent: boolean
  /** 마지막으로 챙긴 날 (YYYY-MM-DD) · 없으면 '' */
  lastTouch: string
  /** 마지막으로 챙긴 뒤 지난 날 수 */
  quietDays: number
  /** 무엇으로 챙겼나 — '메모' · '입금 확인' … */
  lastTouchWhat: string
  /** 1주년일 때: 그 날 · 몇 해째 · 남은 날(지났으면 음수) */
  anniversary?: { date: string; years: number; daysLeft: number }
  /** D-684 재계약일 때: 끝나는 날 · 남은 날(지났으면 음수) */
  renewal?: { endsAt: string; daysLeft: number }
  /** D-1113 석 달마다 뵙기로 한 때 — 마지막으로 만난 날(기록이 없으면 '') */
  meet?: { last: string }
  /** 한 줄 설명 */
  text: string
}

const DAY = /^\d{4}-\d{2}-\d{2}/
const dayOf = (iso: string | null | undefined) => (iso && DAY.test(iso) ? iso.slice(0, 10) : '')
/** 저장된 시각(UTC ISO) → 한국(이 기기) 날짜. 9/6 오전 8시 반 메모가 9/5 로 잡히지 않게 */
const localDay = (iso: string | null | undefined) => (iso && DAY.test(iso) ? localDateOf(iso) : '')

function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10))
  return Math.round((b - a) / 86_400_000)
}

function addDays(ymd: string, n: number): string {
  const t = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10) + n))
  return t.toISOString().slice(0, 10)
}

const ACTIVITY_WHAT: Partial<Record<ClientOpsRecord['activity'][number]['kind'], string>> = {
  service_status: '업무 진행',
  service_due: '업무 일정',
  document: '서류',
  fee_added: '수금 항목',
  fee_received: '입금 확인',
  funding_added: '지원사업',
  funding_status: '지원사업',
  contract: '계약',
  tool: '분석 · 판정',
  sales: '영업',
  care: '안부 연락',
  appt: '약속',
}

/** 마지막으로 챙긴 날과 무엇으로 챙겼는지 */
export function lastTouchOf(record: ClientOpsRecord, touch?: ContactTouch): { date: string; what: string } {
  let best = { date: '', what: '' }
  const take = (date: string, what: string) => {
    if (date && date > best.date) best = { date, what }
  }
  take(dayOf(record.care?.lastContactAt), '안부 연락')
  // D-1048 업무 일기에 적은 통화 · 미팅도 챙긴 것이다 — 오늘 통화한 고객을 '40일째 조용' 이라고 했다
  take(dayOf(touch?.talked), '통화 · 미팅')
  for (const n of record.notes_list) take(localDay(n.createdAt), '메모')
  for (const m of record.sales?.meetings ?? []) take(localDay(m.at), '미팅')
  for (const a of record.activity) {
    const what = ACTIVITY_WHAT[a.kind]
    if (what) take(localDay(a.at), what)
  }
  // D-1021 달마다 보낸 '한 일 알리기' 도 챙긴 것이다
  // D-1023 소개를 부탁한 날 · 고맙다고 인사한 날도
  for (const [k, day] of Object.entries(record.notices ?? {})) {
    const what = k.startsWith('news:') ? '한 일 알리기' : k.startsWith('refer:') ? '소개 부탁' : k.startsWith('thanks:') ? '소개 감사 인사' : k.startsWith('fin:') ? '결산 이야기' : k.startsWith('renew:') ? '재계약 제안서' : isGreetKey(k) ? greetWordOf(k) : ''
    if (what) take(dayOf(day), what)
  }
  if (!best.date) {
    // D-1017 예전 계약 고객을 오늘 옮겨 왔으면 '1년째 조용' 이 아니다 — 여기에 등록하기 전의 연락은 알 수 없으니 등록한 날부터 센다
    const signed = dayOf(record.contract.signedAt)
    const made = localDay(record.createdAt)
    if (signed && signed >= made) take(signed, '계약')
    else take(made || signed, signed ? '등록' : '계약')
  }
  return best
}

/** 계약일이 해마다 돌아오는 날 중 today 기준 가장 가까운 것(지난 7일 ~ 앞으로) — 1년이 안 됐으면 null */
export function nextAnniversary(signedAt: string, today: string): { date: string; years: number; daysLeft: number } | null {
  const s = dayOf(signedAt)
  if (!s) return null
  const mmdd = s.slice(5)
  for (const y of [+today.slice(0, 4) - 1, +today.slice(0, 4), +today.slice(0, 4) + 1]) {
    // 2/29 계약은 평년엔 2/28
    let date = `${y}-${mmdd}`
    if (mmdd === '02-29' && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) date = `${y}-02-28`
    const years = y - +s.slice(0, 4)
    if (years < 1) continue
    const daysLeft = daysBetween(today, date)
    if (daysLeft >= -CARE_ANNIVERSARY_AFTER) return { date, years, daysLeft }
  }
  return null
}

/**
 * 계약한 업체(보관 · 계약 전 · 이탈 제외 — 떠난 고객에게 재계약 · 1주년 이야기를 권하지 않는다).
 * D-212: 예전 '끝남'(completed) 업체도 넣는다 — D-157 부터 화면에는 '계약 완료' 로만 보여 대표는 계약 고객으로 아는데
 * 한 달 넘게 조용해도 · 1주년이 와도 안 떴다(D-168 할 일 업체 고르기와 같은 구멍). 끝난 고객일수록 안부가 재계약으로 이어진다.
 */
const isCareTarget = (r: ClientOpsRecord) => r.archivedAt === null && contractStageOf(r.status) !== 'pre' && r.sales?.stage !== 'lost'

/** talk: 업무 일기에서 읽은 것 — null 은 아직 못 읽은 것(만난 기록이 없다고 하지 않는다) */
export function careItemFor(record: ClientOpsRecord, today: string, talk?: ContactTouch | null): CareItem | null {
  if (!isCareTarget(record)) return null
  const snooze = dayOf(record.care?.snoozeUntil)
  if (snooze && snooze > today) return null
  const touch = lastTouchOf(record, talk ?? undefined)
  const quietDays = touch.date ? Math.max(0, daysBetween(touch.date, today)) : 0
  const base = { clientId: record.id, companyName: record.companyName, lastTouch: touch.date, lastTouchWhat: touch.what, quietDays }

  // D-684 재계약 — 끝나는 날이 30일 안(끝난 뒤 30일까지)이면 이것 하나(1주년 줄과 겹치지 않게 먼저)
  const ren = renewalState(record.contract, today)
  if (ren?.due) {
    const item: CareItem = { ...base, reason: 'renewal', urgent: ren.urgent, renewal: { endsAt: ren.endsAt, daysLeft: ren.daysLeft }, text: renewalText(ren) }
    // D-1105 재계약 제안서를 보냈다 — [연락했어요] 처럼 7일 쉬었다가 '어떻게 하기로 하셨는지' 로 다시
    const sent = dayOf(record.notices?.[`renew:${ren.endsAt}`])
    const n = careTimes(record, renName(ren.endsAt))
    // '한 번만 더 여쭙니다' 까지 드렸으면 같은 일로 더 연락하지 않는다
    if (n >= 5 && ren.daysLeft < 0) return null
    // D-1133 두 번 연락했는데 정해지지 않았으면 글보다 전화
    if (!sent) return n >= 2 ? { ...item, text: `${item.text} · ${n}번 연락드렸어요, 전화로 여쭤볼 때` } : item
    if (today < careSnoozeUntil(item, sent)) return null
    const after = careTimesAfter(record, renName(ren.endsAt), sent)
    return { ...item, text: `${md(sent)} 재계약 제안서 보냄 — ${after >= 2 ? `그 뒤 ${after}번 연락드렸어요, 전화로 여쭤볼 때` : '어떻게 하기로 하셨는지 여쭤볼 때'} · ${renewalEndText(ren)}` }
  }

  const ann = nextAnniversary(record.contract.signedAt, today)
  // D-1017 그 날보다 한 달 넘게 먼저 끝난 계약은 n주년이 아니다 — 끝난 지 두 해 된 고객에게 '벌써 함께한 지 3년' 이 나갔다(조용함 줄로만 본다)
  const over = ren && addDay(ren.endsAt, RENEWAL_AFTER) < (ann?.date ?? '')
  if (ann && !over && ann.daysLeft <= CARE_ANNIVERSARY_AHEAD) {
    const contacted = dayOf(record.care?.lastContactAt)
    const handled = contacted && contacted >= addDays(ann.date, -CARE_ANNIVERSARY_AHEAD)
    if (!handled) {
      const when = ann.daysLeft > 0 ? `${ann.daysLeft}일 남음` : ann.daysLeft === 0 ? '오늘' : `${-ann.daysLeft}일 지남`
      return {
        ...base,
        reason: 'anniversary',
        urgent: ann.daysLeft <= 7,
        anniversary: ann,
        // D-684 계약이 1주년 뒤로 한참 이어지면(2년 계약 등) 재계약 이야기는 빼고 성과 보고서만
        text: `계약 ${ann.years}주년 ${Number(ann.date.slice(5, 7))}/${Number(ann.date.slice(8, 10))}(${when}) — ${ren && ren.endsAt > addDay(ann.date, RENEWAL_AHEAD) ? '성과 보고서 드리기' : '성과 보고서 드리고 재계약 이야기'}`,
      }
    }
  }
  // D-1113 제안서에 '석 달마다 만나 뵙고 …' 라고 적어 드린 고객
  const since = talk === null ? '' : promisedSince(record, 'rh:meet', today)
  if (since) {
    const last = lastMetOn(record, today, talk?.meets)
    // 약속을 드린 날부터 센다 — 처음 계약한 날이 아니다(추가 계약에서 드린 약속이면 그 계약 날부터)
    const from = last > since ? last : since
    const gone = daysBetween(from, today)
    const booked = dayOf(record.nextActionDueDate) >= today && isMeetingAppt(record.nextAction) && metThem(record.nextAction)
    const rested = dayOf(record.care?.lastContactAt)
    // D-1133 두 번 여쭸는데 날이 안 잡혔으면 한 달에 한 번 — 글보다 전화
    const asked = careTimes(record, meetName(last))
    if (gone >= CARE_MEET_DAYS && !booked && !(rested && daysBetween(rested, today) < (asked >= 2 ? 30 : CARE_MEET_REST)))
      return { ...base, reason: 'quiet', urgent: gone > CARE_MEET_DAYS + 17, meet: { last }, text: `석 달마다 뵙기로 했어요 — ${last ? `마지막 만남 ${md(last)} · ${daysBetween(last, today)}일 전` : `약속한 ${md(since)} 뒤 ${gone}일째 만난 기록 없음`}${asked >= 2 ? ` · ${asked}번 여쭸어요, 전화로 날 잡을 때` : ''}` }
  }
  if (touch.date && quietDays >= CARE_QUIET_DAYS) {
    return {
      ...base,
      reason: 'quiet',
      urgent: quietDays >= CARE_URGENT_DAYS,
      text: `${quietDays}일째 조용 — 마지막: ${Number(touch.date.slice(5, 7))}/${Number(touch.date.slice(8, 10))} ${touch.what}`,
    }
  }
  return null
}

/** 몇 번째 연락인지 셀 때의 이름 */
const renName = (endsAt: string): string => `ren:${endsAt}`
/** 그날 뒤에 몇 번 연락했나 */
const careTimesAfter = (record: ClientOpsRecord, name: string, since: string): number => Object.entries(record.care?.said ?? {}).filter(([k, v]) => k.startsWith(`${name}#`) && v > since).length
const meetName = (last: string): string => `meet:${last || 'none'}`

/** 이번 안부 글에 담을 것 — 안부(조용함)일 때만. 줄에 '이번 글에는 …' 으로 먼저 보인다 */
export const careSayFor = (record: ClientOpsRecord, item: CareItem, today: string): CareSay | null => (item.reason === 'quiet' && !item.meet ? careSay(record, today) : null)

/** 챙길 계약 고객 — 급한 것 먼저, 그다음 1주년(가까운 순), 그다음 조용함(오래된 순) */
export function careList(records: ClientOpsRecord[], today: string, /** 업무 일기에서 읽은 업체마다 마지막 이야기(recontact.journalTouch) */ touch?: ReadonlyMap<string, ContactTouch> | null): CareItem[] {
  const items = records.map((r) => careItemFor(r, today, touch === null ? null : touch?.get(r.id))).filter((x): x is CareItem => x !== null)
  const kind = (i: CareItem) => (i.reason === 'renewal' ? 0 : i.reason === 'anniversary' ? 1 : 2)
  const score = (i: CareItem) => (i.reason === 'renewal' ? (i.renewal?.daysLeft ?? 0) : i.reason === 'anniversary' ? (i.anniversary?.daysLeft ?? 0) : -i.quietDays)
  return items.sort((a, b) => Number(b.urgent) - Number(a.urgent) || kind(a) - kind(b) || score(a) - score(b) || koCompare(a.companyName, b.companyName))
}

/** [연락했어요] — 오늘 챙긴 것으로. 미루기는 지운다. 활동 기록에 한 줄. */
export function withCareContact(record: ClientOpsRecord, today: string, at: string = nowDate().toISOString()): ClientOpsRecord {
  const said = record.care?.said
  const next: ClientOpsRecord = { ...record, care: { lastContactAt: today, ...(said ? { said } : {}) } }
  return withActivity(next, 'care', '안부 연락함', null, at)
}

/**
 * D-684 줄의 [연락했어요] — 안부 · 1주년은 오늘 챙긴 것으로 끝. 재계약은 연락만으로 끝나지 않으니 7일 뒤 다시 보인다
 * (재계약이 정해지면 [재계약했어요] — contractRenewal.withRenewal).
 */
export function withCareContactFor(record: ClientOpsRecord, item: CareItem, today: string, at: string = nowDate().toISOString(), /** 글에 넣은 고용지원금 — '그동안 함께한 일' 을 말씀드렸는지 글과 같은 셈으로 */ subsidy?: SubsidyBook): ClientOpsRecord {
  const next = withSaid(withCareContact(record, today, at), saidKeys(record, item, today, subsidy), today)
  return item.reason === 'renewal' ? withCareSnooze(next, careContactUntil(next, item, today)) : next
}

/** 이번에 말씀드린 것으로 적을 이름 */
function saidKeys(record: ClientOpsRecord, item: CareItem, today: string, subsidy?: SubsidyBook): string[] {
  const r = careReport(record, item, today, subsidy)
  const sum = sumFresh(record, today) && (worksOf(r).length || r.headline.securedBasis !== 'none' || r.headline.pendingTotal) ? [sumKey] : []
  if (item.reason === 'renewal' && item.renewal) {
    const name = renName(item.renewal.endsAt)
    return [`${name}#${careTimes(record, name) + 1}`]
  }
  if (item.meet) {
    const name = meetName(item.meet.last)
    return [`${name}#${careTimes(record, name) + 1}`]
  }
  if (item.reason !== 'quiet') return sum
  const say = careSay(record, today)
  return [...(say ? [say.key] : []), ...sum]
}

/** D-1133 재계약은 두 번 연락한 뒤부터 두 주에 한 번 — 끝나는 날 앞뒤로 주마다 같은 말씀을 드리지 않게 */
export function careContactUntil(after: ClientOpsRecord, item: CareItem, today: string): string {
  const until = careSnoozeUntil(item, today)
  if (item.reason !== 'renewal' || !item.renewal || careTimes(after, renName(item.renewal.endsAt)) < 2) return until
  const two = addDays(today, 14)
  const last = addDays(item.renewal.endsAt, RENEWAL_AFTER)
  return last < two && last > today ? last : two
}

/** 재계약 줄에서 [연락했어요] 를 누르면 언제 다시 뜨나 — 그날 정말 뜨는지 같은 함수로 본다(안 뜨면 '') */
export function careAgainOn(record: ClientOpsRecord, item: CareItem, today: string): string {
  const after = withCareContactFor(record, item, today)
  const on = dayOf(after.care?.snoozeUntil)
  return on && careItemFor(after, on)?.reason === 'renewal' ? on : ''
}

/**
 * [다음에] 를 누르면 언제까지 뺄지 — 보통 2주.
 * 1주년은 그 날이 지나 7일까지만 목록에 있으므로 그보다 늦게 미루면 그해 1주년을 통째로 놓친다 → 1주년 마지막 날까지만.
 */
export function careSnoozeUntil(item: CareItem, today: string): string {
  const twoWeeks = addDays(today, 14)
  // D-684 재계약은 7일 뒤 다시 — 끝난 뒤 30일(목록에서 빠지는 날)을 넘기지 않는다
  if (item.reason === 'renewal' && item.renewal) {
    const week = addDays(today, CARE_RENEWAL_SNOOZE)
    const last = addDays(item.renewal.endsAt, RENEWAL_AFTER)
    const until = last < week ? last : week
    return until > today ? until : addDays(today, 1)
  }
  if (item.reason !== 'anniversary' || !item.anniversary) return twoWeeks
  const last = addDays(item.anniversary.date, CARE_ANNIVERSARY_AFTER)
  const until = last < twoWeeks ? last : twoWeeks
  return until > today ? until : addDays(today, 1)
}

/** [다음에] — 정한 날까지 돌봄 목록에서 뺀다 */
export function withCareSnooze(record: ClientOpsRecord, until: string): ClientOpsRecord {
  const care = { ...(record.care ?? {}) }
  if (DAY.test(until)) care.snoozeUntil = until.slice(0, 10)
  else delete care.snoozeUntil
  return { ...record, care }
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

const careReport = (record: ClientOpsRecord, item: CareItem, today: string, subsidy?: SubsidyBook) => buildClientReport(record, today, item.reason === 'anniversary' ? 'last12' : 'contract', undefined, subsidy)

/** 문구의 '자금 확보' 에 넣지 못한 고용지원금 — 복사한 사람에게만 알린다(문구에는 없다) */
export function careLeftText(record: ClientOpsRecord, item: CareItem, today: string, subsidy?: SubsidyBook): string {
  if (!subsidy) return ''
  const r = careReport(record, item, today, subsidy)
  return subsidyLeftText(subsidy, r.subsidyOverlap, r.subsidyShort)
}

/** '그동안 함께한 일' 에 적을 업무 이름 — 문자 알림에 뜨면 곤란한 일(가지급금 · 명의신탁)은 이름을 부르지 않는다 */
const worksOf = (report: ReturnType<typeof careReport>): string[] => report.done.map((d) => publicName(d.label)).filter(Boolean).slice(-3)

/** 안부 카톡 문구 — 고객이 봐도 되는 것만(성과 보고서와 같은 규칙) */
export function careMessage(record: ClientOpsRecord, item: CareItem, today: string, sender?: string, subsidy?: SubsidyBook): string {
  const who = customerWho(record, `${record.companyName} 담당자님`)
  // D-162: 보내는 사람 — 주지 않으면 대표(지금처럼). Pilot 화면은 자기 이름을 넘긴다
  const me = sender?.trim() || `${brand.brandNameKo} ${brand.ownerName} ${brand.ownerTitle}`
  const r = careReport(record, item, today, subsidy)
  const say = careSayFor(record, item, today)
  const lines = [`안녕하세요, ${who}. ${me}입니다.`]
  const thanks = (endsAt: string, left: number) => `함께한 계약이 ${md(endsAt)}에 마무리${left >= 0 ? '됩니다' : '되었습니다'}.`
  if (item.reason === 'renewal' && item.renewal) {
    const { endsAt, daysLeft } = item.renewal
    const times = careTimes(record, renName(endsAt))
    const offered = dayOf(record.notices?.[`renew:${endsAt}`])
    // D-1105 제안서를 드린 뒤 — 다시 30분을 청하지 않고 그 제안서를 여쭙는다
    const after = offered ? careTimesAfter(record, renName(endsAt), offered) : 0
    if (offered && after === 0) return [lines[0], `${md(offered)}에 보내 드린 재계약 제안서는 살펴보셨는지 여쭙니다.`, '궁금하신 점이나 바꾸고 싶으신 것이 있으시면 편하게 말씀해 주세요. 감사합니다.'].join('\n')
    if (offered && after === 1) return [lines[0], '보내 드린 재계약 제안서로 다시 연락드립니다.', '기간이나 금액, 해 드릴 일 가운데 바꾸고 싶으신 것을 말씀해 주시면 맞춰서 다시 보내 드리겠습니다. 정하실 날이 따로 있으시면 그날만 알려 주셔도 됩니다. 감사합니다.'].join('\n')
    if (!offered && times === 1) return [lines[0], `지난번에 말씀드린 다음 계약 이야기로 다시 연락드립니다. ${thanks(endsAt, daysLeft)}`, '이번 주나 다음 주 가운데 30분 되시는 날을 알려 주시면 맞추겠습니다. 감사합니다.'].join('\n')
    if (times >= 4) return [lines[0], `${md(endsAt)}에 ${daysLeft < 0 ? '마무리된' : '마무리되는'} 계약 일로 한 번만 더 여쭙니다.`, '이어 가지 않으셔도 괜찮습니다. 그동안의 자료를 정리해 드릴지만 알려 주세요. 감사합니다.'].join('\n')
    if (times === 3) return [lines[0], `${md(endsAt)}에 ${daysLeft < 0 ? '마무리된 계약 뒤의 일로' : '마무리되는 계약 일로'} 다시 여쭙니다.`, '아직 정하지 못하셨으면 걸리시는 점이 무엇인지만 알려 주세요. 기간이나 범위를 줄여 이어 가는 것도 같이 생각해 보겠습니다. 감사합니다.'].join('\n')
    if (times === 2 || offered) return [lines[0], `${thanks(endsAt, daysLeft)} 다음 계약은 어떻게 하실지 여쭙니다.`, '이어서 하시면 그대로 준비하고, 여기까지 하시면 그동안의 자료를 정리해 드리겠습니다. 편하게 말씀해 주세요. 감사합니다.'].join('\n')
    lines.push(`${thanks(endsAt, daysLeft)} 그동안 믿고 맡겨 주셔서 감사합니다.`)
  } else if (item.reason === 'anniversary' && item.anniversary) {
    lines.push(`벌써 함께한 지 ${item.anniversary.years}년이 ${item.anniversary.daysLeft > 0 ? '되어 갑니다' : '되었습니다'}. 늘 믿고 맡겨 주셔서 감사합니다.`)
  } else if (item.meet) {
    const asked = careTimes(record, meetName(item.meet.last))
    if (asked >= 2 && asked % 3 === 2) return [lines[0], '뵙고 달라진 것을 함께 확인하기로 한 일로 연락드립니다.', '많이 바쁘시면 10분 통화로 먼저 여쭈어도 괜찮습니다. 통화 편하신 때를 알려 주시면 전화드리겠습니다. 감사합니다.'].join('\n')
    if (asked >= 2 && asked % 3 === 1) return [lines[0], '그동안 회사에 달라진 것이 있으신지 뵙고 여쭙고 싶어 연락드립니다.', '직원이나 새로 계획하시는 일 가운데 먼저 볼 것이 있으시면 한 가지만 알려 주세요. 준비해서 찾아뵙겠습니다. 편하신 날도 같이 알려 주시면 맞추겠습니다. 감사합니다.'].join('\n')
    // 달이 거의 끝났으면 '이달 안' 이라고 하지 않는다
    if (asked >= 2) return [lines[0], Number(today.slice(8, 10)) > 20 ? '이번 달은 바쁘신 것 같아 뵙는 날을 다음 달로 적어 두겠습니다.' : `${Number(today.slice(5, 7))}월 안에 뵙기 어려우시면 다음 달로 적어 두겠습니다.`, '언제쯤이 좋으실지만 알려 주세요. 오래 걸리지 않게 준비해서 찾아뵙겠습니다. 감사합니다.'].join('\n')
    if (asked > 0) return [lines[0], '지난번에 말씀드린 뵐 날을 다시 여쭙니다.', '이번 주나 다음 주 가운데 편하신 날을 알려 주시면 맞추겠습니다. 감사합니다.'].join('\n')
    lines.push('석 달에 한 번 뵙고 달라진 것을 함께 확인하기로 한 때가 되어 연락드립니다.')
  } else {
    lines.push(careOpen(today))
  }
  const quiet = item.reason === 'quiet' && !item.meet
  const done: string[] = []
  if (r.headline.securedBasis !== 'none') done.push(`${r.headline.securedBasis === 'executed' ? '자금 확보' : r.headline.selectedWord} ${wonShort(r.headline.securedTotal)}`)
  if (r.headline.pendingTotal) done.push(`${r.headline.selectedWord} ${wonShort(r.headline.pendingTotal)}`)
  const works = worksOf(r)
  // 마친 일을 따로 여쭙는 글에는 그 이름을 또 늘어놓지 않는다
  if (works.length && !(quiet && say?.key.startsWith('done:'))) done.push(works.join(' · '))
  // D-1133 안부에서는 다섯 달에 한 번만 — 달마다 같은 줄이 되지 않게
  if (done.length && (!quiet || sumFresh(record, today))) lines.push(`${item.reason === 'anniversary' ? '지난 1년' : '그동안'} 함께한 일은 ${done.join(', ')}입니다.`)
  // D-1059 신청 마감 · 결과 발표만 — 업무 목표일 · 서류 유효기간은 우리가 챙길 일이라 안부에 적지 않는다
  const next = r.next.find((x) => /(?:신청 마감|결과 발표)$/.test(x.text))
  if (next) lines.push(`${friendlyDate(next.date)} ${josa(next.text, '을/를')} 챙기고 있습니다.`)
  if (quiet && say) lines.push(say.text)
  lines.push(
    item.reason === 'renewal'
      ? '그동안의 성과를 한 장으로 정리해 드리고, 다음 계약 기간에 이어서 챙길 것도 말씀드리고 싶습니다. 편하신 때 30분 뵐 수 있을까요?'
      : item.reason === 'anniversary'
        ? '그동안의 성과를 한 장으로 정리해 드리고, 앞으로 1년 챙길 것도 함께 말씀드리고 싶습니다. 편하신 때 30분 뵐 수 있을까요?'
        : item.meet
          ? '편하신 때 30분 뵐 수 있을까요? 되시는 날을 알려 주시면 맞추겠습니다.'
          : say?.ask
            ? '편하실 때 답장 한 줄만 주세요. 감사합니다.'
            : '필요하신 것 있으시면 편하게 말씀 주세요. 감사합니다.',
  )
  return lines.join('\n')
}
