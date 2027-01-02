/**
 * D-1072 업무 일기 돌아보기 — 이 기간에 한 일을 세고, '이야기했는데 다음이 없는 곳' 을 찾는다.
 *
 * 예전 [AI로 돌아보기] 는 눌러도 '준비 중' 이었다. 적힌 기록만으로 되는 것(누구와 이야기했나 · 그 뒤가 비었나)은 규칙이 바로 보여 주고,
 * 글로 정리하는 것만 AI 에 맡긴다(화면 journal/JournalReview).
 *
 *  - 이야기한 곳 = 업무 일기의 통화 · 만남 · 답장(contactLine) + 미팅 기록 — '다시 연락' · '안부' 가 읽는 것과 같은 함수.
 *  - 다음이 있다 = 다음 약속이 적혀 있다(지난 약속은 [결과 남기기] 가 맡는다) · 그 업체의 안 끝난 할 일이 있다 · 계약 고객은 목표일이 남은 업무가 있다.
 *  - 묻지 않는 곳 = 보관 · 보류 · 이탈 · 끝난 업체 · 확인할 것에서 '안 잡음' 이라고 답한 곳(같은 답 칸을 쓴다 — 두 번 묻지 않게).
 * 규칙 셈이다(AI 아님) · 저장하는 것 0.
 */
import type { JournalEntry } from '../types/bridge'
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { localDateOf } from '../lib/appClock'
import { isPersonalEntry } from './journalKind'
import { shiftDate, weekStart } from './journalService'
import { journalTouch, meetingDays } from './recontact'
import { salesStageOf } from './salesPipeline'
import { slotsWaiting } from './askSlots'
import { noNextQuiet } from './nudgeRest'

export type ReviewWeek = 'this' | 'last'

export interface ReviewPeriod {
  from: string
  to: string
  label: string
}

export interface ReviewLoose {
  record: ClientOpsRecord
  /** 마지막으로 이야기한 날 */
  date: string
  /** 그날 적은 첫 줄(내 화면에만) — 미팅 기록만 있으면 '미팅' */
  line: string
}

export interface JournalReviewResult {
  period: ReviewPeriod
  /** 이 기간에 적은 기록(할 일 빼고) */
  notes: number
  /** 이 기간에 끝낸 할 일(개인 일정 빼고) */
  done: number
  /** 이 기간에 이야기한 업체 */
  talked: ClientOpsRecord[]
  /** 그 가운데 다음이 비어 있는 곳 — 오래된 것부터 */
  loose: ReviewLoose[]
}

export function reviewPeriod(week: ReviewWeek, today: string): ReviewPeriod {
  const mon = weekStart(today)
  return week === 'this' ? { from: mon, to: today, label: '이번 주' } : { from: shiftDate(mon, -7), to: shiftDate(mon, -1), label: '지난주' }
}

/** 처음 열었을 때 어느 주를 볼지 — 이번 주에 아직 적은 것이 없고 지난주에 있으면 지난주(월요일 아침에 빈 화면이 뜨지 않게) */
export function startWeek(entries: readonly JournalEntry[], today: string): ReviewWeek {
  const has = (p: ReviewPeriod) =>
    entries.some((e) => {
      const done = e.completed ? localDateOf(e.completedAt) : ''
      return !isPersonalEntry(e) && ((e.entryDate >= p.from && e.entryDate <= p.to) || (!!done && done >= p.from && done <= p.to))
    })
  return !has(reviewPeriod('this', today)) && has(reviewPeriod('last', today)) ? 'last' : 'this'
}

/** 확인할 것의 '다음 약속이 없어요' 와 같은 답 칸 — 어느 쪽에서 '안 잡음' 이라고 하든 30일은 조용하다(D-1130) */
export const noNextKey = (today: string): string => `next:empty:${today.slice(0, 7)}`

const YMD = /^\d{4}-\d{2}-\d{2}$/

/** 다음에 할 일이 이미 있는가 */
export function hasNext(record: ClientOpsRecord, openTodo: boolean, today: string): boolean {
  if (record.nextAction.trim() || record.nextActionDueDate) return true
  if (openTodo) return true
  if (contractStageOf(record.status) !== 'pre') {
    return Object.values(record.services).some((s) => (s.status === 'in_progress' || s.status === 'waiting_client') && YMD.test(s.dueDate) && s.dueDate >= today && s.dueDate !== s.told)
  }
  return false
}

const asks = (record: ClientOpsRecord, today: string): boolean => {
  if (record.archivedAt) return false
  const stage = salesStageOf(record)
  if (stage === 'hold' || stage === 'lost') return false
  if (contractStageOf(record.status) === 'closed') return false
  return record.decided?.[noNextKey(today)]?.a !== 'no' && !noNextQuiet(record.decided, today)
}

export function journalReview(entries: readonly JournalEntry[], clients: readonly ClientOpsRecord[], today: string, period: ReviewPeriod): JournalReviewResult {
  const inRange = (d: string | null | undefined): boolean => !!d && d >= period.from && d <= period.to
  const mine = entries.filter((e) => !isPersonalEntry(e))
  const byClient = new Map<string, JournalEntry[]>()
  for (const e of mine) if (e.clientId) byClient.set(e.clientId, [...(byClient.get(e.clientId) ?? []), e])
  const talked: ClientOpsRecord[] = []
  const loose: ReviewLoose[] = []
  for (const record of clients) {
    if (record.archivedAt) continue
    const rows = byClient.get(record.id) ?? []
    const spoke = talkedLines(rows, record.id, today)
    const days = [...spoke.map((x) => x.date), ...meetingDays(record).filter((d) => d <= today)].sort()
    if (!days.some(inRange)) continue
    talked.push(record)
    // 할 일은 기한이 많이 지났어도 '다음' 이다 — 오늘 화면이 늦은 할 일로 이미 보여 준다
    const openTodo = rows.some((e) => e.entryType === 'follow_up' && !e.completed)
    // D-1138 만날 날을 여쭙고 답을 기다리는 곳은 비어 있는 것이 아니다
    if (!asks(record, today) || hasNext(record, openTodo, today) || slotsWaiting(record, today)) continue
    // 지난주를 볼 때도 마지막으로 이야기한 날로 말한다(그 뒤에 또 통화했으면 그날)
    const last = days.at(-1) ?? ''
    loose.push({ record, date: last, line: spoke.find((x) => x.date === last)?.line ?? '미팅' })
  }
  loose.sort((a, b) => a.date.localeCompare(b.date) || a.record.companyName.localeCompare(b.record.companyName, 'ko'))
  return {
    period,
    notes: mine.filter((e) => e.entryType !== 'follow_up' && inRange(e.entryDate)).length,
    done: mine.filter((e) => e.entryType === 'follow_up' && e.completed && inRange(localDateOf(e.completedAt))).length,
    talked,
    loose,
  }
}

/** 한 업체와 이야기한 줄들(최근 것부터) — 판정은 '다시 연락' 이 읽는 것과 같은 함수로 한 줄씩 */
function talkedLines(rows: readonly JournalEntry[], clientId: string, today: string): { date: string; line: string }[] {
  const out: { date: string; line: string }[] = []
  for (const e of rows) {
    const date = journalTouch([e], today).get(clientId)?.talked ?? ''
    if (date) out.push({ date, line: e.content.split('\n')[0].trim() })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** '이대로 둬도 돼요' — 확인할 것에서 [안 잡음] 을 누른 것과 같은 기록 */
export function withNoNext(record: ClientOpsRecord, today: string, now: string): ClientOpsRecord {
  return { ...record, decided: { ...(record.decided ?? {}), [noNextKey(today)]: { a: 'no', at: now } } }
}
