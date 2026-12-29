/** D-1029 '세금계산서 발행할 것 n건 · 1/11까지' 한 줄 → 창. 업체 수금 탭은 그 업체 것만(오늘 화면의 칩은 TodayInvoice) */
import { useState } from 'react'
import { ChevronRight, ReceiptText } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { InvoiceSettings } from '../../services/finance/financeCore'
import { invoiceFrom, invoiceRows, invoiceSummary } from '../../services/taxInvoice'
import { InvoiceSheet } from './InvoiceSheet'
import { useInvoiceSettings } from './useInvoiceSettings'

/** 매출 · 비용 화면의 한 줄 — 아직 안 물었으면 최근에 받은 돈이 있을 때만 묻는다 */
export function InvoiceRowButton({ records, settings, today, onOpen }: { records: readonly ClientOpsRecord[]; settings: InvoiceSettings | undefined; today: string; onOpen: () => void }) {
  const rows = invoiceRows(records, settings, today)
  const asking = !settings && invoiceRows(records, { on: true, from: invoiceFrom(today) }, today).length > 0
  if (!asking && rows.length === 0) return null
  const s = invoiceSummary(rows)
  return (
    <button type="button" onClick={onOpen} data-testid="invoice-open" data-guide="fn-invoice" className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-4 text-left hover:bg-slate-50 sm:px-5">
      <ReceiptText aria-hidden="true" className="size-5 shrink-0 text-slate-500" />
      <span className="t-body min-w-0 flex-1 font-semibold break-keep text-slate-900">
        {asking ? '세금계산서도 챙겨 드릴까요?' : `세금계산서 ${s.count}건`}
        {!asking && s.when && <span className={`t-sub ml-1.5 ${s.late ? 'text-danger-700' : 'text-slate-600'}`}>{s.when}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
    </button>
  )
}

/** 업체 수금 탭 — 이 업체에 발행할 것이 있을 때만 */
export function ClientInvoiceLine({ record, today, onSaved }: { record: ClientOpsRecord; today: string; onSaved: (r: ClientOpsRecord) => void }) {
  const maybe = record.fees.some((f) => !f.invoiceAt && !!f.amount && (!!f.receivedAt || !!f.monthly || !!f.serviceKey || !!f.conditionMetAt || !!f.conditionKind))
  const [settings, setSettings, ready] = useInvoiceSettings(record.workspaceId, maybe)
  const [open, setOpen] = useState(false)
  const rows = ready ? invoiceRows([record], settings, today) : []
  if (!open && rows.length === 0) return null
  return (
    <>
      <InvoiceRowButton records={[record]} settings={settings} today={today} onOpen={() => setOpen(true)} />
      {open && <InvoiceSheet records={[record]} settings={settings} today={today} workspaceId={record.workspaceId} onSettings={setSettings} onSaved={(l) => l.forEach(onSaved)} onClose={() => setOpen(false)} />}
    </>
  )
}
