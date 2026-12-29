/** D-1019 받을 날이 된 돈 한 번에 확인 — 통장과 견주며 들어온 줄만 체크 → [n건 입금으로]. 규칙은 services/duePayments */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ClientOpsRecord } from '../../types/clientOps'
import { duePayments, receivePayments, undoReceive, type DuePayment } from '../../services/duePayments'
import { errorText } from '../../lib/errorText'
import { formatKrw } from '../../lib/format'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const PAGE = 20

export function ReceiveSheet({
  records,
  today,
  workspaceId,
  onSaved,
  onClose,
  onBank,
}: {
  records: readonly ClientOpsRecord[]
  today: string
  workspaceId: string | null
  onSaved: (records: ClientOpsRecord[]) => void
  onClose: () => void
  /** D-1020 통장 내역으로 저절로 맞추기 */
  onBank?: () => void
}) {
  const { showToast } = useToast()
  const rows = duePayments(records, today)
  // 처음에는 아무것도 고르지 않는다 — 안 들어온 돈이 입금으로 적히지 않게
  const [picked, setPicked] = useState<string[]>([])
  /** 입금한 날 — 받기로 한 날 그대로 / 오늘 */
  const [when, setWhen] = useState<'due' | 'today'>('due')
  /** 줄마다 다르게 고친 날 */
  const [days, setDays] = useState<Record<string, string>>({})
  const [shown, setShown] = useState(PAGE)
  const [busy, setBusy] = useState(0)
  const [error, setError] = useState('')
  const on = rows.filter((r) => picked.includes(r.key))
  const dayOf = (r: DuePayment) => days[r.key] || (when === 'today' ? today : r.dueDate)
  const toggle = (key: string) => setPicked((l) => (l.includes(key) ? l.filter((k) => k !== key) : [...l, key]))
  const all = rows.length > 0 && on.length === rows.length

  const save = async () => {
    if (busy || on.length === 0) return
    setBusy(1)
    setError('')
    const done = await receivePayments(workspaceId, on.map((r) => ({ clientId: r.clientId, clientName: r.clientName, feeId: r.feeId, amount: r.amount, on: dayOf(r) })), setBusy)
    setBusy(0)
    onSaved(done.records)
    setPicked([])
    if (done.wrote.length > 0)
      showToast(`${done.wrote.length}건 ${formatKrw(done.total)} — 입금으로 적었어요`, {
        label: '되돌리기',
        onClick: () =>
          void undoReceive(workspaceId, done)
            .then((back) => {
              onSaved(back)
              showToast('입금 확인을 되돌렸어요')
            })
            .catch((cause) => showToast(errorText(cause, '모두 되돌리지는 못했어요 — 업체 수금 탭에서 봐 주세요'))),
      })
    else if (done.already > 0 && done.failed.length === 0) showToast('그 사이 이미 입금으로 적혀 있었어요')
    if (done.failed.length > 0) setError(`${done.failed.map((f) => f.clientName).slice(0, 3).join(' · ')}${done.failed.length > 3 ? ` 등 ${done.failed.length}곳` : ''} — 저장하지 못했어요. 다시 골라 눌러 주세요.`)
    else onClose()
  }

  return (
    <BottomSheet
      title="받을 날이 된 돈"
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {error && (
            <p role="alert" className="t-sub break-keep text-danger-700" data-testid="receive-error">
              {error}
            </p>
          )}
          <Button variant="primary" className="w-full" onClick={() => void save()} disabled={busy > 0 || on.length === 0} data-testid="receive-save">
            {busy > 0 ? `적는 중 ${busy} / ${on.length}` : on.length === 0 ? '들어온 돈을 고르세요' : `${on.length}건 ${formatKrw(on.reduce((s, r) => s + r.amount, 0))} 입금으로`}
          </Button>
        </div>
      }
    >
      <fieldset disabled={busy > 0} className="flex min-w-0 flex-col gap-3" data-testid="receive-sheet">
        {rows.length === 0 ? (
          <p className="t-body break-keep text-slate-600">받을 날이 된 돈이 없어요.</p>
        ) : (
          <>
            <p className="t-sub break-keep text-slate-600">통장과 견주며 들어온 줄만 고르세요.</p>
            {onBank && (
              <button type="button" onClick={onBank} className="tap t-sub inline-flex min-h-10 items-center self-start font-semibold text-brand-700 hover:underline" data-testid="receive-bank">
                은행 엑셀이 있으면 저절로 맞춰 드려요 ›
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label className="t-sub inline-flex items-center gap-1.5 text-slate-700">
                입금한 날
                <select value={when} onChange={(e) => setWhen(e.target.value as 'due' | 'today')} className="t-sub h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2 font-semibold text-slate-900" data-testid="receive-when">
                  <option value="due">받기로 한 날</option>
                  <option value="today">오늘({md(today)})</option>
                </select>
              </label>
              <button type="button" onClick={() => setPicked(all ? [] : rows.map((r) => r.key))} className="tap t-sub ml-auto min-h-10 px-2 font-semibold text-slate-600 underline underline-offset-2" data-testid="receive-all">
                {all ? '모두 풀기' : `모두 고르기 ${rows.length}`}
              </button>
            </div>
            <ul className="-mx-1 flex flex-col divide-y divide-slate-100" data-testid="receive-list">
              {rows.slice(0, shown).map((r) => {
                const checked = picked.includes(r.key)
                return (
                  <li key={r.key} className="flex flex-col" data-testid="receive-row" data-client={r.clientId} data-fee={r.feeId}>
                    <label className="tap flex min-h-14 cursor-pointer items-center gap-3 rounded-(--radius-control) px-1 py-2 hover:bg-slate-50">
                      <input type="checkbox" checked={checked} onChange={() => toggle(r.key)} className="size-5 shrink-0 accent-brand-600" aria-label={`${r.clientName} ${r.label} 입금`} />
                      <span className="min-w-0 flex-1">
                        <span className="t-body block font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{r.clientName}</span>
                        <span className="t-sub block break-keep text-slate-600">
                          {r.label} · {md(r.dueDate)}
                          {r.late > 0 && <span className="font-semibold text-danger-700"> · {r.late}일 지남</span>}
                        </span>
                      </span>
                      <span className="t-body shrink-0 font-bold text-slate-900 tabular-nums">{formatKrw(r.amount)}</span>
                    </label>
                    {checked && (
                      <span className="flex flex-wrap items-center gap-2 pb-2 pl-9">
                        <input type="date" aria-label={`${r.clientName} ${r.label} 입금한 날`} value={dayOf(r)} max={today} onChange={(e) => setDays((d) => ({ ...d, [r.key]: e.target.value }))} className="t-sub h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-slate-900" data-testid="receive-day" />
                        <Link to={`/ops/clients/${r.clientId}?tab=fees`} onClick={onClose} className="tap t-sub inline-flex min-h-10 items-center px-1 font-semibold text-slate-600 hover:text-brand-700 hover:underline">
                          업체 수금 보기
                        </Link>
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
            {rows.length > shown && (
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className="tap t-sub min-h-11 self-center px-4 font-semibold text-brand-700" data-testid="receive-more">
                {rows.length - shown}건 더 보기
              </button>
            )}
          </>
        )}
      </fieldset>
    </BottomSheet>
  )
}
