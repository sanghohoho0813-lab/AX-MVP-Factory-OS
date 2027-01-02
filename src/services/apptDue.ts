/**
 * D-1007 약속 결과를 물을 때인가 — 오늘 · 업체 화면 · 일정이 같이 쓰는 가벼운 판정(저장 · 창은 apptResult · ApptResultSheet).
 * 약속은 업체의 '다음 약속'(nextAction + 날짜) 그대로 — 새 칸 · 새 표 0.
 */
import { clockLabel, meetClock } from './notify/notifyPlan'

export type ApptDue = 'late' | 'now' | 'today' | null

const YMD = /^\d{4}-\d{2}-\d{2}$/

/** 지난 날 = late · 오늘이고 적은 시각이 지남 = now · 오늘인데 시각을 안 적음 = today · 아직(또는 날짜 없음) = null */
export function apptDue(date: string, text: string, today: string, nowMin: number): ApptDue {
  if (!YMD.test(date) || date > today) return null
  if (date < today) return 'late'
  const clock = meetClock(text)
  if (!clock) return 'today'
  return nowMin >= clock.clock ? 'now' : null
}

/**
 * D-1136 그 전화로 끝나는 통화 약속인가 — 전화한 때가 약속 시각 한 시간 전부터 뒤일 때만.
 * 오전에 급히 건 전화가 오후 3시로 잡아 둔 통화를 끝내지 않는다(그 통화였으면 창에서 켠다).
 */
export const dueByCall = (date: string, text: string, callDay: string, callMin: number): boolean => apptDue(date, text, callDay, callMin + 60) !== null

/**
 * D-1063 업체 약속을 줄 세우는 한 규칙 — 오늘(이른 시각부터) → 지난 것(가까운 날부터) → 내일부터(날짜 · 시각순).
 * 날짜로만 세우면 지난 약속 셋이 휴대폰 세 줄을 다 차지해 오늘 11시 방문이 '더 보기' 뒤로 숨었고, 같은 날은 업체 이름순이었다.
 */
export function apptOrder(a: { date: string; title: string }, b: { date: string; title: string }, today: string): number {
  const part = (d: string) => (d === today ? 0 : d < today ? 1 : 2)
  const pa = part(a.date)
  const pb = part(b.date)
  if (pa !== pb) return pa - pb
  if (a.date !== b.date) return pa === 1 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
  // 시각을 안 적은 약속은 그날 맨 뒤
  return (meetClock(a.title)?.clock ?? 1440) - (meetClock(b.title)?.clock ?? 1440)
}

/**
 * D-1086 처음 보이는 약속 줄 — 오늘 것은 몇 건이든 모두, 남는 자리는 지난 것과 내일 것이 나눈다.
 * 결과를 안 적은 지난 약속이 쌓이면 줄을 다 차지해 내일 만날 곳이 [더 보기] 뒤로 숨었다. 차례는 apptOrder 그대로다.
 */
export function firstAppts<T extends { date: string }>(sorted: readonly T[], today: string, max: number): T[] {
  if (sorted.length <= max) return [...sorted]
  const now = sorted.filter((e) => e.date === today)
  const late = sorted.filter((e) => e.date < today)
  const next = sorted.filter((e) => e.date > today)
  const room = Math.max(0, max - now.length)
  const nextN = Math.min(next.length, Math.max(room - late.length, Math.ceil(room / 2)))
  return [...now, ...late.slice(0, room - nextN), ...next.slice(0, nextN)]
}

/** 말로 들은 시각을 시각 고르기 칸과 같은 꼴로 — '3시' → '오후 3시' · '2시 30분' → '오후 2시 반'(알림이 읽는 시각과 같은 규칙) */
export function tidyTime(time: string): string {
  const c = time.trim() ? meetClock(`약속 · ${time.trim()}`) : null
  return c ? clockLabel(c.clock).replace(/ 30분$/, ' 반') : time.trim()
}

/** 업무 일기 한 줄의 표시(service_key) — 누구를 만났는지 묻는 말 · 업체 최근 기록이 보통 메모처럼 읽는다 */
export const APPT_DONE_KEY = 'appt:done'

/** 화면이 결과 창을 열라는 말 — `?appt=1`(고르지 않은 채) · done · missed · moved · canceled(고른 채) */
export type ApptOpen = '1' | 'done' | 'missed' | 'moved' | 'canceled'
export const APPT_PARAM = 'appt'

export const apptPath = (clientId: string, open: ApptOpen = '1', to?: { date?: string; time?: string }): string =>
  `/ops/clients/${encodeURIComponent(clientId)}?${APPT_PARAM}=${open}${to?.date ? `&appt_date=${to.date}` : ''}${to?.time ? `&appt_time=${encodeURIComponent(tidyTime(to.time))}` : ''}`

/** 지금 몇 분(이 기기 시각) */
export const minutesNow = (d: Date): number => d.getHours() * 60 + d.getMinutes()
