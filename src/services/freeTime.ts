/**
 * D-936 · D-1138 빈 시간 — 그날 시각을 정한 일(할 일 · 업체 약속 · 매일 하는 일)과 그 사이 빈 때.
 * 말로 묻는 '내일 3시 비어?' 와 만날 날 여쭙기(`services/askSlots.ts`)가 같이 쓴다.
 */
import type { JournalEntry } from '../types/bridge'
import { dailyDoneOn, isDailyTodo } from './journalKind'
import { KR_PUBLIC_HOLIDAYS } from './krHolidays'
import { clockLabel, clockOf, meetClock, todoClock, withoutClock } from './notify/notifyPlan'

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
const RANGE_END = /^[^~∼]{1,16}[~∼]\s*(?:(오전|오후|저녁|아침|낮|밤|새벽)\s*)?(\d{1,2})\s*시(?:\s*(반|(\d{1,2})\s*분))?/

export interface FreeSlot {
  at: number
  end: number
  text: string
}

/** 그날 시각을 정한 일(할 일 글 맨 앞 시각 · 업체 약속 끝 시각 · 시각 있는 매일 할 일) + 시각 없는 일 수 */
export function slotsOn(d: string, entries: readonly JournalEntry[], clients: readonly ScheduleClient[], today: string, name: Map<string, string>, withDaily = true): { timed: FreeSlot[]; untimed: number } {
  const timed: FreeSlot[] = []
  let untimed = 0
  const who = (e: JournalEntry) => (e.clientId && name.get(e.clientId) && !e.content.includes(name.get(e.clientId) ?? '') ? ` · ${name.get(e.clientId)}` : '')
  const push = (content: string, extra: string): boolean => {
    const at = todoClock(content)
    if (at === null) return false
    const r = RANGE_END.exec(content)
    const endRaw = r ? clockOf(r[1], Number(r[2]), r[3] === '반' ? 30 : r[4] ? Number(r[4]) : 0) : null
    timed.push({ at, end: endRaw !== null && endRaw > at ? endRaw : at + SLOT_MIN, text: `${withoutClock(content) || content}${extra}` })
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
    if (!push(e.content, who(e))) untimed += 1
  }
  for (const c of clients) {
    if (c.archivedAt || !c.nextAction || c.nextActionDueDate !== d) continue
    const m = meetClock(c.nextAction)
    if (m) timed.push({ at: m.clock, end: m.clock + SLOT_MIN, text: `${c.companyName} · ${m.base}` })
    else untimed += 1
  }
  timed.sort((a, b) => a.at - b.at)
  return { timed, untimed }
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
