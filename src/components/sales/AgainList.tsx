/**
 * D-1026 다시 연락할 곳 — 영업 보드의 목록. 오늘 '보낼 안내' 의 '다시 연락' 과 같은 함수 · 같은 글 · 같은 [보냈어요].
 * 오늘에는 하루 세 곳만 올리지만 여기서는 모두 본다(연락한 적 없는 곳 · 이탈한 곳까지).
 */
import { useContext, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import type { Recontact } from '../../services/recontact'
import { againNoticeNow } from '../../services/outbound'
import { markNoticeSent, skipAgain } from '../../services/noticeSend'
import { errorText } from '../../lib/errorText'
import { copyText } from '../consulting/studioParts'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { useSenderLine } from '../layout/useCurrentUser'
import { useToast } from '../ui/toastContext'
import { SaidLine } from './LeftWordsLine'

const SHOW = 5

export function AgainList({
  items,
  today,
  workspaceId,
  journal,
  onOpen,
  onSaved,
}: {
  items: readonly Recontact[]
  today: string
  workspaceId: string | null
  journal: readonly JournalEntry[] | null
  onOpen: (r: ClientOpsRecord) => void
  onSaved: (r: ClientOpsRecord) => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const viewing = useViewingPilot() !== null
  const sender = useSenderLine()
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState('')
  const [copied, setCopied] = useState('')

  const run = async (id: string, job: () => Promise<{ saved: ClientOpsRecord; undo: () => Promise<ClientOpsRecord> }>, done: string) => {
    if (busy) return
    setBusy(id)
    try {
      const r = await job()
      onSaved(r.saved)
      showToast(done, { label: '되돌리기', onClick: () => void r.undo().then(onSaved, () => showToast('되돌리지 못했어요 — 다시 눌러 주세요')) })
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <ul className="flex flex-col divide-y divide-slate-100" data-testid="again-list">
        {items.slice(0, all ? undefined : SHOW).map((x) => {
          const r = x.record
          const notice = againNoticeNow(r, today, sender, journal)
          if (!notice) return null
          return (
            <li key={r.id} className="flex flex-col gap-1 py-2" data-testid="again-row" data-client={r.id} data-why={x.why}>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <button type="button" onClick={() => onOpen(r)} className="tap t-sub font-bold [overflow-wrap:anywhere] text-slate-900 hover:text-brand-700 hover:underline">
                  {r.companyName || '(이름 없음)'}
                </button>
                <span className="t-meta break-keep text-slate-600">{notice.title}</span>
              </span>
              <SaidLine said={notice.said} />
              <span className="flex flex-wrap items-center gap-x-4">
                <button
                  type="button"
                  onClick={() => {
                    void copyText(notice.text).then((ok) => {
                      setCopied(ok ? r.id : '')
                      showToast(ok ? '문구를 복사했어요 — 보낸 뒤 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 다시 눌러 주세요')
                    })
                  }}
                  className="tap t-sub inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                  data-testid="again-copy"
                >
                  {copied === r.id ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                  연락 문구
                </button>
                {!viewing && (
                  <>
                    <button
                      type="button"
                      disabled={busy === r.id}
                      onClick={() => void run(r.id, () => markNoticeSent(notice, { workspaceId, logOwner: auth?.session?.user.id ?? 'local', today, known: [r] }), `${r.companyName} — 보낸 것으로 적었어요`)}
                      className="tap t-sub font-semibold text-brand-700 hover:underline"
                      data-testid="again-sent"
                    >
                      {busy === r.id ? '적는 중…' : '보냈어요'}
                    </button>
                    <button
                      type="button"
                      disabled={busy === r.id}
                      onClick={() => void run(r.id, () => skipAgain(r.id, workspaceId), `${r.companyName} — 이번엔 넘겼어요 · 한 달 뒤에 다시 보여요`)}
                      className="tap t-sub font-semibold text-slate-600 hover:underline"
                      data-testid="again-skip"
                    >
                      이번엔 넘기기
                    </button>
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      {!all && items.length > SHOW && (
        <button type="button" onClick={() => setAll(true)} className="tap t-sub self-start font-semibold text-brand-700 hover:underline" data-testid="again-more">
          {items.length - SHOW}곳 더 보기
        </button>
      )}
    </>
  )
}
