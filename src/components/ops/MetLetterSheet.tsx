/**
 * D-1134 만난 뒤 드릴 글 — 약속 결과를 '했어요' 로 저장한 바로 그 자리에서 뜨는 창.
 *
 * 글은 services/metLetter 가 기록에서 만든 그대로 채워 두고, 한마디 보태거나 고칠 수 있다. 보내는 것은 사람이다.
 * [나중에] 를 누르면 오늘 '보낼 안내' 에 사흘까지 남는다. 세 번 이어서 [나중에] 를 누른 분께는 저절로 띄우지 않는다('보낼 안내' 에는 그대로).
 */
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { rememberUndo } from '../../services/command/lastUndo'
import { markNoticeSent } from '../../services/noticeSend'
import type { OutboundNotice } from '../../services/outbound'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/primitives'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'
import { metLaterAgain, metLaterReset } from './metLater'

export function MetLetterSheet({ asked = false, record, notice, workspaceId, me, today, onSaved, onClose }: { /** 약속 이름으로는 모르지만 사람이 켜서 본 글 — '보낼 안내' 에는 뜨지 않는다 */ asked?: boolean; record: ClientOpsRecord; notice: OutboundNotice; workspaceId: string | null; /** 보낸 글을 적을 사람 */ me: string; today: string; onSaved: (record: ClientOpsRecord) => void; onClose: () => void }) {
  const { showToast } = useToast()
  const [text, setText] = useState(notice.text)
  const [took, setTook] = useState(false)
  const [busy, setBusy] = useState(false)
  const name = record.companyName || '이 고객'

  const edited = text !== notice.text
  const [ask, setAsk] = useState(false)
  const later = () => {
    // 고친 글을 아직 가져가지 않았으면 한 번 묻는다 — '보낼 안내' 에는 처음 글이 남는다
    if (edited && !took && !ask) return setAsk(true)
    // 이미 복사해 가셨으면 미룬 것이 아니다
    if (!took) metLaterAgain()
    onClose()
  }
  const copy = async () => {
    const ok = await copyText(text)
    if (ok) setTook(true)
    showToast(ok ? '복사했어요 — 카톡이나 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')
  }
  const sent = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await markNoticeSent({ ...notice, text }, { workspaceId, logOwner: me, today, known: [record] })
      metLaterReset()
      onSaved(r.saved)
      const undo = async () => onSaved(await r.undo())
      rememberUndo(`${name} 만난 뒤 글 보냄`, undo)
      showToast(`${name} — 보낸 것으로 적었어요`, {
        label: '되돌리기',
        onClick: () =>
          void undo().then(
            () => showToast('되돌렸어요'),
            () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'),
          ),
      })
      onClose()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 글은 그대로예요. 다시 눌러 주세요'))
      setBusy(false)
    }
  }

  return (
    <BottomSheet
      title="바로 드릴 글이에요"
      onClose={later}
      footer={
        <div className="flex flex-wrap items-center gap-2" data-testid="met-letter-foot">
          <Button variant={took ? 'secondary' : 'primary'} onClick={() => void copy()} disabled={!text.trim()} data-testid="met-letter-copy">
            <Copy aria-hidden="true" className="size-4" /> {took ? '다시 복사' : '글 복사'}
          </Button>
          <SmsButton phone={record.contactPhone} text={text} name={name} onOpen={() => setTook(true)} testId="met-letter-sms" />
          <Button variant={took ? 'primary' : 'secondary'} onClick={() => void sent()} disabled={busy || !text.trim()} data-testid="met-letter-sent">
            <Check aria-hidden="true" className="size-4" /> {busy ? '적는 중…' : '보냈어요'}
          </Button>
          <button type="button" onClick={later} className="tap t-sub min-h-10 px-2 font-semibold text-slate-600 hover:underline" data-testid="met-letter-later">
            {ask ? '그래도 닫기' : '나중에'}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-2" data-testid="met-letter" data-client={record.id}>
        <p className="t-sub break-keep text-slate-600">{name} — 한마디 보태셔도 돼요. {asked ? '이 글은 지금만 보여요 — 나중에 쓰시려면 복사해 두세요.' : '지금 안 보내시면 오늘 [보낼 안내] 에 사흘까지 남아 있어요.'}</p>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            // 복사한 뒤 또 고쳤으면 아직 가져가지 않은 글이다
            setTook(false)
            setAsk(false)
          }}
          rows={Math.min(16, Math.max(7, text.split('\n').length + 2))}
          aria-label="고객께 드릴 글"
          data-testid="met-letter-text"
          className="t-body w-full rounded-(--radius-control) border border-slate-300 px-3 py-2.5 leading-relaxed text-slate-900"
        />
        {ask && (
          <p role="status" className="t-sub break-keep text-rose-700" data-testid="met-letter-ask">
            고친 글은 닫으면 사라져요 — 먼저 [글 복사] 를 눌러 주세요.
          </p>
        )}
      </div>
    </BottomSheet>
  )
}
