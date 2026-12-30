/**
 * [보냈어요] 한 번 — 오늘 [보낼 안내] 판 · 업체 '지금 할 것' 판 · 말로 한 '○○ 안내 보냈어'(D-797)가 같이 쓴다(규칙을 따로 만들지 않는다).
 *
 * 차례: 누르기 직전의 기록을 새로 읽고(D-212 — 아침에 열어 둔 화면으로 덮지 않게) → 보낸 것으로 적고(withNoticeSent — 활동 기록 한 줄 · 다시 부탁한 날 · 요청 끝내기)
 *   → 보낸 글 한 줄(D-747 — 사람마다 · 못 적어도 '보냈어요' 는 그대로) → 다 받았다고 알린 것이면 그 요청의 '받았는지 확인' 할 일도 끝낸다(D-668 — 못 끝내도 안내는 보낸 것).
 * 되돌리기는 그때의 최신 기록에 이 한 번만 거꾸로 얹는다. 보내는 것은 사람이다(외부 발송 0).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { editClient, listClients, saveClient } from './clientOpsService'
import { listJournal, updateJournalEntry } from './journalService'
import { sentTitle, withNoticeSent, withNoticeUnsent, type OutboundNotice } from './outbound'
import { AGAIN_SKIP_KEY, withAgainSkipped } from './recontact'

export interface SentMark {
  saved: ClientOpsRecord
  /** 다 받았다고 알려 그 서류 요청을 끝냈나 */
  closedRequest: boolean
  /** 그 요청의 '받았는지 확인' 할 일도 끝냈나 */
  todoDone: boolean
  /** 되돌리기 — 되돌린 기록을 준다(보낸 글 기록 · 끝낸 할 일도 같이) */
  undo: () => Promise<ClientOpsRecord>
}

export interface SentMarkOptions {
  workspaceId: string | null
  /** 보낸 글을 적을 사람 — 빈 값이면 적지 않는다(대표가 팀장 화면을 볼 때) */
  logOwner: string
  today: string
  /** D-1070 여러 안내를 한 통으로 보냈을 때 — 보낸 글 기록에는 고객이 받은 그 한 통으로 */
  logAs?: { title: string; text: string }
  /** 새로 읽지 못했을 때 쓸 이 화면의 목록 */
  known?: readonly ClientOpsRecord[]
}

export async function markNoticeSent(n: OutboundNotice, o: SentMarkOptions): Promise<SentMark> {
  const fresh = async (): Promise<ClientOpsRecord | null> =>
    (await listClients(o.workspaceId).catch(() => null))?.find((c) => c.id === n.clientId) ?? o.known?.find((c) => c.id === n.clientId) ?? null
  /** 그 할 일을 끝냄 · 다시 엶 — 바뀌었으면 true(못 찾았거나 이미 그 상태 · 실패는 false) */
  const setTodo = async (id: string, completed: boolean): Promise<boolean> => {
    try {
      const todo = (await listJournal(o.workspaceId)).find((e) => e.id === id)
      if (!todo || todo.completed === completed) return false
      await updateJournalEntry(todo, { completed })
      return true
    } catch {
      return false
    }
  }
  const rec = await fresh()
  if (!rec) throw new Error('업체를 찾지 못했어요')
  const { record, undo } = withNoticeSent(rec, n, o.today)
  const saved = await saveClient(record)
  // D-747 보낸 글 그대로 한 줄(못 적어도 '보냈어요' 는 그대로)
  const sentAt = new Date().toISOString()
  const sentId = `${n.key}:${sentAt}`
  // import(…).then(m => m.함수()) 꼴은 쓰지 않는다(D-743 — 함수 실패를 조각 실패로 본다) · await 로 따로
  const logged = (async () => {
    if (!o.logOwner) return null
    try {
      const m = await import('./outboundLog')
      await m.recordSent(o.workspaceId, o.logOwner, { id: sentId, at: sentAt, clientId: n.clientId, companyName: n.companyName, title: o.logAs?.title ?? sentTitle(n), text: o.logAs?.text ?? n.text, kind: n.kind })
      return m
    } catch {
      return null
    }
  })()
  const doneTodos: string[] = []
  for (const id of [n.todoId, ...(n.moreTodoIds ?? [])]) if (id && (await setTodo(id, true))) doneTodos.push(id)
  return {
    saved,
    closedRequest: n.mark.type === 'notice' && Boolean(n.mark.closeReqId || n.mark.more?.close.length),
    todoDone: doneTodos.length > 0,
    undo: async () => {
      const now = await fresh()
      if (!now) throw new Error('missing')
      const back = await saveClient(undo(now))
      for (const id of doneTodos) await setTodo(id, false)
      // D-747 보낸 글 기록도 뺀다
      const m = await logged
      if (m && o.logOwner) await m.removeSent(o.workspaceId, o.logOwner, sentId, sentAt).catch(() => undefined)
      return back
    },
  }
}

/**
 * D-1051 활동 기록의 [안 보냈어요] — 알림의 되돌리기를 놓친 뒤에도 그 한 번만 거꾸로.
 * 끝낸 할 일은 그 안내로 끝낸 것(보낸 때 바로 뒤에 끝난 것)만 다시 연다.
 */
export async function unsendNotice(clientId: string, entryId: string, o: { workspaceId: string | null; logOwner: string }): Promise<ClientOpsRecord> {
  let entry: ClientOpsRecord['activity'][number] | undefined
  const saved = await editClient(o.workspaceId, clientId, (r) => {
    entry = r.activity.find((a) => a.id === entryId)
    return withNoticeUnsent(r, entryId)
  })
  if (!entry) return saved
  const at = entry.at
  const ids = new Set(entry.sent?.todos ?? [])
  if (ids.size) {
    const list = await listJournal(o.workspaceId).catch(() => [])
    for (const t of list) {
      const gap = Date.parse(t.completedAt ?? '') - Date.parse(at)
      if (ids.has(t.id) && t.completed && gap >= -5_000 && gap < 120_000) await updateJournalEntry(t, { completed: false }).catch(() => undefined)
    }
  }
  if (o.logOwner) {
    try {
      const m = await import('./outboundLog')
      const hit = m.sentNear(await m.loadSent(o.workspaceId, o.logOwner), clientId, at)
      if (hit) await m.removeSent(o.workspaceId, o.logOwner, hit.id, hit.at)
    } catch {
      // 글 기록만 남는다 — 안내는 되돌아갔다
    }
  }
  return saved
}

/**
 * D-1044 한 통을 여러 기록에 — 같은 분의 업체가 둘이면 인사는 한 번 보내고 두 기록에 모두 적는다.
 * 보낸 글 기록(찾기)은 하나만. 하나라도 못 적으면 앞서 적은 것도 되돌리고 알린다(반만 적힌 채 두지 않는다).
 */
export async function markEachSent(list: readonly OutboundNotice[], o: SentMarkOptions): Promise<{ saved: ClientOpsRecord[]; undo: () => Promise<ClientOpsRecord[]> }> {
  const done: SentMark[] = []
  const undo = async () => {
    const back: ClientOpsRecord[] = []
    for (const m of [...done].reverse()) back.push(await m.undo())
    return back
  }
  try {
    for (const n of list) done.push(await markNoticeSent(n, done.length ? { ...o, logOwner: '' } : o))
  } catch (cause) {
    await undo().catch(() => undefined)
    throw cause
  }
  return { saved: done.map((m) => m.saved), undo }
}

/** D-1026 다시 연락 [이번엔 넘기기] — 보낸 것으로 적지 않고 한 달 뒤에 다시 보인다 */
export async function skipAgain(clientId: string, workspaceId: string | null): Promise<{ saved: ClientOpsRecord; undo: () => Promise<ClientOpsRecord> }> {
  const at = new Date().toISOString()
  const saved = await editClient(workspaceId, clientId, (r) => withAgainSkipped(r, at))
  return {
    saved,
    undo: () =>
      editClient(workspaceId, clientId, (r) => {
        const decided = { ...(r.decided ?? {}) }
        delete decided[AGAIN_SKIP_KEY]
        return { ...r, decided }
      }),
  }
}
