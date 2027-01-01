import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, Check, NotebookPen, Pencil, Pin, PinOff, Trash2, X } from 'lucide-react'
import type { JournalEntry } from '../../types/bridge'
import { JOURNAL_TYPE_CLASS, JOURNAL_TYPE_LABEL } from '../../services/journalService'
import { daysLeftFrom, dueText } from '../../services/clientOpsAlerts'
import { DropdownMenu } from '../ui/DropdownMenu'
import { useToast } from '../ui/toastContext'
import { keepDraft, keptDraft, useDraftState } from '../../lib/useSessionDraft'

/** D-1086 처음 그리는 줄 · 더 볼 때마다 늘어나는 줄 — 한 해치(3,600줄)를 한꺼번에 그리면 여는 데만 10초가 넘었다 */
const FIRST = 20
const STEP = 60

/** 고치던 글을 남기는 곳 */
const EDIT_DRAFT = 'axmvp.draft.journalEdit'

/**
 * 업무 일기 목록 — 시간순 타임라인.
 * 할 일은 완료 체크, 모든 항목은 수정·삭제·고정이 된다.
 * 고객 이름을 누르면 그 업체 상세로 간다.
 *
 * D-692 한 줄로(대표 2026-11-29 '토스처럼' ①) — 예전에는 카드마다 [완료] [고치기] [고정] [지우기] 가 늘 펼쳐져
 * 기록 3장에 단추 10개였다. 이제 할 일은 왼쪽 동그라미 하나로 끝내고(끝내면 아래에 '완료했어요 · 되돌리기'),
 * 고치기 · 고정 · 지우기는 오른쪽 ⋯ 안에 글자 그대로(D-122 — 아이콘만 두지 않는다). 지우기는 지금처럼 한 번 더 묻는다.
 */
export function JournalList({
  entries,
  clientNames,
  today,
  onToggleComplete,
  onTogglePin,
  onEdit,
  onDelete,
  showClient = true,
  showDate = true,
  emptyTitle = '오늘 기록된 업무가 없습니다.',
  emptyHint = '통화·결정·할 일을 바로 남겨두면 나중에 고객별 이력이 이어집니다.',
}: {
  entries: JournalEntry[]
  clientNames: Map<string, string>
  today: string
  /** 저장이 끝날 때까지 그 줄의 단추를 잠근다 — 두 번 눌러 예전 값으로 덮지 않게(D-122) */
  onToggleComplete: (e: JournalEntry) => unknown
  onTogglePin: (e: JournalEntry) => unknown
  /** false 를 돌려주면(저장 실패) 고치던 칸을 닫지 않는다 */
  onEdit: (e: JournalEntry, content: string) => unknown
  onDelete: (e: JournalEntry) => void
  showClient?: boolean
  showDate?: boolean
  emptyTitle?: string
  emptyHint?: string
}) {
  /** D-1048 고치던 글(줄마다) — 다른 화면에 다녀와도 남는다 */
  const [edits, setEdits] = useDraftState<Record<string, string>>(EDIT_DRAFT, {})
  const setDraft = (id: string, text: string) => setEdits((m) => ({ ...m, [id]: text }))
  const endEdit = (id: string) =>
    setEdits((m) => {
      const { [id]: _gone, ...rest } = m
      return rest
    })
  const [busyId, setBusyId] = useState<string | null>(null)
  const { showToast } = useToast()
  const [limit, setLimit] = useState(FIRST)
  // 고치던 글이 있는 줄은 뒤에 있어도 그린다 — 남겨 둔 글이 [더 보기] 뒤로 숨지 않게
  const rows = entries.length <= limit ? entries : entries.filter((e, i) => i < limit || edits[e.id] !== undefined)
  // 되돌리기는 누르는 순간의 가장 새 기록으로(알림이 떠 있는 동안 목록이 다시 읽힌다)
  const latest = useRef(entries)
  useEffect(() => {
    latest.current = entries
  }, [entries])
  /** 한 줄씩 차례로 — 저장 중인 줄은 다른 단추가 먹지 않는다 */
  const run = async (e: JournalEntry, fn: () => unknown): Promise<unknown> => {
    if (busyId === e.id) return false
    setBusyId(e.id)
    try {
      return await fn()
    } finally {
      setBusyId(null)
    }
  }
  const complete = async (e: JournalEntry) => {
    const ok = await run(e, () => onToggleComplete(e))
    if (ok === false || e.completed) return
    showToast('완료했어요.', {
      label: '되돌리기',
      onClick: () => {
        const now = latest.current.find((x) => x.id === e.id)
        if (now?.completed) void run(now, () => onToggleComplete(now))
      },
    })
  }
  const saveEdit = async (e: JournalEntry) => {
    const text = (edits[e.id] ?? '').trim()
    if (text === '') return
    // 저장하면 목록을 다시 읽느라 이 칸이 새로 그려진다 — 남겨 둔 글을 먼저 빼 둬야 고친 뒤에도 고치는 칸이 열린 채가 아니다(실패하면 다시 남긴다)
    const { [e.id]: _saving, ...rest } = keptDraft<Record<string, string>>(EDIT_DRAFT) ?? {}
    keepDraft(EDIT_DRAFT, rest)
    const ok = await run(e, () => onEdit(e, text))
    if (ok !== false) endEdit(e.id)
    else setDraft(e.id, text)
  }

  if (entries.length === 0) {
    return (
      // 빈 상태는 휴대폰에서 한 줄로 눕힌다 — 아무것도 없다는 말이 화면 반쪽을
      // 차지하면 아래 내용이 그만큼 밀린다
      <div className="flex items-center gap-3 rounded-(--radius-panel) border border-dashed border-slate-300 bg-white px-4 py-4 sm:flex-col sm:justify-center sm:py-8 sm:text-center">
        <NotebookPen aria-hidden="true" className="size-6 shrink-0 text-slate-300 sm:size-7" />
        <div className="min-w-0">
          <p className="text-[1rem] font-medium break-keep text-slate-600">{emptyTitle}</p>
          {emptyHint && <p className="mt-0.5 max-w-md text-[0.875rem] break-keep text-slate-500">{emptyHint}</p>}
        </div>
      </div>
    )
  }

  const timeOf = (iso: string) => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  const list = (
    <ol className="flex flex-col gap-2">
      {rows.map((e) => {
        const editing = edits[e.id] !== undefined
        const draft = edits[e.id] ?? ''
        const clientName = e.clientId ? clientNames.get(e.clientId) : undefined
        const isFollow = e.entryType === 'follow_up'
        const left = isFollow && e.dueDate ? daysLeftFrom(today, e.dueDate) : null
        const overdue = isFollow && !e.completed && left !== null && left < 0
        return (
          <li
            key={e.id}
            data-journal-row={e.id}
            className={`flex items-start gap-3 rounded-(--radius-card) border bg-white py-2.5 pr-1.5 pl-3 shadow-(--shadow-card) ${
              e.pinned ? 'border-highlight-500' : overdue ? 'border-danger-200' : 'border-slate-200'
            } ${e.completed ? 'opacity-70' : ''}`}
          >
            {isFollow ? (
              <button
                type="button"
                onClick={() => void complete(e)}
                disabled={busyId === e.id || editing}
                aria-pressed={e.completed}
                aria-label={e.completed ? '완료 취소' : '완료'}
                title={e.completed ? '완료 취소' : '완료'}
                data-testid="journal-done"
                className="tap group -my-1 -ml-1.5 flex size-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
              >
                <span
                  className={`flex size-6 items-center justify-center rounded-full border-2 transition-colors ${
                    e.completed ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 text-transparent group-hover:border-brand-500 group-hover:text-brand-500'
                  }`}
                >
                  <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
                </span>
              </button>
            ) : (
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center pt-0.5">
                <NotebookPen className="size-4.5 text-slate-400" />
              </span>
            )}

            <div className="min-w-0 flex-1 pt-1">
              {editing ? (
                <div>
                  <textarea
                    value={draft}
                    onChange={(ev) => setDraft(e.id, ev.target.value)}
                    rows={3}
                    aria-label="기록 수정"
                    className="w-full rounded-(--radius-control) border border-slate-300 px-3 py-2 text-[1rem] focus:border-brand-500 focus:outline-none"
                  />
                  <div className="mt-2 mb-1 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void saveEdit(e)}
                      disabled={draft.trim() === '' || busyId === e.id}
                      className="tap inline-flex h-10 items-center gap-1 rounded-(--radius-control) bg-brand-600 px-3.5 text-[0.9375rem] font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                      <Check aria-hidden="true" className="size-4" /> {busyId === e.id ? '저장 중…' : '저장'}
                    </button>
                    <button
                      type="button"
                      onClick={() => endEdit(e.id)}
                      className="tap inline-flex h-10 items-center gap-1 rounded-(--radius-control) border border-slate-200 px-3.5 text-[0.9375rem] text-slate-600 hover:bg-slate-50"
                    >
                      <X aria-hidden="true" className="size-4" /> 취소
                    </button>
                  </div>
                </div>
              ) : (
                <p className={`text-[1rem] leading-snug break-keep whitespace-pre-wrap text-slate-800 ${e.completed ? 'line-through' : ''}`}>
                  {e.content}
                </p>
              )}
              {/* 종류 · 업체 · 날짜 · 시각 · 기한 — 작은 글 한 줄(예전에는 내용 위 칩 줄) */}
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.875rem] text-slate-500">
                <span className={`rounded-full px-1.5 text-[0.8125rem] font-semibold ${JOURNAL_TYPE_CLASS[e.entryType]}`}>
                  {JOURNAL_TYPE_LABEL[e.entryType]}
                </span>
                {showClient && clientName && e.clientId && (
                  <Link to={`/ops/clients/${e.clientId}`} className="min-w-0 font-semibold [overflow-wrap:anywhere] text-brand-700 hover:underline">
                    {clientName}
                  </Link>
                )}
                {showDate && <span>{e.entryDate}</span>}
                <span className="text-slate-400">{timeOf(e.createdAt)}</span>
                {isFollow && e.dueDate && (
                  <span className={`inline-flex items-center gap-1 ${overdue ? 'font-semibold text-danger-600' : ''}`}>
                    <CalendarClock aria-hidden="true" className="size-3.5" />
                    {e.dueDate} · {e.completed ? '완료' : dueText(left)}
                  </span>
                )}
                {e.pinned && (
                  <span className="inline-flex items-center gap-0.5 text-highlight-700">
                    <Pin aria-hidden="true" className="size-3.5" />
                    고정
                  </span>
                )}
              </div>
            </div>

            {!editing && (
              <DropdownMenu
                ariaLabel="이 기록 관리"
                size="lg"
                disabled={busyId === e.id}
                items={[
                  { key: 'edit', label: '고치기', icon: Pencil, onSelect: () => setDraft(e.id, e.content) },
                  { key: 'pin', label: e.pinned ? '고정 풀기' : '고정', icon: e.pinned ? PinOff : Pin, onSelect: () => void run(e, () => onTogglePin(e)) },
                  { key: 'delete', label: '지우기', icon: Trash2, danger: true, onSelect: () => onDelete(e) },
                ]}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
  if (entries.length <= limit) return list
  return (
    <div className="flex flex-col gap-2">
      {list}
      <button type="button" onClick={() => setLimit((n) => n + STEP)} data-testid="journal-more" className="tap t-sub min-h-11 self-center px-4 font-semibold text-brand-700 hover:underline">
        {(entries.length - limit).toLocaleString('ko-KR')}건 더 보기
      </button>
    </div>
  )
}
