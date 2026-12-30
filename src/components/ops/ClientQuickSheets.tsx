/**
 * 고객 목록에서 바로 고치는 두 개의 시트.
 *
 *   상태 시트 — 업무 하나의 진행 상태를 그 자리에서 바꾼다.
 *   수금 시트 — 그 업체의 수금 항목을 그 자리에서 고치고 새로 넣는다.
 *
 * 둘 다 업체 기록을 실제로 저장한다. 목록에서 바꾼 값과 업체 상세에서 보는 값이
 * 같아야 하므로, 저장 함수(withService·withFee …)를 상세 화면과 똑같이 쓴다.
 */

import { unreceive, withCashFloor } from '../../services/feeFix'
import { refundedOf } from '../../services/feeRefund'
import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import type { ClientOpsRecord, FeeKind, ServiceKey, ServiceStatus } from '../../types/clientOps'
import { serviceStateOf } from '../../types/clientOps'
import {
  FEE_KIND_LABEL,
  FEE_KIND_ORDER,
  SERVICES,
  SERVICE_STATUS_LABEL,
  SERVICE_STATUS_ORDER,
  isServiceOpen,
} from '../../content/clientOpsCatalog'
import { withFee, withNewFee, withoutFee, withService } from '../../services/clientOpsService'
import { stepCount, withStepDone } from '../../services/workSteps'
import { todayLocalDate } from '../../lib/appClock'
import { InlineConfirm } from '../ui/InlineConfirm'
import { daysLeftFrom, dueText } from '../../services/clientOpsAlerts'
import { netAmountOf } from '../../services/feeMath'
import { conditionText, feeStateOf, fundingFactsOf, isConditional, isWaiting, notDueYet } from '../../services/feeStatus'
import { FeeStateBadge } from './FeesPanel'
import { formatKrw } from '../../lib/format'
import { shortFees } from '../../services/monthlyFee'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { parseAmount } from './opsControls'

/* ------------------------------------------------------------------ */
/* 상태 바꾸기                                                          */
/* ------------------------------------------------------------------ */

/** 상태 한 줄의 설명 — 무엇을 고르는지 헷갈리지 않게 */
const STATUS_HINT: Record<ServiceStatus, string> = {
  not_started: '아직 손대지 않았습니다',
  in_progress: '지금 하고 있습니다',
  waiting_client: '고객 회신을 기다립니다',
  done: '끝났습니다',
  on_hold: '지금은 멈춰 둡니다 (나중에 다시)',
  not_applicable: '이 회사에는 해당하지 않습니다 (진행률에서 뺍니다)',
}

export function ServiceStatusSheet({
  record,
  serviceKey,
  onSave,
  onOpenClient,
  onClose,
}: {
  record: ClientOpsRecord
  serviceKey: ServiceKey
  onSave: (next: ClientOpsRecord) => void
  onOpenClient: () => void
  onClose: () => void
}) {
  const meta = SERVICES.find((s) => s.key === serviceKey)
  const state = serviceStateOf(record.services, serviceKey)
  if (!meta) return null

  const pick = (status: ServiceStatus) => {
    if (status !== state.status) onSave(withService(record, serviceKey, { status }))
    onClose()
  }

  // D-1052 하는 순서가 있으면 지금 할 걸음을 여기서 바로 끝낼 수 있게(업체 화면까지 가지 않는다)
  const count = stepCount(state)
  const step = count?.next

  return (
    <BottomSheet title={`${record.companyName} · ${meta.label}`} onClose={onClose}>
      {count && step && isServiceOpen(state.status) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-(--radius-control) border border-slate-200 px-3 py-2.5" data-testid="quick-step">
          <p className="min-w-0 flex-1">
            <span className="t-meta block text-slate-500">
              다음 할 일 · {count.all}개 중 {count.done}개 끝
            </span>
            <span className="t-body block font-semibold break-keep text-slate-900">{step.text}</span>
          </p>
          <Button size="sm" onClick={() => onSave(withStepDone(record, serviceKey, step.id, todayLocalDate(), meta.label))} data-testid="quick-step-done">
            끝냈어요
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-1">
        {SERVICE_STATUS_ORDER.map((s) => {
          const active = s === state.status
          return (
            <button
              key={s}
              type="button"
              onClick={() => pick(s)}
              className={`flex items-center gap-3 rounded-(--radius-control) border px-3 py-3 text-left ${
                active ? 'border-brand-400 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <span className="min-w-0 flex-1">
                <span
                  className={`t-body block font-semibold ${
                    s === 'not_applicable' ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900'
                  }`}
                >
                  {SERVICE_STATUS_LABEL[s]}
                </span>
                <span className="t-meta block break-keep text-slate-500">{STATUS_HINT[s]}</span>
              </span>
              {active && <Check aria-hidden="true" className="size-4 shrink-0 text-brand-600" />}
            </button>
          )
        })}
      </div>

      <Button variant="secondary" className="mt-3 w-full" onClick={onOpenClient}>
        이 업무 자세히 보기
      </Button>
    </BottomSheet>
  )
}

/* ------------------------------------------------------------------ */
/* 수금 고치기                                                          */
/* ------------------------------------------------------------------ */

export function ClientMoneySheet({
  record,
  today,
  onSave,
  onOpenClient,
  onClose,
}: {
  record: ClientOpsRecord
  today: string
  /** D-125: 저장이 됐는지 돌려주면 된 뒤에만 새 항목 칸을 비운다 */
  onSave: (next: ClientOpsRecord) => void | Promise<boolean>
  onOpenClient: () => void
  onClose: () => void
}) {
  const [kind, setKind] = useState<FeeKind>('deposit')
  const [amount, setAmount] = useState(0)
  const [due, setDue] = useState('')

  // 내 몫 기준 (D-74) — 영업자에게 나갈 돈은 여기서 빼고 센다
  // D-140: 조건 대기(정책자금 조달 전 성공보수 등)는 못 받은 돈이 아니다
  const funding = fundingFactsOf(record.fundingApplications)
  const unpaid = record.fees.filter((f) => f.receivedAt === null && !notDueYet(f, funding, today)).reduce((n, f) => n + netAmountOf(f), 0)
  const waiting = record.fees.filter((f) => isWaiting(f, funding)).reduce((n, f) => n + (f.amount ?? 0), 0)

  // D-210: 넣는 동안 [넣기] 를 막는다 — 두 번 누르면 같은 수금 줄이 둘 생겨 못 받은 돈이 두 배로 보였다
  const [adding, setAdding] = useState(false)
  const add = async () => {
    // 금액이 없으면 넣지 않는다 — 넣고 나면 금액 칸이 비므로 두 번째 누름이 '금액 없음' 줄을 만들던 것도 함께 막힌다
    if (adding || amount <= 0) return
    setAdding(true)
    try {
      const ok = await onSave(withCashFloor(withNewFee(record, { kind, label: FEE_KIND_LABEL[kind], amount: amount > 0 ? amount : null, dueDate: due })))
      if (ok === false) return
      setAmount(0)
      setDue('')
    } finally {
      setAdding(false)
    }
  }

  return (
    <BottomSheet title={`${record.companyName} · 수금`} onClose={onClose}>
      <p className="t-sub text-slate-600">
        아직 못 받은 돈 <strong className="font-semibold text-slate-900">{formatKrw(unpaid)}</strong>
        {waiting > 0 && <span className="text-slate-500"> · 조건 대기 {formatKrw(waiting)}(아직 받을 때 아님)</span>}
      </p>

      {record.fees.length === 0 ? (
        <p className="t-sub mt-3 rounded-(--radius-control) border border-dashed border-slate-300 px-4 py-5 text-center text-slate-500">
          아직 넣은 수금 항목이 없습니다.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {/* D-1019 매달 받는 돈 열두 줄을 늘어놓지 않는다 — 받을 달 · 다음 달 · 방금 받은 달만 */}
          {shortFees(record, today).map((fee) => {
            const left = fee.dueDate ? daysLeftFrom(today, fee.dueDate) : null
            const overdue = fee.receivedAt === null && left !== null && left < 0
            return (
              <li
                key={fee.id}
                className={`rounded-(--radius-control) border px-3 py-2.5 ${
                  overdue ? 'border-danger-200 bg-danger-50/50' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <label className="flex shrink-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={fee.receivedAt !== null}
                      // D-1050 돌려준 기록이 있는 돈은 여기서 한 번에 풀지 않는다(돌려준 기록까지 사라진다 — 수금 탭에서)
                      disabled={refundedOf(fee) > 0}
                      onChange={(e) => onSave(e.target.checked ? withFee(record, fee.id, { receivedAt: today }) : unreceive(record, fee.id).record)}
                      className="size-5 accent-brand-600"
                    />
                    <span className="t-meta font-semibold text-slate-600">입금</span>
                  </label>
                  <span className="t-body min-w-0 flex-1 truncate font-semibold text-slate-900">{fee.label}</span>
                  {overdue && <span className="t-meta shrink-0 font-bold text-danger-700">{dueText(left)}</span>}
                  {isConditional(fee) && !fee.receivedAt && <FeeStateBadge state={feeStateOf(fee, today, funding)} />}
                  {fee.receivedAt && (
                    <span className="t-meta shrink-0 text-success-700">
                      {fee.receivedAt} 입금{refundedOf(fee) > 0 && <span className="text-slate-600"> · {formatKrw(refundedOf(fee))} 돌려줌</span>}
                    </span>
                  )}
                  {/* D-122: 한 번에 지우지 않는다 — 그 줄에서 한 번 더 묻는다 */}
                  <InlineConfirm question={`${fee.label} 지울까요?`} onConfirm={() => onSave(withoutFee(record, fee.id))} />
                </div>
                {isConditional(fee) && <p className="t-sub mt-1 pl-[1.9rem] break-keep text-slate-600">{conditionText(fee)}</p>}
                <div className="mt-2 flex items-center gap-2 pl-[1.9rem]">
                  {!isConditional(fee) && <input
                    type="date"
                    aria-label={`${fee.label} 받기로 한 날`}
                    value={fee.dueDate}
                    onChange={(e) => onSave(withFee(record, fee.id, { dueDate: e.target.value }))}
                    className="min-w-0 flex-1 rounded-(--radius-control) border border-slate-300 px-2 py-2 text-[0.9375rem]"
                  />}
                  <input
                    aria-label={`${fee.label} 금액`}
                    value={fee.amount === null ? '' : fee.amount.toLocaleString('ko-KR')}
                    onChange={(e) => {
                      const n = parseAmount(e.target.value)
                      onSave(withFee(record, fee.id, { amount: n > 0 ? n : null }))
                    }}
                    inputMode="numeric"
                    placeholder="미정"
                    className="w-24 shrink-0 rounded-(--radius-control) border border-slate-300 px-2 py-2 text-right text-[1rem] font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label={`${fee.label} 금액에 100만원 더하기`}
                    onClick={() => onSave(withFee(record, fee.id, { amount: (fee.amount ?? 0) + 1_000_000 }))}
                    className="shrink-0 rounded-(--radius-control) border border-slate-200 px-2 py-2 text-[0.875rem] font-semibold whitespace-nowrap text-slate-600 hover:border-brand-300"
                  >
                    +100만
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* 새 항목 */}
      <div className="mt-3 rounded-(--radius-control) border border-slate-200 bg-slate-50 p-3">
        <p className="t-sub font-semibold text-slate-700">수금 항목 넣기</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select
            aria-label="수금 종류"
            value={kind}
            onChange={(e) => setKind(e.target.value as FeeKind)}
            className="rounded-(--radius-control) border border-slate-300 bg-white px-2 py-2 text-[0.9375rem]"
          >
            {FEE_KIND_ORDER.map((k) => (
              <option key={k} value={k}>
                {FEE_KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <input
            aria-label="금액"
            value={amount === 0 ? '' : amount.toLocaleString('ko-KR')}
            onChange={(e) => setAmount(parseAmount(e.target.value))}
            inputMode="numeric"
            placeholder="금액"
            className="w-28 rounded-(--radius-control) border border-slate-300 px-2 py-2 text-right text-[1rem] font-semibold tabular-nums"
          />
          <input
            type="date"
            aria-label="받기로 한 날"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="min-w-0 flex-1 rounded-(--radius-control) border border-slate-300 px-2 py-2 text-[0.9375rem]"
          />
        </div>
        <Button variant="primary" size="sm" className="mt-2 w-full" disabled={adding || amount <= 0} onClick={() => void add()} data-testid="quick-fee-add">
          <Plus aria-hidden="true" className="size-3.5" />
          {adding ? '넣는 중…' : '넣기'}
        </Button>
      </div>

      <Button variant="secondary" className="mt-3 w-full" onClick={onOpenClient}>
        수금 탭에서 자세히 보기
      </Button>
    </BottomSheet>
  )
}
