/**
 * D-936 · D-1138 빈 시간 — 그날 시각을 정한 일(할 일 · 업체 약속 · 매일 하는 일)과 그 사이 빈 때.
 * 말로 묻는 '내일 3시 비어?' 와 만날 날 여쭙기(`services/askSlots.ts`)가 같이 쓴다.
 */
import type { JournalEntry } from '../types/bridge'
import { dailyDoneOn, isDailyTodo } from './journalKind'
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'
import { clockLabel, meetClock, todoClock, withoutClock } from './notify/notifyPlan'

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
const CLOCK = '(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\\s*)?\\d{1,2}\\s*시(?!간)(?:\\s*(?:반|\\d{1,2}\\s*분))?|(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\\s*)?\\d{1,2}:\\d{2}'
const FROM_TO = new RegExp(`(${CLOCK})\\s*(?:부터|에서|[~∼–-])\\s*(${CLOCK})`)
/** '2시간 · 1시간 반' — '1시간 전에 · 2시간 뒤' 는 걸리는 시간이 아니다 */
const LASTS = /(\d{1,2}|한|두|세|네|다섯)\s*시간(\s*반)?(?!\s*(?:\d{1,2}\s*분\s*)?(?:전|뒤|후|마다|이내|안))/

/** '오후 2~4시' → '오후 2시~4시' — 앞의 시각에도 '시' 를 붙여 같은 읽기로 */
const withSi = (text: string): string => text.replace(/(^|[^\d/.:])(\d{1,2})\s*[~∼–-]\s*(\d{1,2}\s*시)(?!간)/, '$1$2시~$3')

/**
 * 그 시각에 시작해 언제 끝나나 — '오후 2시~4시 · 2~4시 · 14:00-16:00 · 오전 10시부터 오후 5시까지 · 오후 2시 교육 3시간 · 반나절'.
 * 안 적었으면 한 시간. 빈 시간을 내가 아닌 분께 말하는 곳이 쓰므로 끝을 놓치면 안 비어 있는 때를 비었다고 하게 된다.
 */
export function endOfSlot(content: string, at: number): number {
  const t = withSi(content)
  const m = FROM_TO.exec(t)
  if (m && todoClock(m[1]) === at) {
    let end = todoClock(m[2])
    // '오후 2시~9시' 의 9시는 밤 9시다
    if (end !== null && end <= at) end += 720
    if (end !== null && end > at && end <= 1440) return end
  }
  const l = LASTS.exec(t)
  const min = l ? (Number(l[1]) || ['한', '두', '세', '네', '다섯'].indexOf(l[1]) + 1) * 60 + (l[2] ? 30 : 0) : /반나절/.test(t) ? 240 : 0
  return min > 0 && min <= 720 ? Math.min(1440, at + min) : at + SLOT_MIN
}

export interface FreeSlot {
  at: number
  end: number
  text: string
}

/** 그날 시각을 정한 일(할 일 글의 시각 · 업체 약속의 시각 · 시각 있는 매일 할 일) + 시각 없는 일(수 · 글) */
export function slotsOn(d: string, entries: readonly JournalEntry[], clients: readonly ScheduleClient[], today: string, name: Map<string, string>, withDaily = true): { timed: FreeSlot[]; untimed: number; loose: { text: string; clientId: string }[]; more: FreeSlot[] } {
  const timed: FreeSlot[] = []
  const loose: { text: string; clientId: string }[] = []
  /** 한 줄에 시각이 둘 — '2시 한솔 방문 3시 다움 방문' 의 뒤엣것 */
  const more: FreeSlot[] = []
  const extra2 = (raw: string, from: FreeSlot) => {
    for (const x of withSi(raw).replace(FROM_TO, ' ').matchAll(new RegExp(CLOCK, 'g'))) {
      const at = todoClock(x[0])
      if (at !== null && at >= from.end) more.push({ at, end: at + SLOT_MIN, text: from.text })
    }
  }
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const push = (raw: string, extra: string): boolean => {
    const content = withSi(raw)
    // 시각은 글 맨 앞이 보통이지만 '회의 오후 2시 · 미팅 14:00' 처럼 뒤에 적기도 한다
    const head = todoClock(content)
    const late = head === null ? meetClock(content) : null
    const at = head ?? late?.clock ?? null
    if (at === null) return false
    const slot = { at, end: endOfSlot(content, at), text: `${(late ? late.base : withoutClock(content)) || content}${extra}` }
    timed.push(slot)
    extra2(content, slot)
    return true
  }
  for (const e of entries) {
    if (e.entryType !== 'follow_up') continue
    if (isDailyTodo(e)) {
      // 매일 하는 일은 시각을 적어 둔 것만(오늘 이미 한 것은 뺌)
      if (withDaily && !(d === today && dailyDoneOn(e, today))) push(e.content, ' · 매일')
      continue
    }
    if (e.completed || e.dueDate !== d) continue
    if (!push(e.content, who(e))) loose.push({ text: e.content, clientId: '' })
  }
  for (const c of clients) {
    if (c.archivedAt || !c.nextAction || c.nextActionDueDate !== d) continue
    const m = meetClock(withSi(c.nextAction))
    if (m) {
      const slot = { at: m.clock, end: endOfSlot(c.nextAction, m.clock), text: `${c.companyName} · ${m.base}` }
      timed.push(slot)
      extra2(c.nextAction, slot)
    } else loose.push({ text: c.nextAction, clientId: c.id })
  }
  timed.sort((a, b) => a.at - b.at)
  return { timed, untimed: loose.length, loose, more }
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
