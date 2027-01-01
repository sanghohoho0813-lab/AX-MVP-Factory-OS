/** D-1086 밀린 할 일 한 번에 정리 — 오래된 것부터 · 처음에는 아무것도 골라 두지 않는다. 규칙은 services/tidyTodos */
import { useEffect, useRef, useState } from 'react'
import type { JournalEntry } from '../../types/bridge'
import { isReplyTodo } from '../../services/pitchState'
import { lateDaysOf, OLD_TODO_DAYS, tidyTodos, undoTidy, type TidyHow } from '../../services/tidyTodos'
import { rememberUndo } from '../../services/command/lastUndo'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'

const PAGE = 20
const ymd = (d: string, today: string) => (d.slice(0, 4) === today.slice(0, 4) ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : `${d.slice(0, 4)}.${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`)

export function TidyTodosSheet({
  entries,
  today,
  clientNames,
  canReply,
  onPickOne,
  onChanged,
  onClose,
}: {
  /** 기한이 지났는데 안 끝낸 할 일 */
  entries: readonly JournalEntry[]
  today: string
  clientNames: ReadonlyMap<string, string>
  /** 반응 창을 바로 열 수 있는 할 일인지 — 못 열면(보관한 업체 등) 그 할 일 창 */
  canReply: (e: JournalEntry) => boolean
  /** 한 줄만 따로 — 그 할 일 창(고치기 · 하루 미루기 · 지우기) · 반응 확인이면 반응 창 */
  onPickOne: (e: JournalEntry) => void
  onChanged: () => Promise<unknown> | void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const [picked, setPicked] = useState<string[]>([])
  const [shown, setShown] = useState(PAGE)
  const [busy, setBusy] = useState<{ how: TidyHow; n: number } | null>(null)
  const [error, setError] = useState('')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const rows = [...entries].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt))
  const pickable = rows.filter((e) => !isReplyTodo(e))
  const old = pickable.filter((e) => lateDaysOf(e, today) > OLD_TODO_DAYS)
  const on = pickable.filter((e) => picked.includes(e.id))
  const isAll = (list: readonly JournalEntry[]) => list.length > 0 && on.length === list.length && list.every((e) => picked.includes(e.id))
  const toggle = (id: string) => setPicked((l) => (l.includes(id) ? l.filter((k) => k !== id) : [...l, id]))
  const chips = [...(old.length > 0 && old.length < pickable.length ? [{ key: 'old', label: `한 달 넘은 것 ${old.length}`, list: old }] : []), { key: 'all', label: `모두 ${pickable.length}`, list: pickable }]

  const run = async (how: TidyHow) => {
    if (busy || !on.length) return
    setBusy({ how, n: 0 })
    setError('')
    const res = await tidyTodos(on, how, today, (n) => setBusy({ how, n }))
    const fresh = await Promise.resolve(onChanged()).then(
      () => true,
      () => false,
    )
    setBusy(null)
    setPicked([])
    const missed = res.failed.length ? `${res.failed.length}개는 저장하지 못했어요` : ''
    if (res.changed.length) {
      const said = how === 'done' ? `할 일 ${res.changed.length}개를 끝낸 것으로 정리했어요` : `할 일 ${res.changed.length}개를 오늘로 옮겼어요`
      const back = async () => {
        const left = await undoTidy(res)
        await onChanged()
        if (left) throw new Error(`${left}개는 되돌리지 못했어요 — 일정에서 봐 주세요`)
      }
      rememberUndo(said, back)
      showToast([said, alive.current ? '' : missed, fresh ? '' : '목록은 새로 고치면 맞아요'].filter(Boolean).join(' · '), { label: '되돌리기', onClick: () => void back().then(() => showToast('되돌렸어요'), (e: Error) => showToast(e.message)) })
    }
    // 저장하는 동안 창을 닫았으면 창 안의 글은 안 보인다 — 알림으로
    if (missed && !alive.current && !res.changed.length) showToast(`할 일 ${missed} — 잠시 뒤 다시 해 주세요`)
    if (missed) setError(`${missed}. 다시 골라 눌러 주세요.`)
    else if (res.changed.length >= rows.length) onClose()
  }

  return (
    <BottomSheet
      title={`밀린 할 일 ${rows.length}건`}
      onClose={onClose}
      footer={
        rows.length === 0 ? undefined : (
          <div className="flex flex-col gap-2">
            {error && (
              <p role="alert" className="t-sub break-keep text-danger-700" data-testid="tidy-error">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => void run('today')} disabled={!!busy || on.length === 0} data-testid="tidy-today">
                {busy?.how === 'today' ? `옮기는 중 ${busy.n}/${on.length}` : '오늘로 옮기기'}
              </Button>
              <Button variant="primary" className="flex-1" onClick={() => void run('done')} disabled={!!busy || on.length === 0} data-testid="tidy-done">
                {busy?.how === 'done' ? `정리하는 중 ${busy.n}/${on.length}` : on.length ? `${on.length}개 끝낸 것으로` : '끝낸 것으로'}
              </Button>
            </div>
          </div>
        )
      }
    >
      <fieldset disabled={!!busy} className="flex min-w-0 flex-col gap-3" data-testid="tidy-sheet">
        {rows.length === 0 ? (
          <p className="t-body break-keep text-slate-600">밀린 할 일이 없어요.</p>
        ) : (
          <>
            <p className="t-sub break-keep text-slate-600">이미 했거나 안 해도 되는 일은 끝낸 것으로 두세요. 기록은 남아요.</p>
            <div className="flex flex-wrap items-center gap-2">
              {pickable.length > 0 &&
                chips.map((c) => {
                  const sel = isAll(c.list)
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={sel}
                      onClick={() => setPicked(sel ? [] : c.list.map((e) => e.id))}
                      data-testid={`tidy-pick-${c.key}`}
                      className={`tap t-sub min-h-10 rounded-full border px-3.5 font-semibold ${sel ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300'}`}
                    >
                      {sel ? '고름 풀기' : `${c.label} 고르기`}
                    </button>
                  )
                })}
            </div>
            <ul className="-mx-1 flex flex-col divide-y divide-slate-100" data-testid="tidy-list">
              {rows.slice(0, shown).map((e) => {
                const reply = isReplyTodo(e)
                const name = e.clientId ? clientNames.get(e.clientId) : undefined
                const body = (
                  <span className="min-w-0 flex-1 text-left">
                    <span className="t-body line-clamp-2 break-keep text-slate-900 [overflow-wrap:anywhere]">{e.content}</span>
                    <span className="t-sub block break-keep text-slate-600">
                      {name ? `${name} · ` : ''}
                      {ymd(e.dueDate, today)}
                      <span className="font-semibold text-danger-700"> · {lateDaysOf(e, today)}일 지남</span>
                    </span>
                  </span>
                )
                return (
                  <li key={e.id} data-testid="tidy-row" data-id={e.id} data-reply={reply ? '1' : undefined}>
                    {reply ? (
                      <button type="button" onClick={() => onPickOne(e)} className="tap flex min-h-14 w-full items-center gap-3 rounded-(--radius-control) px-1 py-2 hover:bg-slate-50">
                        {body}
                        <span className="t-sub shrink-0 font-semibold text-brand-700">{canReply(e) ? '반응 적기 ›' : '열기 ›'}</span>
                      </button>
                    ) : (
                      <div className="flex items-center">
                        <label className="tap flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-(--radius-control) px-1 py-2 hover:bg-slate-50">
                          <input type="checkbox" checked={picked.includes(e.id)} onChange={() => toggle(e.id)} className="size-5 shrink-0 accent-brand-600" aria-label={`${e.content} 고르기`} />
                          {body}
                        </label>
                        <button type="button" onClick={() => onPickOne(e)} aria-label={`${e.content} 열기`} className="tap t-sub min-h-11 shrink-0 px-2 font-semibold text-slate-600 hover:text-brand-700 hover:underline" data-testid="tidy-open">
                          열기 ›
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {rows.length > shown && (
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className="tap t-sub min-h-11 self-center px-4 font-semibold text-brand-700" data-testid="tidy-more">
                {rows.length - shown}건 더 보기
              </button>
            )}
          </>
        )}
      </fieldset>
    </BottomSheet>
  )
}
