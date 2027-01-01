/**
 * 계약 고객 한 곳을 챙기는 줄 — 안부 · 1주년 · 재계약(D-155 · D-684). 오늘 화면 '안부 챙길 계약 고객' 과 업체 화면 '지금 할 것 › 계약 끝'(D-1013)이 같은 줄을 쓴다.
 * 저장은 `editClient`(누른 순간 저장된 기록 위에 고침만) — 화면이 들고 있던 옛 기록으로 되덮지 않는다.
 */
import { SmsButton } from './SmsButton'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { CalendarRange, Check, ChevronRight, Copy, FileText, RefreshCcw } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { careLeftText, careMessage, careSnoozeUntil, withCareContactFor, withCareSnooze, type CareItem } from '../../services/clientCare'
import { dayWord, renewalMonthly } from '../../services/monthlyFee'
import { priceText, renewSentOn, renewShort, savedRenew, withRenewDeal, type RenewDeal } from '../../services/renewOffer'
import { formatKrwCompact } from '../../lib/format'
import { addDay, contractEnd, endAfterYears, renewalDefaultEnd, renewalYears } from '../../services/contractRenewal'
import { editClient } from '../../services/clientOpsService'
import type { SubsidyBook } from '../../services/subsidyIncome'
import { errorText } from '../../lib/errorText'
import { BottomSheet } from '../ui/primitives'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { WonInput } from '../ui/WonInput'
import { useSenderLine } from '../layout/useCurrentUser'
import { useCustomerAudience } from '../../config/customerAudience'

export function CareRow({
  item: it,
  record: rec,
  today,
  workspaceId,
  subsidy,
  showName = true,
  onSaved,
  onLeave,
}: {
  item: CareItem
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  /** D-1008 문구의 '자금 확보 …' 가 성과 보고서 숫자와 같게 — 받은 고용지원금 */
  subsidy: { books: ReadonlyMap<string, SubsidyBook>; state: 'loading' | 'ready' | 'failed' }
  /** 업체 화면 안에서는 업체 이름을 되풀이하지 않는다 */
  showName?: boolean
  onSaved: (record: ClientOpsRecord) => void
  /** 성과 보고서로 갈 때 — 업체 화면의 판을 닫는다 */
  onLeave?: () => void
}) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const customer = useCustomerAudience()
  const [busy, setBusy] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [more, setMore] = useState(false)
  const save = async (change: (r: ClientOpsRecord) => ClientOpsRecord, done: string): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    try {
      onSaved(await editClient(workspaceId, it.clientId, change))
      showToast(done)
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했습니다. 다시 눌러 주세요.'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const renewal = it.reason === 'renewal'
  const offer = savedRenew(rec)
  // 제안서를 드리기 전에는 제안서가, 드린 뒤에는 [재계약했어요] 가 먼저
  const offered = renewSentOn(rec) !== ''
  const renewedButton = (
    <Button size="sm" variant={offered ? 'primary' : 'secondary'} data-testid="care-renewed" data-guide="fn-care-renewed" disabled={busy} onClick={() => setRenewing(true)}>
      <RefreshCcw aria-hidden="true" className="size-4" /> 재계약했어요
    </Button>
  )
  const contactedButton = (
    <Button
      size="sm"
      variant={renewal ? 'secondary' : 'primary'}
      data-testid="care-contacted"
      disabled={busy}
      onClick={() =>
        void save(
          (r) => withCareContactFor(r, it, today),
          renewal ? `${it.companyName} — 연락한 것으로 적었습니다. 7일 뒤 다시 보여 드려요` : `${it.companyName} — 오늘 연락한 것으로 적었습니다`,
        )
      }
    >
      <Check aria-hidden="true" className="size-4" /> 연락했어요
    </Button>
  )
  return (
    <li className="flex flex-col gap-2 px-4 py-3" data-testid="care-row" data-reason={it.reason} data-client={it.clientId}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        {showName && (
          <Link to={`/ops/clients/${it.clientId}`} className="tap t-sub inline-flex items-center font-bold [overflow-wrap:anywhere] text-slate-900 hover:text-brand-700 hover:underline">
            {it.companyName}
          </Link>
        )}
        <span className={`t-sub min-w-0 flex-[1_1_12rem] break-keep ${it.urgent ? 'font-semibold text-warning-800' : 'text-slate-600'}`} data-testid="care-text">
          {it.text}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* D-1105 재계약은 제안서 한 장이 먼저 — 문구 · 보고서 · 일정표는 [다른 자료] 에 접어 둔다 */}
        {renewal && (
          <>
            <Link
              to={`/ops/clients/${it.clientId}?renew=1`}
              data-testid="care-offer"
              data-guide="fn-renew-offer"
              onClick={onLeave}
              className={`tap t-sub inline-flex h-10 items-center gap-1.5 rounded-(--radius-control) border px-3 font-medium ${offered ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50' : 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700'}`}
            >
              <FileText aria-hidden="true" className="size-4" /> {offer ? '재계약 제안서 보기' : '재계약 제안서'}
            </Link>
            {renewedButton}
            {contactedButton}
            <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="tap t-sub inline-flex min-h-10 items-center gap-1 px-1 font-semibold text-slate-600 hover:underline" data-testid="care-more">
              <ChevronRight aria-hidden="true" className={`size-4 ${more ? 'rotate-90' : ''}`} /> 다른 자료
            </button>
          </>
        )}
      </div>
      {offer && renewal && <p className="t-sub break-keep text-slate-600" data-testid="care-offer-line">만들어 둔 제안 — {renewShort(offer)}</p>}
      {(!renewal || more) && <div className="flex flex-wrap gap-2">
        <Button
            size="sm"
            variant="secondary"
            data-testid="care-kakao"
            // D-1008 받은 고용지원금을 읽는 동안에는 잠근다 — 누른 때에 따라 금액이 다르게 나가지 않게
            disabled={subsidy.state === 'loading'}
            onClick={async () => {
              const book = subsidy.books.get(it.clientId)
              const ok = await copyText(careMessage(rec, it, today, sender, book))
              const left = subsidy.state === 'failed' ? '받은 고용지원금은 읽지 못해 빼고 적었어요' : careLeftText(rec, it, today, book)
              showToast(ok ? `${it.companyName} ${it.reason === 'renewal' ? '재계약' : '안부'} 문구를 복사했습니다${left ? ` — ${left}` : ''}` : '복사하지 못했습니다')
            }}
          >
            <Copy aria-hidden="true" className="size-4" /> {it.reason === 'renewal' ? '재계약 문구' : '안부 카톡'}
        </Button>
        {subsidy.state !== 'loading' && <SmsButton look="sm" phone={rec.contactPhone} text={careMessage(rec, it, today, sender, subsidy.books.get(it.clientId))} name={it.companyName} testId="care-sms" />}
        {(it.reason === 'anniversary' || it.reason === 'renewal') && (
          <Link
            // D-212: 1주년 카톡이 '지난 1년' 을 말하니 보고서도 최근 12개월로 연다(예전: 올해 — 2월이면 거의 빈 종이)
            // D-684 재계약은 계약일부터(그동안 함께 한 것 전부)
            to={`/ops/clients/${it.clientId}?report=1&period=${it.reason === 'renewal' ? 'contract' : 'last12'}`}
            data-testid="care-report"
            onClick={onLeave}
            className="tap t-sub inline-flex h-10 items-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-medium text-slate-800 hover:bg-slate-50"
          >
            <FileText aria-hidden="true" className="size-4" /> 성과 보고서
          </Link>
        )}
        {/* D-1099 재계약 자리에서는 지난 1년 다음에 '앞으로 1년' — 구독 계정에는 1년 일정표가 닫혀 있다 */}
        {it.reason === 'renewal' && !customer && (
          <Link
            to={`/ops/clients/${it.clientId}?tab=smart&year=1`}
            data-testid="care-yearplan"
            onClick={onLeave}
            className="tap t-sub inline-flex h-10 items-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-medium text-slate-800 hover:bg-slate-50"
          >
            <CalendarRange aria-hidden="true" className="size-4" /> 다음 1년 일정표
          </Link>
        )}
        {!renewal && contactedButton}
        <Button
          size="sm"
          variant="ghost"
          data-testid="care-snooze"
          disabled={busy}
          onClick={() => {
            const until = careSnoozeUntil(it, today)
            void save((r) => withCareSnooze(r, until), `${it.companyName} — ${Number(until.slice(5, 7))}/${Number(until.slice(8, 10))}에 다시 보여 드립니다`)
          }}
        >
          다음에
        </Button>
      </div>}
      {renewing &&
        createPortal(
          <RenewSheet
            record={rec}
            busy={busy}
            onClose={() => setRenewing(false)}
            today={today}
            onSave={async (newEnd, monthly, once) => {
              // D-1019 고른 매달 돈은 새 계약 끝까지 이어 넣는다 — 누른 순간의 기록으로 다시 센다(두 번 눌러도 한 벌)
              // D-1105 금액이 바뀌었으면 새로 넣는 달부터 · 한 번 받는 비용은 고른 날로
              const change = (r: ClientOpsRecord) => withRenewDeal(r, { end: newEnd, monthly, once }, today)
              if (await save(change, `${it.companyName} — 재계약을 적었습니다(${newEnd}까지)`)) setRenewing(false)
            }}
          />,
          document.body,
        )}
    </li>
  )
}

/**
 * D-684 [재계약했어요] — 새 계약 끝나는 날 고르기(지금 기간과 같은 햇수가 먼저) → 저장하면 계약 칸 · 활동 기록 · 오늘 연락함.
 * D-1105 만들어 둔 재계약 제안이 있으면 그 기간 · 금액으로 열린다. 매달 금액은 여기서도 고치고, 한 번 받는 비용은 받을 날과 함께 받을 돈에 넣는다.
 */
function RenewSheet({ record, today, busy, onClose, onSave }: { record: ClientOpsRecord; today: string; busy: boolean; onClose: () => void; onSave: (newEnd: string, monthly: RenewDeal['monthly'], once: RenewDeal['once']) => void | Promise<void> }) {
  const oldEnd = contractEnd(record.contract)
  const from = oldEnd ? addDay(oldEnd, 1) : ''
  const [offer] = useState(() => savedRenew(record))
  const [end, setEnd] = useState(() => offer?.end ?? renewalDefaultEnd(record.contract, renewalYears(record.contract)))
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(end) && !!oldEnd && end > oldEnd
  // D-1019 매달 받는 돈 — 새 계약 끝까지 이어 넣을지
  const monthly = ok ? renewalMonthly(record, end, today) : []
  const [off, setOff] = useState<string[]>([])
  const [price, setPrice] = useState<Record<string, number | null>>({})
  const priceOf = (id: string, now: number): number | null => (id in price ? price[id] : (offer?.monthly.find((m) => m.id === id)?.amount || now))
  const [once, setOnce] = useState<{ id: string; name: string; amount: number; due: string; on: boolean }[]>(() => (offer?.once ?? []).filter((x) => (x.amount ?? 0) > 0).map((x) => ({ id: x.id, name: x.name, amount: x.amount ?? 0, due: from, on: true })))
  const picked = monthly.filter((m) => !off.includes(m.series.id))
  const noPrice = picked.some((m) => !((priceOf(m.series.id, m.series.lastAmount) ?? 0) > 0))
  const field = 't-body h-11 w-full rounded-(--radius-control) border border-slate-300 px-3 tabular-nums focus:border-brand-500 focus:outline-none'
  return (
    <BottomSheet
      title={`재계약 — ${record.companyName}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>취소</Button>
          <Button
            variant="primary"
            data-testid="renew-save"
            disabled={!ok || busy || noPrice}
            onClick={() =>
              void onSave(
                end,
                picked.map((m) => ({ id: m.series.id, amount: priceOf(m.series.id, m.series.lastAmount) ?? m.series.lastAmount })),
                once.filter((x) => x.on).map(({ id, name, amount, due }) => ({ id, name, amount, due })),
              )
            }
          >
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
          const on = !off.includes(id)
          const now = m.series.lastAmount
          const won = priceOf(id, now)
          return (
            <div key={id} className="flex flex-col gap-1.5" data-testid="renew-monthly">
              <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5">
                <input type="checkbox" checked={on} onChange={(e) => setOff((l) => (e.target.checked ? l.filter((x) => x !== id) : [...l, id]))} className="size-5 shrink-0 accent-brand-600" />
                <span className="t-sub break-keep text-slate-800">
                  {m.series.name} 매달 {dayWord(m.series.day)} {priceText(won)} — {m.count}번 이어 받기
                  {m.series.agentFee > 0 && ` · 영업자 ${m.series.agentName ? `${m.series.agentName} ` : ''}몫 달마다 ${formatKrwCompact(m.series.agentFee)}도 같이`}
                </span>
              </label>
              {on && (
                <label className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-7">
                  <span className="t-sub shrink-0 text-slate-600">한 달</span>
                  <WonInput value={won} onValue={(v) => setPrice((p) => ({ ...p, [id]: v }))} inputMode="text" aria-label={`${m.series.name} 한 달 금액`} className={`${field} max-w-44 flex-1`} data-testid="renew-price" />
                  {won !== now && <span className="t-sub break-keep text-slate-600">지금은 {priceText(now)}</span>}
                </label>
              )}
            </div>
          )
        })}
        {noPrice && <p className="t-sub break-keep text-danger-700">한 달 금액을 적거나, 이어 받지 않을 것은 꺼 주세요.</p>}
        {once.map((x) => (
          <div key={x.id} className="flex flex-col gap-1.5" data-testid="renew-once">
            <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5">
              <input type="checkbox" checked={x.on} onChange={(e) => setOnce((l) => l.map((y) => (y.id === x.id ? { ...y, on: e.target.checked } : y)))} className="size-5 shrink-0 accent-brand-600" />
              <span className="t-sub min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">
                {x.name} {priceText(x.amount)} — 받을 돈에 넣기
              </span>
            </label>
            {x.on && (
              <label className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-7">
                <span className="t-sub shrink-0 text-slate-600">받을 날</span>
                <DayInput value={x.due} onDay={(d) => setOnce((l) => l.map((y) => (y.id === x.id ? { ...y, due: d } : y)))} aria-label={`${x.name} 받을 날`} className={`${field} max-w-48 flex-1`} data-testid="renew-once-due" />
              </label>
            )}
          </div>
        ))}
        <p className="t-meta break-keep text-slate-500">저장하면 계약 칸 · 받을 돈 · 활동 기록에 적히고, 이 줄은 목록에서 빠져요.</p>
      </div>
    </BottomSheet>
  )
}
