/**
 * D-1029 오늘 — 기한이 닷새 안이거나 지난 세금계산서. '받은 서류 · 보낼 안내' 와 나란한 칩(없으면 아무것도 그리지 않는다).
 * 접히는 칸 안에 두면 처음 상태에서 안 보인다 — 놓치면 늦는 일이라 맨 위 줄에 둔다.
 */
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ReceiptText } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { invoiceRows, invoiceSoon, invoiceSummary } from '../../services/taxInvoice'
import { useInvoiceSettings } from './useInvoiceSettings'

export function TodayInvoice({ clients, workspaceId, today, chip = false }: { clients: readonly ClientOpsRecord[]; workspaceId: string | null; today: string; /** 휴대폰 — 숫자 한 줄의 칩 모양 */ chip?: boolean }) {
  const [settings, , ready] = useInvoiceSettings(workspaceId, clients.length > 0)
  const s = useMemo(() => invoiceSummary(ready ? invoiceSoon(invoiceRows(clients, settings, today), today) : []), [clients, settings, ready, today])
  if (s.count === 0) return null
  const said = `세금계산서 ${s.count}건 · ${s.when}`
  if (!chip)
    return (
      <Link to="/money?invoice=1" className={`tap t-sub inline-flex shrink-0 items-center gap-1.5 font-semibold hover:underline ${s.late ? 'text-danger-700' : 'text-brand-700'}`} data-testid="today-invoice" data-guide="fn-invoice">
        <ReceiptText aria-hidden="true" className="size-4" />
        {said}
      </Link>
    )
  return (
    <Link to="/money?invoice=1" aria-label={`${said} — 눌러서 봐요`} className="tap inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-left hover:border-slate-300 hover:bg-slate-50" data-testid="today-invoice" data-guide="fn-invoice">
      <ReceiptText aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
      <span className="t-sub break-keep whitespace-nowrap text-slate-600">세금계산서</span>
      <strong className={`t-body font-bold whitespace-nowrap tabular-nums ${s.late ? 'text-danger-700' : 'text-brand-700'}`}>{s.late ? s.when : `${s.count}건 · ${s.when}`}</strong>
    </Link>
  )
}
