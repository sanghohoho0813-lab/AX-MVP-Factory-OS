/**
 * D-936 · D-1138 빈 시간 — 그날 시각을 정한 일(할 일 · 업체 약속 · 매일 하는 일)과 그 사이 빈 때.
 * 말로 묻는 '내일 3시 비어?' 와 만날 날 여쭙기(`services/askSlots.ts`)가 같이 쓴다.
 */
import type { JournalEntry } from '../types/bridge'
import { dailyDoneOn, isDailyTodo } from './journalKind'
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'
import { clockAt, clockLabel, meetClock, tidyClock, withoutClock } from './notify/notifyPlan'

export interface ScheduleClient {
  id: string
  companyName: string
  nextAction?: string
  nextActionDueDate?: string
  archivedAt?: string | null
}

/** 일하는 때(빈 때를 셀 때) — 오전 9시 ~ 오후 6시 */
export const WORK_FROM = 540
export const WORK_TO = 1080
/** 끝 시각을 안 적은 약속은 한 시간으로 본다 */
export const SLOT_MIN = 60
const WORD = '(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\\s*)?'
const CLOCK = `${WORD}\\d{1,2}\\s*시(?!간|안(?!에))(?:\\s*(?:반|\\d{1,2}\\s*분))?|${WORD}\\d{1,2}:\\d{2}`
/** 시각 하나 또는 '어디부터 어디까지' */
const SPAN = new RegExp(`(${CLOCK})(?:\\s*(?:부터|에서|[~∼–-])\\s*(${CLOCK}))?`, 'g')
/** 그 시각에 하는 일이 아닌 말 — '5시까지 견적서 보내기 · 3시 전에 전화 · 4시 이후' */
const DUE = /^\s*(?:까지|전(?:에|까지)?(?![가-힣])|이전|이후|안(?:에|으로)|이내|경까지|지나)/
/** '1시간 전에 · 30분 뒤 · 20분 거리' 는 걸리는 시간이 아니다 */
const NOT_LONG = '(?!\\s*(?:\\d{1,2}\\s*분\\s*)?(?:전|뒤|후|마다|이내|안|거리|일찍|늦))'
const HOURS = new RegExp(`(\\d{1,2}(?:\\.\\d)?|한|두|세|네|다섯)\\s*시간(\\s*반)?(?:\\s*(\\d{1,2})\\s*분)?${NOT_LONG}`, 'g')
const MINUTES = new RegExp(`(\\d{2,3})\\s*분${NOT_LONG}`, 'g')

/** 글에 적힌 걸리는 시간(분) — '1시간 30분 · 1.5시간 · 90분 · 반나절' · 안 적었으면 0 */
function lasts(text: string): number {
  let sum = 0
  const left = text.replace(HOURS, (_all, h: string, half: string | undefined, m: string | undefined) => {
    sum += (Number(h) || ['한', '두', '세', '네', '다섯'].indexOf(h) + 1) * 60 + (half ? 30 : 0) + Number(m ?? 0)
    return ' '
  })
  for (const m of left.matchAll(MINUTES)) sum += Number(m[1])
  if (!sum && /반나절/.test(text)) sum = 240
  return sum >= 15 && sum <= 720 ? Math.round(sum) : 0
}

/**
 * 한 줄에 적힌 일정의 시작과 끝 — '오전 10시 한빛 미팅, 오후 2시~4시 교육' 이면 둘. 끝을 안 적었으면 한 시간.
 * 빈 시간을 내가 아닌 분께 말하는 곳이 쓰므로, 하나라도 놓치면 안 비어 있는 때를 비었다고 하게 된다.
 */
export function spansIn(content: string): FreeSlot[] {
  const t = tidyClock(content)
  const hits = [...t.matchAll(SPAN)]
    .map((m) => ({ m, from: m.index, to: m.index + m[0].length, at: clockAt(m[1], t) }))
    .filter((x): x is typeof x & { at: number } => x.at !== null && (!!x.m[2] || !DUE.test(t.slice(x.to))))
  /** 시각이 글 앞에 오나('10시 한빛, 2시 가람') 뒤에 오나('한빛 10시, 가람 2시') */
  const lead = hits.length > 0 && t.slice(0, hits[0].from).trim() === ''
  const tidy = (x: string) => x.replace(/^(?:에|부터|까지)(?=\s|$)/, '').replace(/^[\s,·/~∼–-]+|[\s,·/~∼–-]+$/g, '').trim()
  return hits.map((x, i) => {
    const after = t.slice(x.to, hits[i + 1]?.from ?? t.length)
    let end = x.m[2] ? clockAt(x.m[2], t) : null
    // '오후 2시~9시' 의 9시는 밤 9시다
    if (end !== null && end <= x.at) end += 720
    if (end === null || end <= x.at) end = x.at + (lasts(hits.length === 1 ? `${t.slice(0, x.from)} ${after}` : after) || SLOT_MIN)
    const own = lead ? after : t.slice(hits[i - 1]?.to ?? 0, x.from)
    const text = hits.length > 1 ? tidy(own) : lead ? withoutClock(t) : (meetClock(t)?.base ?? tidy(`${t.slice(0, x.from)} ${after}`))
    return { at: x.at, end: Math.min(1440, end), text: text || content }
  })
}

export interface FreeSlot {
  at: number
  end: number
  text: string
}

/** 그날 시각을 정한 일(할 일 글의 시각 · 업체 약속의 시각 · 시각 있는 매일 할 일) + 시각 없는 일(수 · 글) */
export function slotsOn(d: string, entries: readonly JournalEntry[], clients: readonly ScheduleClient[], today: string, name: Map<string, string>, withDaily = true): { timed: FreeSlot[]; untimed: number; loose: { text: string; clientId: string }[] } {
  const timed: FreeSlot[] = []
  const loose: { text: string; clientId: string }[] = []
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const push = (content: string, write: (text: string) => string): boolean => {
    const spans = spansIn(content)
    for (const s of spans) timed.push({ ...s, text: write(s.text) })
    return spans.length > 0
  }
  for (const e of entries) {
    if (e.entryType !== 'follow_up') continue
    if (isDailyTodo(e)) {
      // 매일 하는 일은 시각을 적어 둔 것만(오늘 이미 한 것은 뺌)
      if (withDaily && !(d === today && dailyDoneOn(e, today))) push(e.content, (x) => `${x} · 매일`)
      continue
    }
    if (e.completed || e.dueDate !== d) continue
    if (!push(e.content, (x) => `${x}${who(e)}`)) loose.push({ text: e.content, clientId: '' })
  }
  for (const c of clients) {
    if (c.archivedAt || !c.nextAction || c.nextActionDueDate !== d) continue
    if (!push(c.nextAction, (x) => `${c.companyName} · ${x}`)) loose.push({ text: c.nextAction, clientId: c.id })
  }
  timed.sort((a, b) => a.at - b.at)
  return { timed, untimed: loose.length, loose }
}

/** 일하는 때 안의 빈 때(한 시간 넘게 빈 곳) — [시작, 끝] */
export function gapsOf(timed: readonly FreeSlot[], from: number, to: number): [number, number][] {
  const out: [number, number][] = []
  let cur = from
  for (const s of timed) {
    if (s.end <= cur) continue
    if (s.at >= to) break
    if (s.at - cur >= SLOT_MIN) out.push([cur, Math.min(s.at, to)])
    cur = Math.max(cur, s.end)
  }
  if (to - cur >= SLOT_MIN) out.push([cur, to])
  return out
}

export const spanText = ([a, b]: [number, number]): string => {
  const left = clockLabel(a)
  const right = clockLabel(b)
  // '오후 1시 ~ 오후 6시' → '오후 1시 ~ 6시'(같은 때 말은 한 번)
  const sameWord = left.split(' ')[0] === right.split(' ')[0]
  return `${left} ~ ${sameWord ? right.split(' ').slice(1).join(' ') : right}`
}

export const holidayOn = (d: string): string | null => KR_PUBLIC_HOLIDAYS[Number(d.slice(0, 4))]?.find((h) => h.date === d)?.name ?? null
