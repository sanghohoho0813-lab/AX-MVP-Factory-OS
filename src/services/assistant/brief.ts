/**
 * D-716 AI 비서 빈 화면 '오늘 먼저' — 묻기 전에 먼저 꺼내 주는 한 줄들(규칙 · AI 부르기 0).
 * 대표(2026-12-02) "GPT · 클로드를 먼저 찾는 게 아니라 내 운영 체계를 먼저 찾게."
 *   1. 할 일 — 늦은 것 · 오늘 것이 있으면 '늦은 할 일 n · 오늘 n — 무엇부터?' → 누르면 그 물음을 AI 비서에게(할 일 목록을 같이 보냄)
 *      D-727 오늘 고객에게 보낼 안내가 있으면 '· 보낼 안내 n' 도 같은 줄에(보낼 안내 목록도 같이 보냄)
 *   2. 방금 화면에서 한 AI 일(48시간 안) — '…' 이어서 다듬기 → 그 글을 붙인 새 대화
 *   3. 이어 할 대화(7일 안) — '…' 이어서 → 그 대화 열기
 * 많아야 셋 · 한 줄씩(글자 수 한도 — 화면에서 한 줄이 넘지 않게 제목은 줄인다).
 */
import type { JournalEntry } from '../../types/bridge'
import type { ActivityEntry } from './activity'
import type { Conversation } from './model'

export type BriefChip =
  | { key: 'todo'; label: string; ask: string }
  /** D-915 맡긴 일(D-909) — 누르면 '맡긴 일 어떻게 돼 가' 한 장(규칙 · AI 0) */
  | { key: 'goal'; label: string; ask: string }
  | { key: 'act'; label: string; actId: string }
  | { key: 'conv'; label: string; convId: string }

/** D-915 맡긴 일 줄을 누르면 — 길잡이가 받는 말(맡긴 일 한 장) */
export const GOAL_ASK = '맡긴 일 어떻게 돼 가'
export const BRIEF_TODO_ASK = '내 할 일 가운데 늦은 것 · 오늘 것을 무엇부터 하면 좋을지 순서를 정해 줘'
/** D-727 오늘 고객에게 보낼 안내도 있으면 — 할 일과 같이 순서를 묻는다(보낼 안내 목록은 AI 비서가 같이 보낸다) */
export const BRIEF_NOTICE_ASK = '내 할 일(늦은 것 · 오늘 것)과 오늘 고객에게 보낼 안내를 무엇부터 하면 좋을지 순서를 정해 줘'

const short = (s: string, n: number) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n)}…` : t
}

const hoursAgo = (iso: string, now: Date) => {
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? Infinity : (now.getTime() - t) / 3_600_000
}

/** 할 일 — AI 비서가 보내는 '내 할 일' 과 같은 거름(끝낸 것 · 개인 일정 빼고) */
export function todoCounts(journal: readonly JournalEntry[], today: string): { late: number; today: number } {
  let late = 0
  let now = 0
  for (const j of journal) {
    if (j.completed || j.serviceKey === 'personal' || !j.dueDate) continue
    if (j.dueDate < today) late++
    else if (j.dueDate === today) now++
  }
  return { late, today: now }
}

export function briefChips(input: {
  journal: readonly JournalEntry[]
  activities: readonly ActivityEntry[]
  convs: readonly Conversation[]
  today: string
  now: Date
  activeId?: string
  /** D-727 오늘 고객에게 보낼 안내 수(오늘 [보낼 안내] 판과 같은 목록) */
  notices?: number
  /** D-915 맡긴 일 — 아직 안 끝낸 수 · 그 가운데 다 된 수(goalsOf) */
  goals?: { open: number; done: number }
}): BriefChip[] {
  const out: BriefChip[] = []
  const c = todoCounts(input.journal, input.today)
  const n = Math.max(0, input.notices ?? 0)
  if (c.late || c.today || n) {
    const parts = [c.late ? `늦은 할 일 ${c.late}` : '', c.today ? `오늘 ${c.today}` : '', n ? `보낼 안내 ${n}` : ''].filter(Boolean)
    out.push({ key: 'todo', label: `${parts.join(' · ')} — 무엇부터?`, ask: n ? BRIEF_NOTICE_ASK : BRIEF_TODO_ASK })
  }
  // D-915 맡긴 일 — 다 된 것이 있으면 그것부터 알린다(끝내기는 사람이)
  const g = input.goals
  if (g && g.open > 0) out.push({ key: 'goal', label: g.done ? `맡긴 일 ${g.done}개 다 됐어요 — 보고 끝내기` : `맡긴 일 ${g.open}개 — 어디까지 왔나`, ask: GOAL_ASK })
  const act = [...input.activities].filter((a) => hoursAgo(a.at, input.now) <= 48).sort((a, b) => b.at.localeCompare(a.at))[0]
  if (act) out.push({ key: 'act', label: `'${short(act.title, 12)}' 이어서 다듬기`, actId: act.id })
  const conv = [...input.convs]
    .filter((v) => v.messages.length > 0 && v.id !== input.activeId && hoursAgo(v.updatedAt, input.now) <= 24 * 7)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  if (conv) out.push({ key: 'conv', label: `'${short(conv.title, 12)}' 이어서`, convId: conv.id })
  return out.slice(0, 3)
}

/**
 * D-738 빈 화면 질문 단추 — 날짜에 맞춰 하나를 바꾼다(주간 · 월간 정리를 쓸 수 있다는 것이 보이게 · D-736 · D-737).
 * 달 1 ~ 3일 '지난달 한 일 정리해 줘' · 금 · 토 · 일 '이번 주 한 일 정리해 줘' · 월 '지난 주 한 일 정리해 줘' · 나머지 날은 예전 그대로.
 */
export const BASE_SUGGEST = ['오늘 뭐부터 할까?', '스레드 글 하나 써 줘', '강의 녹취록 정리해 줘'] as const

export function suggestFor(today: string): string[] {
  const out: string[] = [...BASE_SUGGEST]
  const d = new Date(`${today}T00:00:00`)
  if (Number.isNaN(d.getTime())) return out
  const day = d.getDate()
  const wd = d.getDay()
  if (day <= 3) out[2] = '지난달 한 일 정리해 줘'
  else if (wd === 5 || wd === 6 || wd === 0) out[2] = '이번 주 한 일 정리해 줘'
  else if (wd === 1) out[2] = '지난 주 한 일 정리해 줘'
  return out
}
