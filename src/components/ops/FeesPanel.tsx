/**
 * 계약 · 수금 (D-140) — 회계 프로그램처럼 보이지 않게.
 *
 * 기본 화면은 '지금 받을 돈' 큰 숫자 하나 + 아래 줄(계약금액 · 입금 완료 · 조건부 · 예정 — D-703)과 항목마다 두 줄:
 *   계약금 500만원  ✓ 9월 30일 입금
 *   잔금 1,000만원  정책자금 1억원 이상 조달 시 · [조건 대기]
 * 입력 칸은 '고치기' 를 눌렀을 때만. 입금은 한 번 더 묻고(오늘 N원 입금으로 처리할까요?), 되돌릴 수 있다.
 * 영업자 수수료는 값이 있을 때만 한 줄로 — 핵심 숫자와 다투지 않게.
 */
import { followAmount, restOfPart, unreceive, withCashFloor, type AmountFollow } from '../../services/feeFix'
import { refundTarget } from '../../services/feeWords'
import { leftAs } from '../../services/leftClient'
import { keptOf, refundProblem, refundsOf, withoutRefund, withRefund } from '../../services/feeRefund'
import { canSplit, withPartialFee } from '../../services/partialFee'
import { useMoneyWords } from './useMoneyWords'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronDown, FileText, Pencil, Plus, Repeat, Undo2 } from 'lucide-react'
import { withInvoice } from '../../services/taxInvoice'
import { ClientInvoiceLine } from '../money/InvoiceLine'
import { InvoiceDay } from '../money/InvoiceDay'
import { useFold } from '../ui/fold'
import type { ClientOpsRecord, FeeConditionKind, FeeItem, FeeKind, ServiceKey } from '../../types/clientOps'
import { FEE_CONDITION_LABEL, FEE_CONDITION_ORDER } from '../../types/clientOps'
import { FEE_KIND_LABEL, FEE_KIND_ORDER, SERVICES, serviceMeta } from '../../content/clientOpsCatalog'
import { withFee, withNewFee, withoutFee } from '../../services/clientOpsService'
import { agentShares, feeMathOf, feeTotals, marginPct, marginText } from '../../services/feeMath'
import { FEE_STATE_LABEL, conditionText, doneClaimsOf, feeStateOf, fundingFactsOf, isConditional, moneyPlanOf, type FeeState, type FundingFacts } from '../../services/feeStatus'
import { daysLeftFrom, dueText } from '../../services/clientOpsAlerts'
import { formatKrw, formatKrwCompact, krwTile } from '../../lib/format'
import { Button } from '../ui/Button'
import { WonInput } from '../ui/WonInput'
import { InlineConfirm } from '../ui/InlineConfirm'
import { AmountField, DueDateField, parseAmount } from './opsControls'
import { ContractPlanSheet } from './ContractPlanSheet'
import { MonthlyBlock, MonthlyFeeSheet } from './MonthlyFees'
import { monthlySeries } from '../../services/monthlyFee'
import { useIsPilot } from '../../auth/osAccess'
import { HintTip } from '../ui/fold'
import { hintFor } from '../../content/sectionHints'

const STATE_CLASS: Record<FeeState, string> = {
  received: 'border-success-200 bg-success-50 text-success-800',
  waiting: 'border-slate-200 bg-slate-100 text-slate-700',
  scheduled: 'border-brand-200 bg-brand-50 text-brand-800',
  claimable: 'border-warning-200 bg-warning-50 text-warning-800',
  overdue: 'border-danger-200 bg-danger-50 text-danger-700',
  undated: 'border-slate-200 bg-white text-slate-600',
}

export function FeeStateBadge({ state }: { state: FeeState }) {
  return (
    <span data-testid="fee-state" data-state={state} className={`t-meta inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-bold whitespace-nowrap ${STATE_CLASS[state]}`}>
      {FEE_STATE_LABEL[state]}
    </span>
  )
}

const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
/** 다른 해의 날이면 해까지 — '12월 20일 입금' 만으로는 내년으로 잘못 적은 것을 알 수 없다 */
const mdFar = (d: string, today: string) => (d > today || Math.abs(Date.parse(today) - Date.parse(d)) > 300 * 86_400_000 ? `${d.slice(0, 4)}년 ${md(d)}` : md(d))

/** 이미 지난 날을 고치는 칸 — 적는 중간 값(2년 · 202년)과 앞날은 저장하지 않는다 */
function PastDay({ value, today, label, className, onSave }: { value: string; today: string; label: string; className: string; onSave: (day: string) => void }) {
  const [text, setText] = useState(value)
  const [shown, setShown] = useState(value)
  if (shown !== value) {
    setShown(value)
    setText(value)
  }
  return (
    <>
      <input
        type="date"
        aria-label={label}
        value={text}
        max={today}
        onChange={(e) => {
          const v = e.target.value
          setText(v)
          if (v >= '2000-01-01' && v <= today && v !== value) onSave(v)
        }}
        onBlur={() => {
          if (!text) setText(value)
        }}
        className={className}
      />
      {text > today && (
        <span role="alert" className="t-sub w-full break-keep text-danger-700" data-testid="fee-day-future">
          아직 오지 않은 날이에요 — 저장하지 않았어요. 들어온 날을 골라 주세요
        </span>
      )}
    </>
  )
}

const chip = (on: boolean) =>
  `tap t-sub inline-flex min-h-10 items-center rounded-full border px-3 py-1.5 font-semibold whitespace-nowrap ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`

/** 받는 조건 고르기(고치기 · 한 줄 더) */
function ConditionChips({ value, onChange, labelPrefix }: { value: FeeConditionKind | ''; onChange: (k: FeeConditionKind | '') => void; labelPrefix: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${labelPrefix} 받는 조건`}>
      {FEE_CONDITION_ORDER.map((k) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(value === k ? '' : k)} className={chip(value === k)}>
          {k === 'date' ? '날짜' : FEE_CONDITION_LABEL[k].replace(' 시', '').replace('정책자금 ', '정책자금 ')}
        </button>
      ))}
    </div>
  )
}

/** 돌려준 돈을 아직 적을 수 없는 까닭(없으면 '' → 적을 글) */
const BACK_SAY: Record<string, string | undefined> = {
  'not-received': '받은 금액부터 적어 주세요',
  amount: '돌려준 금액을 적어 주세요',
  'too-much': '받은 돈보다 많아요 — 금액을 다시 봐 주세요',
  day: '받은 날부터 오늘까지 가운데 돌려준 날을 골라 주세요',
}

function FeeLine({
  fee,
  record,
  onChange,
  today,
  funding,
  detail = true,
  ready: readyProp = false,
  refundAsk = null,
}: {
  fee: FeeItem
  record: ClientOpsRecord
  onChange: (next: ClientOpsRecord) => void | boolean | Promise<boolean>
  today: string
  funding: FundingFacts
  /** D-627 접힌 화면에서는 '누구 몫 빼고 → 내 몫' 줄을 뺀다(자세히 보기에서) */
  detail?: boolean
  /** D-985 업무를 끝내 받을 때가 된 것 같은 돈(doneClaimsOf) */
  ready?: boolean
  /** D-1050 말로 '돌려줬어' 라고 한 돈이면 칸을 채워 연다(1 = 금액을 안 말함) */
  refundAsk?: number | null
}) {
  const state = feeStateOf(fee, today, funding)
  const [confirm, setConfirm] = useState<'in' | 'undo' | null>(null)
  const [edit, setEdit] = useState(false)
  /** D-1039 일부만 받았을 때 — 받은 금액 · 나머지를 받기로 한 날 */
  const [part, setPart] = useState<{ got: string; due: string } | null>(null)
  const partGot = part ? parseAmount(part.got) : 0
  /** D-1050 받은 돈을 고객에게 돌려줬을 때 — 돌려준 금액 · 날 */
  const [back, setBack] = useState<{ amount: string; on: string } | null>(() => (refundAsk ? { amount: (refundAsk > 1 ? refundAsk : (keptOf(fee) ?? 0)).toLocaleString('ko-KR'), on: today } : null))
  const backAmount = back ? parseAmount(back.amount) : 0
  const refunds = refundsOf(fee)
  const kept = keptOf(fee) ?? 0
  const openBack = () => {
    setConfirm(null)
    setBack({ amount: kept.toLocaleString('ko-KR'), on: today })
  }
  const left = fee.dueDate ? daysLeftFrom(today, fee.dueDate) : null
  // D-1066 추가 계약의 자금 성공보수 — 예전에 들어온 자금은 세지 않는다는 것을 그 자리에(예전 자금이 있을 때만)
  const later = state === 'waiting' && fee.conditionFrom && (funding.rows ?? []).some((r) => r.on !== '' && r.on < (fee.conditionFrom as string)) ? ` · ${md(fee.conditionFrom)}부터 들어온 돈으로` : ''
  const cond = conditionText(fee) + later
  const m = feeMathOf(fee)
  const service = fee.serviceKey ? SERVICES.find((s) => s.key === fee.serviceKey)?.shortLabel : null
  const patch = (p: Partial<FeeItem>) => onChange(withFee(record, fee.id, p))
  // D-1051 금액을 고치면 나머지 줄 · 계약금액도 같이 — 다 적고 칸을 떠날 때 한 번(적는 중간 값으로 맞추지 않게)
  const wasAmount = useRef<number | null>(null)
  const [followed, setFollowed] = useState('')
  const follow = (at: ClientOpsRecord, was: number | null): AmountFollow | null => {
    const out = followAmount(at, fee.id, was)
    setFollowed(out ? [out.rest === undefined ? '' : out.rest > 0 ? `나머지를 ${formatKrw(out.rest)}으로 맞췄어요` : '다 받은 돈이라 나머지 줄을 뺐어요', out.cash === undefined ? '' : `계약금액도 ${formatKrw(out.cash)}으로 같이 바꿨어요`].filter(Boolean).join(' · ') : '')
    return out
  }
  // D-985 저절로 바꾸지 않고 [조건 충족됨] 을 사람이 누른다(위에서 센 '받을 때가 된 것 같은 돈')
  const ready = state === 'waiting' && readyProp

  // D-631 고치기(연필) 단추 — 입금된 줄은 상태 줄 오른쪽 끝에, 아직인 줄은 [입금 확인] 줄 오른쪽 끝에
  const editBtn = (
    <button type="button" aria-expanded={edit} aria-label={`${fee.label} 고치기`} title={edit ? '접기' : '고치기'} onClick={() => setEdit((v) => !v)} className="tap ml-auto inline-flex size-9 items-center justify-center rounded-(--radius-control) text-slate-600 hover:bg-slate-50 hover:text-brand-700">
      {edit ? <ChevronDown aria-hidden="true" className="size-4 rotate-180" /> : <Pencil aria-hidden="true" className="size-3.5" />}
    </button>
  )

  return (
    <li className="flex flex-col gap-2 px-4 py-3.5 sm:px-5" data-testid="fee-line" data-fee-id={fee.id}>
      {/* 1줄 — 이름 · 금액 */}
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="t-body font-bold break-keep text-slate-900">{fee.label}</span>
          {service && <span className="t-meta rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-slate-500">{service}</span>}
        </span>
        <span className={`t-body shrink-0 font-bold tabular-nums ${state === 'received' ? 'text-slate-500' : 'text-slate-900'}`}>{fee.amount === null ? '금액 미정' : formatKrwCompact(fee.amount) || formatKrw(fee.amount)}</span>
      </div>

      {/* 2줄 — 상태 */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        {state === 'received' ? (
          <span className="t-sub inline-flex items-center gap-1 font-semibold text-success-700" data-testid="fee-received">
            {/* D-627 '8월 25일 입금' 으로 짧게(화면 읽기에는 '입금 완료' 그대로) */}
            <Check aria-hidden="true" className="size-4" /> <span className="sr-only">입금 완료 · </span>
            {mdFar(fee.receivedAt as string, today)} 입금
          </span>
        ) : (
          <>
            {cond && <span className="t-sub break-keep text-slate-700">{cond}</span>}
            <FeeStateBadge state={state} />
            {ready && (
              <span className="t-sub font-semibold break-keep text-slate-800" data-testid="fee-claim-ready">
                업무를 끝냈어요 — 받을 때인지 확인
              </span>
            )}
            {left !== null && (state === 'overdue' || state === 'scheduled' || state === 'claimable') && <span className={`t-sub ${state === 'overdue' ? 'font-bold text-danger-700' : 'text-slate-500'}`}>{dueText(left)}</span>}
          </>
        )}
        {detail && m.agent > 0 && m.net !== null && (
          <span className="t-sub text-slate-500">
            {fee.agentName.trim() !== '' && <span className="mr-1">{fee.agentName.trim()} 몫 빼고</span>}→ 내 몫 <b className="font-semibold text-slate-800 tabular-nums">{formatKrw(m.net)}</b>
            {m.marginPct !== null && <span className="ml-1 font-bold text-brand-700">{marginText(m.marginPct)}</span>}
          </span>
        )}
        {detail && fee.invoiceAt && fee.invoiceAt !== 'none' && (
          <span className="t-sub text-slate-500" data-testid="fee-invoiced">
            세금계산서 {md(fee.invoiceAt)}
          </span>
        )}
        {/* D-631 입금된 줄은 되돌리기 · 고치기를 이 줄에 — 작은 아이콘 둘만 따로 한 줄을 차지하고 있었다 */}
        {state === 'received' && confirm === null && (
          <>
            <button type="button" onClick={() => setConfirm('undo')} aria-label={`${fee.label} 입금 되돌리기`} title="입금 되돌리기" className="tap inline-flex size-9 items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-50 hover:text-slate-800">
              {/* D-627 글 대신 아이콘(이름은 마우스 · 화면 읽기로) */}
              <Undo2 aria-hidden="true" className="size-4" />
            </button>
            {editBtn}
          </>
        )}
      </div>

      {/* 3줄 — 누를 것(아직 안 들어온 돈만 — 입금된 줄의 단추는 위 상태 줄에) */}
      {confirm === null ? (
        state !== 'received' && (
        <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label={`${fee.label} 입금`}
                onClick={() => setConfirm('in')}
                className="tap t-sub inline-flex min-h-10 items-center rounded-(--radius-control) border border-brand-300 bg-white px-3.5 font-semibold text-brand-800 hover:bg-brand-50"
              >
                입금 확인
              </button>
              {state === 'waiting' && (
                <button type="button" aria-label={`${fee.label} 조건 충족됨`} onClick={() => void patch({ conditionMetAt: today })} className="tap t-sub inline-flex min-h-10 items-center rounded-(--radius-control) border border-slate-300 bg-white px-3.5 font-semibold text-slate-700 hover:border-brand-300">
                  조건 충족됨
                </button>
              )}
          {editBtn}
        </div>
        )
      ) : (
        <div role="alertdialog" aria-label={confirm === 'in' ? '입금 확인' : '입금 되돌리기'} className="flex flex-wrap items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2.5" data-testid="fee-confirm">
          <span className="t-body min-w-0 break-keep font-semibold text-slate-900">
            {confirm === 'in' ? `오늘(${md(today)}) ${fee.amount === null ? '' : `${formatKrw(fee.amount)} `}입금으로 처리할까요?` : `입금 표시를 지울까요? (아직 안 들어온 돈이 됩니다${refunds.length ? ' · 돌려준 기록도 지워져요' : restOfPart(record, fee) ? ' · 나머지와 한 줄로 합쳐요' : ''})`}
          </span>
          <span className="ml-auto flex gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setConfirm(null)
                void (confirm === 'in' ? patch({ receivedAt: today }) : onChange(unreceive(record, fee.id).record))
              }}
            >
              {confirm === 'in' ? '네, 입금 완료' : '네, 지우기'}
            </Button>
            <Button size="sm" onClick={() => setConfirm(null)}>
              취소
            </Button>
          </span>
          {confirm === 'in' && (fee.amount ?? 0) > 1 && (
            <button
              type="button"
              onClick={() => {
                setConfirm(null)
                setPart({ got: '', due: '' })
              }}
              className="tap t-sub min-h-10 w-full text-left font-semibold text-brand-700 hover:underline"
              data-testid="fee-part-open"
            >
              일부만 받았어요
            </button>
          )}
          {/* D-1050 받았다가 돌려준 돈을 '입금 되돌리기' 로 지우면 받은 달 매출이 사라지고 다시 돈 달라는 안내가 뜬다 */}
          {confirm === 'undo' && kept > 0 && (
            <button type="button" onClick={openBack} className="tap t-sub min-h-10 w-full text-left font-semibold text-brand-700 hover:underline" data-testid="fee-back-open">
              받았다가 고객에게 돌려줬어요
            </button>
          )}
        </div>
      )}

      {part && state !== 'received' && (
        <form
          className="flex flex-col gap-2.5 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-3"
          data-testid="fee-part"
          onSubmit={(e) => {
            e.preventDefault()
            const out = withPartialFee(record, fee.id, partGot, today, part.due)
            if (!out) return
            setPart(null)
            void onChange(out.record)
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="t-sub font-medium text-slate-700">
              오늘 받은 금액
              <WonInput
                autoFocus
                value={parseAmount(part.got)}
                onValue={(n) => setPart({ ...part, got: n === null ? '' : n.toLocaleString('ko-KR') })}
                className="t-body mt-1 block h-11 w-36 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-right font-semibold tabular-nums"
                data-testid="fee-part-got"
              />
            </label>
            <label className="t-sub font-medium text-slate-700">
              나머지 받을 날(정했으면)
              <input type="date" value={part.due} onChange={(e) => setPart({ ...part, due: e.target.value })} className="t-body mt-1 block h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3" data-testid="fee-part-due" />
            </label>
          </div>
          <p className="t-sub break-keep text-slate-700" data-testid="fee-part-say">
            {canSplit(fee, partGot) ? `남은 ${formatKrw((fee.amount as number) - partGot)}은 받을 돈으로 남겨 둬요` : partGot > 0 ? `적어 둔 ${formatKrw(fee.amount as number)}보다 적은 금액을 적어 주세요` : `적어 둔 금액은 ${formatKrw(fee.amount as number)}이에요`}
          </p>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={!canSplit(fee, partGot)} data-testid="fee-part-save">
              이만큼 받은 것으로 적기
            </Button>
            <Button type="button" size="sm" onClick={() => setPart(null)}>
              취소
            </Button>
          </div>
        </form>
      )}

      {refunds.map((x) => (
        <div key={x.id} className="flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="fee-refund">
          <span className="t-sub break-keep text-slate-700">
            {md(x.on)}에 <b className="font-semibold text-slate-900 tabular-nums">{formatKrw(x.amount)}</b> 돌려줌
          </span>
          <InlineConfirm className="ml-auto" question="돌려준 기록을 지울까요?" onConfirm={() => void onChange(withoutRefund(record, fee.id, x.id))} testId="fee-refund-undo" />
        </div>
      ))}
      {refunds.length > 0 && fee.amount !== null && (
        <p className="t-sub text-slate-600" data-testid="fee-kept">
          돌려주고 남은 돈 <b className="font-semibold text-slate-900 tabular-nums">{formatKrw(kept)}</b>
        </p>
      )}

      {back && state === 'received' && (
        <form
          className="flex flex-col gap-2.5 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-3"
          data-testid="fee-back"
          onSubmit={(e) => {
            e.preventDefault()
            const out = withRefund(record, fee.id, backAmount, back.on, today)
            if (!out) return
            setBack(null)
            setEdit(false)
            void onChange(out.record)
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="t-sub font-medium text-slate-700">
              돌려준 금액
              <WonInput
                autoFocus
                value={parseAmount(back.amount)}
                onValue={(n) => setBack({ ...back, amount: n === null ? '' : n.toLocaleString('ko-KR') })}
                className="t-body mt-1 block h-11 w-36 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-right font-semibold tabular-nums"
                data-testid="fee-back-amount"
              />
            </label>
            <label className="t-sub font-medium text-slate-700">
              돌려준 날
              <input type="date" value={back.on} min={fee.receivedAt ?? undefined} max={today} onChange={(e) => setBack({ ...back, on: e.target.value })} className="t-body mt-1 block h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3" data-testid="fee-back-on" />
            </label>
          </div>
          <p className="t-sub break-keep text-slate-700" data-testid="fee-back-say">
            {BACK_SAY[refundProblem(fee, backAmount, back.on, today)] ?? `받은 기록은 그대로 두고 ${Number(back.on.slice(5, 7))}월 매출에서 ${formatKrw(backAmount)}을 빼요`}
            {(fee.agentFee ?? 0) > 0 && ` · 영업자 수수료 ${formatKrw(fee.agentFee as number)}은 그대로예요 — 달라지면 고쳐 주세요`}
          </p>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={refundProblem(fee, backAmount, back.on, today) !== ''} data-testid="fee-back-save">
              돌려준 것으로 적기
            </Button>
            <Button type="button" size="sm" onClick={() => setBack(null)}>
              취소
            </Button>
          </div>
        </form>
      )}

      {/* 고치기 — 누른 때만 */}
      {edit && (
        <div className="flex flex-col gap-3 rounded-(--radius-card) border border-slate-200 bg-slate-50/60 p-3" data-testid="fee-editor">
          <div className="flex flex-wrap items-end gap-2">
            <label className="t-sub font-medium text-slate-600">
              이름
              <input aria-label={`${fee.label} 이름`} value={fee.label} onChange={(e) => void patch({ label: e.target.value })} className="t-body mt-1 block h-11 w-32 rounded-(--radius-control) border border-slate-300 bg-white px-3" />
            </label>
            <label className="t-sub font-medium text-slate-600">
              금액
              <span className="mt-1 flex items-center gap-1.5">
                <WonInput
                  aria-label={`${fee.label} 금액`}
                  value={fee.amount}
                  onFocus={() => {
                    wasAmount.current = fee.amount
                  }}
                  onValue={(amount) => void patch({ amount })}
                  onBlur={() => {
                    // D-1057 돌려준 돈보다 작게는 둘 수 없다 — 들어온 돈이 0 아래로 내려갔다
                    const was = wasAmount.current
                    const gone = refunds.reduce((n, r) => n + r.amount, 0)
                    if (gone > (fee.amount ?? 0) && was !== null && was >= gone) {
                      void patch({ amount: was })
                      setFollowed(`돌려준 돈이 ${formatKrw(gone)}이라 그보다 작게 고칠 수 없어요 — 돌려준 기록부터 고쳐 주세요`)
                      return
                    }
                    const out = follow(record, was)
                    if (out) void onChange(out.record)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  placeholder="미정"
                  className="t-body h-11 w-32 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-right font-semibold tabular-nums"
                />
                <button type="button" aria-label={`${fee.label} 금액에 100만원 더하기`} onClick={() => {
                    const next = withFee(record, fee.id, { amount: (fee.amount ?? 0) + 1_000_000 })
                    void onChange(follow(next, fee.amount)?.record ?? next)
                  }} className="tap t-sub rounded-(--radius-control) border border-slate-200 bg-white px-2 py-2 font-semibold text-slate-600">
                  +100만
                </button>
              </span>
            </label>
          </div>
          {followed && (
            <p role="status" className="t-sub break-keep text-slate-700" data-testid="fee-followed">
              {followed}
            </p>
          )}
          {/* D-1129 무슨 일의 돈인지 — '무슨 일로 벌었나' 가 이것으로 나눈다 */}
          <label className="t-sub font-medium text-slate-600">
            무슨 일의 돈
            <select aria-label={`${fee.label} 무슨 일의 돈`} value={fee.serviceKey ?? ''} onChange={(e) => void patch({ serviceKey: (e.target.value as ServiceKey) || null })} data-testid="fee-work" className="t-body mt-1 block h-11 max-w-full rounded-(--radius-control) border border-slate-300 bg-white px-3">
              <option value="">전체 계약 · 안 고름</option>
              {[...SERVICES, ...(fee.serviceKey && !SERVICES.some((s) => s.key === fee.serviceKey) ? [serviceMeta(fee.serviceKey)] : [])].map((s) => (
                <option key={s.key} value={s.key}>
                  {s.shortLabel}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="t-sub font-medium text-slate-600">받는 조건</span>
            <ConditionChips value={fee.conditionKind ?? ''} labelPrefix={fee.label} onChange={(k) => void patch({ conditionKind: k, conditionMetAt: null })} />
            {fee.conditionKind === 'custom' && (
              <input aria-label={`${fee.label} 직접 조건`} value={fee.conditionText ?? ''} maxLength={80} onChange={(e) => void patch({ conditionText: e.target.value })} placeholder="예: 벤처인증 확인서 발급 시" className="t-body h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3" />
            )}
            {(!fee.conditionKind || fee.conditionKind === 'date' || fee.conditionKind === 'on_contract') && (
              <label className="t-sub flex flex-wrap items-center gap-2 text-slate-600">
                받기로 한 날{fee.conditionKind === 'on_contract' ? '(있으면)' : ''}
                <input type="date" aria-label={`${fee.label} 받기로 한 날`} value={fee.dueDate} onChange={(e) => void patch({ dueDate: e.target.value })} className="t-body h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3" />
              </label>
            )}
            {isConditional(fee) && fee.conditionMetAt && (
              <button type="button" onClick={() => void patch({ conditionMetAt: null })} className="tap t-sub self-start text-slate-500 underline">
                {md(fee.conditionMetAt)} 조건 충족 표시 지우기
              </button>
            )}
          </div>
          {fee.receivedAt && (
            <label className="t-sub flex flex-wrap items-center gap-2 font-medium text-success-700">
              입금일
              <PastDay label={`${fee.label} 입금일`} value={fee.receivedAt} today={today} onSave={(receivedAt) => void patch({ receivedAt })} className="t-body h-11 rounded-(--radius-control) border border-success-200 bg-white px-3 tabular-nums" />
            </label>
          )}
          {fee.receivedAt && kept > 0 && !back && (
            <button type="button" onClick={openBack} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="fee-back-edit">
              고객에게 돌려줬어요
            </button>
          )}
          {/* D-1029 세금계산서 — 받기 전에 먼저 발행했거나 날짜를 고칠 때 */}
          <InvoiceDay key={fee.invoiceAt ?? ''} label={fee.label} at={fee.invoiceAt ?? ''} onSave={(at) => void onChange(withInvoice(record, fee.id, at))} />
          {/* 영업자 — 이 항목에서 나갈 수수료 */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <label className="t-sub flex items-center gap-1.5 text-slate-600">
              영업자 수수료
              <WonInput
                aria-label={`${fee.label} 영업자 수수료`}
                value={fee.agentFee}
                onValue={(agentFee) => void patch({ agentFee })}
                placeholder="없음"
                className="t-body h-10 w-28 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-right font-semibold tabular-nums"
              />
            </label>
            {(fee.agentFee !== null || fee.agentName !== '') && (
              <input aria-label={`${fee.label} 영업자 이름`} value={fee.agentName} onChange={(e) => void patch({ agentName: e.target.value })} placeholder="영업자 이름" className="t-body h-10 w-28 rounded-(--radius-control) border border-slate-300 bg-white px-2" />
            )}
            {fee.agentFee !== null && fee.agentFee > 0 && (
              <label className="t-sub inline-flex items-center gap-1.5 text-slate-600">
                <input
                  type="checkbox"
                  aria-label={`${fee.label} 영업자 지급 완료`}
                  checked={fee.agentPaidAt !== null}
                  // D-149: 입금 확인을 되돌려도 '지급' 이 남아 있으면 끌 수 있어야 한다(예전에는 막혀서 못 고쳤다)
                  disabled={fee.receivedAt === null && fee.agentPaidAt === null}
                  onChange={(e) => void patch({ agentPaidAt: e.target.checked ? today : null })}
                  className="size-5 accent-brand-600 disabled:opacity-40"
                />
                {fee.receivedAt === null && fee.agentPaidAt !== null ? (
                  <span className="text-warning-800">고객 입금 전인데 지급으로 적혀 있어요 — 아직 안 줬으면 끄세요</span>
                ) : fee.receivedAt === null ? (
                  <span className="text-slate-400">고객 입금 전</span>
                ) : fee.agentPaidAt ? (
                  <span className="inline-flex items-center gap-1">
                    지급
                    <input type="date" aria-label={`${fee.label} 영업자 지급일`} value={fee.agentPaidAt} onChange={(e) => e.target.value && void patch({ agentPaidAt: e.target.value })} className="bg-transparent tabular-nums" />
                  </span>
                ) : (
                  <span className="font-semibold text-warning-700">영업자에게 줄 돈</span>
                )}
              </label>
            )}
          </div>
          <InlineConfirm className="self-end" question={`${fee.label} 지울까요?`} onConfirm={() => void onChange(withoutFee(record, fee.id))} testId="fee-delete" />
        </div>
      )}
    </li>
  )
}

export function FeesPanel({
  record,
  onChange,
  today,
  onSaved,
  refund = null,
  onBill,
}: {
  /** D-1124 견적서 · 청구서 한 장 */
  onBill?: () => void
  record: ClientOpsRecord
  onChange: (next: ClientOpsRecord) => void | boolean | Promise<boolean>
  today: string
  /** 창에서 이미 저장한 기록을 화면에 받아들인다(D-1029 세금계산서 창) */
  onSaved?: (saved: ClientOpsRecord) => void
  /** D-1050 말로 '○○ 계약금 돌려줬어' — 그 줄의 칸을 채워 연다 */
  refund?: { amount: number; word: string } | null
}) {
  // 처음 열 때 정한 줄 그대로(적고 나서 다른 줄이 열리지 않게)
  const [refundId] = useState(() => (refund ? (refundTarget(record.fees, refund.word, refund.amount > 1 ? refund.amount : null)?.id ?? '') : ''))
  const moneyWords = useMoneyWords()
  const navigate = useNavigate()
  const pilot = useIsPilot()
  // D-627 글자 수 한도 — 영업자 몫 · 내 몫 줄은 [자세히] 에서(기억 · [모두 펼치기] 따름)
  const [feesDetail, setFeesDetail] = useFold('fees.detail', false)
  // D-627 수금 줄은 처음 5개 — [n개 더 보기]
  const [feesAll, setFeesAll] = useFold('fees.all', false)
  const funding = fundingFactsOf(record.fundingApplications)
  const m = moneyPlanOf(record, today)
  // D-985 그 조건(프로젝트 완료 · 그 업무 완료)이 된 것 같은 돈 — 확인함과 같은 함수 · 한 번만 센다
  const readyIds = new Set(doneClaimsOf(record).map((c) => c.fee.id))
  const totals = feeTotals(record.fees, funding, today)
  const shares = agentShares(record.fees)
  // D-213: 영업자 수수료 줄은 사람별 합과 같은 숫자로 — 금액을 아직 안 적은 항목의 영업자 몫도 센다(정산 화면과 같게).
  // 예전에는 합계가 그 몫을 빼고, 괄호 안 사람별 금액은 넣어 '200만 (이 200만 · 김 100만)' 처럼 안 맞았다
  const agentAll = shares.reduce((sum, s) => sum + s.amount, 0)
  // D-1019 매달 받는 돈은 묶음 한 칸으로 — 아래 줄 목록에는 한 번 받는 돈만
  const series = monthlySeries(record, today)
  const once = record.fees.filter((f) => !f.monthly)
  const [monthlyOpen, setMonthlyOpen] = useState(false)
  const monthlyButton = (
    <button type="button" onClick={() => setMonthlyOpen(true)} data-testid="monthly-open" data-guide="fn-monthly" className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start font-medium text-slate-600 hover:text-brand-700">
      <Repeat aria-hidden="true" className="size-4" /> 매달 · 해마다 받는 돈
    </button>
  )
  const [planOpen, setPlanOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  // 한 줄 더 넣기(드물게) — 예전 입력 칸을 그대로 두되 접어 둔다
  const [kind, setKind] = useState<FeeKind>('deposit')
  const [serviceKey, setServiceKey] = useState<ServiceKey | ''>('')
  const [amount, setAmount] = useState(0)
  const [dueDate, setDueDate] = useState('')
  const [cond, setCond] = useState<FeeConditionKind | ''>('')
  const [agentFee, setAgentFee] = useState(0)
  const [agentName, setAgentName] = useState('')
  const [adding, setAdding] = useState(false)
  const draftMargin = marginPct(amount > 0 ? amount : null, agentFee)

  const add = async () => {
    if (adding) return
    setAdding(true)
    const ok = await onChange(
      withCashFloor(withNewFee(record, {
        kind,
        serviceKey: serviceKey === '' ? null : serviceKey,
        amount: amount > 0 ? amount : null,
        agentFee: agentFee > 0 ? agentFee : null,
        agentName,
        dueDate,
        ...(cond ? { conditionKind: cond } : {}),
      })),
    )
    setAdding(false)
    if (ok === false) return
    // 저장이 도는 사이 다음 줄을 적기 시작했으면 그 글은 두고, 넣은 값 그대로인 칸만 비운다
    setAmount((now) => (now === amount ? 0 : now))
    setAgentFee((now) => (now === agentFee ? 0 : now))
    setAgentName((now) => (now === agentName ? '' : now))
    setDueDate((now) => (now === dueDate ? '' : now))
    setCond((now) => (now === cond ? '' : now))
  }

  const empty = record.fees.length === 0
  return (
    <section aria-labelledby="fees" className="flex flex-col gap-3" data-testid="fees-panel">
      {/* D-631 제목 글이 빠진 뒤(D-627) 왼쪽 끝에 ? 만 떨어져 있었다 — 단추 옆(오른쪽 한 묶음)으로 */}
      <div className={`flex flex-wrap items-center gap-2 ${empty ? '' : 'justify-end'}`}>
        <HintTip tip={hintFor('계약 · 수금')} label="계약 · 수금">
          {/* D-627 바로 위 탭이 '수금' — 제목 글은 화면 읽기에만(ⓘ 설명은 그대로) */}
          <h2 id="fees" className="text-[1.2rem] font-bold text-slate-900">
            <span className="sr-only">계약 · 수금</span>
          </h2>
        </HintTip>
        {!empty && (
          <Button onClick={() => setPlanOpen(true)} data-testid="plan-open" title="계약금액 · 받은 돈 · 남은 돈을 한 번에">
            한 번에 적기
          </Button>
        )}
        {!empty && onBill && (
          // D-627 글자 수 한도 — PC 는 짧은 이름, 휴대폰은 그림만(이름은 [더보기] › 제안 · 돈 에 그대로)
          <Button onClick={onBill} data-testid="fees-bill" data-guide="fn-bill" title="고객 회사에 드릴 견적서 · 청구서 한 장" aria-label="견적서 · 청구서">
            <FileText aria-hidden="true" className="size-4 sm:hidden" />
            <span className="hidden sm:inline">청구서</span>
          </Button>
        )}
      </div>

      {empty ? (
        <div className="flex flex-col items-start gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-5" data-testid="plan-empty">
          <p className="t-body break-keep text-slate-800">
            <b>얼마짜리 계약 → 지금 얼마 받음 → 나머지는 언제</b> 세 가지만 고르면 수금 계획이 만들어집니다.
          </p>
          <Button variant="primary" onClick={() => setPlanOpen(true)} data-testid="plan-open">
            계약금액 · 받은 돈 · 남은 돈 정하기
          </Button>
        </div>
      ) : (
        <>
          {m.unplanned > 0 && (
            <div data-testid="plan-gap" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3">
              <span className="t-body break-keep text-slate-800">
                계약금액 {formatKrw(m.contract)} 중 <b className="text-warning-800">{formatKrw(m.unplanned)}</b>은 아직 언제 받을지 정하지 않았습니다.
              </span>
              <Button variant="primary" size="sm" onClick={() => setPlanOpen(true)}>
                남은 {krwTile(m.unplanned)} 받는 방법 정하기
              </Button>
            </div>
          )}

          {/*
            D-703 토스처럼 — 같은 크기 네 칸(색 테두리 셋) → '지금 받을 돈' 하나를 크게 + 계약금액 · 입금 완료 · 조건부 · 예정은 아래 줄(매출 · 비용 화면과 같은 모양).
            숫자 · 설명 글은 그대로(이름 → 금액 → 설명 순서도 그대로 — 시험이 이 순서로 읽는다). 넷째 줄(조건부 · 예정)은 돈이 있거나 [자세히] 때만(D-627).
          */}
          <section aria-label="이 업체 돈" className="overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="money-tiles">
            <div className="px-4 pt-4 pb-3 sm:px-5" data-fee-tile="now">
              <span className="t-sub block text-slate-500">지금 받을 돈</span>
              <strong className={`mt-0.5 block text-[2rem] leading-tight font-extrabold tracking-tight tabular-nums sm:text-[2.25rem] ${m.overdue > 0 ? 'text-danger-700' : m.now > 0 ? 'text-warning-700' : 'text-slate-900'}`}>{krwTile(m.now)}</strong>
              {/* 받을 돈이 모두 미수금이면 설명 없이 빨간 숫자만(D-627 글자 수 한도 — 예전 칸과 같음) */}
              {!(m.overdue > 0 && m.overdue === m.now) && (
                <span className={`t-meta block ${m.overdue > 0 ? 'font-semibold text-danger-700' : 'text-slate-500'}`}>
                  {m.overdue > 0 ? `그중 미수금 ${krwTile(m.overdue)}` : m.now > 0 ? '청구 가능' : '미수금 없음'}
                </span>
              )}
            </div>
            <div className="flex flex-col divide-y divide-slate-100 border-t border-slate-100">
              <FeeRow tile="contract" label="계약금액" value={krwTile(m.contract)} hint={m.unknownCount > 0 ? `금액 미정 ${m.unknownCount}건` : undefined} />
              <FeeRow tile="received" label="입금 완료" value={krwTile(m.received)} tone={m.received > 0 ? 'success' : 'neutral'} hint={m.refunded > 0 ? `돌려준 돈 ${krwTile(m.refunded)} 뺌` : undefined} />
              {(feesDetail || m.later > 0) && (
                <FeeRow
                  tile="later"
                  label="조건부 · 예정"
                  value={krwTile(m.later)}
                  hint={[m.waiting > 0 ? `조건 대기 ${krwTile(m.waiting)}` : '', m.scheduled > 0 ? `날짜 예정 ${krwTile(m.scheduled)}` : '', m.undated > 0 ? `받을 날 미정 ${krwTile(m.undated)}` : ''].filter(Boolean).join(' · ') || undefined}
                />
              )}
            </div>
          </section>

          {(agentAll > 0 || !feesDetail) && (
            <button type="button" onClick={() => setFeesDetail(!feesDetail)} aria-expanded={feesDetail} data-testid="fees-detail" className="tap t-sub inline-flex items-center gap-1 self-start font-semibold text-brand-700 hover:underline">
              <span title={feesDetail ? undefined : '영업자 몫 · 내 몫 · 조건부 돈'}>{feesDetail ? '간단히' : '자세히'}</span>
              <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${feesDetail ? 'rotate-180' : ''}`} />
            </button>
          )}
          {feesDetail && agentAll > 0 && (
            <p className="t-sub break-keep text-slate-500" data-testid="fees-agent">
              영업자 수수료 {formatKrw(agentAll)}
              {shares.length > 0 && ` (${shares.map((s) => `${s.name} ${formatKrw(s.amount)}`).join(' · ')})`} → 내 몫 {formatKrw(totals.net)}
              {totals.marginPct !== null && ` · 이익률 ${marginText(totals.marginPct)}`} · {moneyWords.unpaid} {krwTile(totals.unpaidNet)}
              {totals.unpaidGross !== totals.unpaidNet && ` (청구 기준 ${krwTile(totals.unpaidGross)})`}{' '}
              {!pilot && (
                <button type="button" onClick={() => navigate('/ops/agents')} className="tap font-medium text-brand-700 underline">
                  영업자 정산
                </button>
              )}
            </p>
          )}

          {((leftAs(record) && m.received > 0 && m.refunded === 0) || (refund && !refundId)) && (
            <p className="t-sub break-keep text-slate-600" data-testid="fees-left-hint">
              받은 돈을 돌려줬으면 그 줄의 고치기(연필)에서 [고객에게 돌려줬어요]
            </p>
          )}
          {onSaved && <ClientInvoiceLine record={record} today={today} onSaved={onSaved} />}

          {once.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-(--radius-panel) border border-slate-200 bg-white">
              {(feesAll || once.findIndex((f) => f.id === refundId) >= 5 ? once : once.slice(0, 5)).map((fee) => (
                <FeeLine key={fee.id} fee={fee} record={record} onChange={onChange} today={today} funding={funding} detail={feesDetail} ready={readyIds.has(fee.id)} refundAsk={refund && fee.id === refundId ? refund.amount : null} />
              ))}
            </ul>
          )}
          {!feesAll && once.length > 5 && (
            <button type="button" onClick={() => setFeesAll(true)} data-testid="fees-show-all" className="tap t-sub self-start rounded-(--radius-control) px-3 py-2 font-semibold text-brand-700 hover:bg-brand-50">
              {once.length - 5}개 더 보기
            </button>
          )}
          {series.map((s) => (
            <MonthlyBlock
              key={s.id}
              record={record}
              series={s}
              today={today}
              onSave={onChange}
              line={(fee) => <FeeLine key={fee.id} fee={fee} record={record} onChange={onChange} today={today} funding={funding} detail={feesDetail} />}
            />
          ))}
        </>
      )}

      {!addOpen ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <button type="button" onClick={() => setAddOpen(true)} data-testid="fee-add-open" className="tap t-sub inline-flex min-h-10 items-center gap-1.5 font-medium text-slate-600 hover:text-brand-700">
            <Plus aria-hidden="true" className="size-4" /> 항목 넣기
          </button>
          {/* 이미 받을 돈이 있는 업체는 [항목 넣기] 안에서 고른다(첫 화면 글자 수) */}
          {once.length === 0 && monthlyButton}
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-4" data-testid="fee-add">
          {monthlyButton}
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[0.875rem] font-medium text-slate-600">
              종류
              <select value={kind} onChange={(e) => setKind(e.target.value as FeeKind)} className="mt-1 block h-11 rounded-(--radius-control) border border-slate-300 px-2 text-[0.9375rem]">
                {FEE_KIND_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {FEE_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[0.875rem] font-medium text-slate-600">
              관련 업무
              <select value={serviceKey} onChange={(e) => setServiceKey(e.target.value as ServiceKey | '')} className="mt-1 block h-11 rounded-(--radius-control) border border-slate-300 px-2 text-[0.9375rem]">
                <option value="">전체 계약</option>
                {SERVICES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.shortLabel}
                  </option>
                ))}
              </select>
            </label>
            <AmountField id="fee-new-amount" value={amount} onChange={setAmount} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="t-sub font-medium text-slate-600">받는 조건</span>
            <ConditionChips value={cond} onChange={setCond} labelPrefix="새 항목" />
            {(!cond || cond === 'date' || cond === 'on_contract') && (
              <div className="min-w-0">
                <DueDateField label="받기로 한 날" value={dueDate} today={today} onChange={setDueDate} />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <AmountField id="fee-new-agent" label="영업자 수수료" value={agentFee} onChange={setAgentFee} />
            {agentFee > 0 && (
              <label className="text-[0.875rem] font-medium text-slate-600">
                영업자 이름
                <input value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="누구에게" className="mt-1 block h-11 w-28 rounded-(--radius-control) border border-slate-300 px-2 text-[0.9375rem]" />
              </label>
            )}
            {draftMargin !== null && <span className="t-sub self-center rounded-full bg-brand-50 px-2.5 py-1 font-bold text-brand-700 tabular-nums">이익률 {marginText(draftMargin)}</span>}
          </div>
          <div className="flex gap-2">
            <Button variant="primary" onClick={() => void add()} disabled={adding}>
              <Plus aria-hidden="true" className="size-4" />
              추가
            </Button>
            <Button onClick={() => setAddOpen(false)}>닫기</Button>
          </div>
        </div>
      )}

      {monthlyOpen && <MonthlyFeeSheet record={record} today={today} onSave={onChange} onClose={() => setMonthlyOpen(false)} />}
      {planOpen && <ContractPlanSheet record={record} today={today} onSave={onChange} onClose={() => setPlanOpen(false)} />}
    </section>
  )
}

/** D-703 수금 요약 아래 줄 — 이름 · 금액 한 줄 + 설명(이름 → 금액 → 설명 순서) */
function FeeRow({ tile, label, value, hint, tone = 'neutral' }: { tile: string; label: string; value: string; hint?: string; tone?: 'neutral' | 'success' }) {
  return (
    <div className="px-4 py-3 sm:px-5" data-fee-tile={tile}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="t-body min-w-0 break-keep text-slate-700">{label}</span>
        <strong className={`t-body shrink-0 font-bold whitespace-nowrap tabular-nums ${tone === 'success' ? 'text-success-700' : 'text-slate-900'}`}>{value}</strong>
      </div>
      {hint && <span className="t-meta block break-keep text-slate-500">{hint}</span>}
    </div>
  )
}
