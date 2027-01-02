/**
 * D-1105 재계약 제안서 — 새 기간 · 비용 · 함께한 일 · 앞으로 챙겨 드릴 일을 한 장으로(규칙 — AI 아님).
 *
 *  - 처음 보이는 것은 기간과 비용뿐이다. 함께한 일 · 앞으로 할 일은 기록에서 골라 둔 채 접혀 있고, 펼쳐서 켜고 끄거나 한 줄 더 적는다.
 *  - 보내는 것은 사람이다 — [카톡 글] · [문자로 열기] · [인쇄] 뒤 [보냈어요] 로 적는다(보낼 안내와 같은 저장 · 되돌리기 · 7일 뒤 다시 보임).
 *  - 여기 적은 기간 · 금액은 업체 기록에 남아 [재계약했어요] 창이 그대로 연다.
 *  - 적던 것은 닫아도 이 탭에 남는다. 다른 기기에서 먼저 고친 제안은 덮지 않고 묻는다.
 *  - 보낸 뒤 이 줄이 쉬는 동안에도 여기서 [재계약했어요] 를 누를 수 있다.
 */
import { useContext, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight, Copy, Plus, Printer, X } from 'lucide-react'
import { contractStageOf, type ClientOpsRecord, type RenewOffer } from '../../types/clientOps'
import { AuthContext } from '../../auth/authContext'
import { useCustomerAudience } from '../../config/customerAudience'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { forgetDraft, keepDraft, keptDraft } from '../../lib/useSessionDraft'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { buildInsights } from '../../services/clientInsights'
import { editClient } from '../../services/clientOpsService'
import { dayDiff, endAfterYears } from '../../services/contractRenewal'
import { markNoticeSent } from '../../services/noticeSend'
import { OFFER_TERMS, toggleTerm } from '../../services/offerSheet'
import { EVERY_WORD, everyOf } from '../../services/feeEvery'
import {
  RENEW_LINES_MAX,
  RENEW_ONCE_MAX,
  buildRenewDoc,
  dayKo,
  keepRenew,
  newRenew,
  nowMonthly,
  priceText,
  renewDone,
  renewFrom,
  renewLeftOut,
  renewNext,
  renewNotice,
  renewSentOn,
  renewShort,
  renewText,
  savedRenew,
  type RenewDoc,
  type RenewLine,
} from '../../services/renewOffer'
import { buildYearPlan } from '../../services/yearPlan'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { Modal } from '../ui/Modal'
import { ShowPaperButton } from '../ui/ShowPaperButton'
import { WonInput } from '../ui/WonInput'
import { useToast } from '../ui/toastContext'
import { RenewDealSheet } from './RenewDealSheet'
import { SmsButton } from './SmsButton'
import { useSubsidyBook } from './useSubsidyBook'

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const inputClass = 't-body min-h-11 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-brand-500 focus:outline-none'
/** 꺼 둔 줄은 이만큼만 먼저 */
const OFF_FIRST = 4

interface Draft {
  o: RenewOffer | null
  /** 처음 켜짐과 다르게 누른 줄 — 글로 기억한다(저장하고 나면 줄의 열쇠가 바뀐다) */
  flip: Record<string, boolean>
  /** 직접 적은 줄 */
  add: { done: string[]; next: string[] }
  /** 아직 [넣기] 를 안 누른 글 */
  typing?: { done: string; next: string }
}
const EMPTY: Draft = { o: null, flip: {}, add: { done: [], next: [] }, typing: { done: '', next: '' } }
const draftKey = (id: string) => `axmvp.draft.renew.${id}`

export function RenewPaper({ d }: { d: RenewDoc }) {
  const H = ({ children }: { children: string }) => <h3 className="mt-5 mb-2 border-b border-slate-300 pb-1 text-[1rem] font-bold text-slate-900">{children}</h3>
  const List = ({ items, id }: { items: readonly string[]; id: string }) => (
    <ul className="flex flex-col gap-1 pl-5" data-testid={id}>
      {items.map((x) => (
        <li key={x} className="avoid-break list-disc text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
          {x}
        </li>
      ))}
    </ul>
  )
  return (
    <article className="px-8 py-6" data-testid="renew-paper">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-brand-700 pb-2">
        <h2 className="min-w-0 text-[1.5rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{d.companyName} 재계약 제안서</h2>
        <p className="text-[0.875rem] text-slate-600">{`${d.today.slice(0, 4)}. ${Number(d.today.slice(5, 7))}. ${Number(d.today.slice(8, 10))}.`}</p>
      </header>
      <H>새 계약 기간</H>
      <p className="text-[1.0625rem] font-semibold text-slate-900" data-testid="renew-paper-term">{d.term}</p>
      {d.done.length > 0 && (
        <>
          <H>{`함께한 일${d.since ? ` — ${d.since}` : ''}`}</H>
          <List items={d.done} id="renew-paper-done" />
        </>
      )}
      {d.next.length > 0 && (
        <>
          <H>앞으로 챙겨 드릴 일</H>
          <List items={d.next} id="renew-paper-next" />
        </>
      )}
      <H>비용</H>
      <ul className="flex flex-col" data-testid="renew-paper-price">
        {(d.prices.length ? d.prices : [['재계약 비용', '금액 협의'] as [string, string]]).map(([n, p]) => (
          <li key={n} className="avoid-break flex items-baseline justify-between gap-3 border-b border-slate-200 py-2 text-[1rem]">
            <span className="min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">{n}</span>
            <b className="whitespace-nowrap text-slate-900 tabular-nums">{p}</b>
          </li>
        ))}
      </ul>
      {d.terms && <p className="mt-2 text-[0.9375rem] break-keep text-slate-700 [overflow-wrap:anywhere]">비용 조건 — {d.terms}</p>}
      {d.words && <p className="avoid-break mt-4 rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-[0.9375rem] break-keep whitespace-pre-line text-slate-800 [overflow-wrap:anywhere]">{d.words}</p>}
      <footer className="mt-6 flex flex-col gap-0.5 border-t border-slate-200 pt-2 text-[0.875rem] text-slate-600">
        <p className="break-keep">※ {d.note}</p>
        {d.sender && <p className="mt-1 font-semibold break-keep text-slate-800 [overflow-wrap:anywhere]">{d.sender}</p>}
      </footer>
    </article>
  )
}

/** 접힌 묶음 하나 — 켠 줄 수만 보이고, 누르면 켜고 끄기 · 한 줄 더 적기 */
function LineGroup({ id, title, lines, text, onText, onToggle, onAdd }: { id: 'done' | 'next'; title: string; lines: RenewLine[]; text: string; onText: (v: string) => void; onToggle: (l: RenewLine) => void; onAdd: (text: string) => boolean }) {
  const [open, setOpen] = useState(() => text !== '')
  const [more, setMore] = useState(false)
  // 펼친 때의 켬 차례로 — 누르는 동안 줄이 자리를 옮기지 않게
  const [front, setFront] = useState<string[]>([])
  const on = lines.filter((l) => l.on).length
  const head = lines.filter((l) => front.includes(l.key))
  const tail = lines.filter((l) => !front.includes(l.key))
  const shown = [...head, ...(more ? tail : tail.slice(0, OFF_FIRST))]
  const add = () => {
    if (text.trim()) onAdd(text.trim())
  }
  return (
    <section className="rounded-(--radius-control) border border-slate-200 bg-white" data-testid={`renew-group-${id}`} data-on={on}>
      <button
        type="button"
        aria-expanded={open}
        data-testid={`renew-open-${id}`}
        onClick={() => {
          if (!open) setFront(lines.filter((l) => l.on).map((l) => l.key))
          setOpen((v) => !v)
        }}
        className="tap flex min-h-12 w-full items-center gap-2 px-3.5 text-left"
      >
        <ChevronRight aria-hidden="true" className={`size-4 shrink-0 text-slate-400 ${open ? 'rotate-90' : ''}`} />
        <span className="t-body min-w-0 flex-1 font-semibold text-slate-900">{title}</span>
        <span className="t-sub text-slate-600">{on > 0 ? `${on}줄 넣음` : '안 넣음'}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-2 border-t border-slate-100 px-3.5 pt-1 pb-3">
          <ul>
            {shown.map((l) => (
              <li key={l.key}>
                <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5 py-1.5" data-testid="renew-line" data-group={id} data-on={l.on ? '1' : '0'}>
                  <input type="checkbox" checked={l.on} onChange={() => onToggle(l)} className="size-5 shrink-0 accent-brand-600" />
                  <span className={`t-body min-w-0 break-keep [overflow-wrap:anywhere] ${l.on ? 'text-slate-900' : 'text-slate-500'}`}>{l.text}</span>
                </label>
              </li>
            ))}
            {lines.length === 0 && <li className="t-sub py-2 break-keep text-slate-500">기록에서 찾은 것이 없어요 — 아래에 적어 주세요.</li>}
          </ul>
          {!more && tail.length > OFF_FIRST && (
            <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid={`renew-more-${id}`}>
              {tail.length - OFF_FIRST}개 더 보기
            </button>
          )}
          <div className="flex items-center gap-2">
            <input
              value={text}
              maxLength={120}
              aria-label={`${title} 직접 적기`}
              placeholder="한 줄 더 적기"
              onChange={(e) => onText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                e.preventDefault()
                add()
              }}
              className={inputClass}
              data-testid={`renew-add-${id}`}
            />
            <Button variant="secondary" onClick={add} disabled={!text.trim()} data-testid={`renew-add-${id}-go`}>
              넣기
            </Button>
          </div>
          {text.trim() !== '' && <p className="t-sub break-keep text-slate-600">[넣기] 를 눌러야 제안서에 들어가요.</p>}
        </div>
      )}
    </section>
  )
}

export function RenewOfferSheet({
  record,
  today,
  workspaceId,
  onSaved,
  onClose,
}: {
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const me = auth?.session?.user.id ?? 'local'
  const sender = useSenderLine()
  const customer = useCustomerAudience()
  const { ent } = useEntitlements()
  const subsidy = useSubsidyBook(workspaceId, record.id)
  const key = draftKey(record.id)
  const [draft, setDraftState] = useState<Draft>(() => {
    const kept = keptDraft<Draft>(key)
    // 그 사이 계약이 바뀌었으면 적던 제안은 지난 계약의 것
    return kept?.o && kept.o.from === renewFrom(record) && kept.flip && kept.add ? kept : EMPTY
  })
  const [busy, setBusy] = useState(false)
  const [took, setTook] = useState(false)
  const [peek, setPeek] = useState(false)
  const [endDay, setEndDay] = useState('')
  const base = useMemo(() => newRenew(record, today), [record, today])
  const o = draft.o ?? base
  const now = useMemo(() => nowMonthly(record, today), [record, today])
  // 구독 고객 계정에는 판정이 닫혀 있다 — 일정표의 날만
  const plan = useMemo(
    () => buildYearPlan(record, customer ? [] : buildInsights(record, today, [], (k) => k !== 'grants' && featureUsable(ent, k)), [], today),
    [record, today, customer, ent],
  )
  const join = (found: RenewLine[], own: string[], id: 'done' | 'next'): RenewLine[] =>
    [...found, ...own.filter((t) => !found.some((l) => l.text === t)).map((t) => ({ key: `new:${id}:${t}`, text: t, on: true }))].map((l) => ({ ...l, on: draft.flip[l.text] ?? l.on }))
  const done = join(useMemo(() => renewDone(record, today, subsidy.book), [record, today, subsidy.book]), draft.add.done, 'done')
  const next = join(useMemo(() => renewNext(record, plan, today, o.end), [record, plan, today, o.end]), draft.add.next, 'next')

  const typed = draft.typing ?? { done: '', next: '' }
  const change = (patch: Partial<Draft>) => {
    const v = { ...draft, o, ...patch }
    setTook(false)
    setDirty(true)
    setDraftState(v)
    keepDraft(key, v as unknown as Record<string, unknown>)
  }
  // 적는 중인 글은 기억만 한다 — 아직 제안에 넣은 것이 아니다
  const type = (id: 'done' | 'next') => (v: string) => {
    const d = { ...draft, o, typing: { ...typed, [id]: v } }
    setDraftState(d)
    keepDraft(key, d as unknown as Record<string, unknown>)
  }
  const set = (patch: Partial<RenewOffer>) => change({ o: { ...o, ...patch } })
  const full: RenewOffer = { ...o, done: done.filter((l) => l.on).map((l) => l.text), next: next.filter((l) => l.on).map((l) => l.text) }
  const doc = buildRenewDoc(record, full, today, sender)
  const text = renewText(doc)
  const sentOn = renewSentOn(record)
  const endOk = o.end > o.from
  const [dirty, setDirty] = useState(() => draft.o !== null)

  // 창을 열 때(또는 마지막으로 저장했을 때) 본 제안 — 이것과 다르면 다른 기기에서 고친 것이다
  const seen = useRef<RenewOffer | null>(savedRenew(record))
  const [other, setOther] = useState<RenewOffer | null>(null)
  const [dealing, setDealing] = useState<ClientOpsRecord | null>(null)
  const leftOut = renewLeftOut(record, o, today)

  const toggle = (id: 'done' | 'next') => (l: RenewLine) => {
    const list = id === 'done' ? done : next
    if (!l.on && list.filter((x) => x.on).length >= RENEW_LINES_MAX) return showToast(`한 묶음에 ${RENEW_LINES_MAX}줄까지 담아요`)
    change({ flip: { ...draft.flip, [l.text]: !l.on } })
  }
  const addLine = (id: 'done' | 'next') => (t: string): boolean => {
    const list = id === 'done' ? done : next
    const same = list.find((l) => l.text === t)
    if (list.filter((x) => x.on).length >= RENEW_LINES_MAX && !same?.on) {
      showToast(`한 묶음에 ${RENEW_LINES_MAX}줄까지 담아요`)
      return false
    }
    const typing = { ...typed, [id]: '' }
    if (same) change({ flip: { ...draft.flip, [t]: true }, typing })
    else change({ add: { ...draft.add, [id]: [...draft.add[id], t] }, flip: { ...draft.flip, [t]: true }, typing })
    return true
  }

  /** 기간 · 금액 · 고른 글을 업체 기록에 — [재계약했어요] 가 이 값으로 열린다. 저장하지 못했으면 null(부른 쪽은 멈춘다) */
  const keep = async (force = false): Promise<ClientOpsRecord | null> => {
    try {
      let got: ReturnType<typeof keepRenew> | null = null
      const saved = await editClient(workspaceId, record.id, (fresh) => {
        got = keepRenew(fresh, full, seen.current, today, force)
        return got.state === 'saved' ? got.record : null
      })
      const k = got as ReturnType<typeof keepRenew> | null
      if (k?.state === 'other') {
        setOther(k.other ?? null)
        showToast('다른 기기에서 이 제안을 먼저 고쳤어요 — 어느 것으로 할지 골라 주세요')
        return null
      }
      onSaved(saved)
      if (k?.state === 'gone') {
        showToast('그 사이 계약 기간이 바뀌었어요 — 이 제안은 저장하지 않았어요. 닫고 다시 열어 주세요')
        return null
      }
      // 적은 것은 화면에 둔 채로 — 화면이 저장된 기록을 늦게 받아도 [보냈어요] 가 예전 금액으로 되돌리지 않게
      seen.current = savedRenew(saved)
      setOther(null)
      if (typed.done || typed.next) keepDraft(key, { ...draft, o } as unknown as Record<string, unknown>)
      else forgetDraft(key)
      setDirty(false)
      return saved
    } catch (cause) {
      showToast(errorText(cause, '이 제안을 저장하지 못했어요 — 적은 것은 그대로예요. 다시 눌러 주세요'))
      return null
    }
  }
  const run = async (f: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await f()
    } finally {
      setBusy(false)
    }
  }
  const copy = () =>
    run(async () => {
      if (!(await copyText(text))) return showToast('복사하지 못했어요 — 다시 눌러 주세요')
      setTook(true)
      if (await keep()) {
        setTook(true)
        showToast('글을 복사했어요 — 카톡 · 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요')
      }
    })
  const print = () =>
    run(async () => {
      window.print()
      if (await keep()) setTook(true)
    })
  const sent = () =>
    run(async () => {
      const saved = await keep()
      if (!saved) return
      try {
        const r = await markNoticeSent(renewNotice(saved, text), { workspaceId, logOwner: me, today, known: [saved] })
        onSaved(r.saved)
        showToast(`${record.companyName} — 재계약 제안서를 보낸 것으로 적었어요. 7일 뒤 다시 보여 드려요`, {
          label: '되돌리기',
          onClick: () => {
            void (async () => {
              try {
                onSaved(await r.undo())
                showToast('되돌렸어요 — 만들어 둔 제안은 그대로예요')
              } catch {
                showToast('되돌리지 못했어요 — 다시 눌러 주세요')
              }
            })()
          },
        })
        onClose()
      } catch (cause) {
        showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
      }
    })

  // 재계약하기로 했으면 이 창의 금액으로 — 취소하면 제안서로 돌아온다
  if (dealing)
    return (
      <RenewDealSheet
        record={dealing}
        today={today}
        workspaceId={workspaceId}
        onSaved={onSaved}
        onClose={() => setDealing(null)}
        onDone={() => {
          forgetDraft(key)
          onClose()
        }}
      />
    )

  if (contractStageOf(record.status) !== 'signed')
    return (
      <Modal open size="md" title="재계약 제안서" onClose={onClose}>
        <p className="t-body break-keep text-slate-800" data-testid="renew-closed">계약 중인 업체에서 만들어요 — 아직 계약 전이면 제안서부터, 끝난 업체면 새 계약으로 시작해 주세요.</p>
      </Modal>
    )

  // 끝나는 날을 모르면 새 기간을 정할 수 없다 — 그 한 가지만 먼저 묻는다
  if (!o.from)
    return (
      <Modal
        open
        size="md"
        title="재계약 제안서"
        onClose={onClose}
        footer={
          <div className="flex justify-end">
            <Button
              variant="primary"
              disabled={!endDay || busy || (!!record.contract.signedAt && endDay < record.contract.signedAt.slice(0, 10))}
              data-testid="renew-end-save"
              onClick={() =>
                void run(async () => {
                  try {
                    onSaved(await editClient(workspaceId, record.id, (r) => ({ ...r, contract: { ...r.contract, endsAt: endDay } })))
                  } catch (cause) {
                    showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
                  }
                })
              }
            >
              다음
            </Button>
          </div>
        }
      >
        <label className="block" data-testid="renew-need-end">
          <span className="t-body font-semibold break-keep text-slate-900">지금 계약은 언제 끝나나요?</span>
          <DayInput value={endDay} onDay={setEndDay} aria-label="지금 계약이 끝나는 날" className={`${inputClass} mt-2`} />
          <span className="t-sub mt-2 block break-keep text-slate-600">계약 칸의 끝나는 날에 적혀요. 새 계약은 그다음 날부터예요.</span>
        </label>
      </Modal>
    )

  const dealButton = (
    <Button
      variant="secondary"
      disabled={busy || !endOk}
      data-testid="renew-deal"
      onClick={() =>
        void run(async () => {
          // 고치던 금액이 있으면 먼저 저장해야 그 금액으로 열린다
          const now = dirty ? await keep() : record
          if (now) setDealing(now)
        })
      }
    >
      재계약했어요
    </Button>
  )
  // 받은 고용지원금을 읽는 동안에는 보내지 않는다 — 누른 때에 따라 글이 달라지지 않게
  const wait = busy || !endOk || subsidy.state === 'loading'

  return (
    <>
      <Modal
        open
        size="lg"
        title={`재계약 제안서 — ${record.companyName}`}
        headerAction={<ShowPaperButton company={record.companyName} title="재계약 제안서" disabled={!endOk || busy} />}
        onClose={() => {
          if (!busy) onClose()
        }}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={wait} onClick={() => void print()} data-testid="renew-print">
              <Printer aria-hidden="true" className="size-4" /> 인쇄
            </Button>
            {!wait && <SmsButton
              phone={record.contactPhone}
              text={text}
              name={record.companyName}
              onOpen={() =>
                void run(async () => {
                  if (await keep()) setTook(true)
                })
              }
              testId="renew-sms"
            />}
            <Button variant={took ? 'secondary' : 'primary'} disabled={wait} onClick={() => void copy()} data-testid="renew-copy">
              <Copy aria-hidden="true" className="size-4" /> 카톡 글
            </Button>
            <Button variant={took ? 'primary' : 'secondary'} disabled={wait} onClick={() => void sent()} data-testid="renew-sent">
              {busy ? '적는 중…' : '보냈어요'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-5" data-testid="renew-offer" data-from={o.from} data-end={o.end}>
          {sentOn && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="renew-sent-line">
              <p className="t-sub min-w-0 flex-[1_1_11rem] break-keep text-slate-600">{md(sentOn)}에 보낸 것으로 적혀 있어요 — 재계약하기로 하셨으면</p>
              {dealButton}
            </div>
          )}
          {other && (
            <div className="flex flex-col gap-2 rounded-(--radius-control) border border-warning-300 bg-white px-3.5 py-3" data-testid="renew-other">
              <p className="t-body break-keep text-slate-900">다른 기기에서 먼저 고친 제안이 있어요 — {renewShort(other)}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  data-testid="renew-other-take"
                  onClick={() => {
                    seen.current = other
                    forgetDraft(key)
                    setDraftState({ ...EMPTY, o: other, add: { done: other.done, next: other.next }, flip: Object.fromEntries([...done, ...next].map((l) => [l.text, other.done.includes(l.text) || other.next.includes(l.text)])) })
                    setDirty(false)
                    setOther(null)
                  }}
                >
                  그 제안으로 보기
                </Button>
                <Button variant="secondary" disabled={busy} data-testid="renew-other-mine" onClick={() => void run(async () => void ((await keep(true)) && showToast('지금 화면의 제안으로 저장했어요')))}>
                  지금 것으로 저장
                </Button>
              </div>
            </div>
          )}

          <section className="flex flex-col gap-2">
            <h3 className="t-card font-semibold break-keep text-slate-900">새 계약은 {dayKo(o.from)}부터</h3>
            <div className="flex flex-wrap items-center gap-2">
              {[1, 2].map((n) => {
                const v = endAfterYears(o.from, n)
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={o.end === v}
                    data-testid="renew-offer-years"
                    onClick={() => set({ end: v })}
                    className={`tap t-sub min-h-11 rounded-full border px-4 font-semibold ${o.end === v ? 'border-brand-600 bg-white text-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    {o.end === v && <Check aria-hidden="true" className="mr-1 inline size-4 align-[-3px]" />}
                    {n}년
                  </button>
                )
              })}
              <label className="flex min-w-0 flex-[1_1_12rem] items-center gap-2">
                <DayInput value={o.end} min={o.from} onDay={(d) => set({ end: d })} aria-label="새 계약이 끝나는 날" className={inputClass} data-testid="renew-offer-end" />
                <span className="t-sub shrink-0 text-slate-600">까지</span>
              </label>
            </div>
            {!endOk && <p className="t-sub break-keep text-danger-700">새 계약이 시작하는 날보다 뒤여야 해요.</p>}
            {dayDiff(o.from, today) > 30 && <p className="t-sub break-keep text-slate-600">앞 계약이 끝난 지 {dayDiff(o.from, today) + 1}일 지났어요 — 새 계약은 끝난 다음 날부터로 적혀요. 다르면 계약 칸의 끝나는 날을 먼저 고쳐 주세요.</p>}
          </section>

          <section className="flex flex-col gap-2.5">
            <h3 className="t-card font-semibold text-slate-900">비용</h3>
            {o.monthly.map((m) => {
              const was = now.get(m.id) ?? 0
              return (
                <div key={m.id} data-testid="renew-monthly-row">
                  <label className="t-sub font-medium break-keep text-slate-700" htmlFor={`renew-m-${m.id}`}>
                    {m.name} · {EVERY_WORD[everyOf(m.id)]}
                  </label>
                  <div className="mt-1 flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <WonInput
                        id={`renew-m-${m.id}`}
                        value={m.amount || null}
                        onValue={(v) => set({ monthly: o.monthly.map((x) => (x.id === m.id ? { ...x, amount: v ?? 0 } : x)) })}
                        showRead
                        inputMode="text"
                        aria-label={`${m.name} 새 금액`}
                        className={inputClass}
                        data-testid="renew-monthly-amount"
                      />
                    </div>
                    <button type="button" aria-label={`${m.name} 빼기`} onClick={() => set({ monthly: o.monthly.filter((x) => x.id !== m.id) })} className="tap flex size-11 shrink-0 items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100" data-testid="renew-monthly-out">
                      <X aria-hidden="true" className="size-5" />
                    </button>
                  </div>
                  <span className="t-meta mt-1 block break-keep text-slate-600">{m.amount === was ? '지금과 같은 금액이에요' : `${m.amount > 0 ? '' : "비우면 '금액 협의' 로 나가요 · "}지금은 ${priceText(was)}이에요`}</span>
                </div>
              )
            })}
            {leftOut.map((x) => (
              <div key={x.row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="renew-left-out">
                <p className="t-sub min-w-0 flex-[1_1_12rem] break-keep text-slate-600">
                  {x.row.name} {EVERY_WORD[everyOf(x.row.id)]} {priceText(x.row.amount)} — {x.stopped ? '계약이 끝나기 전까지만 받기로 해서 뺐어요' : '이 제안에서 뺐어요'}
                </p>
                <Button size="sm" variant="secondary" onClick={() => set({ monthly: [...o.monthly, x.row] })} data-testid="renew-left-in">
                  넣기
                </Button>
              </div>
            ))}
            {o.once.map((x, i) => (
              <div key={x.id} className="flex flex-wrap items-center gap-2" data-testid="renew-once-row">
                <input
                  value={x.name}
                  maxLength={40}
                  aria-label={`비용 이름 ${i + 1}`}
                  placeholder="비용 이름 (예: 1년 컨설팅)"
                  onChange={(e) => set({ once: o.once.map((y) => (y.id === x.id ? { ...y, name: e.target.value } : y)) })}
                  className={`${inputClass} flex-[2_1_11rem]`}
                />
                <WonInput value={x.amount} onValue={(v) => set({ once: o.once.map((y) => (y.id === x.id ? { ...y, amount: v } : y)) })} inputMode="text" aria-label={`금액 ${i + 1}`} placeholder="금액 (비우면 협의)" className={`${inputClass} flex-[1_1_8rem]`} />
                <button type="button" aria-label="이 비용 빼기" onClick={() => set({ once: o.once.filter((y) => y.id !== x.id) })} className="tap flex size-11 shrink-0 items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100">
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>
            ))}
            {o.once.length < RENEW_ONCE_MAX && (
              <button
                type="button"
                onClick={() => set({ once: [...o.once, { id: `c${Date.now().toString(36)}${o.once.length}`, name: '', amount: null }] })}
                className="tap t-sub inline-flex min-h-10 items-center gap-1 self-start font-semibold text-brand-700 hover:underline"
                data-testid="renew-once-add"
              >
                <Plus aria-hidden="true" className="size-4" /> 한 번 받는 비용 더하기
              </button>
            )}
            <div className="flex flex-wrap gap-1.5">
              {OFFER_TERMS.slice(0, 1).concat(OFFER_TERMS.slice(2)).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={o.terms.includes(t)}
                  onClick={() => set({ terms: toggleTerm(o.terms, t) })}
                  className={`tap t-sub min-h-10 rounded-full border px-3 font-semibold break-keep ${o.terms.includes(t) ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}
                  data-testid="renew-term"
                >
                  {o.terms.includes(t) && <span aria-hidden="true">✓ </span>}
                  {t}
                </button>
              ))}
            </div>
          </section>

          <div className="flex flex-col gap-2">
            <LineGroup id="done" title="함께한 일" lines={done} text={typed.done} onText={type('done')} onToggle={toggle('done')} onAdd={addLine('done')} />
            <LineGroup id="next" title="앞으로 챙겨 드릴 일" lines={next} text={typed.next} onText={type('next')} onToggle={toggle('next')} onAdd={addLine('next')} />
            {subsidy.state === 'failed' && <p className="t-sub break-keep text-slate-600">받은 고용지원금은 읽지 못해 빼고 적었어요.</p>}
          </div>

          <label className="block">
            <span className="t-sub font-medium break-keep text-slate-700">드릴 말씀 (안 적어도 돼요)</span>
            <textarea value={o.words} maxLength={300} rows={2} placeholder="금액이 바뀌면 왜 바뀌는지 한두 줄" onChange={(e) => set({ words: e.target.value })} className={`${inputClass} mt-1`} data-testid="renew-words" />
          </label>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {!sentOn && dealButton}
            <button type="button" aria-expanded={peek} onClick={() => setPeek((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="renew-peek-toggle">
              <ChevronRight aria-hidden="true" className={`size-4 ${peek ? 'rotate-90' : ''}`} /> 보낼 글 보기
            </button>
            {dirty && (
              <button type="button" disabled={busy || !endOk} onClick={() => void run(async () => void ((await keep()) && showToast('제안을 저장했어요 — 재계약하면 이 금액으로 이어져요')))} className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline disabled:opacity-50" data-testid="renew-keep">
                저장만 하기
              </button>
            )}
          </div>
          {peek && (
            <pre className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-3 font-sans break-keep whitespace-pre-wrap text-slate-800 [overflow-wrap:anywhere]" data-testid="renew-text">
              {text}
            </pre>
          )}
        </div>
      </Modal>
      {createPortal(
        <div className="print-document print-solo hidden bg-white text-slate-900 print:block" aria-hidden="true">
          <RenewPaper d={doc} />
        </div>,
        document.body,
      )}
    </>
  )
}
