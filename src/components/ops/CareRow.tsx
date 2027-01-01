/**
 * 계약 고객 한 곳을 챙기는 줄 — 안부 · 1주년 · 재계약(D-155 · D-684). 오늘 화면 '안부 챙길 계약 고객' 과 업체 화면 '지금 할 것 › 계약 끝'(D-1013)이 같은 줄을 쓴다.
 * 저장은 `editClient`(누른 순간 저장된 기록 위에 고침만) — 화면이 들고 있던 옛 기록으로 되덮지 않는다.
 */
import { SmsButton } from './SmsButton'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { CalendarRange, Check, Copy, FileText, RefreshCcw } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { careLeftText, careMessage, careSnoozeUntil, withCareContactFor, withCareSnooze, type CareItem } from '../../services/clientCare'
import { dayWord, renewalMonthly, withMonthlyMore } from '../../services/monthlyFee'
import { formatKrwCompact } from '../../lib/format'
import { addDay, contractEnd, endAfterYears, renewalDefaultEnd, renewalYears, withRenewal } from '../../services/contractRenewal'
import { editClient } from '../../services/clientOpsService'
import type { SubsidyBook } from '../../services/subsidyIncome'
import { errorText } from '../../lib/errorText'
import { BottomSheet } from '../ui/primitives'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import { Button } from '../ui/Button'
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
        {it.reason === 'renewal' && (
          <Button size="sm" variant="primary" data-testid="care-renewed" data-guide="fn-care-renewed" disabled={busy} onClick={() => setRenewing(true)}>
            <RefreshCcw aria-hidden="true" className="size-4" /> 재계약했어요
          </Button>
        )}
        <Button
          size="sm"
          variant={it.reason === 'renewal' ? 'secondary' : 'primary'}
          data-testid="care-contacted"
          disabled={busy}
          onClick={() =>
            void save(
              (r) => withCareContactFor(r, it, today),
              it.reason === 'renewal' ? `${it.companyName} — 연락한 것으로 적었습니다. 7일 뒤 다시 보여 드려요` : `${it.companyName} — 오늘 연락한 것으로 적었습니다`,
            )
          }
        >
          <Check aria-hidden="true" className="size-4" /> 연락했어요
        </Button>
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
      </div>
      {renewing &&
        createPortal(
          <RenewSheet
            record={rec}
            busy={busy}
            onClose={() => setRenewing(false)}
            today={today}
            onSave={async (newEnd, monthly) => {
              // D-1019 고른 매달 돈은 새 계약 끝까지 이어 넣는다 — 누른 순간의 기록으로 다시 센다(두 번 눌러도 한 벌)
              const change = (r: ClientOpsRecord) => renewalMonthly(r, newEnd, today).filter((m) => monthly.includes(m.series.id)).reduce((x, m) => withMonthlyMore(x, m.series.id, m.count, today), withRenewal(r, newEnd, today))
              if (await save(change, `${it.companyName} — 재계약을 적었습니다(${newEnd}까지)`)) setRenewing(false)
            }}
          />,
          document.body,
        )}
    </li>
  )
}

/** D-684 [재계약했어요] — 새 계약 끝나는 날 고르기(지금 기간과 같은 햇수가 먼저) → 저장하면 계약 칸 · 활동 기록 · 오늘 연락함 */
function RenewSheet({ record, today, busy, onClose, onSave }: { record: ClientOpsRecord; today: string; busy: boolean; onClose: () => void; onSave: (newEnd: string, monthly: string[]) => void | Promise<void> }) {
  const oldEnd = contractEnd(record.contract)
  const from = oldEnd ? addDay(oldEnd, 1) : ''
  const [end, setEnd] = useState(() => renewalDefaultEnd(record.contract, renewalYears(record.contract)))
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(end) && !!oldEnd && end > oldEnd
  // D-1019 매달 받는 돈 — 새 계약 끝까지 이어 넣을지(금액은 그대로 · 바뀌었으면 수금 탭에서)
  const monthly = ok ? renewalMonthly(record, end, today) : []
  const [off, setOff] = useState<string[]>([])
  return (
    <BottomSheet
      title={`재계약 — ${record.companyName}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" data-testid="renew-save" disabled={!ok || busy} onClick={() => void onSave(end, monthly.map((m) => m.series.id).filter((id) => !off.includes(id)))}>
            {busy ? '저장 중…' : '저장'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="renew-sheet">
        <p className="t-body break-keep text-slate-800">
          새 계약은 <strong className="tabular-nums">{from}</strong>부터예요. 언제까지인가요?
        </p>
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
          <input type="date" aria-label="새 계약 끝나는 날" value={end} min={from} onChange={(e) => setEnd(e.target.value)} className="t-body mt-1 h-12 w-full rounded-(--radius-control) border border-slate-300 px-3" />
        </label>
        {!ok && end !== '' && <p className="t-sub break-keep text-danger-700">앞 계약이 끝난 날({oldEnd})보다 뒤여야 해요.</p>}
        {monthly.map((m) => (
          <label key={m.series.id} className="tap flex min-h-11 cursor-pointer items-center gap-2.5" data-testid="renew-monthly">
            <input type="checkbox" checked={!off.includes(m.series.id)} onChange={(e) => setOff((l) => (e.target.checked ? l.filter((x) => x !== m.series.id) : [...l, m.series.id]))} className="size-5 shrink-0 accent-brand-600" />
            <span className="t-sub break-keep text-slate-800">
              {m.series.name} 매달 {dayWord(m.series.day)} {formatKrwCompact(m.series.lastAmount)} — {m.count}번 이어 받기
              {m.series.agentFee > 0 && ` · 영업자 ${m.series.agentName ? `${m.series.agentName} ` : ''}몫 달마다 ${formatKrwCompact(m.series.agentFee)}도 같이`}
            </span>
          </label>
        ))}
        <p className="t-meta break-keep text-slate-500">저장하면 계약 칸 · 활동 기록에 적히고, 이 줄은 목록에서 빠져요. 금액이 바뀌었으면 업체 › 계약에서 고쳐 주세요.</p>
      </div>
    </BottomSheet>
  )
}
