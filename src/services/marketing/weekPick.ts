/**
 * D-1132 사람이 고른 이번 주 1주일치 주제 — 모양만(마케팅 설정 창고가 쓴다 · 아무것도 들여오지 않는다).
 */
export const WEEK_TOPIC_MAX = 3

export interface WeekPick {
  /** 그 주 월요일 — 다음 주가 되면 저절로 고르는 것으로 돌아간다 */
  start: string
  topics: string[]
}

const clean = (t: string) => t.replace(/[<>{}[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)

export function normalizeWeekPick(x: unknown): WeekPick | null {
  const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  if (typeof r.start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.start) || !Array.isArray(r.topics)) return null
  const topics = [...new Set(r.topics.filter((t): t is string => typeof t === 'string').map(clean).filter((t) => t.length >= 2))].slice(0, WEEK_TOPIC_MAX)
  return topics.length ? { start: r.start, topics } : null
}
