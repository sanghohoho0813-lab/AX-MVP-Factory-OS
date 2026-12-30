/**
 * D-1058 고객 후기 — ① 부탁 글 ② 받은 후기 적기(글 그대로 · 어디까지 써도 되는지 · 쓸 문장 고르기).
 *
 * 부탁하는 때 · 석 달 조용히는 소개 부탁과 같다(부탁은 한 번에 하나). 받은 후기는 제안서 한 장 · 글 쓰기 사례에서 골라 쓴다.
 * 써도 되는지 고르기 전에는 저장하지 않는다 — 허락을 어림하지 않게. 보내는 것은 사람이다(외부 발송 0).
 */
import { useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronRight, Copy, PenLine } from 'lucide-react'
import { AuthContext } from '../../auth/authContext'
import type { ClientOpsRecord, ClientReview, ReviewUse } from '../../types/clientOps'
import { generateId } from '../../storage/localStore'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { useSessionDraft } from '../../lib/useSessionDraft'
import { josa } from '../../lib/josa'
import { serviceCallName } from '../../content/clientOpsCatalog'
import { editClient } from '../../services/clientOpsService'
import { isScrubbed } from '../../services/clientBulkSecrets'
import { buildNameIndex, industryOf, regionOf } from '../../services/marketing/clientCase'
import { markNoticeSent } from '../../services/noticeSend'
import { recentGood, referMoment } from '../../services/referral'
import {
  REVIEW_USES,
  cleanReview,
  firstOff,
  reviewAskText,
  reviewAsked,
  reviewDay,
  reviewNotice,
  sentencesOf,
  pickWord,
  voiceLine,
  voiceText,
  voiceWho,
  voicesOf,
  withReview,
  withoutReview,
} from '../../services/clientReviews'
import { REVIEW_TEXT_MAX } from '../../services/reviewShape'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const areaClass = 't-body w-full resize-y rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 break-keep text-slate-800 focus:border-brand-500 focus:outline-none'
const chip = (on: boolean) => `tap t-sub min-h-10 rounded-full border bg-white px-3 font-semibold break-keep ${on ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`
const link = 'tap t-sub inline-flex min-h-10 items-center gap-1 font-semibold text-brand-700 hover:underline'

type Hide = 'region' | 'industry'
interface Form {
  id: string
  text: string
  use: ReviewUse | null
  off: number[]
  hide: Hide[]
  work: string
}

export function ReviewSheet({
  record,
  clients,
  today,
  workspaceId,
  start = 'ask',
  switcher,
  onSaved,
  onSkip,
  onClose,
}: {
  record: ClientOpsRecord
  clients: readonly ClientOpsRecord[]
  today: string
  workspaceId: string | null
  /** 'got' = 받은 후기 적기부터 */
  start?: 'ask' | 'got'
  /** 소개 부탁 ↔ 후기 부탁 고르개 */
  switcher?: ReactNode
  onSaved: (record: ClientOpsRecord) => void
  onSkip?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const sender = useSenderLine()
  const moment = referMoment(record, today)
  const good = recentGood(record, today)
  // 무슨 일을 하고 받은 후기인지 — 마친 일이 앞
  const works = useMemo(() => {
    const names = (done: boolean) => Object.entries(record.services ?? {}).flatMap(([k, st]) => (st && st.status !== 'not_started' && (st.status === 'done') === done ? [serviceCallName(k)] : []))
    return [...new Set([...names(true), ...names(false)].filter(Boolean))]
  }, [record.services])
  const [ask, setAsk] = useState<string | null>(null)
  const askText = ask ?? reviewAskText(record, sender, good)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const blank = (): Form => ({ id: generateId(), text: '', use: null, off: [], hide: [], work: good?.work && works.includes(good.work) ? good.work : works.length === 1 ? works[0] : '' })
  // 카톡으로 갔다 오느라 창을 닫아도 붙여 넣은 글이 남는다
  const list = record.reviews ?? []
  const [kept, setKept, clearKept] = useSessionDraft<Form | null>(`review:${record.id}`, null)
  const [form, setFormState] = useState<Form | null>(() => (start === 'got' ? (kept ?? blank()) : null))
  const setForm = (f: Form | null) => {
    setFormState(f)
    // 저장된 후기를 고치던 것은 남기지 않는다 — [받은 후기 적기] 가 그 줄을 덮지 않게
    if (f && !list.some((x) => x.id === f.id)) setKept(f.text.trim() ? f : null)
  }
  const asked = reviewAsked(record)
  const index = useMemo(() => buildNameIndex(clients.length ? clients : [record]), [clients, record])
  const others = useMemo(() => voicesOf(clients, { except: record.id }), [clients, record.id])
  const [othersOpen, setOthersOpen] = useState(false)

  const copy = async () => {
    const ok = await copyText(askText)
    if (ok) setCopied(true)
    showToast(ok ? '부탁 글을 복사했어요 — 대표님께 보내세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')
  }
  const sent = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await markNoticeSent(reviewNotice(record, today, askText), { workspaceId, logOwner: auth?.session?.user.id ?? 'local', today, known: [record] })
      onSaved(r.saved)
      showToast(`${record.companyName} — 후기를 부탁한 것으로 적었어요`, {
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
  const edit = async (change: (r: ClientOpsRecord) => ClientOpsRecord, done: string, back?: (r: ClientOpsRecord) => ClientOpsRecord): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    try {
      onSaved(await editClient(workspaceId, record.id, change))
      showToast(
        done,
        back && {
          label: '되돌리기',
          onClick: () => {
            editClient(workspaceId, record.id, back).then(
              (r) => {
                onSaved(r)
                showToast('되돌렸어요')
              },
              () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'),
            )
          },
        },
      )
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 적은 것은 그대로예요. 다시 눌러 주세요'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const saving = useRef(false)
  const save = async () => {
    if (!form?.use || saving.current) return
    saving.current = true
    const f = { ...form, use: form.use }
    const was = list.find((r) => r.id === f.id)
    try {
      const ok = await edit(
        (r) => withReview(r, f.id, f, today, nowIso()),
        f.use === 'no' ? '후기를 적었어요 — 써도 되는지 여쭙고 나면 고쳐 주세요' : '후기를 적었어요 — 제안서와 글에서 골라 쓸 수 있어요',
        was ? (r) => withReview(r, f.id, { text: was.text, use: was.use, off: was.off, hide: was.hide, work: was.work }, today, nowIso()) : (r) => withoutReview(r, f.id, nowIso()),
      )
      if (ok) {
        clearKept()
        setFormState(null)
      }
    } finally {
      saving.current = false
    }
  }

  if (form) {
    const text = cleanReview(form.text)
    const parts = sentencesOf(text)
    const now: ClientReview = { id: form.id, at: today, text, use: form.use ?? 'no', off: form.off, hide: form.hide }
    const shown = form.use && form.use !== 'no' ? voiceText(record, now, index) : ''
    const hides = ([
      ['region', regionOf(record.businessAddress)],
      ['industry', industryOf(record)],
    ] as [Hide, string][]).filter(([, v]) => v)
    return (
      <Modal
        open
        title={`받은 후기 — ${record.companyName}`}
        onClose={onClose}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setFormState(null)} disabled={busy} data-testid="review-back">
              이전
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={busy || !text || !form.use} data-testid="review-save">
              {busy ? '저장 중…' : !text ? '받은 글을 넣으세요' : !form.use ? '써도 되는지 고르세요' : '저장'}
            </Button>
          </div>
        }
      >
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4" data-testid="review-form">
          <div className="flex flex-col gap-1.5">
            <h3 className="t-card font-semibold text-slate-900">받은 글 그대로</h3>
            <textarea
              aria-label="받은 후기"
              value={form.text}
              rows={6}
              maxLength={REVIEW_TEXT_MAX}
              placeholder="카톡으로 받은 글을 붙여 넣으세요"
              onChange={(e) => setForm({ ...form, text: e.target.value, off: firstOff(cleanReview(e.target.value)) })}
              className={areaClass}
              data-testid="review-text"
            />
            {isScrubbed(text) && <p className="t-sub break-keep text-slate-600">주민등록번호 · 비밀번호는 빼고 저장해요.</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <h3 className="t-card font-semibold break-keep text-slate-900">제안서 · 글에 써도 된다고 하셨나요?</h3>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="어디까지 써도 되는지">
              {REVIEW_USES.map((u) => (
                <button key={u.key} type="button" aria-pressed={form.use === u.key} className={chip(form.use === u.key)} onClick={() => setForm({ ...form, use: u.key })} data-testid="review-use" data-use={u.key}>
                  {u.label}
                </button>
              ))}
            </div>
          </div>
          {works.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="t-sub font-semibold text-slate-700">무슨 일을 하고 받은 후기인가요?(선택)</h3>
              <div className="flex flex-wrap gap-1.5">
                {works.slice(0, 6).map((w) => (
                  <button key={w} type="button" aria-pressed={form.work === w} className={chip(form.work === w)} onClick={() => setForm({ ...form, work: form.work === w ? '' : w })} data-testid="review-work">
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}
          {parts.length > 1 && form.use !== null && form.use !== 'no' && (
            <div className="flex flex-col gap-1.5" data-testid="review-sentences">
              <h3 className="t-sub font-semibold break-keep text-slate-700">쓸 문장만 켜 두세요{form.off.some((i) => parts[i] && firstOff(text).includes(i)) ? ' — 금액이 든 문장은 꺼 두었어요' : ''}</h3>
              <ul className="flex flex-col gap-1">
                {parts.map((s, i) => {
                  const on = !form.off.includes(i)
                  return (
                    <li key={`${i}-${s}`}>
                      <label className="tap t-sub flex min-h-10 items-center gap-2.5 break-keep text-slate-800 [overflow-wrap:anywhere]">
                        <input type="checkbox" checked={on} onChange={() => setForm({ ...form, off: on ? [...form.off, i] : form.off.filter((x) => x !== i) })} className="size-5 shrink-0" data-testid="review-sentence" />
                        <span className={on ? '' : 'text-slate-500'}>{s}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {form.use !== null && form.use !== 'no' && text !== '' && (
            <div className="flex flex-col gap-1.5">
              <h3 className="t-sub font-semibold text-slate-700">다음 고객에게는 이렇게 보여요</h3>
              <p className="t-body rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2.5 break-keep text-slate-900 [overflow-wrap:anywhere]" data-testid="review-preview">
                {shown ? `“${shown}”` : '켠 문장이 없어요'}
                <span className="t-sub mt-1 block text-slate-600">- {voiceWho(record, now)}</span>
              </p>
              {form.use === 'hidden' && hides.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="t-sub break-keep text-slate-600">누군지 알 것 같으면 빼세요</span>
                  {hides.map(([k, v]) => {
                    const on = !form.hide.includes(k)
                    return (
                      <button key={k} type="button" aria-pressed={on} className={chip(on)} onClick={() => setForm({ ...form, hide: on ? [...form.hide, k] : form.hide.filter((x) => x !== k) })} data-testid="review-hide" data-part={k}>
                        {v}
                      </button>
                    )
                  })}
                </div>
              )}
              <p className="t-sub break-keep text-slate-600">사례나 할인을 드리고 받은 후기라면 글에 그 사실을 같이 밝혀야 해요.</p>
            </div>
          )}
        </fieldset>
      </Modal>
    )
  }

  return (
    <Modal
      open
      title={`후기 부탁 — ${record.companyName}`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {onSkip && (
            <Button variant="ghost" onClick={onSkip} disabled={busy} data-testid="review-skip">
              다음에
            </Button>
          )}
          <Button variant={copied ? 'primary' : 'secondary'} onClick={() => void sent()} disabled={busy} data-testid="review-sent">
            {busy ? '적는 중…' : '보냈어요'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4" data-testid="review-sheet">
        {switcher}
        {moment && <p className="t-sub break-keep text-slate-600">{moment.why} — 부탁드리기 좋은 때예요</p>}
        {list.length > 0 && (
          <ul className="flex flex-col divide-y divide-slate-200" data-testid="review-list">
            {list.map((r) => {
              const out = voiceText(record, r, index)
              return (
                <li key={r.id} className="flex flex-col gap-0.5 py-2" data-testid="review-row" data-use={r.use}>
                  <p className="t-body line-clamp-3 break-keep text-slate-900 [overflow-wrap:anywhere]">“{out || r.text}”</p>
                  <p className="t-sub flex flex-wrap items-center gap-x-3 text-slate-600">
                    <span>{[reviewDay(r.at) && `${reviewDay(r.at)} 받음`, r.work, pickWord(r.use)].filter(Boolean).join(' · ')}</span>
                    <button type="button" className={link} onClick={() => setFormState({ id: r.id, text: r.text, use: r.use, off: r.off ?? [], hide: r.hide ?? [], work: r.work ?? '' })} data-testid="review-edit">
                      고치기
                    </button>
                    {out !== '' && (
                      <button
                        type="button"
                        className={link}
                        onClick={() => void copyText(voiceLine({ text: out, who: voiceWho(record, r) })).then((ok) => showToast(ok ? '후기를 복사했어요' : '복사하지 못했어요 — 다시 눌러 주세요'))}
                        data-testid="review-copy-one"
                      >
                        복사
                      </button>
                    )}
                    <button
                      type="button"
                      className="tap t-sub inline-flex min-h-10 items-center font-semibold text-slate-600 hover:underline"
                      onClick={() => void edit((x) => withoutReview(x, r.id, nowIso()), '후기를 지웠어요', (x) => withReview(x, r.id, { text: r.text, use: r.use, off: r.off, hide: r.hide, work: r.work }, r.at || today, nowIso()))}
                      disabled={busy}
                      data-testid="review-remove"
                    >
                      지우기
                    </button>
                  </p>
                </li>
              )
            })}
          </ul>
        )}
        <Button variant={asked ? 'primary' : 'secondary'} className="self-start" onClick={() => setForm(kept ?? blank())} data-testid="review-write">
          <PenLine aria-hidden="true" className="size-4" /> 받은 후기 적기
        </Button>
        {asked && <p className="t-sub -mt-2 break-keep text-slate-600" data-testid="review-asked">{reviewDay(asked)}에 부탁드렸어요.</p>}
        <section className="flex flex-col gap-1.5">
          <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
            <h3 className="t-card font-semibold break-keep text-slate-900">대표님께 보낼 글</h3>
            <span className="flex items-center gap-2">
              <SmsButton look="sm" phone={record.contactPhone} text={askText} name={record.companyName} onOpen={() => setCopied(true)} testId="review-sms" />
              <Button size="sm" variant={copied || asked ? 'secondary' : 'primary'} onClick={() => void copy()} disabled={!askText.trim()} data-testid="review-copy">
                {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                {copied ? '복사했어요' : '복사'}
              </Button>
            </span>
          </div>
          <textarea aria-label="대표님께 보낼 글" value={askText} rows={11} maxLength={1000} onChange={(e) => setAsk(e.target.value)} className={areaClass} data-testid="review-ask" />
        </section>
        {others.length > 0 && (
          <div>
            <button type="button" aria-expanded={othersOpen} onClick={() => setOthersOpen((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="review-others">
              <ChevronRight aria-hidden="true" className={`size-4 ${othersOpen ? 'rotate-90' : ''}`} /> 다른 고객의 후기 {others.length}
            </button>
            {othersOpen && (
              <ul className="flex flex-col divide-y divide-slate-200">
                {others.slice(0, 10).map((v) => (
                  <li key={v.key} className="flex items-start gap-3 py-2" data-testid="review-other">
                    <p className="t-sub min-w-0 flex-1 break-keep text-slate-800 [overflow-wrap:anywhere]">
                      “{v.text}”<span className="block text-slate-600">{v.company}</span>
                    </p>
                    <button type="button" className={link} aria-label={`${josa(v.company, '이/가')} 남긴 후기 복사`} onClick={() => void copyText(voiceLine(v)).then((ok) => showToast(ok ? '후기를 복사했어요' : '복사하지 못했어요 — 다시 눌러 주세요'))}>
                      복사
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
