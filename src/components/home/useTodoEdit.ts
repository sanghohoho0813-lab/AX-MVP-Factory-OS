/**
 * D-764 말로 할 일 끝내기 · 미루기 · 옮기기 — 오늘 대화창과 AI 비서가 같이 쓴다.
 * 찾기(규칙 · todoEdit) → 한 줄이 분명하면 묻지 않고 바로 바꾸고 [되돌리기] · 여럿이면 '어느 할 일인가요?' · 없으면 한 줄.
 * '끝났어 · 했어' 처럼 흔한 말(casual)은 맞는 할 일이 없으면 판 없이 보통 물음으로 넘긴다(onMiss).
 */
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { updateJournalEntry } from '../../services/journalService'
import { dailyPatch, isDailyTodo, todoDoneOn, touchesDaily } from '../../services/journalKind'
import { recordMove, todoDay } from '../../services/todoTrail'
import { markOf, readMarks, setMark, type MarkColor } from '../../services/todoMarks'
import { markRemind, readRemindIds, readRemindLeads, unmarkRemind } from '../../services/notify/remindAt'
import { matchTodoEdit, todoEditDoneText, todoEditPatch, type TodoEditCommand } from '../../services/homeAsk/todoEdit'
import { nowIso, todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { useToast } from '../ui/toastContext'
import { speakResult } from '../../lib/speakPref'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import type { JournalEntry } from '../../types/bridge'

export type TodoEditPhase = 'finding' | 'done' | 'choose' | 'none'

export interface TodoEditState {
  q: string
  cmd: TodoEditCommand
  phase: TodoEditPhase
  /** 바꾼 할 일 — 되돌리기용(바꾸기 전 · 뒤) · D-850 중요 표시를 바꿨으면 전의 색(없었으면 null) */
  applied: { before: JournalEntry; after: JournalEntry; prevMark?: MarkColor | null; prevRemind?: number | null }[]
  /** 고르기 · 못 찾았을 때 보여 줄 할 일 */
  choices: JournalEntry[]
  busy: boolean
}

export interface TodoEditDeps {
  load: () => Promise<JournalEntry[]>
  clientName: (id: string) => string
  /** 흔한 말인데 맞는 할 일이 없을 때 — 보통 물음으로 */
  onMiss?: (q: string) => void
  /** D-1007 약속 결과 창으로 옮기기 직전 — AI 비서가 그 대화에 한 장을 남긴다 */
  onAppt?: (appt: { path: string; name: string }) => void
  onRecorded?: () => void
}

/** 못 찾았을 때 고를 거리 — 남은 할 일 가운데 오늘 · 밀린 것 먼저(최대 5) */
function nearestOpen(entries: readonly JournalEntry[], today: string, move: boolean, reopen = false): JournalEntry[] {
  // D-849 다시 열기 — 최근에 끝낸 할 일에서 고른다
  if (reopen)
    return entries
      .filter((e) => e.entryType === 'follow_up' && todoDoneOn(e, today))
      .sort((a, b) => String(b.completedAt ?? '').localeCompare(String(a.completedAt ?? '')))
      .slice(0, 5)
  return entries
    .filter((e) => e.entryType === 'follow_up' && !todoDoneOn(e, today) && !(move && isDailyTodo(e)))
    .filter((e) => isDailyTodo(e) || todoDay(e) <= today)
    .sort((a, b) => todoDay(b).localeCompare(todoDay(a)) || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 5)
}

export function useTodoEdit(deps: TodoEditDeps) {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [state, setState] = useState<TodoEditState | null>(null)
  const depsRef = useRef(deps)
  depsRef.current = deps
  const seq = useRef(0)

  const apply = async (base: TodoEditState, targets: readonly JournalEntry[], rest = '') => {
    const today = todayLocalDate()
    setState({ ...base, busy: true })
    const applied: TodoEditState['applied'] = []
    let failure: unknown = null
    const one = async (e: JournalEntry): Promise<void> => {
      try {
        // D-850 중요 표시 — 업무 일기 표가 아니라 표시 창고(할 일 창의 색 고르기와 같은 함수)
        if (base.cmd.action === 'mark') {
          const prevMark = markOf(readMarks(), e.id)
          setMark(e.id, base.cmd.mark ?? null)
          applied.push({ before: e, after: e, prevMark })
          return
        }
        // D-931 알림 달기 — 업무 일기 표가 아니라 이 기기 표시(remindAt — '30분 뒤에 알려 줘' 와 같은 창고)
        if (base.cmd.action === 'remind') {
          const prevRemind = readRemindIds().has(e.id) ? (readRemindLeads().get(e.id) ?? 0) : null
          // D-933 lead 가 음수면 알림을 뺀다
          if ((base.cmd.lead ?? 0) < 0) unmarkRemind(e.id)
          else markRemind([{ id: e.id, lead: base.cmd.lead ?? 0 }])
          applied.push({ before: e, after: e, prevRemind })
          return
        }
        const raw = todoEditPatch(base.cmd, e, today, depsRef.current.clientName)
        const patch = base.cmd.action === 'done' ? dailyPatch(e, raw, today, nowIso()) : raw
        const after = await updateJournalEntry(e, patch)
        // 더 나중 날로 옮기면 떠난 날에 흔적(D-486) — 매일 고정은 흔적 없이
        if (base.cmd.action === 'move' && !touchesDaily(e, patch)) recordMove(e.id, todoDay(e), after.dueDate || todoDay(e))
        applied.push({ before: e, after })
      } catch (err) {
        failure = err
      }
    }
    // 여섯씩 같이 — '밀린 거 다 끝내 줘' 가 수십 줄일 때 하나씩 기다리지 않게. 하나라도 못 바꾸면 거기서 멈춘다
    for (let i = 0; i < targets.length && !failure; i += 6) await Promise.all(targets.slice(i, i + 6).map(one))
    if (applied.length) depsRef.current.onRecorded?.()
    if (!applied.length) {
      setState({ ...base, busy: false })
      showToast(errorText(failure, '할 일을 바꾸지 못했어요 — 잠시 뒤 다시 말해 주세요'))
      return
    }
    setState({ ...base, phase: 'done', applied, choices: [], busy: false })
    const head = todoEditDoneText(base.cmd, applied.length, today, applied[0].after.dueDate)
    showToast([head, failure ? `${targets.length - applied.length}개는 못 바꿨어요` : '', rest].filter(Boolean).join(' · '))
    speakResult(`${head}. ${applied.map((a) => a.after.content).slice(0, 2).join(', ')}`)
    // D-769 '방금 거 취소해 줘' — 바꾸기 전으로
    rememberUndo(head, async () => {
      const left = await revert(base.cmd.action === 'move', applied)
      depsRef.current.onRecorded?.()
      if (left.length) {
        // D-1025 못 되돌렸으면 그렇다고 — '되돌렸어요' 라고 하지 않는다(남은 것만 다시 되돌릴 수 있게)
        setState({ ...base, phase: 'done', applied: left, choices: [], busy: false })
        throw new Error(left.length < applied.length ? `${applied.length - left.length}개만 되돌렸어요 — 나머지는 [되돌리기] 를 다시 눌러 주세요` : '되돌리지 못했어요 — 잠시 뒤 다시 해 주세요')
      }
      setState(null)
    })
  }

  /** 말 → 찾기 → 바로 바꾸기 / 고르기 / 못 찾음 */
  const start = async (q: string, cmd: TodoEditCommand) => {
    const my = ++seq.current
    const base: TodoEditState = { q: q.trim(), cmd, phase: 'finding', applied: [], choices: [], busy: true }
    setState(base)
    let entries: JournalEntry[] = []
    try {
      entries = await depsRef.current.load()
    } catch (e) {
      if (my !== seq.current) return
      setState(null)
      showToast(errorText(e, '할 일 목록을 읽지 못했어요 — 잠시 뒤 다시 말해 주세요'))
      return
    }
    if (my !== seq.current) return
    const today = todayLocalDate()
    const m = matchTodoEdit(cmd, entries, today, depsRef.current.clientName, Date.parse(nowIso()))
    const ready = { ...base, busy: false }
    const rest = [m.more ? `${m.more}개가 더 남았어요` : '', m.reply ? `고객 반응 확인 ${m.reply}개는 남겨 두었어요` : ''].filter(Boolean).join(' · ')
    if (m.picked.length) return apply(ready, m.picked, rest)
    // 남은 것이 고객 반응을 확인하는 할 일뿐이면 — 못 찾았다고 하지도, 한꺼번에 '확인함' 으로 만들지도 않는다
    if (m.reply) {
      setState(null)
      showToast(`남은 것은 고객 반응 확인 ${m.reply}개예요 — 그 할 일을 눌러 하나씩 반응을 남겨 주세요`)
      return
    }
    // D-1007 맞는 할 일이 없고 그 업체에 적어 둔 약속이면 — 약속 결과 창으로('했어요 · 바뀌었어요' 를 고른 채 · 저장은 사람이)
    if (cmd.appt && !m.choices.length) {
      setState(null)
      depsRef.current.onAppt?.(cmd.appt)
      navigate(cmd.appt.path)
      showToast(`${cmd.appt.name} 약속 결과 — 맞으면 저장을 누르세요`)
      return
    }
    if (cmd.casual && !m.choices.length) {
      // '얘기했어' 처럼 할 일과 상관없는 말 — 판 없이 보통 물음으로
      setState(null)
      depsRef.current.onMiss?.(q)
      return
    }
    if (m.choices.length) return setState({ ...ready, phase: 'choose', choices: m.choices })
    setState({ ...ready, phase: 'none', choices: nearestOpen(entries, today, cmd.action === 'move', cmd.action === 'reopen') })
  }

  const pick = (e: JournalEntry) => {
    if (!state || state.busy) return
    void apply(state, [e])
  }

  /** 바꾸기 전으로 — 못 되돌린 줄을 돌려준다 */
  const revert = async (move: boolean, applied: TodoEditState['applied']): Promise<TodoEditState['applied']> => {
    const left: TodoEditState['applied'] = []
    for (const a of applied) {
      try {
        // D-850 중요 표시는 전의 색으로
        if (a.prevMark !== undefined) {
          setMark(a.before.id, a.prevMark)
          continue
        }
        // D-931 알림은 전으로(없었으면 뺀다)
        if (a.prevRemind !== undefined) {
          if (a.prevRemind === null) unmarkRemind(a.before.id)
          else markRemind([{ id: a.before.id, lead: a.prevRemind }])
          continue
        }
        // D-848 시각을 바꿨으면 글도 그때로
        // D-905 업체를 바꿨으면 업체도 그때로
        await updateJournalEntry(a.after, { completed: a.before.completed, completedAt: a.before.completedAt, dueDate: a.before.dueDate, ...(a.after.content !== a.before.content ? { content: a.before.content } : {}), ...(a.after.clientId !== a.before.clientId ? { clientId: a.before.clientId } : {}) })
        if (move && a.after.dueDate) recordMove(a.before.id, a.after.dueDate, todoDay(a.before))
      } catch {
        left.push(a)
      }
    }
    return left
  }

  const undo = async () => {
    const cur = state
    if (!cur || cur.busy || !cur.applied.length) return
    setState({ ...cur, busy: true })
    const left = await revert(cur.cmd.action === 'move', cur.applied)
    if (!left.length) forgetUndo()
    depsRef.current.onRecorded?.()
    if (left.length) {
      setState({ ...cur, applied: left, busy: false })
      showToast(left.length < cur.applied.length ? '몇 개는 되돌리지 못했어요 — 한 번 더 눌러 주세요' : '되돌리지 못했어요 — 잠시 뒤 다시 눌러 주세요')
      return
    }
    setState(null)
    showToast('되돌렸어요')
  }

  return {
    state,
    start: (q: string, cmd: TodoEditCommand) => void start(q, cmd),
    pick,
    undo: () => void undo(),
    close: () => {
      seq.current += 1
      setState(null)
    },
    /** 다른 말을 보내면 접는다(바꾸는 중이면 그대로) */
    fold: () => setState((s) => (s && !s.busy ? null : s)),
  }
}
