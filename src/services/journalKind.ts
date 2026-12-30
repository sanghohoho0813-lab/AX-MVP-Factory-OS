/**
 * 할 일 종류 셋 — 업무(기본) · 내 회사 일 · 개인 일정 (2026-11-02 대표 지시 · D-752 2026-12-07 '내 회사 일' 더함).
 *
 *  - DB 칸을 새로 만들지 않는다: 업무 일기의 service_key 칸(할 일에는 비어 있던 칸)에 'personal' · 'company' 를 적어 표시한다.
 *    업무 일기(ops_journal_entries)는 처음부터 '쓴 사람 본인만' 읽고 쓴다(RLS owner_id = auth.uid()) — 관리자 · 다른 구성원 · 고객 모두 못 본다.
 *  - 개인 일정 칸은 아주 연한 하늘색(대표 지시 — 박스 색 하나 규칙의 예외). 업무 · 내 회사 일은 흰 칸(내 회사 일은 청록 글자 · 점으로만 가린다).
 *  - 대표(D-752): "고객사에 해 줄 일 말고 내 회사의 홈페이지 · 운영 시스템 만들기 · 조율 같은 것 — 개인 일정(운동 · 교육 · 회의)과 따로."
 *
 * 매일 고정 할 일(D-752) — 대표: "매일 써야 되는데 매일 썼다 지웠다 하는 것도 일 — 상단에 계속 고정 · 몇 번 미뤘는지는 필요 없고 최초 등록일만."
 *  - 표시는 업무 일기의 pinned 칸(처음부터 있던 칸) + 기한 없음. 할 일은 늘 기한이 있어야 해서(적는 칸 · 고치는 창이 막는다) 기한 없는 고정 할 일은 이 뜻 하나다.
 *  - '오늘 함' 은 completed + completed_at 이 오늘(로컬 날짜)일 때. 다음 날이 되면 저절로 다시 '아직' — 지우고 다시 적지 않는다.
 *  - 미룬 흔적 · 밀린 날 수는 그리지 않는다. 처음 적은 날(entry_date)만 '12/7부터'.
 */
import { localDateOf } from '../lib/appClock'
import type { JournalEntry } from '../types/bridge'

export const PERSONAL_KEY = 'personal'
/** D-752 내 회사 일 — 고객사 일이 아닌 내 회사 · 내 프로젝트(홈페이지 · 운영 시스템 · 조율) */
export const COMPANY_KEY = 'company'

export type TodoKind = 'work' | 'company' | 'personal'

export const TODO_KIND_LABEL: Record<TodoKind, string> = { work: '업무', company: '내 회사 일', personal: '개인 일정' }
/** 고르는 칸 차례 */
export const TODO_KINDS: readonly TodoKind[] = ['work', 'company', 'personal']

export const isPersonalEntry = (e: { serviceKey?: string | null }): boolean => e.serviceKey === PERSONAL_KEY
export const isCompanyEntry = (e: { serviceKey?: string | null }): boolean => e.serviceKey === COMPANY_KEY

export const kindOfEntry = (e: { serviceKey?: string | null }): TodoKind => (isPersonalEntry(e) ? 'personal' : isCompanyEntry(e) ? 'company' : 'work')

/** 고른 종류 → service_key. 업무로 되돌리면 비우되, 원래 다른 값(모듈이 붙인 것)이 있던 할 일은 그대로 둔다 */
export const kindKey = (kind: TodoKind, prev: string | null = null): string | null =>
  kind === 'personal' ? PERSONAL_KEY : kind === 'company' ? COMPANY_KEY : prev === PERSONAL_KEY || prev === COMPANY_KEY ? null : prev

export const parseKind = (v: string): TodoKind => (v === 'personal' || v === 'company' ? v : 'work')

/** 업체를 붙이지 않는 종류(개인 일정 · 내 회사 일) */
export const kindWithoutClient = (kind: TodoKind): boolean => kind !== 'work'

/** 개인 일정 칸 — 아주 연한 하늘색 바탕 · 테두리 */
export const PERSONAL_TINT = 'border-sky-200 bg-sky-50'
/** 내 회사 일 글자색(칸은 흰 바탕 그대로) */
export const COMPANY_TEXT = 'text-teal-800'

/** 할 일 · 업무 일기 · 일정 화면의 안내 한 줄 — 사실(RLS)과 같은 말만 쓴다 */
export const PRIVATE_NOTE = '내가 적은 할 일 · 기록은 나만 봐요 — 관리자 · 다른 사람 · 고객에게 공유되지 않아요'

/* ------------------------------------------------------------------ */
/* D-752 매일 고정 할 일                                                   */
/* ------------------------------------------------------------------ */

type DailyFields = Pick<JournalEntry, 'entryType' | 'pinned' | 'dueDate'>

/** 매일 고정 할 일인가 — 할 일 + 고정 + 기한 없음 */
export const isDailyTodo = (e: DailyFields): boolean => e.entryType === 'follow_up' && e.pinned === true && !e.dueDate

/** 오늘 끝냈는가(어제 끝낸 것은 오늘 다시 '아직') */
export const dailyDoneOn = (e: Pick<JournalEntry, 'completed' | 'completedAt'>, today: string): boolean => e.completed && localDateOf(e.completedAt) === today

/** 할 일이 오늘 기준으로 끝났는가 — 매일 고정이면 오늘 끝냈는지, 아니면 완료 표시 그대로 */
export const todoDoneOn = (e: DailyFields & Pick<JournalEntry, 'completed' | 'completedAt'>, today: string): boolean => (isDailyTodo(e) ? dailyDoneOn(e, today) : e.completed)

/** 매일 고정 할 일 — 오늘 아직인 것 먼저, 그다음 처음 적은 차례 */
export function dailyTodos(entries: readonly JournalEntry[], today: string): JournalEntry[] {
  return entries
    .filter(isDailyTodo)
    .sort((a, b) => Number(dailyDoneOn(a, today)) - Number(dailyDoneOn(b, today)) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

/**
 * 할 일 창에서 저장할 고친 칸을 매일 고정에 맞게 다듬는다(오늘 · 일정 화면이 같은 길).
 *  - 매일 고정인 채 '오늘 함' → 끝낸 때를 지금으로(어제 끝낸 때가 남지 않게)
 *  - 매일 고정을 풀면(기한이 생김) 오늘 끝낸 것이 아니면 '진행 중' 으로 — 어제 끝낸 표시가 남아 끝난 할 일처럼 보이지 않게
 */
export function dailyPatch(entry: JournalEntry, patch: Partial<JournalEntry>, today: string, now: string): Partial<JournalEntry> {
  const target = { ...entry, ...patch }
  if (isDailyTodo(target) && patch.completed === true) return { ...patch, completedAt: now }
  if (isDailyTodo(entry) && !isDailyTodo(target) && patch.completed === undefined) return { ...patch, completed: dailyDoneOn(entry, today) }
  return patch
}

/** 매일 고정에 걸린 저장인가 — 이때는 미룬 흔적을 남기지 않는다(기한 없음 ↔ 기한) */
export const touchesDaily = (entry: JournalEntry, patch: Partial<JournalEntry>): boolean => isDailyTodo(entry) || isDailyTodo({ ...entry, ...patch })

/** 적는 칸(TodoComposer)이 고른 것 → 넣을 칸 */
export function draftFields(d: { kind?: TodoKind; daily?: boolean; dueDate: string }): { serviceKey: string | null; pinned: boolean; dueDate: string } {
  return { serviceKey: kindKey(d.kind ?? 'work'), pinned: d.daily === true, dueDate: d.daily ? '' : d.dueDate }
}

/** '12/7부터' — 처음 적은 날(entry_date, 없으면 만든 때) */
export function dailySince(e: Pick<JournalEntry, 'entryDate' | 'createdAt'>): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(e.entryDate) ? e.entryDate : localDateOf(e.createdAt)
  return d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}부터` : ''
}

/** 약속 [결과 남기기] 로 적은 글인가('2차 미팅 — 했어요 …') — 지울 때 같이 저장한 것은 남는다고 알린다(services/apptResult 가 적는 꼴) */
export const ENTRY_SAVED = /^[^\n]{1,80} — 했어요(\n|$)/
