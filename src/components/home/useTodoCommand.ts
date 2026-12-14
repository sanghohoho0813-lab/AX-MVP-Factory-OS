/**
 * D-760 '이렇게 넣을게요' 판의 상태 · 넣기 · 되돌리기 — 오늘 대화창과 AI 비서가 같이 쓴다(D-761).
 * 넣기는 업무 일기 할 일(draftFields) · 일부만 넣고 끊기면 못 넣은 줄만 판에 · 되돌리기는 넣은 것 지우고 판이 돌아온다.
 * D-763 기본은 '바로 넣기' — 판을 열자마자 넣고 넣은 판([되돌리기] · [일정에서 보기])을 보인다. 설정 › 계정 · 보기 '말로 할 일 넣기' 로 '확인하고 넣기'.
 */
import { useContext, useState } from 'react'
import { AuthContext } from '../../auth/authContext'
import { createJournalEntry, deleteJournalEntry } from '../../services/journalService'
import { draftFields } from '../../services/journalKind'
import { todoCommandSummary, todoDates, type TodoCommandItem } from '../../services/homeAsk/todoCommand'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { useToast } from '../ui/toastContext'
import { readVoiceTodoMode } from '../../lib/voiceTodoPref'
import { speakResult } from '../../lib/speakPref'
import { notifyPermission, readNotifyPref } from '../../lib/notifyPref'
import { markRemind } from '../../services/notify/remindAt'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import type { JournalEntry } from '../../types/bridge'
import type { CmdItem } from './TodoCommandCard'

export interface TodoCmdState {
  q: string
  items: CmdItem[]
  saved: JournalEntry[]
  busy: boolean
}

/** D-918 알려 달라고 한 줄이 있으면 — 이 기기 알림이 켜졌는지 한 마디(꺼져 있으면 할 일로만 들어간다) */
function remindNote(items: readonly CmdItem[], today: string): string {
  const timed = items.filter((it) => it.remind && (it.date === today || it.daily || !!it.repeat) && /^(?:(?:오전|오후|아침|저녁|낮|밤|새벽)\s)?\d{1,2}시/.test(it.content))
  if (!timed.length) return ''
  return readNotifyPref().on && notifyPermission() === 'granted' ? ' · 그 시각에 이 기기로 알려 드려요' : ' · 알림이 꺼져 있어 할 일로만 넣었어요(설정 › 먼저 알려 주기)'
}

export function useTodoCommand(onRecorded?: () => void) {
  const auth = useContext(AuthContext)
  const { showToast } = useToast()
  const [cmd, setCmd] = useState<TodoCmdState | null>(null)

  /** 판 열기 — 업체가 안 붙은 업무 줄은 고른 업체(pinned)에 · 바로 넣기(기본)면 열자마자 넣는다 */
  /** confirm — 시킨 말이 아닌 것(D-826 말끝 없이 적은 약속)은 설정이 '바로 넣기' 여도 판에서 한 번 누르게 */
  const start = (q: string, items: readonly TodoCommandItem[], pinned = '', confirm = false) => {
    const stamp = Date.now().toString(36)
    const next: TodoCmdState = { q: q.trim(), items: items.map((it, i) => ({ ...it, clientId: it.clientId ?? (pinned && it.kind === 'work' ? pinned : null), key: `${stamp}_${i}` })), saved: [], busy: false }
    setCmd(next)
    if (!confirm && readVoiceTodoMode() === 'auto') void saveState(next)
  }

  const save = () => (cmd ? saveState(cmd) : Promise.resolve())

  const saveState = async (cmd: TodoCmdState) => {
    if (cmd.busy) return
    const items = cmd.items.filter((it) => it.content.trim())
    if (items.length === 0) return setCmd(null)
    setCmd({ ...cmd, busy: true })
    const today = todayLocalDate()
    const made: JournalEntry[] = []
    const left: CmdItem[] = []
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
        try {
          const entry = await createJournalEntry(auth?.currentWorkspaceId ?? null, auth?.session?.user.id ?? null, {
            entryType: 'follow_up',
            entryDate: today,
            content: it.content.trim(),
            clientId: it.kind === 'work' ? it.clientId : null,
            ...draftFields({ kind: it.kind, daily: it.daily, dueDate: dates[j] }),
          })
          made.push(entry)
          if (it.remind) remindMade.push({ id: entry.id, ...(it.remindLead ? { lead: it.remindLead } : {}) })
        } catch (e) {
          failure = e
          // 못 넣은 날짜부터 남긴다(다시 누르면 그 날짜부터)
          left.push(it.repeat ? { ...it, date: dates[j], repeat: { ...it.repeat, count: dates.length - j } } : it)
          break
        }
      }
    }
    markRemind(remindMade)
    if (made.length) onRecorded?.()
    if (failure) {
      // 넣은 것은 그대로 · 못 넣은 줄만 판에 남긴다(다시 누르면 그 줄만)
      setCmd({ ...cmd, items: left, saved: [...cmd.saved, ...made], busy: false })
      showToast(made.length ? `${made.length}개는 넣었고 ${left.length}개는 못 넣었어요 — [넣기] 를 한 번 더 눌러 주세요` : errorText(failure, '할 일을 넣지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
      return
    }
    const all = [...cmd.saved, ...made]
    setCmd({ ...cmd, items, saved: all, busy: false })
    showToast(`할 일 ${all.length}개를 넣었어요 · ${todoCommandSummary(items, today)}${remindNote(items, today)}`)
    speakResult(`할 일 ${all.length}개를 넣었어요. ${items.map((i) => i.content).slice(0, 3).join(', ')}`)
    // D-769 '방금 거 취소해 줘' — 넣은 할 일을 지우고 판을 닫는다
    rememberUndo(`할 일 ${all.length}개 넣기`, async () => {
      for (const e of all) await deleteJournalEntry(e)
      onRecorded?.()
      setCmd(null)
    })
  }

  const undo = async () => {
    if (!cmd || cmd.busy || cmd.saved.length === 0) return
    setCmd({ ...cmd, busy: true })
    const kept: JournalEntry[] = []
    for (const e of cmd.saved) {
      try {
        await deleteJournalEntry(e)
      } catch {
        kept.push(e)
      }
    }
    onRecorded?.()
    if (kept.length) {
      setCmd({ ...cmd, saved: kept, busy: false })
      showToast('몇 개는 되돌리지 못했어요 — 할 일 목록에서 지워 주세요')
      return
    }
    forgetUndo()
    // 판이 돌아온다 — 고쳐서 다시 넣을 수 있게
    setCmd({ ...cmd, saved: [], busy: false })
    showToast('되돌렸어요 — 고쳐서 다시 넣을 수 있어요')
  }

  return {
    cmd,
    start,
    save,
    undo,
    setItems: (items: CmdItem[]) => setCmd((c) => (c ? { ...c, items } : c)),
    close: () => setCmd(null),
    /** 다른 말을 보내면 접는다(넣는 중이면 그대로) */
    fold: () => setCmd((c) => (c && !c.busy ? null : c)),
  }
}
