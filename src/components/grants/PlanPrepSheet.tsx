/**
 * D-1096 신청서 준비 창 — 심사 항목대로 대표님께 여쭙고 · 답을 모으고 · 대표님이 쓰신 글을 점검한다.
 * D-1097 공고의 심사 항목을 붙여 넣으면 그 항목대로 · 신청한 뒤에는 발표 · 현장 확인(정책자금은 상담 · 현장 실사) 준비까지 같은 창에서.
 *
 * **글을 대신 써 주지 않는다**(까닭은 services/grants/planForm.ts). AI 단추도 '빠진 것 · 여쭤볼 것만' 찾는다.
 *  - 답 · 쓰신 글은 신청 건마다 한 줄(모듈 기록 grants/plans). 다 읽기 전 · 못 읽었을 때는 저장하지 않는다(있던 답을 빈 것으로 덮지 않게).
 *  - 적던 글은 이 탭에 남는다(창이 닫히거나 새로 고쳐도). 저장이 실패하면 적은 것은 그대로 있다.
 */
import { useContext, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, Copy, X } from 'lucide-react'
import { AuthContext } from '../../auth/authContext'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { forgetDraft, keepDraft, keptDraft, useDraftState } from '../../lib/useSessionDraft'
import { splitReply } from '../../certification/core/replySplit'
import { askOf, normalizePlan, planCheck, planFixMessage, planFormFor, planAskMessage, planKit, planNotes, planOnto, planOrder, planReviewAsk, withOwnItems, EMPTY_PLAN, PLAN_ANSWER_MAX, PLAN_DRAFT_MAX, type PlanFinding, type PlanKit, type PlanKitItem, type PlanRecord } from '../../services/grants/planKit'
import { ownDoubt, readCriteria, OWN_LOOKS_MAX, OWN_MAX, OWN_PASTE_MAX, OWN_TITLE_MAX, withAskIds, type OwnItem } from '../../services/grants/planPaste'
import { planTalk, planTalkMessage } from '../../services/grants/planTalk'
import { readPlan, readPlanPeers, savePlan } from '../../services/grants/planStore'
import { dropPlanAsk, ensureFollowTodo, followNote, settlePlanAsk } from '../../services/pitchFollow'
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

export type PlanTab = 'ask' | 'check' | 'talk'

interface SheetProps {
  record: ClientOpsRecord
  app: FundingApplication
  workspaceId: string | null
  today: string
  onClose: () => void
  /** 할 일이 바뀌었다 */
  onTodo?: () => void
  /** 처음 보일 탭 — 신청한 뒤에 열면 발표 준비부터 */
  start?: PlanTab
}

export function PlanPrepSheet(props: SheetProps) {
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

function Body({ record, app, workspaceId, today, onClose, onTodo, start = 'ask', first, last }: SheetProps & { first: PlanRecord | null; last: PlanRecord | null }) {
  const { showToast } = useToast()
  const userId = useContext(AuthContext)?.session?.user.id ?? null
  const [saved, setSaved] = useState<PlanRecord | null>(first)
  const draftKey = `axmvp.plan.${app.id}`
  const baseKey = `${draftKey}.base`
  const mineKey = `${draftKey}.mine`
  // 이 탭에 적다 만 것이 있어도, 그 사이 다른 기기에서 저장한 답 · 글을 옛것으로 되돌리지 않는다
  const [mine, setMine] = useState<PlanRecord | null>(() => {
    const kept = keptDraft<unknown>(draftKey)
    const stash = keptDraft<unknown>(mineKey)
    const left = stash ? normalizePlan(stash) : null
    if (!kept || !first) return left
    const out = planOnto(normalizePlan(keptDraft<unknown>(baseKey)), normalizePlan(kept), first)
    keepDraft(draftKey, { ...out.plan })
    keepDraft(baseKey, { ...first })
    if (!out.mine) return left
    keepDraft(mineKey, { ...out.mine })
    return out.mine
  })
  const [plan, setPlanNow] = useDraftState<PlanRecord>(draftKey, saved ?? EMPTY_PLAN)
  const [tab, setTab] = useState<PlanTab>(start)
  const [openItem, setOpenItem] = useState('')
  const [pasting, setPasting] = useState(false)
  /** 심사 항목을 붙여 넣는 중 — 그것 하나만 보인다 */
  const [owning, setOwning] = useState(false)
  const [why, setWhy] = useState(false)
  const [busy, setBusy] = useState(false)
  const now = useRef(saved)
  /** 적기 시작할 때 저장돼 있던 것도 같이 남긴다 — 다시 열었을 때 무엇을 고쳤는지 안다 */
  const setPlan: typeof setPlanNow = (u) => {
    keepDraft(baseKey, { ...(now.current ?? EMPTY_PLAN) })
    setPlanNow(u)
  }
  const kit = planKit(record, app, plan, today)
  const dirty = JSON.stringify(normalizePlan(plan)) !== JSON.stringify(saved ?? EMPTY_PLAN)
  const message = planAskMessage(record, app, kit, plan)
  // 지난번에 떨어진 건의 답 — 묻는 말이 글자까지 같은 물음만(심사표가 바뀌었으면 다른 말로 물은 답이다)
  const before = app.retryOf ? record.fundingApplications.find((x) => x.id === app.retryOf) : undefined
  const lastSaid = new Map(last ? planFormFor(before ?? app, last).items.flatMap((i) => i.asks.map((a) => [a.q, last.answers[a.id]?.trim() ? last.answers[a.id] : ''] as const)) : [])
  const sameAsks = kit.open.filter((a) => lastSaid.get(a.q))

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
        const merged = { ...p, draft: p.draft === next.draft ? got.draft : p.draft, sent: got.sent, sentOn: got.sentOn, own: JSON.stringify(p.own) === JSON.stringify(next.own) ? got.own : p.own, answers: { ...got.answers, ...Object.fromEntries(Object.entries(p.answers).filter(([k, v]) => v !== next.answers[k] || !(k in got.answers))) } }
        const clean = normalizePlan(merged)
        same = JSON.stringify(clean) === JSON.stringify(got)
        return same ? got : merged
      })
      if (same) {
        forgetDraft(draftKey)
        forgetDraft(baseKey)
      }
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
  const order = planOrder(plan, kit)
  const copyAsk = async () => {
    const ok = await copyText(message)
    showToast(ok ? `여쭤볼 것 ${kit.open.length}가지를 복사했어요` : '복사하지 못했어요')
    // 답장의 '3번' 이 무엇인지 알게 — 보낸 차례를 적어 둔다(못 적어도 복사는 된 것)
    if (ok && JSON.stringify(plan.sent) !== JSON.stringify(order)) void save({ ...plan, sent: order }, true)
  }
  const markAsked = async () => {
    const before = plan.sentOn
    if (!(await save({ ...plan, sent: order, sentOn: today }, true))) {
      showToast('남기지 못했어요 — 잠시 뒤 다시 눌러 주세요')
      return
    }
    const r = await ensureFollowTodo({ workspaceId, userId, clientId: record.id, key: planAskKey(app.id), day: today, content: planAskTodo(app.programName) })
    onTodo?.()
    showToast(`여쭌 것으로 적었어요${followNote(r, '답 받기')}`, {
      label: '되돌리기',
      onClick: () =>
        void (async () => {
          const at = now.current ?? EMPTY_PLAN
          if (!(await save({ ...at, sentOn: before }, true))) return showToast('되돌리지 못했어요 — 잠시 뒤 다시 눌러 주세요')
          // 이번에 새로 넣은 할 일만 거둔다(예전부터 있던 줄은 그대로)
          if (r.kind === 'added') await dropPlanAsk(workspaceId, record.id, app.id)
          onTodo?.()
          showToast('여쭌 것으로 적은 것을 되돌렸어요')
        })(),
    })
  }
  const takeReply = (text: string): boolean => {
    const ask = new Map(kit.items.flatMap((i) => i.asks.map((a) => [a.id, a.q])))
    // 번호는 보낸 그대로 — 심사 항목을 바꿔 지금은 없는 물음이어도 자리를 지킨다
    const { picks, leftover, unsure } = splitReply(text, (plan.sent.length ? plan.sent : order).map((id) => ({ key: id, text: ask.get(id) ?? askOf(app, id) })))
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
    showToast(`답 ${filled.length}가지를 나눠 담았어요${unsure ? (picks[0]?.how === 'order' ? ' — 번호가 없어 차례대로 담았어요. 칸마다 맞는지 봐 주세요' : ' — 번호가 헷갈리는 곳이 있어요. 칸마다 맞는지 봐 주세요') : leftover.trim() ? ' — 못 나눈 말이 있어요. 답장을 한 번 봐 주세요' : ''}`)
    return true
  }

  return (
    <BottomSheet
      title={`신청서 준비 — ${app.programName || '신청 건'}`}
      onClose={onClose}
      footer={
        tab === 'ask' && owning ? undefined : <div className="flex flex-wrap gap-2" data-testid="plan-foot">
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
              ['talk', app.fund ? '상담 준비' : '발표 준비'],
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

        {tab === 'ask' && owning ? (
          <OwnEditor own={plan.own} onOwn={(own) => setPlan((p) => withOwnItems(app, p, own))} onClose={() => setOwning(false)} />
        ) : tab === 'ask' ? (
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

            {mine && (
              <div className="flex flex-col gap-2 rounded-(--radius-control) border border-warning-300 bg-white p-3" data-testid="plan-mine">
                <p className="t-sub break-keep text-slate-700">이 화면에 적다 만 것이 다른 기기에서 저장한 것과 달라요. 지금은 저장된 것을 보여 드려요.</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="min-h-11"
                    onClick={() => {
                      setPlan((p) => ({ ...p, answers: { ...p.answers, ...mine.answers }, draft: mine.draft || p.draft }))
                      forgetDraft(mineKey)
                      setMine(null)
                    }}
                    data-testid="plan-mine-use"
                  >
                    적다 만 것으로 바꾸기
                  </Button>
                  <Button
                    variant="secondary"
                    className="min-h-11"
                    onClick={() => {
                      forgetDraft(mineKey)
                      setMine(null)
                    }}
                  >
                    저장된 것 그대로
                  </Button>
                </div>
              </div>
            )}

            {sameAsks.length > 0 && (
              <button
                type="button"
                className="tap t-body min-h-11 rounded-(--radius-control) border border-slate-200 bg-white px-3 text-left font-medium text-brand-700 hover:bg-slate-50"
                onClick={() => setPlan((p) => ({ ...p, answers: { ...p.answers, ...Object.fromEntries(sameAsks.map((a) => [a.id, lastSaid.get(a.q)!])) } }))}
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
            <OwnLine app={app} kit={kit} own={plan.own} onOpen={() => setOwning(true)} onOff={() => setPlan((p) => withOwnItems(app, p, []))} />
            {kit.rest.length > 0 && (
              <p className="t-sub break-keep text-slate-600" data-testid="plan-rest">
                앞서 여쭌 답 {kit.rest.length}가지는 지금 항목에 없어 '그 밖에 말씀해 주신 것' 으로 남아 있어요 — [모은 것 복사] 에 같이 들어가요
              </p>
            )}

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
        ) : tab === 'talk' ? (
          <TalkTab record={record} app={app} kit={kit} plan={plan} today={today} onCheck={() => setTab('check')} />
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
              우리 기록 — {item.known.map((f) => `${f.label} ${f.value}${f.loose ? '(예상)' : f.sure ? '' : '(확인 전)'}`).join(' · ')}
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
    setFound({ list: planCheck(text, record, kit.form, peers?.others ?? [], peers?.clients ?? []), peers: peers !== null, of: text })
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

/** D-1097 지금 쓰는 심사 항목 — 공고의 평가표를 붙여 넣거나 정해 둔 항목으로 */
function OwnLine({ app, kit, own, onOpen, onOff }: { app: FundingApplication; kit: PlanKit; own: readonly OwnItem[]; onOpen: () => void; onOff: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4">
      <button type="button" onClick={onOpen} className="tap t-body min-h-11 px-1 text-left font-semibold break-keep text-brand-700 hover:underline" data-testid="plan-own-open">
        {own.length ? `공고에서 읽은 항목 ${own.length}개 고치기` : '공고의 심사 항목 붙여 넣기'}
      </button>
      {own.length > 0 && (
        <button type="button" onClick={onOff} className="tap t-body min-h-11 px-1 font-medium text-slate-600 hover:underline" data-testid="plan-own-off">
          정해 둔 항목으로
        </button>
      )}
      {!own.length && kit.form.usual && !app.fund && <p className="t-sub w-full break-keep text-slate-600">지금은 어느 사업에나 들어가는 항목이에요. 공고에 평가표가 있으면 붙여 주세요.</p>}
    </div>
  )
}

/** D-1097 공고의 평가표 붙여 넣기 → 읽은 것을 보고 고친 뒤 쓴다 */
function OwnEditor({ own, onOwn, onClose }: { own: readonly OwnItem[]; onOwn: (own: OwnItem[]) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState<OwnItem[] | null>(() => (own.length ? withAskIds(own) : null))
  const [none, setNone] = useState(false)
  const put = (i: number, patch: Partial<OwnItem>) => setRows((v) => (v ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const ready = (rows ?? []).filter((x) => x.title.trim().length >= 2)
  return (
    <div className="flex flex-col gap-3" data-testid="plan-own">
      {rows === null ? (
        <>
          <label className="t-sub flex flex-col gap-1.5 font-medium break-keep text-slate-700">
            공고의 평가표(심사 항목 · 배점)를 그대로 붙여 주세요
            <textarea autoFocus value={text} maxLength={OWN_PASTE_MAX} onChange={(e) => setText(e.target.value)} rows={6} className={`${box} font-normal`} data-testid="plan-own-text" />
          </label>
          {none && <p className="t-sub break-keep text-warning-700">항목을 못 찾았어요 — 표만 잘라 붙이거나 직접 적어 주세요</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              className="min-h-11"
              disabled={!text.trim()}
              onClick={() => {
                const got = readCriteria(text)
                setNone(!got.length)
                if (got.length) setRows(got)
              }}
              data-testid="plan-own-read"
            >
              항목 읽기
            </Button>
            <Button variant="secondary" className="min-h-11" onClick={() => setRows([{ title: '', looks: '', points: 0 }])}>
              직접 적기
            </Button>
            <Button variant="secondary" className="min-h-11" onClick={onClose}>
              닫기
            </Button>
          </div>
        </>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-slate-100">
            {rows.map((x, i) => (
              // 차례가 이 줄의 자리다(넣고 빼는 동안 이름은 계속 바뀐다)
              <li key={i} className="flex flex-col gap-1.5 py-2.5 first:pt-0" data-testid="plan-own-row">
                <div className="flex items-center gap-2">
                  <input value={x.title} maxLength={OWN_TITLE_MAX} onChange={(e) => put(i, { title: e.target.value })} aria-label={`항목 ${i + 1} 이름`} placeholder="항목 이름" className={`${box} min-h-11 min-w-0 flex-1 py-1.5 font-semibold`} />
                  <input
                    value={x.points ? String(x.points) : ''}
                    onChange={(e) => put(i, { points: Math.min(100, Number(e.target.value.replace(/\D/g, '').slice(0, 3)) || 0) })}
                    inputMode="numeric"
                    aria-label={`항목 ${i + 1} 배점`}
                    placeholder="배점"
                    className="min-h-11 w-16 shrink-0 rounded-(--radius-control) border border-slate-300 px-2 text-center text-[0.9375rem] focus:border-brand-500 focus:outline-none"
                  />
                  <button type="button" onClick={() => setRows((v) => (v ?? []).filter((_, j) => j !== i))} aria-label={`항목 ${i + 1} 빼기`} className="tap flex size-11 shrink-0 items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100">
                    <X aria-hidden="true" className="size-5" />
                  </button>
                </div>
                <textarea value={x.looks} maxLength={OWN_LOOKS_MAX} onChange={(e) => put(i, { looks: e.target.value })} rows={x.looks.length > 22 ? 2 : 1} aria-label={`항목 ${i + 1} 보는 것`} placeholder="무엇을 보는지(있으면)" className={`${box} py-2 font-normal`} />
              </li>
            ))}
          </ul>
          {ready.length > 0 && <p className="t-sub break-keep text-slate-700" data-testid="plan-own-doubt">{ownDoubt(ready)}</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              className="min-h-11"
              disabled={!ready.length}
              onClick={() => {
                onOwn(ready)
                onClose()
              }}
              data-testid="plan-own-use"
            >
              이 항목으로 여쭙기
            </Button>
            {rows.length < OWN_MAX && (
              <Button variant="secondary" className="min-h-11" onClick={() => setRows((v) => [...(v ?? []), { title: '', looks: '', points: 0 }])}>
                항목 더하기
              </Button>
            )}
            <Button variant="secondary" className="min-h-11" onClick={onClose}>
              닫기
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

/** D-1097 발표 · 현장 확인 준비 — 흔히 나오는 질문 · 먼저 맞출 숫자 · 기억할 숫자 */
function TalkTab({ record, app, kit, plan, today, onCheck }: { record: ClientOpsRecord; app: FundingApplication; kit: PlanKit; plan: PlanRecord; today: string; onCheck: () => void }) {
  const { showToast } = useToast()
  const talk = planTalk(record, app, kit, plan, today)
  const text = planTalkMessage(record, app, talk)
  return (
    <div className="flex flex-col gap-4" data-testid="plan-talk">
      <p className="t-sub break-keep text-slate-700">{talk.name}에서 흔히 나오는 질문이에요 — 공고에 적힌 것은 아니에요. 대표님이 소리 내어 답해 보시게 해 주세요.</p>
      {talk.fix.length > 0 ? (
        <section className="flex flex-col gap-1.5" data-testid="plan-talk-fix">
          <h3 className="t-body font-semibold text-slate-900">먼저 맞출 숫자</h3>
          {talk.fix.map((f) => (
            <p key={f.text} className="t-body flex items-start gap-2 break-keep text-slate-800">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-600" />
              {f.text}
            </p>
          ))}
        </section>
      ) : (
        !talk.read && (
          <button type="button" onClick={onCheck} className="tap t-body min-h-11 self-start px-1 text-left font-semibold break-keep text-brand-700 hover:underline">
            쓰신 글을 붙이면 숫자가 서로 맞는지도 봐요 ›
          </button>
        )
      )}
      <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 bg-white">
        {talk.groups.map((g) => (
          <li key={g.title} className="flex flex-col gap-1 px-3 py-3" data-testid="plan-talk-row">
            <p className="t-sub font-medium text-slate-500">
              {g.title}
              {g.points ? ` · ${g.points}` : ''}
            </p>
            {g.asks.map((q) => (
              <p key={q} className="t-body break-keep text-slate-900">
                {q}
              </p>
            ))}
          </li>
        ))}
      </ul>
      {talk.numbers.length > 0 && (
        <p className="t-body break-keep text-slate-800" data-testid="plan-talk-numbers">
          <span className="font-semibold">기억해 두실 숫자</span> — {talk.numbers.map((f) => `${f.label} ${f.value}`).join(' · ')}
        </p>
      )}
      {text && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" className="min-h-11" onClick={() => void copyText(text).then((ok) => showToast(ok ? '연습 질문을 복사했어요' : '복사하지 못했어요'))} data-testid="plan-talk-copy">
            <Copy aria-hidden="true" className="size-4" /> 연습 질문 복사
          </Button>
          <SmsButton phone={record.contactPhone} text={text} name={record.companyName} testId="plan-talk-sms" />
        </div>
      )}
    </div>
  )
}
