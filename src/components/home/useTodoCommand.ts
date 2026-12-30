/**
 * D-760 '이렇게 넣을게요' 판의 상태 · 넣기 · 되돌리기 — 오늘 대화창과 AI 비서가 같이 쓴다(D-761).
 * 넣기는 업무 일기 할 일(draftFields) · 일부만 넣고 끊기면 못 넣은 줄만 판에 · 되돌리기는 넣은 것 지우고 판이 돌아온다.
 * D-763 기본은 '바로 넣기' — 판을 열자마자 넣고 넣은 판([되돌리기] · [일정에서 보기])을 보인다. 설정 › 계정 · 보기 '말로 할 일 넣기' 로 '확인하고 넣기'.
 */
import { useContext, useState } from 'react'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { createJournalEntry, deleteJournalEntry, readJournalEntry } from '../../services/journalService'
import { draftFields } from '../../services/journalKind'
import { generateId } from '../../storage/localStore'
import { todoCommandSummary, todoDates, type TodoCommandItem } from '../../services/homeAsk/todoCommand'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { useToast } from '../ui/toastContext'
import { readVoiceTodoMode } from '../../lib/voiceTodoPref'
import { speakResult } from '../../lib/speakPref'
import { notifyPermission, readNotifyPref } from '../../lib/notifyPref'
import { markRemind } from '../../services/notify/remindAt'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import { editClient } from '../../services/clientOpsService'
import { undoAppt } from '../../services/apptResult'
import { apptInTheWay, apptOfTodo, withTodoAppt } from '../../services/homeAsk/todoAppt'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import type { CmdItem } from './TodoCommandCard'

export interface TodoCmdState {
  q: string
  items: CmdItem[]
  saved: JournalEntry[]
  /** D-1025 일부만 들어가고 아직 못 넣은 줄이 판에 남아 있다 — items 는 못 넣은 줄뿐이다 */
  part?: boolean
  /** D-1025 앞서 들어간 줄(남은 줄을 마저 넣으면 다시 합쳐 보인다) */
  doneItems?: CmdItem[]
  busy: boolean
  /** D-1025 넣다가 답을 못 받은 줄 → 그때 보낸 번호(글을 고쳐 다시 넣어도 그 줄을 고친다) */
  tried?: Record<string, string>
  /** D-1015 줄 → 넣은 할 일(한 줄로 들어간 것만) */
  ids: Record<string, string>
  /** D-1015 업체의 다음 약속으로 옮긴 줄 */
  moved: Record<string, { before: ClientOpsRecord; after: ClientOpsRecord }>
}

/** D-918 알려 달라고 한 줄이 있으면 — 이 기기 알림이 켜졌는지 한 마디(꺼져 있으면 할 일로만 들어간다) */
function remindNote(items: readonly CmdItem[], _today: string): string {
  const timed = items.filter((it) => it.remind && /^(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시/.test(it.content))
  if (!timed.length) return ''
  return readNotifyPref().on && notifyPermission() === 'granted' ? ' · 그 시각에 이 기기로 알려 드려요' : ' · 알림이 꺼져 있어 할 일로만 넣었어요(설정 › 먼저 알려 주기)'
}

export function useTodoCommand(onRecorded?: () => void) {
  const auth = useContext(AuthContext)
  const { showToast } = useToast()
  const viewing = useViewingPilot() !== null
  const [cmd, setCmd] = useState<TodoCmdState | null>(null)

  /** 판 열기 — 업체가 안 붙은 업무 줄은 고른 업체(pinned)에 · 바로 넣기(기본)면 열자마자 넣는다 */
  /** confirm — 시킨 말이 아닌 것(D-826 말끝 없이 적은 약속)은 설정이 '바로 넣기' 여도 판에서 한 번 누르게 */
  const start = (q: string, items: readonly TodoCommandItem[], pinned = '', confirm = false) => {
    const stamp = Date.now().toString(36)
    const next: TodoCmdState = { q: q.trim(), items: items.map((it, i) => ({ ...it, clientId: it.clientId ?? (pinned && it.kind === 'work' ? pinned : null), key: `${stamp}_${i}` })), saved: [], busy: false, ids: {}, moved: {} }
    setCmd(next)
    if (!confirm && readVoiceTodoMode() === 'auto') void saveState(next)
  }

  const save = () => (cmd ? saveState(cmd) : Promise.resolve())

  const saveState = async (cmd: TodoCmdState) => {
    if (cmd.busy || Object.keys(cmd.moved).length > 0) return
    const items = cmd.items.filter((it) => it.content.trim())
    if (items.length === 0) return setCmd(null)
    setCmd({ ...cmd, busy: true })
    const today = todayLocalDate()
    const made: JournalEntry[] = []
    const left: CmdItem[] = []
    // D-1025 들어간 줄 — 판에 남은(못 넣은) 줄과 섞어 '넣었어요' 라고 하지 않게 따로 든다
    const doneItems: CmdItem[] = [...(cmd.doneItems ?? [])]
    const ids: Record<string, string> = { ...cmd.ids }
    const tried: Record<string, string> = { ...cmd.tried }
    // D-918 알려 달라고 한 줄 — 넣은 할 일 id 를 이 기기에 표시(그 시각에 알린다)
    const remindMade: { id: string; lead?: number }[] = []
    let failure: unknown = null
    for (const it of items) {
      if (failure) {
        left.push(it)
        continue
      }
      // D-908 반복이면 날짜마다 한 줄(일정 화면의 반복과 같은 날짜) · 매일 고정은 한 줄
      const dates = it.daily ? [it.date || today] : todoDates(it, today)
      for (let j = 0; j < dates.length; j += 1) {
        const draftId = (j === 0 && tried[it.key]) || generateId()
        try {
          const entry = await createJournalEntry(auth?.currentWorkspaceId ?? null, auth?.session?.user.id ?? null, {
            draftId,
            entryType: 'follow_up',
            entryDate: today,
            content: it.content.trim(),
            clientId: it.kind === 'work' ? it.clientId : null,
            ...draftFields({ kind: it.kind, daily: it.daily, dueDate: dates[j] }),
          })
          made.push(entry)
          delete tried[it.key]
          if (dates.length === 1) ids[it.key] = entry.id
          if (it.remind) remindMade.push({ id: entry.id, ...(it.remindLead ? { lead: it.remindLead } : {}) })
        } catch (e) {
          failure = e
          tried[it.key] = draftId
          if (it.repeat && j > 0) doneItems.push({ ...it, key: `${it.key}_${j}`, repeat: { ...it.repeat, count: j } })
          // 못 넣은 날짜부터 남긴다(다시 누르면 그 날짜부터)
          left.push(it.repeat ? { ...it, date: dates[j], repeat: { ...it.repeat, count: dates.length - j } } : it)
          break
        }
      }
      if (!failure) doneItems.push(it)
    }
    markRemind(remindMade)
    if (made.length) onRecorded?.()
    const all = [...cmd.saved, ...made]
    // D-769 '방금 거 취소해 줘' — 넣은 할 일을 지우고 판을 닫는다(일부만 들어갔을 때도 들어간 것은 되돌릴 수 있게)
    if (all.length)
      rememberUndo(`할 일 ${all.length}개 넣기`, async () => {
        for (const e of all) await deleteJournalEntry(e)
        onRecorded?.()
        setCmd(null)
      })
    if (failure) {
      // 넣은 것은 그대로 · 못 넣은 줄만 판에 남긴다(다시 누르면 그 줄만)
      setCmd({ ...cmd, items: left, saved: all, part: all.length > 0, doneItems, ids, tried, busy: false })
      showToast(made.length ? `${made.length}개는 넣었고 ${left.length}개는 못 넣었어요 — [넣기] 를 한 번 더 눌러 주세요` : errorText(failure, '할 일을 넣지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
      return
    }
    setCmd({ ...cmd, items: doneItems, saved: all, part: false, doneItems: undefined, ids, busy: false })
    showToast(`할 일 ${all.length}개를 넣었어요 · ${todoCommandSummary(doneItems, today)}${remindNote(doneItems, today)}`)
    speakResult(`할 일 ${all.length}개를 넣었어요. ${doneItems.map((i) => i.content).slice(0, 3).join(', ')}`)
  }

  const undo = async () => {
    if (!cmd || cmd.busy || (cmd.saved.length === 0 && Object.keys(cmd.moved).length === 0)) return
    setCmd({ ...cmd, busy: true })
    const kept: JournalEntry[] = []
    // D-1015 다음 약속으로 옮긴 줄 — 업체의 약속을 그 전으로(그 뒤에 고친 칸은 그대로)
    const moved = { ...cmd.moved }
    for (const [key, m] of Object.entries(moved)) {
      try {
        await editClient(auth?.currentWorkspaceId ?? null, m.after.id, (latest) => undoAppt(latest, m.before, m.after))
        delete moved[key]
      } catch {
        setCmd({ ...cmd, moved, busy: false })
        showToast('되돌리지 못했어요 — 잠시 뒤 다시 눌러 주세요')
        return
      }
    }
    for (const e of cmd.saved) {
      try {
        await deleteJournalEntry(e)
      } catch {
        kept.push(e)
      }
    }
    onRecorded?.()
    if (kept.length) {
      setCmd({ ...cmd, saved: kept, moved, busy: false })
      showToast('몇 개는 되돌리지 못했어요 — 할 일 목록에서 지워 주세요')
      return
    }
    forgetUndo()
    // 판이 돌아온다 — 고쳐서 다시 넣을 수 있게
    setCmd({ ...cmd, items: cmd.part ? [...(cmd.doneItems ?? []), ...cmd.items] : cmd.items, part: false, doneItems: undefined, saved: [], ids: {}, moved, busy: false })
    showToast('되돌렸어요 — 고쳐서 다시 넣을 수 있어요')
  }

  /**
   * D-1015 넣은 미팅 할 일을 그 업체의 '다음 약속' 으로 — 업체 기록을 먼저 고치고(그 순간 저장된 판에) 할 일은 지운다(두 벌 남기지 않는다).
   * 할 일을 못 지우면 그렇다고 알린다.
   */
  const toAppt = async (key: string) => {
    // 대표가 팀장 화면을 볼 때는 팀장 업체의 약속을 고치지 않는다(약속 결과 창 · 말로 남긴 기록과 같게)
    if (!cmd || cmd.busy || cmd.moved[key] || viewing) return
    const said = cmd.items.find((x) => x.key === key)
    const saved0 = cmd.saved.find((e) => e.id === cmd.ids[key])
    if (!said?.clientId || !saved0) return
    setCmd({ ...cmd, busy: true })
    // 넣은 뒤 다른 곳에서 고쳤을 수 있다('4시로 바꿔 줘') — 지금 할 일의 글 · 날짜로 옮긴다
    let entry = saved0
    try {
      const now = await readJournalEntry(auth?.currentWorkspaceId ?? null, saved0.id)
      if (!now || now.completed) {
        setCmd({ ...cmd, busy: false })
        showToast(now ? '이미 끝낸 할 일이에요 — 다음 약속은 업체 화면에서 적어 주세요' : '그 사이 지운 할 일이에요 — 다음 약속은 업체 화면에서 적어 주세요')
        return
      }
      entry = now
    } catch (e) {
      setCmd({ ...cmd, busy: false })
      showToast(errorText(e, '다음 약속으로 옮기지 못했어요 — 할 일은 그대로 있어요'))
      return
    }
    const it = { ...said, clientId: entry.clientId || said.clientId, content: entry.content, date: entry.dueDate || said.date }
    const today = todayLocalDate()
    let before: ClientOpsRecord | null = null
    let after: ClientOpsRecord | null = null
    try {
      const saved = await editClient(auth?.currentWorkspaceId ?? null, it.clientId, (fresh) => {
        const appt = apptOfTodo(it, fresh, today)
        const next = appt ? withTodoAppt(fresh, appt, new Date().toISOString()) : null
        before = next ? fresh : null
        return next
      })
      after = before ? saved : null
    } catch (e) {
      setCmd({ ...cmd, busy: false })
      showToast(errorText(e, '다음 약속으로 옮기지 못했어요 — 할 일은 그대로 있어요'))
      return
    }
    if (!before || !after) {
      setCmd({ ...cmd, busy: false })
      showToast('그 사이 이 업체에 다른 다음 약속이 생겼어요 — 할 일은 그대로 두었어요')
      return
    }
    const move = { before: before as ClientOpsRecord, after: after as ClientOpsRecord }
    let left = cmd.saved
    let note = ''
    try {
      await deleteJournalEntry(entry)
      left = cmd.saved.filter((e) => e.id !== entry.id)
    } catch {
      note = ' · 할 일은 지우지 못했어요 — 할 일 목록에서 지워 주세요'
    }
    const stage = move.before.sales?.stage !== move.after.sales?.stage ? ` · '1차 미팅 예정' 으로 옮겼어요` : ''
    onRecorded?.()
    setCmd({ ...cmd, saved: left, moved: { ...cmd.moved, [key]: move }, busy: false })
    showToast(`${move.after.companyName} — 다음 약속으로 적었어요${stage}${note}`)
    // '방금 거 취소해 줘' — 이 옮기기 하나만: 업체의 약속을 그 전으로 · 지운 할 일을 다시 넣는다(같이 넣은 다른 할 일은 그대로)
    const dropped = left.length < cmd.saved.length ? entry : null
    rememberUndo(`다음 약속으로 옮기기 — ${move.after.companyName}`, async () => {
      await editClient(auth?.currentWorkspaceId ?? null, move.after.id, (latest) => undoAppt(latest, move.before, move.after))
      const back = dropped
        ? await createJournalEntry(auth?.currentWorkspaceId ?? null, auth?.session?.user.id ?? null, {
            entryType: dropped.entryType,
            entryDate: dropped.entryDate,
            content: dropped.content,
            clientId: dropped.clientId,
            serviceKey: dropped.serviceKey,
            dueDate: dropped.dueDate,
          })
        : entry
      onRecorded?.()
      setCmd((c) => {
        if (!c || !c.moved[key]) return c
        const moved = { ...c.moved }
        delete moved[key]
        return { ...c, moved, ids: { ...c.ids, [key]: back.id }, saved: [...c.saved.filter((e) => e.id !== back.id), back] }
      })
    })
  }

  const movedAny = !!cmd && Object.keys(cmd.moved).length > 0
  return {
    cmd,
    /** 아직 누르기를 기다리는 판인가(넣기 전) — 다음 약속으로 옮겨 넣은 할 일이 0 이 된 판은 아니다 */
    waiting: !!cmd && !cmd.busy && cmd.saved.length === 0 && !movedAny && cmd.items.length > 0,
    toAppt,
    /** 이 줄에 [다음 약속으로] 를 보일까 — 한 줄로 들어간 할 일이고, 그 업체에 아직 잡아 둔 약속이 없을 때 */
    canAppt: (it: CmdItem, record: ClientOpsRecord | undefined) => !viewing && !!cmd?.ids[it.key] && !!apptOfTodo(it, record, todayLocalDate()),
    /** D-1063 업체에 이미 적어 둔 다음 약속이 있어 그대로 두는 줄 — 말없이 할 일로만 남지 않게 한 줄로 */
    apptKept: (it: CmdItem, record: ClientOpsRecord | undefined) => (!viewing && cmd?.ids[it.key] ? apptInTheWay(it, record, todayLocalDate()) : null),
    start,
    save,
    undo,
    setItems: (items: CmdItem[]) => setCmd((c) => (c ? { ...c, items } : c)),
    close: () => setCmd(null),
    /** 다른 말을 보내면 접는다(넣는 중이면 그대로) */
    fold: () => setCmd((c) => (c && !c.busy ? null : c)),
  }
}
