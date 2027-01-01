/**
 * D-1083 잘못 온 서류를 맞는 업체로 옮기는 창.
 * 업체 고르기(서류에 적힌 회사가 등록돼 있으면 이미 골라져 있다) → 무엇이 어떻게 되는지 → [옮기기] → 끝난 판에서 [되돌리기] · [그 업체 열기].
 */
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowDown, Check, ChevronRight, FileText } from 'lucide-react'
import type { ClientOpsRecord, DocumentKey } from '../../types/clientOps'
import { documentMetaOf } from '../../services/clientOpsDocuments'
import { DocHalfMovedError, DocMovedError, docTraceOf, transferDoc, type Transferred } from '../../services/docTransfer'
import { memoOwner } from '../../services/docOwner'
import { listDocuments, listLinksForClient } from '../../services/customerBridgeService'
import { josa } from '../../lib/josa'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'

const nameOf = (r: ClientOpsRecord) => r.companyName || '(이름 없음)'
const find = (list: readonly ClientOpsRecord[], q: string) => {
  const word = q.replace(/[\s-]/g, '').toLowerCase()
  return word ? list.filter((c) => [c.companyName, c.representativeName, c.contactName, c.contactPhone, c.businessNumber].some((v) => v.replace(/[\s-]/g, '').toLowerCase().includes(word))) : list
}

export function DocTransferSheet({
  workspaceId,
  record,
  docKey,
  others,
  toId = '',
  onSaved,
  onClose,
}: {
  workspaceId: string | null
  record: ClientOpsRecord
  docKey: DocumentKey
  /** 고를 수 있는 업체(보관한 곳 빼고) */
  others: readonly ClientOpsRecord[]
  /** 서류에 적힌 회사가 등록돼 있으면 그 업체 */
  toId?: string
  /** 이 업체 기록이 바뀌었다(옮김 · 되돌림) */
  onSaved: (next: ClientOpsRecord) => void
  onClose: () => void
}) {
  const [chosen, setChosen] = useState(toId)
  const [q, setQ] = useState('')
  const [takeFacts, setTakeFacts] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<Transferred | null>(null)
  const [undone, setUndone] = useState(false)
  // 창을 연 때의 서류 — 옮긴 뒤에는 이 업체 칸이 비어 있다
  const [at] = useState(() => ({ state: record.documents[docKey], label: documentMetaOf(record, docKey).label, trace: docTraceOf(record, docKey) }))
  const [shared, setShared] = useState(false)
  const to = others.find((c) => c.id === chosen) ?? null
  const list = useMemo(() => find(others, q), [others, q])
  const owner = memoOwner(at.state?.note ?? '')
  const { trace, label } = at

  // 이 서류를 고객 화면에 공유해 두었으면 — 옮겨도 공유는 남는다. 남의 서류라 꼭 알린다
  const path = at.state?.storagePath ?? ''
  useEffect(() => {
    if (!path) return
    let alive = true
    void (async () => {
      try {
        for (const l of await listLinksForClient(workspaceId, record.id))
          if ((await listDocuments(workspaceId, l.id)).some((d) => d.storagePath === path && d.visibility === 'shared_with_customer')) return alive && setShared(true)
      } catch {
        // 못 읽었으면 말하지 않는다(옮기는 일과는 상관없다)
      }
    })()
    return () => {
      alive = false
    }
  }, [workspaceId, record.id, path])

  const run = async () => {
    if (busy || !to || !at.state) return
    setBusy(true)
    setError('')
    try {
      const out = await transferDoc({ workspaceId, fromId: record.id, toId: to.id, key: docKey, storagePath: at.state.storagePath, fileName: at.state.fileName, takeFacts })
      onSaved(out.from)
      setDone(out)
    } catch (cause) {
      setError(cause instanceof DocMovedError || cause instanceof DocHalfMovedError || (cause instanceof Error && /[가-힣]/.test(cause.message)) ? cause.message : '옮기지 못했어요 — 인터넷 연결을 보고 다시 눌러 주세요')
    } finally {
      setBusy(false)
    }
  }
  const undo = async () => {
    if (busy || !done) return
    setBusy(true)
    setError('')
    try {
      onSaved((await done.undo()).from)
      setUndone(true)
    } catch {
      setError('다 되돌리지 못했어요 — 다시 눌러 주세요')
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <BottomSheet title={done ? (undone ? '되돌렸어요' : '옮겼어요') : '다른 업체로 옮기기'} onClose={busy ? () => undefined : onClose}>
      <div className="flex flex-col gap-4" data-testid="doc-transfer">
        {done && to ? (
          <>
            <p className="t-body flex items-start gap-2 break-keep text-slate-800" role="status" data-testid="doc-transfer-done">
              <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success-700" />
              {undone
                ? `${josa(label, '이/가')} ${nameOf(record)} 서류함에 다시 있어요.`
                : `${nameOf(to)} 서류함 '${done.label}' 칸에 넣었어요.${done.entered ? ` 회사 정보 ${done.entered}개도 채웠어요.` : ''}${done.strange ? ` 다만 서류에 적힌 회사가 ${nameOf(to)} 이름과도 달라요 — 그 업체 서류함에서 확인해 주세요.` : ''}${done.flagged ? ` 확인할 정보가 ${done.flagged}개 있어요.` : ''}${done.cleared ? ` ${nameOf(record)}에서는 이 서류로 들어간 것 ${done.cleared}개를 뺐어요.` : ''}`}
            </p>
            {error && <Alert text={error} />}
            <div className="flex flex-wrap justify-end gap-2">
              {!undone && (
                <>
                  <Button variant="secondary" disabled={busy} onClick={() => void undo()} data-testid="doc-transfer-undo">
                    되돌리기
                  </Button>
                  <Link to={`/ops/clients/${to.id}?tab=docs&doc=${encodeURIComponent(done.key)}`} className="tap t-body inline-flex min-h-11 items-center rounded-(--radius-control) border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50" data-testid="doc-transfer-open">
                    그 업체 열기
                  </Link>
                </>
              )}
              <Button variant="primary" disabled={busy} onClick={onClose} data-testid="doc-transfer-close">
                닫기
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="t-body flex min-w-0 items-start gap-2 text-slate-800">
              <FileText aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-slate-400" />
              <span className="min-w-0">
                <b className="font-bold break-keep">{label}</b>
                <span className="t-sub block [overflow-wrap:anywhere] text-slate-600">{at.state?.fileName}</span>
              </span>
            </p>
            {!to ? (
              <>
                <p className="t-body break-keep text-slate-700">{owner?.name ? `서류에 '${owner.name}' 이라고 적혀 있어요. 어느 업체 서류인가요?` : '어느 업체 서류인가요?'}</p>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="회사 이름 · 대표 · 전화" aria-label="옮길 업체 찾기" className="t-body min-h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3" data-testid="doc-transfer-find" />
                <ul className="flex flex-col gap-2" data-testid="doc-transfer-list">
                  {list.slice(0, 5).map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => setChosen(c.id)} className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-2 text-left hover:bg-slate-50">
                        <span className="min-w-0 flex-1">
                          <span className="t-body block font-bold [overflow-wrap:anywhere] text-slate-900">{nameOf(c)}</span>
                          {(c.representativeName || c.contactName) && <span className="t-sub block [overflow-wrap:anywhere] text-slate-600">{c.representativeName || c.contactName}</span>}
                        </span>
                        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-slate-400" />
                      </button>
                    </li>
                  ))}
                </ul>
                {list.length === 0 && <p className="t-sub break-keep text-slate-600">그런 업체가 없어요 — 고객 관리에서 먼저 등록한 뒤 옮겨 주세요.</p>}
                {list.length > 5 && <p className="t-sub text-slate-600">{list.length - 5}곳 더 있어요 — 이름을 적으면 좁혀져요.</p>}
              </>
            ) : (
              <>
                <div className="flex flex-col items-center gap-1.5 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-3 text-center">
                  <span className="t-body [overflow-wrap:anywhere] text-slate-600">{nameOf(record)}</span>
                  <ArrowDown aria-hidden="true" className="size-5 text-slate-400" />
                  <b className="t-card [overflow-wrap:anywhere] text-slate-900" data-testid="doc-transfer-to">
                    {nameOf(to)}
                  </b>
                  <button type="button" disabled={busy} onClick={() => setChosen('')} className="tap t-sub min-h-10 px-3 font-semibold text-brand-700 hover:underline" data-testid="doc-transfer-other">
                    다른 업체 고르기
                  </button>
                </div>
                {trace.facts.length + trace.tools.length > 0 && (
                  <label className="flex items-start gap-3">
                    <input type="checkbox" checked={takeFacts} onChange={(e) => setTakeFacts(e.target.checked)} className="mt-1 size-5 shrink-0" data-testid="doc-transfer-facts" />
                    <span className="min-w-0">
                      <span className="t-body block font-semibold break-keep text-slate-900">이 서류로 {nameOf(record)}에 들어간 것도 빼기</span>
                      <span className="t-sub block break-keep [overflow-wrap:anywhere] text-slate-600">{[...trace.facts.slice(0, 4).map((f) => (f.wasText ? `${f.label}(${josa(f.wasText, '으로/로')} 되돌림)` : f.label)), ...trace.tools.map((t) => `${t.title} 결과`)].join(' · ')}{trace.facts.length > 4 ? ` 외 ${trace.facts.length - 4}개` : ''}</span>
                    </span>
                  </label>
                )}
                {shared && (
                  <p className="t-sub break-keep text-danger-700" data-testid="doc-transfer-shared">
                    이 서류를 {nameOf(record)} 고객 화면에 공유해 두었어요 — 옮겨도 공유는 남으니 고객 플랫폼 탭에서 확인해 주세요.
                  </p>
                )}
                {error && <Alert text={error} />}
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" disabled={busy} onClick={onClose}>
                    그만두기
                  </Button>
                  <Button variant="primary" disabled={busy} onClick={() => void run()} data-testid="doc-transfer-run">
                    {busy ? '옮기는 중…' : '옮기기'}
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </BottomSheet>,
    document.body,
  )
}

const Alert = ({ text }: { text: string }) => (
  <p role="alert" className="t-sub font-semibold break-keep text-danger-700" data-testid="doc-transfer-error">
    {text}
  </p>
)
