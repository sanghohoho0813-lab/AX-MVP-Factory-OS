/**
 * D-711 AI 비서 오른쪽 판 — 문서(누른 파일 카드 · 읽기 · 고치기 · 복사 · 내려받기) 또는 기억 창고(보기 · 고치기 · 고정 · 지우기 · 직접 넣기).
 * PC 는 대화 오른쪽 칸, 휴대폰은 화면을 덮는 판.
 */
import { useMemo, useState } from 'react'
import { Brain, Building2, Copy, Download, History, MessageSquarePlus, Pencil, Pin, PinOff, Plus, Trash2, X } from 'lucide-react'
import { MiniMarkdown } from './MiniMarkdown'
import { docFileName, type Memory } from '../../services/assistant/model'
import type { ActivityEntry } from '../../services/assistant/activity'

const pill = 'tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50'

export function DocPanel({
  title,
  body,
  meta,
  onClose,
  onSave,
  onCopy,
  onDownload,
  onUse,
  onAttach,
  attachLabel,
}: {
  title: string
  body: string
  /** D-712 제목 아래 한 줄(어느 화면 · 언제 · 업체) */
  meta?: string
  onClose: () => void
  /** 없으면 읽기만(고치기 단추 없음 — 화면에서 한 일) */
  onSave?: (body: string) => void
  onCopy: (text: string) => void
  onDownload: (name: string, text: string) => void
  /** D-712 [이 글로 대화] — 이 글을 첨부한 새 대화 */
  onUse?: () => void
  /** D-719 [업체 기록에 붙이기] — 이 문서를 업체 결과로(업체 화면 '모듈 결과' · 다른 기기 · 같이 쓰는 사람) */
  onAttach?: () => void
  attachLabel?: string
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(body)
  return (
    <section aria-label="문서" className="flex h-full min-h-0 flex-col" data-testid="as-doc-panel">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="t-card block truncate text-slate-900" data-testid="as-doc-title">
            {title}
          </span>
          {meta ? <span className="t-meta block truncate text-slate-500" data-testid="as-doc-meta">{meta}</span> : null}
        </span>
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
        {onUse ? (
          <button type="button" className={pill} onClick={onUse} data-testid="as-doc-use">
            <MessageSquarePlus aria-hidden="true" className="size-4" />이 글로 대화
          </button>
        ) : null}
        {onAttach ? (
          <button type="button" className={pill} onClick={onAttach} data-testid="as-doc-attach" data-guide="fn-assistant-attach-client">
            <Building2 aria-hidden="true" className="size-4" />
            {attachLabel ?? '업체 기록에 붙이기'}
          </button>
        ) : null}
        {!onSave ? null : editing ? (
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

type MemoryGroup = 'all' | 'knowledge' | 'client' | 'mine'
const MEMORY_GROUPS: { key: MemoryGroup; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'knowledge', label: '배운 것' },
  { key: 'client', label: '업체' },
  { key: 'mine', label: '내 방식' },
]
/** 순수 — 배운 것(첨부에서) > 업체 꼬리표 > 그 밖(내 일 · 선호 · 직접 넣음) */
export function memoryGroupOf(m: Pick<Memory, 'kind' | 'clientId'>): Exclude<MemoryGroup, 'all'> {
  if (m.kind === 'knowledge') return 'knowledge'
  if (m.clientId) return 'client'
  return 'mine'
}

export function MemoryPanel({
  memories,
  clientName,
  initialQuery = '',
  onClose,
  onAdd,
  onEdit,
  onPin,
  onRemove,
  onOpenSource,
}: {
  memories: readonly Memory[]
  clientName: (id: string) => string
  /** D-723 이 기억이 나온 대화 열기(그 대화가 남아 있을 때만) */
  onOpenSource?: (conversationId: string) => void
  /** D-714 찾기에서 온 기억 — 그 말로 걸러 연다 */
  initialQuery?: string
  onClose: () => void
  onAdd: (text: string) => void
  onEdit: (id: string, text: string) => void
  onPin: (id: string, pinned: boolean) => void
  onRemove: (id: string) => void
}) {
  const [q, setQ] = useState(initialQuery)
  const [adding, setAdding] = useState('')
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null)
  const [shown, setShown] = useState(20)
  // D-723 묶음으로 보기 — 배운 것(첨부 · 녹취) · 업체(업체 꼬리표) · 내 방식(업체 없는 사실 · 직접 넣음)
  const [kind, setKind] = useState<MemoryGroup>('all')
  const counts = useMemo(() => {
    const c: Record<MemoryGroup, number> = { all: memories.length, knowledge: 0, client: 0, mine: 0 }
    for (const m of memories) c[memoryGroupOf(m)] += 1
    return c
  }, [memories])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    const pool = kind === 'all' ? [...memories] : memories.filter((m) => memoryGroupOf(m) === kind)
    const hit = t ? pool.filter((m) => m.text.toLowerCase().includes(t) || clientName(m.clientId).toLowerCase().includes(t)) : pool
    // 고정한 것이 맨 위 — 저장된 순서(불러올 때)와 같게
    return hit.sort((a, b) => Number(b.pinned) - Number(a.pinned))
  }, [memories, q, clientName, kind])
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
        {memories.length > 5 ? (
          <div className="flex flex-wrap gap-1.5" data-testid="as-mem-kinds">
            {MEMORY_GROUPS.filter((g) => g.key === 'all' || counts[g.key] > 0).map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setKind(g.key)}
                aria-pressed={kind === g.key}
                className={`tap t-meta inline-flex min-h-9 items-center rounded-full border px-3 font-semibold ${kind === g.key ? 'border-brand-300 bg-white text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                data-testid="as-mem-kind"
                data-kind={g.key}
              >
                {g.label} {counts[g.key]}
              </button>
            ))}
          </div>
        ) : null}
        {memories.length > 5 || q ? <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기억 찾기" className="t-body min-h-10 rounded-(--radius-control) border border-slate-200 px-3" aria-label="기억 찾기" data-testid="as-mem-search" /> : null}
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
              {/* D-735 대화 밖(오른쪽 AI 도우미 · 오늘 대화창)에서 넣은 기억 — 어디서 넣었는지 글자만(열 대화가 없다) */}
              {m.source && !m.source.conversationId ? (
                <span className="t-meta max-w-[12rem] truncate text-slate-500" data-testid="as-mem-where">
                  {m.source.title}에서
                </span>
              ) : m.source && onOpenSource ? (
                <button type="button" onClick={() => onOpenSource(m.source!.conversationId)} className="tap t-meta max-w-[12rem] truncate rounded px-1 font-semibold text-brand-700 hover:underline" data-testid="as-mem-source" title={`나온 대화 — ${m.source.title}`}>
                  {m.source.title} ›
                </button>
              ) : null}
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

/** D-712 화면에서 한 AI 일 — 새 것부터 · 누르면 오른쪽에 글 */
export function activityMeta(e: ActivityEntry, clientName: (id: string) => string): string {
  const d = new Date(e.at)
  const when = Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return [e.label || e.page, clientName(e.clientId), when].filter(Boolean).join(' · ')
}

export function ActivityPanel({ list, clientName, onClose, onOpen }: { list: readonly ActivityEntry[]; clientName: (id: string) => string; onClose: () => void; onOpen: (id: string) => void }) {
  const [shown, setShown] = useState(20)
  return (
    <section aria-label="화면에서 한 일" className="flex h-full min-h-0 flex-col" data-testid="as-act-panel">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        <History aria-hidden="true" className="size-5 shrink-0 text-violet-600" />
        <p className="t-card min-w-0 flex-1 text-slate-900">화면에서 한 일 · {list.length}개</p>
        <button type="button" onClick={onClose} aria-label="닫기" className="tap rounded-full p-2 text-slate-600 hover:bg-slate-100" data-testid="as-act-close">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <p className="t-sub border-b border-slate-200 px-4 py-2.5 break-keep text-slate-600">다른 화면에서 AI 로 만든 것 — AI 비서도 알고 이어서 답해요.</p>
      <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto" data-testid="as-act-list">
        {list.length === 0 ? <li className="t-body px-4 py-6 break-keep text-slate-600">아직 없어요. 스레드 · 대본 같은 화면에서 AI 로 쓰면 여기에 쌓여요.</li> : null}
        {list.slice(0, shown).map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => onOpen(e.id)} className="tap w-full px-4 py-3 text-left hover:bg-slate-50" data-testid="as-act-row">
              <span className="t-body block truncate text-slate-900">{e.title}</span>
              <span className="t-meta block truncate text-slate-500">{activityMeta(e, clientName)}</span>
            </button>
          </li>
        ))}
        {list.length > shown ? (
          <li className="px-4 py-3">
            <button type="button" className={pill} onClick={() => setShown((n) => n + 20)} data-testid="as-act-more">
              {list.length - shown}개 더 보기
            </button>
          </li>
        ) : null}
      </ul>
    </section>
  )
}
