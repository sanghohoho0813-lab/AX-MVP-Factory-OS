/**
 * D-1138 만날 날 여쭙기 — 내 일정에서 비어 있는 때 셋을 골라 번호 붙인 한 통으로 여쭙고, 고객이 고른 번호를 누르면 그날이 다음 약속이 된다.
 *
 * 예전에는 고객 글이 '편하신 때를 알려 주세요' 로 끝나 몇 번을 주고받아야 날이 잡혔고, 여러 분께 여쭙다 보면 같은 때를 두 분께 말하기도 했다.
 *  - 고르는 것: 평일 일하는 때만 · 쉬는 날과 휴가 · 출장 적은 날은 뺌 · 시각을 적은 할 일과 업체 약속(오가는 시간까지)은 뺌 · 다른 고객께 여쭙고 답을 기다리는 때도 뺌.
 *    찾아뵙는 약속이면 그 근처에 이미 가는 날을 먼저(가는 김에 — services/nearby 와 같은 시 · 군 · 구 읽기 · 그 까닭은 내 화면에만).
 *  - 여쭌 것은 보낸 안내의 열쇠 하나에 다 담는다(`slots:<여쭌 날>@<몇 번째.><무엇>.<때+때+때>`) — 새 칸 0 · 되돌리기는 있던 [보냈어요] 되돌리기 그대로.
 *  - 고객 글에는 날과 시각만 — 왜 그날인지 · 다른 고객 이름은 쓰지 않는다. 시간이 얼마나 걸리는지 지어내지 않는다.
 * 보내는 것은 사람이다. 규칙 계산이다.
 */
import type { JournalEntry } from '../types/bridge'
import type { ClientOpsRecord } from '../types/clientOps'
import { josa } from '../lib/josa'
import { apptName, isCallAppt, isMeetingAppt, suggestsFirstMeeting } from './apptKind'
import { addDaysLocal, friendlyDate, joinNextTime, splitNextTime, withNextAction } from './clientOpsNextAction'
import { customerWho as noticeWho } from './customerWho'
import { SLOT_MIN, WORK_FROM, WORK_TO, holidayOn, slotsOn } from './freeTime'
import { goKindOf } from './goOut'
import { MISS_CALL_LOG, MISS_MEET_LOG } from './missed'
import { areaOf, nearLevel, visitArea } from './nearby'
import { clockLabel, meetClock } from './notify/notifyPlan'
import { localDateOf } from '../lib/appClock'
import type { OutboundNotice } from './outbound'

const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

/* ------------------------------------------------------------------ */
/* 꼴                                                                    */
/* ------------------------------------------------------------------ */

/** v 찾아뵙기 · m 만나기(내 사무실 · 화상 · 그 밖) · c 통화 */
export type SlotKind = 'v' | 'm' | 'c'
export const SLOT_KINDS: readonly { key: SlotKind; label: string; appt: string }[] = [
  { key: 'v', label: '찾아뵙기', appt: '방문' },
  { key: 'm', label: '만나기', appt: '미팅' },
  { key: 'c', label: '통화', appt: '통화' },
]
export const apptOf = (kind: SlotKind): string => SLOT_KINDS.find((k) => k.key === kind)?.appt ?? '미팅'

export interface Slot {
  date: string
  /** 하루 안의 분 */
  at: number
}
export const MAX_SLOTS = 3
export const slotKey = (s: Slot): string => `${s.date.slice(2).replace(/-/g, '')}${String(Math.floor(s.at / 60)).padStart(2, '0')}${String(s.at % 60).padStart(2, '0')}`
const slotOfKey = (k: string): Slot | null => {
  const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(k)
  if (!m) return null
  const date = `20${m[1]}-${m[2]}-${m[3]}`
  const at = Number(m[4]) * 60 + Number(m[5])
  return at < 1440 && Number(m[5]) < 60 && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date ? { date, at } : null
}
/** '오후 2시 반' — 다음 약속 '몇 시에' 칸과 같은 꼴 */
export const slotTime = (at: number): string => clockLabel(at).replace(/ 30분$/, ' 반')
/** '1월 6일(수) 오전 10시' */
export const slotText = (s: Slot): string => `${friendlyDate(s.date)} ${slotTime(s.at)}`
const before = (a: Slot, b: Slot): number => a.date.localeCompare(b.date) || a.at - b.at
export const sameSlot = (a: Slot, b: Slot): boolean => a.date === b.date && a.at === b.at

/* ------------------------------------------------------------------ */
/* 여쭌 것                                                               */
/* ------------------------------------------------------------------ */

const KEY_RE = /^slots:(\d{4}-\d{2}-\d{2})@(?:(\d{1,2})\.)?([vmc])\.(\d{10}(?:\+\d{10}){0,2})(?:~(\d{6}))?$/

export interface SlotsAsked {
  id: string
  /** 여쭌 날 */
  on: string
  /** 마지막으로 보낸 날 */
  last: string
  kind: SlotKind
  slots: Slot[]
  /** 여쭐 때 이미 적혀 있던 약속의 날 — 그 약속을 옮기려고 여쭌 것이면 그것으로 '정해졌다' 고 하지 않는다 */
  had: string
  /** 창에서 고르셨거나 그만 기다리기로 했다 */
  closed: boolean
  /** 창에서 고르지 않았지만 그 뒤 약속이 적혔거나 이미 만났다 */
  settled: boolean
  /** 답 없이 이어서 여쭌 횟수(이번까지) */
  times: number
}
export const SLOTS_KEEP = 45
const closeKey = (id: string): string => `got:${id}`

/** 만나거나 통화하는 약속인가 — '견적서 검토 · 서류 보내기' 같은 내 할 일은 날이 정해진 것이 아니다 */
const isAppt = (text: string): boolean => isMeetingAppt(text) || isCallAppt(text)
type Log = ClientOpsRecord['activity'][number]
/** 그 줄이 '만날 날이 정해졌다 · 이미 만나거나 통화했다' 는 기록인가 */
function settledBy(e: Log, on: string): boolean {
  if (e.kind === 'appt') return /— 했어요$/.test(e.text) && isAppt(apptName(e.text.replace(/^약속 · (?:\d{1,2}\/\d{1,2} )?/, '').replace(/ — 했어요$/, '')))
  const m = /^다음 할 일 · (.+) · (\d{4}-\d{2}-\d{2})$/.exec(e.text)
  return m ? m[2] >= on && isAppt(m[1]) : /^약속 옮김 · /.test(e.text)
}
/** 여쭌 글을 보냈다고 적은 줄의 자리(새것이 앞) — 오래되어 없으면 그날로 어림한다 */
const askedAt = (acts: readonly Log[], a: { id: string; last: string }): number => {
  const i = acts.findIndex((e) => e.sent?.notices?.some(([k]) => k === a.id))
  if (i >= 0) return i
  const j = acts.findIndex((e) => localDateOf(e.at) <= a.last)
  return j < 0 ? acts.length : j
}

/**
 * 여쭌 뒤에 날이 정해졌나 — 창에서 고르지 않고 [정하기] · 말 · 카톡 대화로 적었어도, 이미 만나고 왔어도 끝난 것이다.
 * 전부터 있던 약속(`had`)을 옮기려고 여쭌 것이면 아직 기다린다 · 그 뒤 전화를 안 받으셔서 적은 '다시 걸 날' 도 정해진 날이 아니다.
 */
function settledAfter(record: Pick<ClientOpsRecord, 'activity' | 'nextAction' | 'nextActionDueDate'>, a: { id: string; on: string; last: string; had: string }): boolean {
  const acts = record.activity ?? []
  const later = acts.slice(0, askedAt(acts, a))
  if (later.some((e) => settledBy(e, a.on))) return true
  if (later.some((e) => e.text.startsWith(`${MISS_CALL_LOG} · `) || e.text.startsWith(`${MISS_MEET_LOG} · `))) return false
  const text = (record.nextAction ?? '').trim()
  const due = record.nextActionDueDate ?? ''
  return !!text && isAppt(text) && due >= a.on && due !== a.had
}

/** 가장 최근에 여쭌 것 — 한 달 반이 지난 것은 잊는다 */
export function lastSlotsAsked(record: Pick<ClientOpsRecord, 'notices' | 'decided' | 'activity' | 'nextAction' | 'nextActionDueDate'>, today: string): SlotsAsked | null {
  const all: (Omit<SlotsAsked, 'times' | 'settled'> & { nth: number })[] = []
  for (const [id, last] of Object.entries(record.notices ?? {})) {
    const m = KEY_RE.exec(id)
    if (!m || addDaysLocal(last, SLOTS_KEEP) < today) continue
    const slots = m[4].split('+').map(slotOfKey).filter((s): s is Slot => !!s)
    if (slots.length) all.push({ id, on: m[1], last, kind: m[3] as SlotKind, slots, nth: Number(m[2] ?? 1), had: m[5] ? `20${m[5].slice(0, 2)}-${m[5].slice(2, 4)}-${m[5].slice(4)}` : '', closed: !!record.decided?.[closeKey(id)] })
  }
  if (!all.length) return null
  all.sort((a, b) => b.on.localeCompare(a.on) || b.nth - a.nth)
  const [{ nth: _nth, ...top }] = all
  const acts = record.activity ?? []
  // 그 사이 날이 정해졌거나 만났으면 그 앞의 것은 '답이 없던' 것이 아니다
  const cut = all.findIndex((a, i) => a.closed || (i > 0 && acts.slice(askedAt(acts, all[i - 1]) + 1, askedAt(acts, a)).some((e) => settledBy(e, a.on))))
  return { ...top, settled: !top.closed && settledAfter(record, top), times: Math.max(1, cut < 0 ? all.length : cut) }
}

/** 아직 고를 수 있는 때 — 처음 보낸 번호 그대로(지난 때도 줄은 남긴다) */
export const slotRows = (asked: SlotsAsked, today: string, nowMin: number): { no: number; slot: Slot; past: boolean }[] =>
  asked.slots.map((slot, i) => ({ no: i + 1, slot, past: slot.date < today || (slot.date === today && slot.at <= nowMin) }))

/** 여쭌 때가 모두 지나고도 이만큼이면 더 기다리지 않는다 — '다음 약속이 없어요' 로 돌아간다 */
const SLOTS_STALE = 14
/** 답을 기다리는 중인가 */
export function slotsWaiting(record: ClientOpsRecord, today: string): SlotsAsked | null {
  if (record.archivedAt || record.sales?.stage === 'lost') return null
  const asked = lastSlotsAsked(record, today)
  if (!asked || asked.closed || asked.settled) return null
  const end = asked.slots.reduce((m, s) => (s.date > m ? s.date : m), '')
  return addDaysLocal(end, SLOTS_STALE) < today ? null : asked
}

/** 업체 화면 '다음 약속' 칸의 한 줄 — '1/5에 만날 날을 여쭸어요 · 2일째' */
export function slotsAskedLine(record: ClientOpsRecord, today: string): string {
  const a = slotsWaiting(record, today)
  if (!a) return ''
  const days = daysBetween(a.last, today)
  return `${Number(a.last.slice(5, 7))}/${Number(a.last.slice(8))}에 ${a.kind === 'c' ? '통화할' : '만날'} 날을 여쭸어요${days > 0 ? ` · ${days}일째` : ''}`
}

/** 여쭌 지 이틀 — 확인할 것에 한 줄(남은 때가 하나도 없으면 바로). 세 번 여쭸으면 글보다 전화 */
export const SLOTS_WAIT = 2
export function slotsDue(record: ClientOpsRecord, today: string, nowMin = 0): { asked: SlotsAsked; left: number; call: boolean } | null {
  const asked = slotsWaiting(record, today)
  if (!asked) return null
  const left = slotRows(asked, today, nowMin).filter((r) => !r.past).length
  if (left > 0 && addDaysLocal(asked.last, SLOTS_WAIT) > today) return null
  return { asked, left, call: asked.times >= 3 }
}

/**
 * 확인할 것 한 줄의 열쇠 — [아직] 이라고 답하면 사흘 뒤 새 열쇠로 다시 묻고, 여쭌 때가 모두 지나면 따로 한 번 더 묻는다.
 * 물을 때가 아니면 ''.
 */
export function slotsAskId(due: { asked: SlotsAsked; left: number }, answered: Readonly<Record<string, { at: string }>>, today: string): string {
  const base = `ask:slots:${due.asked.last}`
  if (!due.left) return answered[`${base}:past`] ? '' : `${base}:past`
  for (let k = 1; k <= 9; k += 1) {
    const id = k === 1 ? base : `${base}:${k}`
    const prev = answered[id]
    if (!prev) return id
    if (daysBetween(localDateOf(prev.at), today) < 3) return ''
  }
  return ''
}

/** 그만 기다리기 · 날이 정해짐 */
export const withSlotsClosed = (record: ClientOpsRecord, id: string, a: 'yes' | 'no', at: string): ClientOpsRecord => ({ ...record, decided: { ...(record.decided ?? {}), [closeKey(id)]: { a, at } } })

/** 고른 때 → 다음 약속(잠재고객의 첫 만남이면 '1차 미팅 예정' 으로 — 다음 약속 칸과 같은 규칙) */
export function withSlotPicked(record: ClientOpsRecord, asked: SlotsAsked | null, kind: SlotKind, slot: Slot, at: string): ClientOpsRecord {
  const text = joinNextTime(apptOf(kind), slotTime(slot.at))
  const first = suggestsFirstMeeting(record, text, slot.date)
  const next = withNextAction(record, text, slot.date, { moveToM1: first, at })
  return asked ? withSlotsClosed(next, asked.id, 'yes', at) : next
}

/* ------------------------------------------------------------------ */
/* 빈 때 고르기                                                           */
/* ------------------------------------------------------------------ */

export interface SlotWorld {
  entries: readonly JournalEntry[]
  clients: readonly ClientOpsRecord[]
  /** 일정에 적은 쉬는 날(날짜 → 이름) */
  offDays?: ReadonlyMap<string, string>
  today: string
  nowMin: number
}

/**
 * 그날은 다른 분을 만나기 어렵다고 적어 둔 일 — 시각이 적혀 있어도('오전 7시 KTX 부산 출장') 하루를 비운다.
 * 비어 있는데 안 내미는 것은 [고치기] 로 고르면 되지만, 안 비어 있는 때를 고객께 말하면 되돌리기 어렵다.
 */
const AWAY = /휴가|연차|월차|반차|출장|외근|휴무|예비군|민방위|워크숍|종일|\d\s*박(?!람|스)|여행(?!사|업)|비행기|공항|항공편|KTX|SRT|박람회|전시회|컨퍼런스|골프(?!웨어|존|용품|공|채)|라운딩|연수(?!구|원|동)|입원|수술|건강\s*검진/i
/** 그 말이 바로 붙은 사무 일('연차수당 계산 · 출장비 정산 · KTX 표 예매 · 워크숍 장소 알아보기') — 자리를 비우는 것이 아니다. 쉼표 · 괄호 뒤의 일은 보지 않는다 */
const AWAY_DESK =
  /(?:휴가|연차|월차|반차|출장|외근|워크숍|여행|비행기|공항|항공편|KTX|SRT|박람회|전시회|컨퍼런스|골프|연수)\s*(?:비|경비|철|수당|표|티켓|예매|예약|숙소|호텔|장소|일정\s*(?:잡|정리|확인|조율|협의|공유)|계획|신청|접수|보고|결과|규정|계산|대장|정산|자료|준비|품의|신고|관리|촉진|잔여|현황|안내|기록|참가\s*(?:신청|접수|모집|기업|업체)|모집|지원|대행)/gi
/** 시각 없이 적은 것 가운데 사람을 만나러 가는 일이 아닌 것('미팅 자료 만들기 · 방문 일정 잡기') */
const DESK = /자료|준비|정리|잡기|작성|보내|쓰기|만들|예약|신청|결과|보고서|연락|확인|입금|등록/
/** 오가는 시간 — 얼마나 걸리는지는 모르므로 한 시간씩 비워 둔다 */
const ROAD = 60
const GOING = /방문|미팅|외근|출장|찾아|뵙|면담|실사|세미나|교육|행사|병원|회의|상담|발표|심사/

/** 그 일이 걸친 날들 — '2박 3일 제주 · 부산 출장 1/6~1/8 · 6~8일 휴가 · 3일간' (안 적었으면 그날 하루) */
export function awayDays(text: string, due: string): [string, string] {
  const ymd = (m: number, d: number): string => {
    const y = Number(due.slice(0, 4))
    const near = [y - 1, y, y + 1].map((v) => `${v}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`).sort((a, b) => Math.abs(daysBetween(due, a)) - Math.abs(daysBetween(due, b)))[0]
    return near
  }
  const ok = (a: string, b: string): boolean => !Number.isNaN(Date.parse(a)) && !Number.isNaN(Date.parse(b)) && a <= b && daysBetween(a, b) <= 31
  const r = /(\d{1,2})\s*(?:\/|\.|월)\s*(\d{1,2})\s*일?\s*(?:\([월화수목금토일]\)\s*)?(?:부터|[~∼–-])\s*(?:(\d{1,2})\s*(?:\/|\.|월)\s*)?(\d{1,2})(?!\s*시|\d|:)/.exec(text)
  if (r) {
    const a = ymd(Number(r[1]), Number(r[2]))
    const b = ymd(Number(r[3] ?? r[1]), Number(r[4]))
    if (ok(a, b)) return [a, b]
  }
  const s = /(\d{1,2})\s*일?\s*(?:부터|[~∼–-])\s*(\d{1,2})\s*일/.exec(text)
  if (s) {
    const m = Number(due.slice(5, 7))
    const a = ymd(m, Number(s[1]))
    const b = ymd(m, Number(s[2]))
    if (ok(a, b)) return [a, b]
  }
  const n = /(\d{1,2})\s*박(?!람)/.exec(text)
  const l = /(\d{1,2})\s*일\s*(?:간|동안)/.exec(text)
  // '휴가 이틀 · 1/12부터 사흘 출장 · 부산 출장 3일' — '출장 12일' 처럼 적힌 날과 같은 수는 날짜다
  const w = /(이틀|사흘|나흘|닷새|엿새|이레|열흘)/.exec(text)
  const tail = /(?:휴가|연차|출장|여행|연수|입원|워크숍)\s*(\d{1,2})\s*일(?!\s*\d|까지|부터|[월화수목금토일(])/.exec(text)
  const long = tail && Number(tail[1]) <= 14 && Number(tail[1]) !== Number(due.slice(8)) ? Number(tail[1]) - 1 : 0
  const more = n ? Number(n[1]) : l ? Number(l[1]) - 1 : w ? { 이틀: 1, 사흘: 2, 나흘: 3, 닷새: 4, 엿새: 5, 이레: 6, 열흘: 9 }[w[1] as '이틀'] : long ? long : /일주일|한\s*주\s*(?:내내|동안)/.test(text) ? 6 : 0
  return [due, more > 0 && more <= 31 ? addDaysLocal(due, more) : due]
}

interface Busy {
  from: number
  to: number
  /** 적힌 그대로(내 화면에만) */
  text: string
}

/** 그날 잡힌 것 — 나가는 일은 앞뒤로 한 시간씩 더 */
function busyOn(d: string, w: SlotWorld, selfId: string, kind: SlotKind): Busy[] {
  const others = w.clients.filter((c) => c.id !== selfId)
  const name = new Map(others.map((c) => [c.id, c.companyName]))
  const pad = (text: string): number => (kind === 'v' || GOING.test(text) ? ROAD : 0)
  const day = slotsOn(d, w.entries, others, w.today, name)
  const mine = day.timed.map((s) => ({ from: s.at - pad(s.text), to: s.end + pad(s.text), text: s.text }))
  // '정오 · 점심 약속' — 시각을 안 적어도 낮 12시 무렵이다
  for (const x of day.loose) if (/정오|점심/.test(x.text) && !DESK.test(x.text)) mine.push({ from: 720 - ROAD, to: 780 + ROAD, text: x.text })
  const asked = others.flatMap((c) => {
    const a = slotsWaiting(c, w.today)
    return a ? a.slots.filter((s) => s.date === d).map((s) => ({ from: s.at - (a.kind === 'v' ? ROAD : 0), to: s.at + SLOT_MIN + (a.kind === 'v' ? ROAD : 0), text: `${c.companyName || '다른 고객'}에 여쭌 때` })) : []
  })
  return [...mine, ...asked]
}

/** 몇 시인지 안 적은 만나는 일이 있는 날 — 비었는지 알 수 없다(저절로는 맨 나중에만 고르고, 고르면 그렇다고 보여 준다) */
function looseWhy(d: string, w: SlotWorld, selfId: string): string {
  const others = w.clients.filter((c) => c.id !== selfId)
  const hit = slotsOn(d, w.entries, others, w.today, new Map(), false).loose.find((x) => (x.clientId ? isMeetingAppt(x.text) && !isCallAppt(x.text) : GOING.test(x.text.replace(AWAY_DESK, ' ')) && !DESK.test(x.text)))
  if (!hit) return ''
  const who = hit.clientId ? `${others.find((c) => c.id === hit.clientId)?.companyName ?? ''} ` : ''
  return `몇 시인지 안 적은 일정('${`${who}${hit.text}`.trim().slice(0, 24)}')이 있는 날이에요`
}

/** 그날 하루를 비워야 하는 까닭 — 없으면 '' */
function dayOffWhy(d: string, w: SlotWorld, selfId: string): string {
  const off = w.offDays?.get(d) ?? holidayOn(d)
  if (off) return `쉬는 날(${off})이에요`
  const dow = new Date(`${d}T00:00:00Z`).getUTCDay()
  if (dow === 0 || dow === 6) return `${dow === 0 ? '일' : '토'}요일이에요`
  const names = w.clients.map((c) => c.companyName.replace(/\s*(?:\(주\)|㈜|주식회사|\(유\)|유한회사)\s*/g, '').trim()).filter((n) => n.length >= 3)
  const covers = (text: string, due: string): boolean => {
    if (!due || Math.abs(daysBetween(due, d)) > 31) return false
    // 업체 이름 속의 '여행 · 골프' 는 빼고 본다('한빛여행 계약서 검토')
    const left = names.reduce((t, n) => t.split(n).join(' '), text).replace(AWAY_DESK, ' ')
    if (!AWAY.test(left)) return false
    const [a, b] = awayDays(text, due)
    return a <= d && d <= b
  }
  const away = w.entries.find((e) => e.entryType === 'follow_up' && !e.completed && covers(e.content, e.dueDate ?? ''))
  if (away) return `'${away.content.slice(0, 20)}' 일정이 있는 날이에요`
  const trip = w.clients.find((c) => c.id !== selfId && !c.archivedAt && covers(c.nextAction ?? '', c.nextActionDueDate ?? ''))
  return trip ? `'${`${trip.companyName} ${trip.nextAction}`.slice(0, 24)}' 일정이 있는 날이에요` : ''
}

/** 이 때가 왜 걸리는지 — 내 화면에만. 없으면 '' */
export function clashOf(slot: Slot, kind: SlotKind, w: SlotWorld, selfId: string): string {
  if (slot.date < w.today || (slot.date === w.today && slot.at <= w.nowMin)) return '이미 지난 때예요'
  const off = dayOffWhy(slot.date, w, selfId)
  if (off) return off
  const hit = busyOn(slot.date, w, selfId, kind).find((b) => b.from < slot.at + SLOT_MIN && b.to > slot.at)
  if (hit) return `'${hit.text.slice(0, 30)}' 일정과 겹치거나 가까워요`
  return looseWhy(slot.date, w, selfId)
}

const HOURS: Record<SlotKind, readonly number[]> = { v: [600, 840, 960, 660, 900], m: [600, 840, 960, 660, 900], c: [600, 840, 960, 660, 900, 1020] }

export interface SlotPick extends Slot {
  /** 그 근처에 이미 가는 날 — 어디(내 화면에만) */
  near?: string
}

/** 고를 수 있는 때를 좋은 차례로 — 화면의 [다른 때] 도 이 목록에서 다음 것을 낸다 */
export function slotChoices(record: ClientOpsRecord, kind: SlotKind, w: SlotWorld, days = 21): SlotPick[] {
  const area = kind === 'v' ? areaOf(record.businessAddress ?? '') : null
  const going = (d: string): { at: number; where: string } | null => {
    if (!area) return null
    for (const c of w.clients) {
      if (c.id === record.id || c.archivedAt || c.nextActionDueDate !== d || goKindOf(c.nextAction) !== 'visit' || nearLevel(area, visitArea(c)) === 0) continue
      const m = meetClock(c.nextAction)
      return { at: m ? m.clock : -1, where: c.companyName }
    }
    return null
  }
  // 통화는 내일부터 · 만나는 일은 준비할 틈을 두고 모레부터
  const start = addDaysLocal(w.today, kind === 'c' ? 1 : 2)
  const near: SlotPick[] = []
  const rest: SlotPick[][] = []
  /** 몇 시인지 모르는 일정이 있는 날 — 다른 날이 모자랄 때만 */
  const last: SlotPick[] = []
  for (let i = 0; i < days; i += 1) {
    const d = addDaysLocal(start, i)
    if (dayOffWhy(d, w, record.id)) continue
    const busy = busyOn(d, w, record.id, kind)
    const free = HOURS[kind].filter((at) => at >= WORK_FROM && at + SLOT_MIN <= WORK_TO && !busy.some((b) => b.from < at + SLOT_MIN && b.to > at))
    if (!free.length) continue
    if (looseWhy(d, w, record.id)) {
      last.push(...free.map((at) => ({ date: d, at })))
      continue
    }
    const by = going(d)
    if (by) {
      // 그 방문에 가장 가까운 때부터
      const close = by.at < 0 ? free : free.slice().sort((a, b) => Math.abs(a - by.at) - Math.abs(b - by.at))
      near.push({ date: d, at: close[0], near: by.where })
      rest.push(close.slice(1).map((at) => ({ date: d, at, near: by.where })))
      continue
    }
    // 날마다 오전 · 오후가 번갈아 앞에 오게
    const morningFirst = rest.length % 2 === 0
    const order = free.slice().sort((a, b) => Number(a >= 720) - Number(b >= 720) || HOURS[kind].indexOf(a) - HOURS[kind].indexOf(b))
    const lead = morningFirst ? order : [...order.filter((x) => x >= 720), ...order.filter((x) => x < 720)]
    rest.push(lead.map((at) => ({ date: d, at })))
  }
  const out: SlotPick[] = near.slice(0, 2)
  const taken = new Set(out.map((s) => s.date))
  // 날마다 하나씩 먼저, 그다음 같은 날의 다른 때
  const depth = Math.max(0, ...rest.map((r) => r.length))
  for (let k = 0; k < depth; k += 1) for (const day of rest) if (day[k] && !(k === 0 && taken.has(day[k].date))) out.push(day[k])
  for (const n of near.slice(2)) out.push(n)
  for (const day of rest) if (day[0] && taken.has(day[0].date)) out.push(day[0])
  return [...out, ...last].filter((s, i, all) => all.findIndex((x) => sameSlot(x, s)) === i)
}

/** 처음 채워 둘 셋 — 다시 여쭐 때는 아직 남은 때를 먼저 지키고 모자란 만큼만 */
export function pickSlots(record: ClientOpsRecord, kind: SlotKind, w: SlotWorld, keep: readonly Slot[] = []): SlotPick[] {
  const held: SlotPick[] = keep.filter((s) => !clashOf(s, kind, w, record.id)).slice(0, MAX_SLOTS)
  const out = [...held]
  for (const c of slotChoices(record, kind, w)) {
    if (out.length >= MAX_SLOTS) break
    if (!out.some((s) => sameSlot(s, c))) out.push(c)
  }
  return out.sort(before)
}

/* ------------------------------------------------------------------ */
/* 글                                                                    */
/* ------------------------------------------------------------------ */

const ASK_LINE: Record<SlotKind, string> = {
  v: '찾아뵙고 말씀 나누고 싶어 제가 갈 수 있는 때를 적어 드립니다.',
  m: '만나서 말씀 나누고 싶어 제가 비어 있는 때를 적어 드립니다.',
  c: '통화로 말씀 나누고 싶어 제가 비어 있는 때를 적어 드립니다.',
}
const AGAIN_LINE: Record<SlotKind, string> = {
  v: '찾아뵐 날을 정하려고 다시 여쭙니다. 지금 제가 갈 수 있는 때입니다.',
  m: '뵐 날을 정하려고 다시 여쭙니다. 지금 제가 비어 있는 때입니다.',
  c: '통화할 때를 정하려고 다시 여쭙니다. 지금 제가 비어 있는 때입니다.',
}

/** 번호 줄 — 글을 고친 뒤 날만 바꿀 때 이 덩어리만 갈아 끼운다 */
export const slotBlock = (slots: readonly Slot[]): string => slots.map((s, i) => (slots.length > 1 ? `${i + 1}. ${slotText(s)}` : slotText(s))).join('\n')

const hello = (record: ClientOpsRecord, sender: string): string => `안녕하세요, ${noticeWho(record)}.${sender.trim() ? ` ${sender.trim()}입니다.` : ''}`

export function slotsText(record: ClientOpsRecord, kind: SlotKind, slots: readonly Slot[], o: { sender?: string; about?: string; again?: boolean } = {}): string {
  const about = (o.about ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  return [
    hello(record, o.sender ?? ''),
    (o.again ? AGAIN_LINE : ASK_LINE)[kind],
    ...(about ? [`말씀드릴 것: ${about}`] : []),
    '',
    slotBlock(slots),
    '',
    slots.length > 1 ? '편하신 번호 하나만 답해 주세요. 모두 어려우시면 괜찮으신 요일과 시간대를 알려 주세요.' : '이때가 괜찮으신지 답해 주세요. 어려우시면 괜찮으신 요일과 시간대를 알려 주세요.',
  ].join('\n')
}

/** 고르신 뒤 드리는 확인 한 통 */
export function slotSetText(record: ClientOpsRecord, kind: SlotKind, slot: Slot, sender: string): string {
  return [
    hello(record, sender),
    `${josa(slotText(slot), '으로/로')} 적어 두었습니다.`,
    kind === 'v' ? '그때 찾아뵙겠습니다. 혹시 시간이 바뀌시면 편하게 말씀해 주세요.' : kind === 'c' ? '그때 전화드리겠습니다. 혹시 시간이 바뀌시면 편하게 말씀해 주세요.' : '그때 뵙겠습니다. 혹시 시간이 바뀌시면 편하게 말씀해 주세요.',
  ].join('\n')
}

const notice = (record: ClientOpsRecord, id: string, title: string, text: string): OutboundNotice => ({
  key: `${record.id}|${id}`,
  kind: 'slots',
  clientId: record.id,
  companyName: record.companyName || '(이름 없음)',
  title,
  text,
  phone: record.contactPhone ?? '',
  mark: { type: 'notice', id },
  rank: 90,
})

/** 여쭌 글 [보냈어요] — 같은 날 다른 때로 다시 여쭈면 몇 번째인지로 가른다 */
export function slotsNotice(record: ClientOpsRecord, kind: SlotKind, slots: readonly Slot[], text: string, today: string): OutboundNotice {
  const body = `${kind}.${slots.map(slotKey).join('+')}`
  const same = Object.keys(record.notices ?? {})
    .flatMap((k) => {
      const m = KEY_RE.exec(k)
      return m && m[1] === today ? [{ id: k, nth: Number(m[2] ?? 1), body: `${m[3]}.${m[4]}`, closed: !!record.decided?.[closeKey(k)] }] : []
    })
    .sort((a, b) => b.nth - a.nth)[0]
  // 이미 적혀 있는 약속이 있으면 그 날도 같이 — 그 약속 때문에 '날이 정해졌다' 고 읽지 않게
  const had = isAppt(record.nextAction ?? '') && (record.nextActionDueDate ?? '') >= today ? `~${record.nextActionDueDate.slice(2).replace(/-/g, '')}` : ''
  const id = same && same.body === body && !same.closed ? same.id : `slots:${today}@${same ? `${same.nth + 1}.` : ''}${body}${had}`
  return notice(record, id, `${kind === 'c' ? '통화할' : '만날'} 날 여쭙기 · ${slots.length}가지`, text)
}

/** 확인 글 [보냈어요] — 내일(오늘) 약속이면 '일정 확인' 안내를 드린 것과 같다 */
export const slotSetNotice = (record: ClientOpsRecord, slot: Slot, text: string, today: string): OutboundNotice =>
  notice(record, slot.date <= addDaysLocal(today, 1) ? `meet:${slot.date}` : `slots:${today}@ok.${slotKey(slot)}`, `${slotText(slot)} 약속 확인`, text)

/** 지금 적혀 있는 것 — 고른 날로 바꾸기 전에 보인다. 날짜를 안 적은 할 일 · 결과를 안 남긴 지난 약속도 말없이 덮지 않는다 */
export const heldWord = (record: ClientOpsRecord, today: string): string => {
  if (!record.nextAction.trim()) return ''
  const { base, time } = splitNextTime(record.nextAction)
  const day = record.nextActionDueDate
  return `${day ? `${friendlyDate(day)}${time ? ` ${time}` : ''} ` : ''}${base || record.nextAction}${day && day < today ? ' — 지난 약속이에요' : ''}`.trim()
}
