/**
 * D-1096 신청서 준비 창 — 심사 항목대로 대표님께 여쭙고 · 답을 모으고 · 대표님이 쓰신 글을 점검한다.
 *
 * **글을 대신 써 주지 않는다**(까닭은 services/grants/planForm.ts). AI 단추도 '빠진 것 · 여쭤볼 것만' 찾는다.
 *  - 답 · 쓰신 글은 신청 건마다 한 줄(모듈 기록 grants/plans). 다 읽기 전 · 못 읽었을 때는 저장하지 않는다(있던 답을 빈 것으로 덮지 않게).
 *  - 적던 글은 이 탭에 남는다(창이 닫히거나 새로 고쳐도). 저장이 실패하면 적은 것은 그대로 있다.
 */
import { useContext, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, Copy } from 'lucide-react'
import { AuthContext } from '../../auth/authContext'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { forgetDraft, keepDraft, keptDraft, useDraftState } from '../../lib/useSessionDraft'
import { splitReply } from '../../certification/core/replySplit'
import { normalizePlan, planCheck, planFixMessage, planAskMessage, planKit, planNotes, planReviewAsk, EMPTY_PLAN, PLAN_ANSWER_MAX, PLAN_DRAFT_MAX, type PlanFinding, type PlanKitItem, type PlanRecord } from '../../services/grants/planKit'
import { readPlan, readPlanPeers, savePlan } from '../../services/grants/planStore'
import { ensureFollowTodo, followNote, settlePlanAsk } from '../../services/pitchFollow'
import { planAskKey, planAskTodo } from '../../services/pitchState'
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { HandToAssistant } from '../assistant/HandToAssistant'
import { SmsButton } from '../ops/SmsButton'
import { Button } from '../ui/Button'
import { LoadFailed } from '../ui/LoadFailed'
import { BottomSheet } from '../ui/primitives'
import { useToast } from '../ui/toastContext'

const day = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const box = 'w-full rounded-(--radius-control) border border-slate-300 px-3 py-2.5 text-[0.9375rem] leading-relaxed focus:border-brand-500 focus:outline-none'

export function PlanPrepSheet(props: { record: ClientOpsRecord; app: FundingApplication; workspaceId: string | null; today: string; onClose: () => void; /** 할 일이 바뀌었다 */ onTodo?: () => void }) {
  const { app, workspaceId, onClose } = props
  const [got, setGot] = useState<{ plan: PlanRecord | null; last: PlanRecord | null } | null>(null)
  const [missed, setMissed] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let on = true
    setMissed(false)
    Promise.all([readPlan(workspaceId, app.id), app.retryOf ? readPlan(workspaceId, app.retryOf).catch(() => null) : Promise.resolve(null)]).then(
      ([plan, last]) => on && setGot({ plan, last }),
      () => on && setMissed(true),
    )
    return () => {
      on = false
    }
  }, [workspaceId, app.id, app.retryOf, tick])
  if (got) return <Body {...props} first={got.plan} last={got.last} />
  return (
    <BottomSheet title="신청서 준비" onClose={onClose}>
      {missed ? <LoadFailed onRetry={() => setTick((n) => n + 1)} /> : <p className="t-body text-slate-600">적어 둔 답을 불러오는 중…</p>}
    </BottomSheet>
  )
}

function Body({ record, app, workspaceId, today, onClose, onTodo, first, last }: { record: ClientOpsRecord; app: FundingApplication; workspaceId: string | null; today: string; onClose: () => void; onTodo?: () => void; first: PlanRecord | null; last: PlanRecord | null }) {
  const { showToast } = useToast()
  const userId = useContext(AuthContext)?.session?.user.id ?? null
  const [saved, setSaved] = useState<PlanRecord | null>(first)
  const draftKey = `axmvp.plan.${app.id}`
  // 이 탭에 적다 만 것이 있어도, 그 사이 다른 기기에서 저장한 답을 빈 것으로 되돌리지 않는다
  useState(() => {
    const kept = keptDraft<unknown>(draftKey)
    if (!kept || !first) return
    const k = normalizePlan(kept)
    keepDraft(draftKey, { answers: { ...first.answers, ...k.answers }, draft: k.draft || first.draft, sent: first.sent, sentOn: first.sentOn })
  })
  const [plan, setPlan] = useDraftState<PlanRecord>(draftKey, saved ?? EMPTY_PLAN)
  const [tab, setTab] = useState<'ask' | 'check'>('ask')
  const [openItem, setOpenItem] = useState('')
  const [pasting, setPasting] = useState(false)
  const [why, setWhy] = useState(false)
  const [busy, setBusy] = useState(false)
  const now = useRef(saved)
  const kit = planKit(record, app, plan, today)
  const dirty = JSON.stringify(normalizePlan(plan)) !== JSON.stringify(saved ?? EMPTY_PLAN)
  const message = planAskMessage(record, app, kit)
  const sameAsks = last ? Object.keys(last.answers).filter((k) => kit.items.some((i) => i.asks.some((a) => a.id === k)) && !plan.answers[k]?.trim()) : []

  /** 저장 — 지금 저장된 것 위에(고친 답만). 실패하면 적은 것은 그대로 */
  const save = async (next: PlanRecord, quiet = false): Promise<boolean> => {
    setBusy(true)
    try {
      const got = await savePlan(workspaceId, { appId: app.id, clientId: record.id, plan: next, before: now.current })
      const was = now.current
      now.current = got
      setSaved(got)
      // 저장하는 사이 더 적었으면 그 글은 그대로 — 다른 기기에서 채운 답은 받아 온다
      let same = false
      setPlan((p) => {
        const merged = { ...p, draft: p.draft === next.draft ? got.draft : p.draft, sent: got.sent, sentOn: got.sentOn, answers: { ...got.answers, ...Object.fromEntries(Object.entries(p.answers).filter(([k, v]) => v !== next.answers[k] || !(k in got.answers))) } }
        const clean = normalizePlan(merged)
        same = JSON.stringify(clean) === JSON.stringify(got)
        return same ? got : merged
      })
      if (same) forgetDraft(draftKey)
      const after = planKit(record, app, got, today)
      const before = planKit(record, app, was ?? EMPTY_PLAN, today)
      if (after.asked > 0 && after.open.length === 0 && before.open.length > 0 && (await settlePlanAsk(workspaceId, record.id, app.id))) onTodo?.()
      if (!quiet) showToast(after.open.length ? `저장했어요 — 답 ${after.done}/${after.asked}` : '저장했어요 — 여쭌 것에 모두 답하셨어요')
      return true
    } catch (cause) {
      if (!quiet) showToast(errorText(cause, '저장하지 못했어요 — 적은 것은 그대로 있어요. 다시 눌러 주세요'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const order = kit.open.map((a) => a.id)
  const copyAsk = async () => {
    const ok = await copyText(message)
    showToast(ok ? `여쭤볼 것 ${kit.open.length}가지를 복사했어요` : '복사하지 못했어요')
    // 답장의 '3번' 이 무엇인지 알게 — 보낸 차례를 적어 둔다(못 적어도 복사는 된 것)
    if (ok && JSON.stringify(plan.sent) !== JSON.stringify(order)) void save({ ...plan, sent: order }, true)
  }
  const markAsked = async () => {
    if (!(await save({ ...plan, sent: order, sentOn: today }, true))) {
      showToast('남기지 못했어요 — 잠시 뒤 다시 눌러 주세요')
      return
    }
    const r = await ensureFollowTodo({ workspaceId, userId, clientId: record.id, key: planAskKey(app.id), day: today, content: planAskTodo(app.programName) })
    onTodo?.()
    showToast(`여쭌 것으로 적었어요${followNote(r, '답 받기')}`)
  }
  const takeReply = (text: string): boolean => {
    const ids = plan.sent.length ? plan.sent : order
    const ask = new Map(kit.items.flatMap((i) => i.asks.map((a) => [a.id, a.q])))
    const { picks, leftover } = splitReply(text, ids.filter((id) => ask.has(id)).map((id) => ({ key: id, text: ask.get(id)! })))
    const filled = picks.filter((p) => p.answer.trim())
    if (!filled.length) {
      showToast('번호를 못 찾았어요 — 아래 항목을 눌러 직접 적어 주세요')
      return false
    }
    setPlan((p) => {
      const answers = { ...p.answers }
      for (const f of filled) {
        const had = answers[f.key]?.trim() ?? ''
        const add = f.answer.trim()
        // 이미 적힌 답은 덮지 않고 잇는다
        answers[f.key] = (!had || add.includes(had) ? add : had.includes(add) ? had : `${had}\n${add}`).slice(0, PLAN_ANSWER_MAX)
      }
      return { ...p, answers }
    })
    showToast(`답 ${filled.length}가지를 나눠 담았어요${leftover.trim() ? ' — 못 나눈 말이 있어요. 답장을 한 번 봐 주세요' : ''}`)
    return true
  }

  return (
    <BottomSheet
      title={`신청서 준비 — ${app.programName || '신청 건'}`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2" data-testid="plan-foot">
          {dirty && (
            <Button variant="primary" className="min-h-11" disabled={busy} onClick={() => void save(plan)} data-testid="plan-save">
              {busy ? '저장하는 중…' : '저장'}
            </Button>
          )}
          {tab === 'ask' && message && (
            <>
              <Button variant={dirty ? 'secondary' : 'primary'} className="min-h-11" onClick={() => void copyAsk()} data-testid="plan-copy">
                <Copy aria-hidden="true" className="size-4" /> 여쭐 문구 복사
              </Button>
              <SmsButton phone={record.contactPhone} text={message} name={record.companyName} testId="plan-sms" onOpen={() => void save({ ...plan, sent: order }, true)} />
              {plan.sentOn !== today && (
                <Button variant="secondary" className="min-h-11" disabled={busy} onClick={() => void markAsked()} data-testid="plan-asked">
                  보냈어요
                </Button>
              )}
            </>
          )}
          {tab === 'ask' && kit.done > 0 && (
            <Button
              variant={message || dirty ? 'secondary' : 'primary'}
              className="min-h-11"
              onClick={() => void copyText(planNotes(record, app, kit, plan)).then((ok) => showToast(ok ? '대표님 말씀을 항목대로 모아 복사했어요' : '복사하지 못했어요'))}
              data-testid="plan-notes"
            >
              <Copy aria-hidden="true" className="size-4" /> 모은 것 복사
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex gap-4 border-b border-slate-200" role="tablist" aria-label="신청서 준비">
          {(
            [
              ['ask', `여쭐 것 · 답 ${kit.done}/${kit.asked}`],
              ['check', '쓰신 글 점검'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              data-testid={`plan-tab-${k}`}
              className={`tap t-body min-h-11 border-b-2 px-1 ${tab === k ? 'border-brand-600 font-semibold text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'ask' ? (
          <>
            <div className="flex flex-col gap-1">
              <button type="button" onClick={() => setWhy((v) => !v)} aria-expanded={why} className="tap t-body flex min-h-10 items-center gap-1.5 text-left font-semibold text-slate-800" data-testid="plan-why">
                신청서는 대표님이 직접 쓰고 내세요
                <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-500 transition-transform ${why ? 'rotate-180' : ''}`} />
              </button>
              {why && (
                <div className="t-sub flex flex-col gap-1.5 break-keep text-slate-700" data-testid="plan-why-body">
                  <p>{kit.self.text}</p>
                  <p>그래서 이 창은 글을 대신 쓰지 않아요. 심사 항목대로 여쭙고, 쓰신 글을 점검해 드려요.</p>
                  <p className="text-slate-500">확인한 곳: {kit.self.doc}</p>
                  <p className="text-slate-500">심사 항목: {kit.docLine}</p>
                  {kit.form.note && <p>{kit.form.note}</p>}
                </div>
              )}
              {plan.sentOn && (
                <p className="t-sub text-slate-600" data-testid="plan-sent-on">
                  {day(plan.sentOn)} 여쭘{kit.open.length ? ` · 아직 ${kit.open.length}가지` : ''}
                </p>
              )}
            </div>

            {sameAsks.length > 0 && (
              <button
                type="button"
                className="tap t-body min-h-11 rounded-(--radius-control) border border-slate-200 bg-white px-3 text-left font-medium text-brand-700 hover:bg-slate-50"
                onClick={() => setPlan((p) => ({ ...p, answers: { ...p.answers, ...Object.fromEntries(sameAsks.map((k) => [k, last!.answers[k]])) } }))}
                data-testid="plan-last"
              >
                지난번에 여쭌 답 {sameAsks.length}가지 가져오기
              </button>
            )}

            <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 bg-white">
              {kit.items.map((it) => (
                <ItemRow
                  key={it.id}
                  item={it}
                  usual={!!kit.form.usual}
                  open={openItem === it.id}
                  onToggle={() => setOpenItem((v) => (v === it.id ? '' : it.id))}
                  answers={plan.answers}
                  onAnswer={(id, text) => setPlan((p) => ({ ...p, answers: { ...p.answers, [id]: text } }))}
                />
              ))}
            </ul>

            {pasting ? (
              <ReplyBox
                onCancel={() => setPasting(false)}
                onTake={(t) => {
                  if (takeReply(t)) setPasting(false)
                }}
              />
            ) : (
              <button type="button" onClick={() => setPasting(true)} className="tap t-body min-h-11 self-start px-1 font-semibold text-brand-700 hover:underline" data-testid="plan-paste">
                대표님 답장 붙여 넣기
              </button>
            )}
          </>
        ) : (
          <CheckTab record={record} app={app} workspaceId={workspaceId} today={today} plan={plan} onDraft={(draft) => setPlan((p) => ({ ...p, draft }))} />
        )}
      </div>
    </BottomSheet>
  )
}

function ItemRow({ item, usual, open, onToggle, answers, onAnswer }: { item: PlanKitItem; usual: boolean; open: boolean; onToggle: () => void; answers: Record<string, string>; onAnswer: (id: string, text: string) => void }) {
  const full = item.asks.length > 0 && item.open.length === 0
  return (
    <li data-testid="plan-item" data-item={item.id}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="tap flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50">
        <span className="min-w-0 flex-1">
          <span className="t-body block font-semibold break-keep text-slate-900">{item.title}</span>
          {item.points && <span className="t-sub block text-slate-500">{item.points}</span>}
        </span>
        <span className={`t-sub shrink-0 font-medium ${full ? 'text-success-700' : 'text-slate-500'}`}>{item.asks.length === 0 ? '기록으로' : full ? '답함' : `여쭐 것 ${item.open.length}`}</span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-4">
          <p className="t-sub break-keep text-slate-600">
            {usual ? '들어갈 것' : '심사에서 보는 것'} — {item.looks}
          </p>
          {item.known.length > 0 && (
            <p className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]" data-testid="plan-known">
              우리 기록 — {item.known.map((f) => `${f.label} ${f.value}${f.loose ? '(예상)' : ''}`).join(' · ')}
            </p>
          )}
          {item.asks.map((a) => (
            <label key={a.id} className="t-sub flex flex-col gap-1.5 font-medium break-keep text-slate-700">
              {a.q}
              <textarea value={answers[a.id] ?? ''} maxLength={PLAN_ANSWER_MAX} onChange={(e) => onAnswer(a.id, e.target.value)} rows={3} placeholder="대표님 말씀 그대로" className={`${box} font-normal`} data-testid={`plan-answer-${a.id}`} />
            </label>
          ))}
        </div>
      )}
    </li>
  )
}

function ReplyBox({ onTake, onCancel }: { onTake: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('')
  return (
    <div className="flex flex-col gap-2 rounded-(--radius-control) border border-slate-200 bg-white p-3">
      <label className="t-sub flex flex-col gap-1.5 font-medium text-slate-700">
        대표님 답장(번호가 있으면 저절로 나눠 담아요)
        <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={5} className={`${box} font-normal`} data-testid="plan-reply" />
      </label>
      <div className="flex gap-2">
        <Button variant="primary" className="min-h-11" disabled={!text.trim()} onClick={() => onTake(text)} data-testid="plan-reply-take">
          나눠 담기
        </Button>
        <Button variant="secondary" className="min-h-11" onClick={onCancel}>
          닫기
        </Button>
      </div>
    </div>
  )
}

function CheckTab({ record, app, workspaceId, today, plan, onDraft }: { record: ClientOpsRecord; app: FundingApplication; workspaceId: string | null; today: string; plan: PlanRecord; onDraft: (draft: string) => void }) {
  const { showToast } = useToast()
  const [found, setFound] = useState<{ list: PlanFinding[]; peers: boolean; of: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const kit = planKit(record, app, plan, today)
  const short = plan.draft.trim().length < 60
  const run = async () => {
    setBusy(true)
    const text = plan.draft
    const peers = await readPlanPeers(workspaceId, record.id)
    setFound({ list: planCheck(text, record, kit.form, today, peers?.others ?? [], peers?.clients ?? []), peers: peers !== null, of: text })
    setBusy(false)
  }
  const fix = found ? planFixMessage(record, app, found.list) : ''
  return (
    <div className="flex flex-col gap-3">
      <label className="t-sub flex flex-col gap-1.5 font-medium break-keep text-slate-700">
        대표님이 쓰신 글을 붙여 주세요
        <textarea value={plan.draft} maxLength={PLAN_DRAFT_MAX} onChange={(e) => onDraft(e.target.value)} rows={8} className={`${box} font-normal`} data-testid="plan-draft" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="min-h-11" disabled={short || busy} onClick={() => void run()} data-testid="plan-check">
          {busy ? '보는 중…' : '점검하기'}
        </Button>
        {!short && <HandToAssistant label="AI로 빠진 것 찾기" testId="plan-ai" make={() => ({ ask: planReviewAsk(app, kit), clientId: record.id, file: { name: '대표님이 쓰신 글', text: plan.draft } })} />}
        {short && <span className="t-sub text-slate-500">60자부터 볼 수 있어요</span>}
      </div>
      {found && (
        <section className="flex flex-col gap-2" data-testid="plan-found">
          {found.of !== plan.draft && <p className="t-sub text-warning-700">글을 고치셨어요 — [점검하기] 를 다시 눌러 주세요</p>}
          {found.list.length === 0 ? (
            <p className="t-body flex items-start gap-2 break-keep text-slate-800">
              <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success-600" />
              낱말과 숫자로 본 것에서는 짚을 곳이 없어요 — 뜻은 한 번 읽어 봐 주세요
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 bg-white">
              {found.list.map((f) => (
                <li key={f.text} className="flex items-start gap-2 px-3 py-2.5" data-testid="plan-finding" data-kind={f.kind}>
                  <AlertTriangle aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${f.kind === 'same' || f.kind === 'name' ? 'text-danger-600' : 'text-warning-600'}`} />
                  <span className="t-body min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">{f.text}</span>
                </li>
              ))}
            </ul>
          )}
          {!found.peers && <p className="t-sub text-slate-600">다른 업체 글과는 견주지 못했어요 — 잠시 뒤 다시 눌러 주세요</p>}
          {fix && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" className="min-h-11" onClick={() => void copyText(fix).then((ok) => showToast(ok ? '대표님께 보낼 글을 복사했어요' : '복사하지 못했어요'))} data-testid="plan-fix-copy">
                <Copy aria-hidden="true" className="size-4" /> 대표님께 알릴 글 복사
              </Button>
              <SmsButton phone={record.contactPhone} text={fix} name={record.companyName} testId="plan-fix-sms" />
            </div>
          )}
        </section>
      )}
    </div>
  )
}
