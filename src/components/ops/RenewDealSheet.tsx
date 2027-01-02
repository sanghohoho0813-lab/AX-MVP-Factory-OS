/**
 * D-684 [재계약했어요] — 새 계약 끝나는 날 고르기(지금 기간과 같은 햇수가 먼저) → 저장하면 계약 칸 · 활동 기록 · 오늘 연락함.
 * D-1105 만들어 둔 재계약 제안이 있으면 그 기간 · 금액으로 열린다. 매달 금액은 여기서도 고치고, 한 번 받는 비용은 받을 날과 함께 받을 돈에 넣는다.
 *
 * 오늘 · 업체 화면의 재계약 줄과 재계약 제안서 창이 같은 창을 연다. 저장은 누른 순간의 기록 위에(두 번 눌러도 한 벌) · 알림에서 [되돌리기].
 */
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { errorText } from '../../lib/errorText'
import { formatKrwCompact } from '../../lib/format'
import { undoEdits } from '../../services/clientMerge'
import { editClient } from '../../services/clientOpsService'
import { addDay, contractEnd, endAfterYears, renewalDefaultEnd, renewalYears } from '../../services/contractRenewal'
import { EVERY_WORD } from '../../services/feeEvery'
import { dayWord, monthOf, monthlyLabel, renewalMonthly, type RenewalMonthly } from '../../services/monthlyFee'
import { priceText, savedRenew, withRenewDeal } from '../../services/renewOffer'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { BottomSheet } from '../ui/primitives'
import { useToast } from '../ui/toastContext'
import { WonInput } from '../ui/WonInput'

/** 그 달에 받는 줄이 어느 때 치인지 — '1월분 · 1~3월분 · 2027년분' */
const monthKo = (ym: string, s: RenewalMonthly['series']): string => monthlyLabel('', ym, s.prev, s.every).trim()

/** 새 금액으로 처음 받는 달 — 미리 넣어 둔 줄이 있으면 그 줄부터 */
const startOf = (m: RenewalMonthly): string => m.series.fees.find((f) => !f.receivedAt && monthOf(f) >= m.from)?.dueDate || m.first

/** '12번 이어 받기' · '9번 더 이어 받기' · '새 계약 끝까지 이미 들어 있어요' */
function moreText(m: RenewalMonthly): string {
  if (m.count === 0) return '새 계약 끝까지 이미 들어 있어요'
  return m.ahead > 0 ? `${m.count}번 더 이어 받기` : `${m.count}번 이어 받기`
}

export function RenewDealSheet({
  record,
  today,
  workspaceId,
  onSaved,
  onClose,
  onDone,
}: {
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
  onClose: () => void
  /** 재계약을 적은 뒤 — 부른 창도 같이 닫을 때 */
  onDone?: () => void
}) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const oldEnd = contractEnd(record.contract)
  const from = oldEnd ? addDay(oldEnd, 1) : ''
  const [offer] = useState(() => savedRenew(record))
  const [end, setEnd] = useState(() => offer?.end ?? renewalDefaultEnd(record.contract, renewalYears(record.contract)))
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(end) && !!oldEnd && end > oldEnd
  // D-1019 매달 받는 돈 — 새 계약 끝까지 이어 넣을지. 제안서에서 뺀 묶음 · 그만 받기로 한 묶음은 꺼 둔 채
  const monthly = ok ? renewalMonthly(record, end, today) : []
  const [flip, setFlip] = useState<Record<string, boolean>>({})
  const isOn = (m: RenewalMonthly): boolean => flip[m.series.id] ?? (offer ? offer.monthly.some((x) => x.id === m.series.id) : !m.stopped)
  const [price, setPrice] = useState<Record<string, number | null>>({})
  // 제안서에 '금액 협의' 로 둔 것은 비운 채 — 옛 금액으로 저장되지 않게
  const priceOf = (m: RenewalMonthly): number | null => {
    if (m.series.id in price) return price[m.series.id]
    const said = offer?.monthly.find((x) => x.id === m.series.id)
    return said ? said.amount || null : m.series.lastAmount
  }
  const [once, setOnce] = useState<{ id: string; name: string; amount: number | null; due: string; on: boolean }[]>(() => (offer?.once ?? []).map((x) => ({ id: x.id, name: x.name, amount: x.amount, due: from, on: (x.amount ?? 0) > 0 })))
  const picked = monthly.filter(isOn)
  const noPrice = picked.some((m) => !((priceOf(m) ?? 0) > 0)) || once.some((x) => x.on && !((x.amount ?? 0) > 0))
  const field = 't-body h-11 w-full rounded-(--radius-control) border border-slate-300 px-3 tabular-nums focus:border-brand-500 focus:outline-none'

  const save = async () => {
    if (busy) return
    setBusy(true)
    const deal = {
      end,
      monthly: picked.map((m) => ({ id: m.series.id, amount: priceOf(m) ?? 0 })),
      once: once.filter((x) => x.on).map(({ id, name, amount, due }) => ({ id, name, amount: amount ?? 0, due })),
    }
    try {
      let before: ClientOpsRecord | null = null
      const saved = await editClient(workspaceId, record.id, (fresh) => {
        before = null
        // 창을 연 뒤 계약 기간이 바뀌었으면(다른 기기에서 재계약) 그 위에 또 얹지 않는다
        if (contractEnd(fresh.contract) !== oldEnd) return null
        const next = withRenewDeal(fresh, deal, today)
        if (next === fresh) return null
        before = fresh
        return next
      })
      onSaved(saved)
      const was = before as ClientOpsRecord | null
      if (!was) {
        showToast('그 사이 계약 기간이 바뀌었어요 — 저장하지 않았어요. 계약 칸을 확인해 주세요')
        onClose()
        return
      }
      showToast(`${record.companyName} — 재계약을 적었습니다(${end}까지)`, {
        label: '되돌리기',
        onClick: () => {
          void (async () => {
            try {
              onSaved(await editClient(workspaceId, record.id, (now) => undoEdits(was, saved, now)))
              showToast('되돌렸어요 — 재계약하기 전으로')
            } catch (cause) {
              showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요'))
            }
          })()
        },
      })
      ;(onDone ?? onClose)()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했습니다. 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <BottomSheet
      title={`재계약 — ${record.companyName}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" data-testid="renew-save" disabled={!ok || busy || noPrice} onClick={() => void save()}>
            {busy ? '저장 중…' : '저장'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="renew-sheet">
        <p className="t-body break-keep text-slate-800">
          새 계약은 <strong className="tabular-nums">{from}</strong>부터예요. 언제까지인가요?
        </p>
        {offer && <p className="t-sub break-keep text-slate-600" data-testid="renew-from-offer">만들어 둔 재계약 제안서대로 채웠어요 — 다르면 고쳐 주세요.</p>}
        <div className="flex flex-wrap gap-1.5">
          {[1, 2].map((n) => {
            const v = endAfterYears(from, n)
            return (
              <button
                key={n}
                type="button"
                aria-pressed={end === v}
                data-testid="renew-years"
                data-years={n}
                onClick={() => setEnd(v)}
                className={`tap t-sub min-h-10 rounded-full border px-3.5 font-semibold ${end === v ? 'border-brand-600 bg-white text-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                {end === v && <Check aria-hidden="true" className="mr-1 inline size-4 align-[-3px]" />}
                {n}년
              </button>
            )
          })}
        </div>
        <label className="block">
          <span className="t-sub font-medium text-slate-700">새 계약 끝나는 날</span>
          <DayInput aria-label="새 계약 끝나는 날" value={end} min={from} onDay={setEnd} className="t-body mt-1 h-12 w-full rounded-(--radius-control) border border-slate-300 px-3 tabular-nums focus:border-brand-500 focus:outline-none" data-testid="renew-end" />
        </label>
        {!ok && end !== '' && <p className="t-sub break-keep text-danger-700">앞 계약이 끝난 날({oldEnd})보다 뒤여야 해요.</p>}
        {monthly.map((m) => {
          const id = m.series.id
          const on = isOn(m)
          const now = m.series.lastAmount
          const won = priceOf(m)
          return (
            <div key={id} className="flex flex-col gap-1.5" data-testid="renew-monthly" data-count={m.count} data-from={m.from}>
              <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5">
                <input type="checkbox" checked={on} onChange={(e) => setFlip((f) => ({ ...f, [id]: e.target.checked }))} className="size-5 shrink-0 accent-brand-600" />
                <span className="t-sub break-keep text-slate-800">
                  {m.series.name} {EVERY_WORD[m.series.every]}{m.series.every === 1 ? ` ${dayWord(m.series.day)}` : ''} {priceText(won)} — {moreText(m)}
                  {m.series.agentFee > 0 && ` · 영업자 ${m.series.agentName ? `${m.series.agentName} ` : ''}몫 ${m.series.every === 1 ? '달마다' : '받을 때마다'} ${formatKrwCompact(m.series.agentFee)}도 같이`}
                </span>
              </label>
              {!on && m.stopped && <p className="t-sub pl-7 break-keep text-slate-600">{monthKo(m.series.lastYm, m.series)}까지만 받기로 했던 돈이에요 — 다시 받으려면 켜 주세요.</p>}
              {on && (
                <label className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-7">
                  <span className="t-sub shrink-0 text-slate-600">{m.series.every === 1 ? '한 달' : '한 번'}</span>
                  <WonInput value={won} onValue={(v) => setPrice((p) => ({ ...p, [id]: v }))} inputMode="text" aria-label={`${m.series.name} ${m.series.every === 1 ? '한 달' : '한 번'} 금액`} className={`${field} max-w-44 flex-1`} data-testid="renew-price" />
                  {won !== now && (
                    <span className="t-sub break-keep text-slate-600">
                      지금은 {priceText(now)}
                      {(won ?? 0) > 0 && ` · ${monthKo(startOf(m), m.series)}부터 바뀌어요`}
                    </span>
                  )}
                </label>
              )}
            </div>
          )
        })}
        {once.map((x) => (
          <div key={x.id} className="flex flex-col gap-1.5" data-testid="renew-once">
            <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5">
              <input type="checkbox" checked={x.on} onChange={(e) => setOnce((l) => l.map((y) => (y.id === x.id ? { ...y, on: e.target.checked } : y)))} className="size-5 shrink-0 accent-brand-600" />
              <span className="t-sub min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">
                {x.name} {priceText(x.amount)} — 받을 돈에 넣기
              </span>
            </label>
            {x.on && (
              <div className="flex flex-wrap items-center gap-2 pl-7">
                <WonInput value={x.amount} onValue={(v) => setOnce((l) => l.map((y) => (y.id === x.id ? { ...y, amount: v } : y)))} inputMode="text" placeholder="금액" aria-label={`${x.name} 금액`} className={`${field} max-w-44 flex-1`} data-testid="renew-once-price" />
                <label className="flex flex-[1_1_11rem] items-center gap-2.5">
                  <span className="t-sub shrink-0 text-slate-600">받을 날</span>
                  <DayInput value={x.due} onDay={(d) => setOnce((l) => l.map((y) => (y.id === x.id ? { ...y, due: d } : y)))} aria-label={`${x.name} 받을 날`} className={`${field} max-w-48 flex-1`} data-testid="renew-once-due" />
                </label>
              </div>
            )}
          </div>
        ))}
        {noPrice && <p className="t-sub break-keep text-danger-700">금액을 적거나, 이번에 넣지 않을 것은 꺼 주세요.</p>}
        <p className="t-meta break-keep text-slate-500">저장하면 계약 칸 · 받을 돈 · 활동 기록에 적히고, 이 줄은 목록에서 빠져요.</p>
      </div>
    </BottomSheet>,
    document.body,
  )
}
