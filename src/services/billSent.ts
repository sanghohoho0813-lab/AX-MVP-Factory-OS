/** D-1124 견적서 · 청구서를 뽑은 · 보낸 표시 — 활동 기록 한 줄 · 입금 안내와 같은 [보냈어요] */
import type { ClientOpsRecord } from '../types/clientOps'
import type { BillDoc } from './billPaper'
import { withActivity } from './clientOpsActivity'
import { formatKrwCompact } from '../lib/format'
import { outboundNotices, type OutboundNotice } from './outbound'

const sumText = (d: BillDoc) => (d.sums.length ? formatKrwCompact(d.sums[0].total) : '금액 협의')

/** 종이 하나에 한 줄(인쇄하고 또 복사해도) — 같은 번호가 있으면 그대로. sent = 청구서를 보냈다고 누름. 종이를 뽑은 것은 연락한 것이 아니라 '보낸 안내' 로 적지 않는다 */
export function withBillMade(record: ClientOpsRecord, d: BillDoc, at: string, sent = false): ClientOpsRecord | null {
  const tail = `${d.title} ${d.no} · ${sumText(d)}${sent ? ' · 보냄' : ''}`
  if (record.activity.some((a) => a.text === tail)) return null
  return withActivity(record, 'sales', tail, null, at)
}

/** 이 돈들을 지금 안내할 때면 그 안내들 — [보냈어요] 를 누르면 같이 보낸 것이 된다(고객에게 같은 말을 또 하지 않게) */
export function billNotices(record: ClientOpsRecord, feeIds: readonly string[], today: string, sender: string, bank: string): OutboundNotice[] {
  const has = new Set(feeIds)
  return outboundNotices([record], today, sender, [record], null, bank).filter((n) => n.kind === 'fee' && n.mark.type === 'notice' && feeIdsOf(n).some((id) => has.has(id)))
}
const feeIdsOf = (n: OutboundNotice): string[] => (n.mark.type === 'notice' ? [n.mark.id, ...(n.mark.more?.ids ?? [])].flatMap((id) => /^fee:([^@]+)/.exec(id)?.[1] ?? []) : [])
