/**
 * D-711 AI 비서 대화 목록 — Claude · GPT 왼쪽 목록처럼 오늘 · 어제 · 지난 7일 · 이전. 찾기 · 지우기(한 번 더 묻기).
 */
import { useMemo, useState } from 'react'
import { MessageSquarePlus, Pin, PinOff, Trash2, X } from 'lucide-react'
import { groupByDay, type Conversation } from '../../services/assistant/model'
import { chatFull } from '../../lib/chatTime'

export function ConversationList({
  list,
  activeId,
  today,
  clientName,
  onPick,
  onNew,
  onRemove,
  onClose,
  onPin,
}: {
  list: readonly Conversation[]
  activeId: string
  today: string
  clientName: (id: string) => string
  onPick: (id: string) => void
  onNew: () => void
  onRemove: (id: string) => void
  onClose: () => void
  /** D-725 고정 · 풀기 */
  onPin?: (id: string, pinned: boolean) => void
}) {
  const [q, setQ] = useState('')
  const [confirm, setConfirm] = useState('')
  const groups = useMemo(() => {
    const t = q.trim().toLowerCase()
    const hit = t ? list.filter((c) => c.title.toLowerCase().includes(t) || c.messages.some((m) => m.text.toLowerCase().includes(t)) || clientName(c.clientId).toLowerCase().includes(t)) : list
    return groupByDay(hit, today)
  }, [list, q, today, clientName])
  return (
    <section aria-label="대화 목록" className="flex h-full min-h-0 flex-col" data-testid="as-list">
      <header className="flex items-center gap-2 border-b border-slate-200 px-3 py-3">
        <button type="button" onClick={onNew} className="tap t-body inline-flex min-h-10 flex-1 items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50" data-testid="as-list-new">
          <MessageSquarePlus aria-hidden="true" className="size-4" />새 대화
        </button>
        <button type="button" onClick={onClose} aria-label="목록 닫기" className="tap rounded-full p-2 text-slate-600 hover:bg-slate-100" data-testid="as-list-close">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      {list.length > 6 ? (
        <div className="border-b border-slate-200 px-3 py-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="대화 찾기" className="t-body min-h-10 w-full rounded-(--radius-control) border border-slate-200 px-3" aria-label="대화 찾기" data-testid="as-list-search" />
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {groups.length === 0 ? <p className="t-body px-2 py-6 text-slate-600">{list.length ? '찾는 대화가 없어요.' : '아직 대화가 없어요.'}</p> : null}
        {groups.map((g) => (
          <div key={g.label} className="mb-2">
            <p className="t-meta px-2 py-1 font-semibold text-slate-500">{g.label}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map((c) => (
                <li key={c.id} className={`group flex items-center gap-1 rounded-(--radius-control) ${c.id === activeId ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>
                  <button type="button" onClick={() => onPick(c.id)} className="tap min-w-0 flex-1 px-2 py-2 text-left" data-testid="as-list-row" aria-current={c.id === activeId ? 'true' : undefined}>
                    <span className={`t-body block truncate ${c.id === activeId ? 'font-semibold text-slate-900' : 'text-slate-800'}`}>{c.title}</span>
                    {/* D-883 마지막으로 말한 때 · 오간 말 수(대표: "몇 월 며칠 몇 시 몇 분에 얘기했는지") */}
                    <span className="t-meta block break-keep text-slate-500" data-testid="as-list-when">
                      {chatFull(c.updatedAt)} · 말 {c.messages.length}개
                    </span>
                    {c.clientId && clientName(c.clientId) ? <span className="t-meta block truncate text-slate-500">{clientName(c.clientId)}</span> : null}
                  </button>
                  {onPin && confirm !== c.id ? (
                    <button type="button" onClick={() => onPin(c.id, !c.pinned)} aria-label={c.pinned ? '이 대화 고정 풀기' : '이 대화 맨 위에 고정'} aria-pressed={!!c.pinned} className="tap shrink-0 rounded-full p-2 text-slate-500 hover:bg-slate-100" data-testid="as-list-pin">
                      {c.pinned ? <PinOff aria-hidden="true" className="size-4" /> : <Pin aria-hidden="true" className="size-4" />}
                    </button>
                  ) : null}
                  {confirm === c.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onRemove(c.id)
                        setConfirm('')
                      }}
                      className="tap t-meta shrink-0 rounded-full px-2 py-1 font-semibold text-red-700 hover:bg-red-50"
                      data-testid="as-list-remove-yes"
                    >
                      지울까요?
                    </button>
                  ) : (
                    <button type="button" onClick={() => setConfirm(c.id)} aria-label="이 대화 지우기" className="tap shrink-0 rounded-full p-2 text-slate-500 hover:bg-slate-100" data-testid="as-list-remove">
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
