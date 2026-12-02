/**
 * D-711 AI 비서 오른쪽 판 — 문서(누른 파일 카드 · 읽기 · 고치기 · 복사 · 내려받기) 또는 기억 창고(보기 · 고치기 · 고정 · 지우기 · 직접 넣기).
 * PC 는 대화 오른쪽 칸, 휴대폰은 화면을 덮는 판.
 */
import { useMemo, useState } from 'react'
import { Brain, Copy, Download, Pencil, Pin, PinOff, Plus, Trash2, X } from 'lucide-react'
import { MiniMarkdown } from './MiniMarkdown'
import { docFileName, type Memory } from '../../services/assistant/model'

const pill = 'tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50'

export function DocPanel({ title, body, onClose, onSave, onCopy, onDownload }: { title: string; body: string; onClose: () => void; onSave: (body: string) => void; onCopy: (text: string) => void; onDownload: (name: string, text: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(body)
  return (
    <section aria-label="문서" className="flex h-full min-h-0 flex-col" data-testid="as-doc-panel">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        <p className="t-card min-w-0 flex-1 truncate text-slate-900" data-testid="as-doc-title">
          {title}
        </p>
        <button type="button" onClick={onClose} aria-label="문서 닫기" className="tap rounded-full p-2 text-slate-600 hover:bg-slate-100" data-testid="as-doc-close">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-4 py-2">
        <button type="button" className={pill} onClick={() => onCopy(editing ? draft : body)} data-testid="as-doc-copy">
          <Copy aria-hidden="true" className="size-4" />
          복사
        </button>
        <button type="button" className={pill} onClick={() => onDownload(docFileName(title), editing ? draft : body)} data-testid="as-doc-download">
          <Download aria-hidden="true" className="size-4" />
          내려받기
        </button>
        {editing ? (
          <button
            type="button"
            className={pill}
            onClick={() => {
              onSave(draft)
              setEditing(false)
            }}
            data-testid="as-doc-save"
          >
            저장
          </button>
        ) : (
          <button
            type="button"
            className={pill}
            onClick={() => {
              setDraft(body)
              setEditing(true)
            }}
            data-testid="as-doc-edit"
          >
            <Pencil aria-hidden="true" className="size-4" />
            고치기
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {editing ? (
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} className="t-body h-full min-h-80 w-full resize-none rounded-(--radius-control) border border-slate-200 p-3 text-slate-900" data-testid="as-doc-editor" aria-label="문서 고치기" />
        ) : (
          <MiniMarkdown text={body} testId="as-doc-body" />
        )}
      </div>
    </section>
  )
}

export function MemoryPanel({
  memories,
  clientName,
  onClose,
  onAdd,
  onEdit,
  onPin,
  onRemove,
}: {
  memories: readonly Memory[]
  clientName: (id: string) => string
  onClose: () => void
  onAdd: (text: string) => void
  onEdit: (id: string, text: string) => void
  onPin: (id: string, pinned: boolean) => void
  onRemove: (id: string) => void
}) {
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState('')
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null)
  const [shown, setShown] = useState(20)
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    const hit = t ? memories.filter((m) => m.text.toLowerCase().includes(t) || clientName(m.clientId).toLowerCase().includes(t)) : [...memories]
    // 고정한 것이 맨 위 — 저장된 순서(불러올 때)와 같게
    return hit.sort((a, b) => Number(b.pinned) - Number(a.pinned))
  }, [memories, q, clientName])
  return (
    <section aria-label="기억 창고" className="flex h-full min-h-0 flex-col" data-testid="as-mem-panel">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        <Brain aria-hidden="true" className="size-5 shrink-0 text-violet-600" />
        <p className="t-card min-w-0 flex-1 text-slate-900">기억 창고 · {memories.length}개</p>
        <button type="button" onClick={onClose} aria-label="기억 창고 닫기" className="tap rounded-full p-2 text-slate-600 hover:bg-slate-100" data-testid="as-mem-close">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3">
        <p className="t-sub break-keep text-slate-600">대화에서 알게 된 것을 모든 대화에서 기억해요.</p>
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (!adding.trim()) return
            onAdd(adding.trim())
            setAdding('')
          }}
        >
          <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="직접 넣기 — 예: 첫 상담은 무료" className="t-body min-h-10 min-w-0 flex-1 rounded-(--radius-control) border border-slate-200 px-3" data-testid="as-mem-input" aria-label="기억 직접 넣기" />
          <button type="submit" className={pill} data-testid="as-mem-add">
            <Plus aria-hidden="true" className="size-4" />
            넣기
          </button>
        </form>
        {memories.length > 5 ? <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기억 찾기" className="t-body min-h-10 rounded-(--radius-control) border border-slate-200 px-3" aria-label="기억 찾기" data-testid="as-mem-search" /> : null}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto" data-testid="as-mem-list">
        {list.length === 0 ? <li className="t-body px-4 py-6 text-slate-600">{memories.length ? '찾는 기억이 없어요.' : '아직 기억한 것이 없어요.'}</li> : null}
        {list.slice(0, shown).map((m) => (
          <li key={m.id} className="flex flex-col gap-1 px-4 py-3" data-testid="as-mem-row">
            {edit?.id === m.id ? (
              <form
                className="flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (edit.text.trim()) onEdit(m.id, edit.text.trim())
                  setEdit(null)
                }}
              >
                <input value={edit.text} onChange={(e) => setEdit({ id: m.id, text: e.target.value })} className="t-body min-h-10 min-w-0 flex-1 rounded-(--radius-control) border border-slate-200 px-3" aria-label="기억 고치기" data-testid="as-mem-edit-input" />
                <button type="submit" className={pill}>
                  저장
                </button>
              </form>
            ) : (
              <p className="t-body break-keep text-slate-900">{m.text}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="t-meta text-slate-500">
                {[m.pinned ? '고정' : '', m.kind === 'knowledge' ? '배운 것' : m.kind === 'manual' ? '직접 넣음' : '', clientName(m.clientId), m.updatedAt.slice(5, 10).replace('-', '/')].filter(Boolean).join(' · ')}
              </span>
              <span className="ml-auto flex items-center gap-0.5">
                <button type="button" onClick={() => onPin(m.id, !m.pinned)} aria-label={m.pinned ? '고정 풀기' : '고정'} className="tap rounded-full p-2 text-slate-600 hover:bg-slate-100" data-testid="as-mem-pin">
                  {m.pinned ? <PinOff aria-hidden="true" className="size-4" /> : <Pin aria-hidden="true" className="size-4" />}
                </button>
                <button type="button" onClick={() => setEdit({ id: m.id, text: m.text })} aria-label="고치기" className="tap rounded-full p-2 text-slate-600 hover:bg-slate-100" data-testid="as-mem-edit">
                  <Pencil aria-hidden="true" className="size-4" />
                </button>
                <button type="button" onClick={() => onRemove(m.id)} aria-label="지우기" className="tap rounded-full p-2 text-slate-600 hover:bg-slate-100" data-testid="as-mem-remove">
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </span>
            </div>
          </li>
        ))}
        {list.length > shown ? (
          <li className="px-4 py-3">
            <button type="button" className={pill} onClick={() => setShown((n) => n + 20)} data-testid="as-mem-more">
              {list.length - shown}개 더 보기
            </button>
          </li>
        ) : null}
      </ul>
    </section>
  )
}
