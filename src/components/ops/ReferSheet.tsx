/**
 * D-1023 소개 부탁 — 글 두 개를 따로 복사한다.
 *  ① 대표님께 보내는 부탁 글  ② 대표님이 아는 분께 그대로 전달할 글(내 상담 신청 주소 + 누구 소개인지 알 수 있는 표시)
 *
 * 두 글을 나눈 까닭: 카톡에서는 받은 말풍선을 '그대로 전달' 하므로, 부탁하는 말이 섞이면 전달할 수가 없다.
 * 보내는 것은 사람이다(외부 발송 0). 사례금 · 할인 약속은 넣지 않는다 — 소개를 적은 분의 이름도 전달 글에 넣지 않는다.
 */
import { SmsButton } from './SmsButton'
import { Suspense, lazy, useContext, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Check, ChevronRight, Copy } from 'lucide-react'
import { AuthContext } from '../../auth/authContext'
import type { ClientOpsRecord } from '../../types/clientOps'
import { salesStageLabelOf } from '../../services/salesPipeline'
import { useBrandProfile } from '../../services/brandProfile'
import { defaultIntakeTitle, intakeErrorText, intakeUrl, saveIntakeLink } from '../../services/intakeLink'
import { markNoticeSent } from '../../services/noticeSend'
import { referAskText, referForwardText, referLink, referMoment, referNotice, recentGood, referredFrom } from '../../services/referral'
import { useIntakeLink } from '../../pages/marketing/useIntakeLink'
import { errorText } from '../../lib/errorText'
import { copyText } from '../../lib/copyText'
import { useCurrentUser, useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { BottomSheet } from '../ui/primitives'
import { useToast } from '../ui/toastContext'

/** D-1135 전달할 글과 같이 보낼 내 소개 한 장 — 눌렀을 때만 받는다 */
const IntroSheet = lazy(() => import('./IntroSheet').then((m) => ({ default: m.IntroSheet })))

const areaClass = 't-body w-full resize-y rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 break-keep text-slate-800 focus:border-brand-500 focus:outline-none'

function CopyBox({ id, step, title, value, onChange, copied, onCopy, primary, rows, sms }: { /** 휴대폰이면 [문자로 열기] */ sms?: ReactNode; id: string; step: number; title: string; value: string; onChange: (v: string) => void; copied: boolean; onCopy: () => void; primary: boolean; rows: number }) {
  return (
    <section className="flex flex-col gap-1.5" data-testid={`refer-box-${id}`}>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
        <h3 className="t-card font-semibold break-keep text-slate-900">
          <span className="text-brand-700 tabular-nums">{step}</span> {title}
        </h3>
        <span className="flex items-center gap-2">
          {value.trim() !== '' && sms}
          <Button size="sm" variant={primary ? 'primary' : 'secondary'} onClick={onCopy} disabled={!value.trim()} data-testid={`refer-copy-${id}`}>
            {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
            {copied ? '복사했어요' : '복사'}
          </Button>
        </span>
      </div>
      <textarea aria-label={title} value={value} rows={rows} maxLength={1000} onChange={(e) => onChange(e.target.value)} className={areaClass} data-testid={`refer-text-${id}`} />
    </section>
  )
}

export function ReferSheet({
  record,
  clients,
  today,
  workspaceId,
  switcher,
  onSaved,
  onSkip,
  onClose,
}: {
  record: ClientOpsRecord
  /** 이 분이 소개해 준 곳을 보이려고 — 못 읽었으면 빈 목록 */
  clients: readonly ClientOpsRecord[]
  today: string
  workspaceId: string | null
  /** 소개 부탁 ↔ 후기 부탁 고르개(D-1058) */
  switcher?: ReactNode
  onSaved: (record: ClientOpsRecord) => void
  /** '다음에' — 부탁하기 좋은 때로 뜬 곳에서 열었을 때만 */
  onSkip?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const me = useCurrentUser()
  const sender = useSenderLine()
  const { profile, loaded } = useBrandProfile()
  const { state, setState, status, refresh } = useIntakeLink(workspaceId)
  const slug = state?.role === 'owner' ? (state.link?.slug ?? '') : ''
  const canMake = state?.role === 'owner' && !state.link
  const link = slug ? referLink(intakeUrl(slug), record.id) : ''
  const reading = status === 'loading' || !loaded
  const moment = referMoment(record, today)
  const autoAsk = referAskText(record, sender, recentGood(record, today), !!link)
  const autoForward = referForwardText({ sender, specialties: profile.specialties || profile.industry, link, phone: profile.phone })
  // 고친 글은 그대로 두고, 손대지 않은 글만 주소가 생기면 새로 그린다
  const [ask, setAsk] = useState<string | null>(null)
  const [forward, setForward] = useState<string | null>(null)
  const askText = ask ?? autoAsk
  const forwardText = forward ?? autoForward
  const [copied, setCopied] = useState({ ask: false, forward: false })
  const [busy, setBusy] = useState(false)
  const from = useMemo(() => referredFrom(record.id, clients), [record.id, clients])
  const [fromOpen, setFromOpen] = useState(false)
  const [intro, setIntro] = useState(false)

  const copy = async (which: 'ask' | 'forward', text: string) => {
    const ok = await copyText(text)
    if (ok) setCopied((c) => ({ ...c, [which]: true }))
    showToast(ok ? (which === 'ask' ? '부탁 글을 복사했어요 — 대표님께 보내세요' : '전달할 글을 복사했어요 — 부탁 글 다음에 따로 보내세요') : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')
  }
  const make = async () => {
    if (busy || !workspaceId) return
    setBusy(true)
    try {
      const made = await saveIntakeLink(workspaceId, defaultIntakeTitle(me.name, loaded ? profile.company : ''), '')
      setState(made)
      // 고쳐 적은 글은 그대로 두고 끝에 주소만 붙인다
      const address = made.role === 'owner' && made.link ? referLink(intakeUrl(made.link.slug), record.id) : ''
      if (address) setForward((f) => (f === null || f.includes(address) ? f : `${f.trimEnd()}\n${address}`))
      showToast('상담 신청 주소를 만들었어요 — 전달할 글에 넣었어요')
    } catch (cause) {
      showToast(intakeErrorText(cause))
    } finally {
      setBusy(false)
    }
  }
  const sent = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await markNoticeSent(referNotice(record, today, `${askText}\n\n${forwardText}`), { workspaceId, logOwner: auth?.session?.user.id ?? 'local', today, known: [record] })
      onSaved(r.saved)
      showToast(`${record.companyName} — 소개를 부탁한 것으로 적었어요`, {
        label: '되돌리기',
        onClick: () => {
          r.undo().then(
            (saved) => {
              onSaved(saved)
              showToast('되돌렸어요')
            },
            () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'),
          )
        },
      })
      onClose()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }
  const bothCopied = copied.ask && copied.forward
  return (
    <>
    <Modal
      open
      title={`소개 부탁 — ${record.companyName}`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {onSkip && (
            <Button variant="ghost" onClick={onSkip} disabled={busy} data-testid="refer-skip">
              다음에
            </Button>
          )}
          <Button variant={bothCopied ? 'primary' : 'secondary'} onClick={() => void sent()} disabled={busy || reading} data-testid="refer-sent">
            {busy ? '적는 중…' : '보냈어요'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4" data-testid="refer-sheet" data-link={link ? '1' : '0'} data-ready={reading ? '0' : '1'}>
        {switcher}
        {moment && (
          <p className="t-sub break-keep text-slate-600" data-testid="refer-why">
            {moment.why} — 부탁드리기 좋은 때예요
          </p>
        )}
        <CopyBox id="ask" step={1} title="대표님께 보낼 글" value={askText} onChange={setAsk} copied={copied.ask} onCopy={() => void copy('ask', askText)} primary={!copied.ask} rows={8} sms={<SmsButton look="sm" phone={record.contactPhone} text={askText} name={record.companyName} onOpen={() => setCopied((c) => ({ ...c, ask: true }))} testId="refer-ask-sms" />} />
        <CopyBox id="forward" step={2} title="그대로 전달할 글 — 따로 보내세요" value={forwardText} onChange={setForward} copied={copied.forward} onCopy={() => void copy('forward', forwardText)} primary={copied.ask && !copied.forward} rows={5} sms={<SmsButton look="sm" phone={record.contactPhone} text={forwardText} name={record.companyName} onOpen={() => setCopied((c) => ({ ...c, forward: true }))} testId="refer-forward-sms" />} />
        {status === 'off' && (
          <p className="t-sub break-keep text-slate-700" data-testid="refer-link-failed">
            상담 신청 주소를 읽지 못했어요.{' '}
            <button type="button" onClick={() => void refresh()} className="tap min-h-10 font-semibold text-brand-700 hover:underline">
              다시 읽기
            </button>
          </p>
        )}
        {canMake && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-testid="refer-make-box">
            <p className="t-sub min-w-0 flex-1 break-keep text-slate-700">상담 신청 주소를 만들면 누구 소개인지 저절로 적혀요.</p>
            <Button size="sm" variant="secondary" onClick={() => void make()} disabled={busy} data-testid="refer-make">
              주소 만들기
            </Button>
          </div>
        )}
        {!reading && status !== 'off' && (
          <button type="button" onClick={() => setIntro(true)} className="tap t-sub flex min-h-10 items-center self-start font-semibold break-keep text-brand-700 hover:underline" data-testid="refer-intro" data-guide="fn-intro-card">
            전달하기 좋게 내 소개 그림도 같이 보내기 ›
          </button>
        )}
        {link && <p className="t-sub break-keep text-slate-600">이 주소로 신청하면 '{record.companyName} 소개' 로 적혀요.</p>}
        {from.length > 0 && (
          <div>
            <button type="button" aria-expanded={fromOpen} onClick={() => setFromOpen((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="refer-from">
              <ChevronRight aria-hidden="true" className={`size-4 ${fromOpen ? 'rotate-90' : ''}`} /> 소개해 주신 곳 {from.length}
            </button>
            {fromOpen && (
              <ul className="flex flex-col divide-y divide-slate-200">
                {from.map((c) => (
                  <li key={c.id}>
                    <Link to={`/ops/clients/${c.id}`} onClick={onClose} className="tap flex min-h-11 items-center gap-3 hover:bg-slate-50" data-testid="refer-from-row">
                      <span className="t-sub min-w-0 flex-1 font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{c.companyName || '이름 없음'}</span>
                      <span className="t-sub shrink-0 text-slate-600">{salesStageLabelOf(c)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
    {intro && (
      <Suspense fallback={null}>
        <IntroSheet workspaceId={workspaceId} link={link} referFrom={record.id} onClose={() => setIntro(false)} />
      </Suspense>
    )}
    </>
  )
}

/** 여러 곳이면 목록부터 */
export function ReferList({ due, onPick, onClose }: { due: readonly { client: ClientOpsRecord; moment: { why: string } }[]; onPick: (r: ClientOpsRecord) => void; onClose: () => void }) {
  return createPortal(
    <BottomSheet title="소개 부탁하기 좋은 곳" onClose={onClose}>
      <div className="flex flex-col gap-2" data-testid="refer-list">
        <p className="t-sub break-keep text-slate-600">{due.length ? '맡은 일을 잘 마친 지금이 말 꺼내기 가장 편해요.' : '모두 챙겼어요.'}</p>
        <ul className="flex flex-col divide-y divide-slate-200">
          {due.map(({ client: c, moment }) => (
            <li key={c.id}>
              <button type="button" onClick={() => onPick(c)} className="tap flex min-h-14 w-full items-center gap-3 text-left hover:bg-slate-50" data-testid="refer-list-row" data-client={c.id}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="t-body font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{c.companyName}</span>
                  <span className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]">{moment.why}</span>
                </span>
                <span className="t-sub shrink-0 font-semibold text-brand-700">글 보기</span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BottomSheet>,
    document.body,
  )
}
