import { useState } from 'react'
import type { ActivityEntry, ClientOpsRecord } from '../../types/clientOps'
import { unsendNotice } from '../../services/noticeSend'
import { errorText } from '../../lib/errorText'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'

/**
 * D-1051 활동 기록의 '고객에게 안내 보냄' 줄 — 그때 보낸 글 다시 보기 · 잘못 눌렀으면 [안 보냈어요].
 * 예전에는 되돌리기가 8초짜리 알림에만 있어서, 놓치면 그 안내가 다시 뜨지 않았다.
 */
export function SentNotice({ entry, clientId, workspaceId, owner, onSaved }: { entry: ActivityEntry; clientId: string; workspaceId: string | null; owner: string; onSaved: (record: ClientOpsRecord) => void }) {
  const { showToast } = useToast()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const show = async () => {
    setOpen((v) => !v)
    if (open || text) return
    try {
      const m = await import('../../services/outboundLog')
      setText(m.sentNear(await m.loadSent(workspaceId, owner), clientId, entry.at)?.text ?? '')
    } catch {
      setText('')
    }
  }
  const undo = async () => {
    if (busy) return
    setBusy(true)
    try {
      onSaved(await unsendNotice(clientId, entry.id, { workspaceId, logOwner: owner }))
      showToast('안 보낸 것으로 되돌렸어요 — 아직 보낼 때면 [보낼 안내] 에 다시 떠요')
    } catch (cause) {
      showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요'))
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col items-start" data-testid="sent-notice">
      <button type="button" onClick={() => void show()} aria-expanded={open} className="tap t-sub flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="sent-notice-open">
        {open ? '접기' : '보낸 글 보기'}
      </button>
      {open && (
        <div className="mb-2 flex w-full flex-col items-start gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2.5">
          <p className="t-sub break-keep whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-800" data-testid="sent-notice-text">
            {text === null ? '불러오는 중…' : text || '그때 보낸 글은 남아 있지 않아요(이번 달 · 지난달 것만 보여요).'}
          </p>
          <Button size="sm" disabled={busy} onClick={() => void undo()} data-testid="sent-notice-undo">
            {busy ? '되돌리는 중…' : '안 보냈어요 — 되돌리기'}
          </Button>
        </div>
      )}
    </div>
  )
}
