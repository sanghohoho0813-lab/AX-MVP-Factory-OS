/** D-1029 '세금계산서 발행할 거 있어' 한 장 — 매출 · 비용 화면의 창과 같은 목록(taxInvoice) · 읽기만 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { InvoiceSettings } from '../finance/financeCore'
import { invoiceRows, invoiceSummary, invoiceWhenText, invoiceWhyText } from '../taxInvoice'
import type { CommandResult } from './types'
import { won } from './types'

/** records 가 null 이면 설정을 읽지 못한 것 — '없어요' 라고 하지 않는다 */
export function invoiceResult(records: readonly ClientOpsRecord[] | null, settings: InvoiceSettings | undefined, today: string): CommandResult {
  const base = { kind: 'money' as const, heard: ['세금계산서 발행할 것'], rows: [], aiText: '', links: [{ label: '세금계산서 챙기기 열기', path: '/money?invoice=1' }] }
  if (!records) return { ...base, ok: false, title: '세금계산서 기록을 읽지 못했어요 — 잠시 뒤 다시 물어봐 주세요' }
  if (!settings?.on) return { ...base, ok: true, title: '아직 세금계산서를 챙기지 않고 있어요 — 켜면 받은 돈마다 언제까지 발행할지 알려 드려요' }
  const rows = invoiceRows(records, settings, today)
  if (!rows.length) return { ...base, ok: true, title: '지금 발행할 세금계산서가 없어요' }
  const s = invoiceSummary(rows)
  return {
    ...base,
    ok: true,
    title: rows.every((r) => r.check) ? `세금계산서 ${s.count}건 — 이미 발행했는지 확인해 주세요` : `세금계산서 발행할 것 ${s.count}건 — ${s.when}`,
    rows: rows.slice(0, 8).map((r) => ({ label: r.clientName, value: `${r.label} ${won(r.amount)} · ${invoiceWhyText(r)} · ${invoiceWhenText(r)}`, strong: r.late > 0 })),
    notes: [...(rows.length > 8 ? [`그 밖에 ${rows.length - 8}건 — 창에서 모두 볼 수 있어요`] : []), '받은 달의 다음 달 10일까지예요(쉬는 날이면 다음 영업일) · 발행은 홈택스에서 직접'],
  }
}
