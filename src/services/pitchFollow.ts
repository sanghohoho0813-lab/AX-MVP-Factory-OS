/**
 * D-974 제안한 뒤의 '전달 · 반응 확인' 할 일 — 진단서 · 맞는 공고 알림이 같이 쓰는 한 길.
 *
 *  - 업체 · 종류(service_key)마다 열린 할 일은 한 줄 — 없으면 넣고, 있으면 기한 · 글만 고친다(pitchFollowPlan).
 *  - 업체 · 종류마다 한 번에 하나씩 차례로 한다(운영에서 빠르게 두 번 눌러 두 줄이 생기지 않게 · 연달아 알린 공고가 빠지지 않게).
 *  - 넣지 못했으면 'failed' — 이미 있어서 안 넣은 것과 가른다(부른 화면이 그렇다고 알린다).
 *  - 사람이 '확인했어요' 를 누르면 그 줄을 끝낸다. 줄이 없으면(이 기능 전에 뽑은 진단서) 확인한 기록으로 끝낸 줄을 하나 남긴다 —
 *    '확인함' 은 언제나 사람이 누른 기록에서만 읽힌다.
 */
import { createJournalEntry, listJournalFor, updateJournalEntry } from './journalService'
import { CLOCK_SLACK_MS, PITCH_NEXT_KEY, PITCH_REPLY_KEY, PITCH_START_NEXT, isPitchFollow, openPitchFollows, pitchChecked, pitchFollowPlan, type PitchReply } from './pitchState'
import { defaultService, withService } from './clientOpsService'
import type { ClientOpsRecord } from '../types/clientOps'

/** 넣음 · 기한을 옮김 · 이미 있어 그대로(글만 고친 것 포함) · 넣지 못함 · 넣지 않음(팀장 화면 보기) */
export type PitchFollowResult = { kind: 'added' | 'moved' | 'kept'; due: string } | { kind: 'failed' } | { kind: 'skipped' }

/**
 * 업체 · 종류마다 한 번에 하나씩 — 앞 일이 끝난 뒤에 다음 일이 읽고 쓴다.
 * 빠르게 두 번 눌러도 둘째는 첫째가 넣은 줄을 보고 '그대로' 가 되고(두 줄 0), 다른 공고를 연달아 알려도 둘째 이름이 빠지지 않는다.
 */
const lanes = new Map<string, Promise<unknown>>()
function inLane<T>(slot: string, job: () => Promise<T>): Promise<T> {
  const run = (lanes.get(slot) ?? Promise.resolve()).then(job, job)
  lanes.set(slot, run)
  // finally 가 아니라 then(끝, 끝) — 실패한 일의 거절이 '처리 안 한 거절' 로 한 번 더 뜨지 않게
  const clear = () => {
    if (lanes.get(slot) === run) lanes.delete(slot)
  }
  void run.then(clear, clear)
  return run
}
const slotOf = (workspaceId: string | null, clientId: string, key: string) => `${workspaceId ?? ''}|${clientId}|${key}`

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
  return inLane(slotOf(a.workspaceId, a.clientId, a.key), async (): Promise<PitchFollowResult> => {
    try {
      const first = openPitchFollows(await listJournalFor(a.workspaceId, a.clientId, a.key), a.clientId, a.key)[0] ?? null
      const content = typeof a.content === 'function' ? a.content(first?.content ?? '') : a.content
      const plan = pitchFollowPlan(first, a.day, content)
      if (plan.act === 'add') {
        await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: plan.content, clientId: a.clientId, serviceKey: a.key, dueDate: plan.due })
        return { kind: 'added', due: plan.due }
      }
      if (plan.act === 'move' && first) {
        await updateJournalEntry(first, { dueDate: plan.due, content: plan.content })
        // 기한은 그대로이고 글만 고쳤으면 '옮겼어요' 라고 알리지 않는다
        return { kind: first.dueDate === plan.due ? 'kept' : 'moved', due: plan.due }
      }
      return { kind: 'kept', due: plan.due }
    } catch {
      return { kind: 'failed' }
    }
  })
}

/**
 * D-975 확인한 반응을 남긴다 — 반응 메모 한 줄 + (고르면) 다음 할 일 한 줄 + 확인 할 일 끝내기. 한 줄(lane)에서 차례로.
 *   - '아직 전달 전'(unsent)은 확인한 것이 아니다: 메모 · 끝내기 없이 확인 할 일의 기한만 옮긴다(없으면 그 날로 하나 넣는다).
 *   - 두 번 눌러도 한 번 — 같은 날 같은 글의 메모 · 같은 글 · 같은 기한의 열린 다음 할 일이 있으면 또 넣지 않는다.
 *     넣다가 실패해 다시 누르면 넣은 데까지는 건너뛰고 이어서 한다(메모 두 줄 0).
 *   - 차례는 메모 → 다음 할 일 → 확인 끝내기. 확인을 먼저 끝내면, 뒤가 실패했을 때 다시 눌러도 '이미 확인함' 이라 반응을 잃는다.
 * 실패하면 던진다 — 부르는 화면이 저장 실패로 알린다.
 */
export function recordPitchReply(a: {
  workspaceId: string | null
  userId: string | null
  clientId: string
  /** 확인 할 일의 종류 — 'pitch:follow'(진단서) · 'pitch:grants'(맞는 공고) */
  key: string
  today: string
  /** 인쇄 · 복사한 때(ISO · 모르면 '') */
  since: string
  reply: PitchReply
  /** 반응 메모 글(pitchReplyText) — unsent 면 쓰지 않는다 */
  note: string
  /** 확인 할 일이 하나도 없을 때 남길 글 */
  checkContent: string
  /** yes · later: 다음 할 일(없으면 null) / unsent: 다시 확인할 날(content 는 쓰지 않는다) */
  next: { content: string; due: string } | null
}): Promise<void> {
  return inLane(slotOf(a.workspaceId, a.clientId, a.key), async () => {
    const rows = (await listJournalFor(a.workspaceId, a.clientId, a.key)).filter((e) => isPitchFollow(e, a.key) && e.clientId === a.clientId)
    const open = openPitchFollows(rows, a.clientId, a.key)
    if (a.reply === 'unsent') {
      const due = a.next?.due || a.today
      if (open[0]) {
        if (open[0].dueDate !== due) await updateJournalEntry(open[0], { dueDate: due })
      } else await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: a.checkContent, clientId: a.clientId, serviceKey: a.key, dueDate: due })
      return
    }
    const notes = await listJournalFor(a.workspaceId, a.clientId, PITCH_REPLY_KEY)
    // 중복은 '이 제안(인쇄 · 복사한 때) 뒤에 · 오늘 · 같은 글' 일 때만 — 같은 날 다시 뽑은 진단서에 같은 반응을 남겨도 메모가 남게
    const from = Date.parse(a.since) - CLOCK_SLACK_MS
    const mine = (n: { createdAt: string }) => !Number.isFinite(from) || !n.createdAt || Date.parse(n.createdAt) >= from
    if (!notes.some((n) => n.entryType === 'note' && n.entryDate === a.today && n.content === a.note && mine(n))) {
      await createJournalEntry(a.workspaceId, a.userId, { entryType: 'note', content: a.note, clientId: a.clientId, serviceKey: PITCH_REPLY_KEY, entryDate: a.today })
    }
    const next = a.next && a.next.content.trim() ? { content: a.next.content.replace(/\s+/g, ' ').trim().slice(0, 200), due: a.next.due } : null
    if (next) {
      const nexts = await listJournalFor(a.workspaceId, a.clientId, PITCH_NEXT_KEY)
      if (!nexts.some((n) => n.entryType === 'follow_up' && !n.completed && n.content === next.content && n.dueDate === next.due)) {
        await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: next.content, clientId: a.clientId, serviceKey: PITCH_NEXT_KEY, dueDate: next.due })
      }
    }
    if (open.length) {
      for (const e of open) await updateJournalEntry(e, { completed: true })
      return
    }
    if (pitchChecked(rows, a.since)) return
    const made = await createJournalEntry(a.workspaceId, a.userId, { entryType: 'follow_up', content: a.checkContent, clientId: a.clientId, serviceKey: a.key, dueDate: a.today })
    await updateJournalEntry(made, { completed: true })
  })
}

/** 알림 띠에 붙일 한 마디 — 넣음 · 옮김 · 못 넣음(이미 있어 그대로 · 넣지 않음이면 '') */
export function followNote(r: PitchFollowResult): string {
  if (r.kind === 'failed') return " · '전달 · 반응 확인' 할 일은 넣지 못했어요 — 일정에서 직접 넣어 주세요"
  if (r.kind === 'skipped') return ''
  const when = `${Number(r.due.slice(5, 7))}/${Number(r.due.slice(8, 10))}`
  return r.kind === 'added' ? ` · ${when} '전달 · 반응 확인' 을 할 일에 넣었어요` : r.kind === 'moved' ? ` · '전달 · 반응 확인' 할 일을 ${when} 로 옮겼어요` : ''
}

/**
 * D-984 · D-987 '관심 있음' 뒤 고른 업무 칸을 '진행 중' 으로 — 업체 화면 · 오늘 · 일정의 이어 하기 창이 같은 함수를 쓴다.
 *  - 시작 전 칸 · 이미 '진행 중' 인 칸(앞서 누른 저장이 실패해 화면만 바뀌었을 수 있다 — 다시 저장)만 · 그 사이 다른 상태가 된 칸은 건드리지 않는다
 *  - 기록에 아직 칸이 없는 항목(나중에 만든 항목)은 시작 전으로 보고 시작 · 비어 있는 '다음 단계' 에만 PITCH_START_NEXT(적어 둔 것은 덮지 않는다)
 *  - 업무 탭과 같은 `withService`(활동 기록 한 줄) · started = 실제로 손댄 칸
 */
export function withPitchStart(record: ClientOpsRecord, keys: readonly string[]): { next: ClientOpsRecord; started: string[] } {
  let next = record
  const started: string[] = []
  for (const k of keys) {
    if (!next.services[k]) next = { ...next, services: { ...next.services, [k]: defaultService() } }
    const cur = next.services[k]
    if (cur.status !== 'not_started' && cur.status !== 'in_progress') continue
    next = withService(next, k, { status: 'in_progress', ...(cur.nextStep.trim() ? {} : { nextStep: PITCH_START_NEXT }) })
    started.push(k)
  }
  return { next, started }
}
