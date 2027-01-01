/**
 * D-1086 오래 밀린 할 일 정리 — 한 해 쓰면 '367일 지남' 이 오늘 맨 앞을 차지해 어제 밀린 일이 화면 밖으로 밀렸다.
 *
 *  - 한 달 넘게 밀린 것이 셋 넘으면 오늘 화면에는 한 줄로 접는다(없애지 않는다 · 수는 그대로 말한다).
 *  - 정리는 사람이 고른 것만 — 끝낸 것으로 / 오늘로. 처음에는 아무것도 골라 두지 않고, [되돌리기] 는 그 전 그대로.
 *  - 고객 반응을 확인하는 할 일은 한꺼번에 끝내지 않는다 — 끝내면 '반응 확인함' 으로 읽힌다(D-974 · 하나씩 [반응 남기기] 로).
 */
import type { JournalEntry } from '../types/bridge'
import { listJournal, updateJournalEntry } from './journalService'
import { isReplyTodo } from './pitchState'
import { recordMove, todoDay } from './todoTrail'

export const OLD_TODO_DAYS = 30
/** 이보다 적으면 접지 않는다 — 한두 줄 때문에 한 번 더 누르게 하지 않는다 */
export const OLD_TODO_FOLD = 3

export const lateDaysOf = (e: Pick<JournalEntry, 'dueDate'>, today: string): number => Math.round((Date.parse(today) - Date.parse(e.dueDate)) / 86_400_000)

/** 밀린 할 일을 '최근 것' 과 '한 달 넘은 것' 으로 — 한 달 넘은 것이 적으면 나누지 않는다 */
export function splitLate(overdue: readonly JournalEntry[], today: string, fold = OLD_TODO_FOLD): { recent: JournalEntry[]; old: JournalEntry[] } {
  const old = overdue.filter((e) => lateDaysOf(e, today) > OLD_TODO_DAYS)
  if (old.length < fold) return { recent: [...overdue], old: [] }
  const keep = new Set(old)
  return { recent: overdue.filter((e) => !keep.has(e)), old }
}

export type TidyHow = 'done' | 'today'
export interface Tidied {
  how: TidyHow
  changed: { before: JournalEntry; after: JournalEntry }[]
  /** 저장하지 못한 줄 */
  failed: JournalEntry[]
}

const TOGETHER = 6

async function each<T, R>(list: readonly T[], run: (item: T) => Promise<R>, onStep?: (n: number) => void): Promise<{ ok: R[]; failed: T[] }> {
  const ok: R[] = []
  const failed: T[] = []
  for (let i = 0; i < list.length; i += TOGETHER) {
    const part = list.slice(i, i + TOGETHER)
    const res = await Promise.allSettled(part.map(run))
    res.forEach((r, k) => (r.status === 'fulfilled' ? ok.push(r.value) : failed.push(part[k])))
    onStep?.(Math.min(list.length, i + TOGETHER))
  }
  return { ok, failed }
}

export async function tidyTodos(entries: readonly JournalEntry[], how: TidyHow, today: string, onStep?: (n: number) => void): Promise<Tidied> {
  const targets = entries.filter((e) => !e.completed && !(how === 'done' && isReplyTodo(e)))
  const { ok, failed } = await each(
    targets,
    async (before) => {
      const after = await updateJournalEntry(before, how === 'done' ? { completed: true } : { dueDate: today })
      if (how === 'today') recordMove(before.id, todoDay(before), today)
      return { before, after }
    },
    onStep,
  )
  if (!failed.length) return { how, changed: ok, failed }
  // 답을 못 받았을 뿐 저장은 된 줄이 있다 — 다시 읽어 보고 '못 했다' 에서 뺀다(되돌리기에도 들어가게)
  const now = await listJournal(failed[0].workspaceId).catch(() => null)
  const byId = new Map((now ?? []).map((e) => [e.id, e]))
  const left: JournalEntry[] = []
  for (const before of failed) {
    const after = byId.get(before.id)
    if (after && (how === 'done' ? after.completed : after.dueDate === today && before.dueDate !== today)) {
      if (how === 'today') recordMove(before.id, todoDay(before), today)
      ok.push({ before, after })
    } else left.push(before)
  }
  return { how, changed: ok, failed: left }
}

/** 그 전으로 — 못 되돌린 줄 수를 돌려준다 */
export async function undoTidy(t: Tidied): Promise<number> {
  const { failed } = await each(t.changed, async ({ before, after }) => {
    await updateJournalEntry(after, t.how === 'done' ? { completed: false } : { dueDate: before.dueDate })
    if (t.how === 'today') recordMove(before.id, after.dueDate, todoDay(before))
  })
  return failed.length
}
