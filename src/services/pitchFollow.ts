/**
 * D-974 제안한 뒤의 '전달 · 반응 확인' 할 일 — 진단서 · 맞는 공고 알림이 같이 쓰는 한 길.
 *
 *  - 업체 · 종류(service_key)마다 열린 할 일은 한 줄 — 없으면 넣고, 있으면 기한 · 글만 고친다(pitchFollowPlan).
 *  - 진행 중에 또 부르면 같은 일에 합류한다(운영에서 빠르게 두 번 눌러 두 줄이 생기지 않게).
 *  - 넣지 못했으면 'failed' — 이미 있어서 안 넣은 것과 가른다(부른 화면이 그렇다고 알린다).
 *  - 사람이 '확인했어요' 를 누르면 그 줄을 끝낸다. 줄이 없으면(이 기능 전에 뽑은 진단서) 확인한 기록으로 끝낸 줄을 하나 남긴다 —
 *    '확인함' 은 언제나 사람이 누른 기록에서만 읽힌다.
 */
import { createJournalEntry, listJournalFor, updateJournalEntry } from './journalService'
import { openPitchFollows, pitchFollowPlan } from './pitchState'

/** 넣음 · 기한(글)을 고침 · 이미 있어 그대로 · 넣지 못함 */
export type PitchFollowResult = { kind: 'added' | 'moved' | 'kept'; due: string } | { kind: 'failed' }

const going = new Map<string, Promise<PitchFollowResult>>()

export function ensureFollowTodo(a: {
  workspaceId: string | null
  userId: string | null
  clientId: string
  /** 'pitch:follow'(진단서) · 'pitch:grants'(맞는 공고) */
  key: string
  /** 인쇄 · 복사한 날 YYYY-MM-DD — 기한은 이날 + 3일 */
  day: string
  /** 할 일 글 — 열린 줄이 있으면 그 글을 받아 새 글을 만든다(공고는 앞서 알린 이름을 잇는다) */
  content: string | ((prev: string) => string)
}): Promise<PitchFollowResult> {
  const slot = `${a.workspaceId ?? ''}|${a.clientId}|${a.key}`
  const had = going.get(slot)
  if (had) return had
  const run = (async (): Promise<PitchFollowResult> => {
    try {
      const first = openPitchFollows(await listJournalFor(a.workspaceId, a.clientId, a.key), a.clientId, a.key)[0] ?? null
      const content = typeof a.content === 'function' ? a.content(first?.content ?? '') : a.content
      const plan = pitchFollowPlan(first, a.day, content)
      if (plan.act === 'add') {
        await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: plan.content, clientId: a.clientId, serviceKey: a.key, dueDate: plan.due })
      } else if (plan.act === 'move' && first) {
        await updateJournalEntry(first, { dueDate: plan.due, content: plan.content })
      }
      return { kind: plan.act === 'add' ? 'added' : plan.act === 'move' ? 'moved' : 'kept', due: plan.due }
    } catch {
      return { kind: 'failed' }
    }
  })()
  going.set(slot, run)
  void run.finally(() => {
    if (going.get(slot) === run) going.delete(slot)
  })
  return run
}

/** 알림 띠에 붙일 한 마디 — 넣음 · 옮김 · 못 넣음(이미 있어 그대로면 '') */
export function followNote(r: PitchFollowResult): string {
  if (r.kind === 'failed') return " · '전달 · 반응 확인' 할 일은 넣지 못했어요 — 일정에서 직접 넣어 주세요"
  const when = `${Number(r.due.slice(5, 7))}/${Number(r.due.slice(8, 10))}`
  return r.kind === 'added' ? ` · ${when} '전달 · 반응 확인' 을 할 일에 넣었어요` : r.kind === 'moved' ? ` · '전달 · 반응 확인' 할 일을 ${when} 로 옮겼어요` : ''
}
