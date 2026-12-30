/**
 * D-1050 돌려준 돈(환불) — 받은 돈 줄에 '언제 얼마를 돌려줬는지' 를 적고 읽는 한 곳.
 *
 * 예전에는 적을 곳이 없어 [입금 되돌리기] 를 눌렀다 — 받은 달의 매출까지 사라지고, 그 고객에게 다시 돈 달라는 안내가 떴다.
 *  - 받은 줄은 그대로 두고(그 달에 받은 것은 사실이다) 돌려준 달의 매출에서 뺀다.
 *  - 받은 금액보다 많이 돌려준 것으로는 적지 못한다 · 여러 번 나눠 돌려줄 수 있다.
 *  - 입금을 되돌리면(안 받은 돈이 되면) 돌려준 기록도 뜻이 없다 — 읽을 때 세지 않는다.
 * 규칙 계산이다(AI 아님).
 */
import type { ClientOpsRecord, FeeItem, FeeRefund } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { bareFeeLabel } from './feeParts'

const DAY = /^\d{4}-\d{2}-\d{2}$/
type Refundable = Partial<Pick<FeeItem, 'receivedAt' | 'refunds'>>

/** 저장된 값 다듬기 — 모르는 꼴은 버린다 */
export function cleanRefunds(raw: unknown): FeeRefund[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((x) => {
    const r = (x && typeof x === 'object' ? x : {}) as Partial<FeeRefund>
    if (typeof r.id !== 'string' || !r.id || typeof r.on !== 'string' || !DAY.test(r.on) || typeof r.amount !== 'number' || !Number.isFinite(r.amount) || r.amount <= 0) return []
    return [{ id: r.id.slice(0, 80), on: r.on, amount: Math.round(r.amount), ...(typeof r.invoiceAt === 'string' && /^(?:\d{4}-\d{2}-\d{2}|none)$/.test(r.invoiceAt) ? { invoiceAt: r.invoiceAt } : {}) }]
  })
}

/** 이 돈에서 돌려준 것 — 받은 돈일 때만(이른 날부터) */
export function refundsOf(fee: Refundable): FeeRefund[] {
  return fee.receivedAt && fee.refunds?.length ? [...fee.refunds].sort((a, b) => a.on.localeCompare(b.on)) : []
}
/** 돌려준 돈 합 */
export const refundedOf = (fee: Refundable): number => (fee.receivedAt && fee.refunds?.length ? fee.refunds.reduce((n, r) => n + r.amount, 0) : 0)
/** 돌려주고 남은 돈 — 금액을 모르면 null */
export const keptOf = (fee: Pick<FeeItem, 'amount'> & Refundable): number | null => (typeof fee.amount === 'number' ? Math.max(0, fee.amount - refundedOf(fee)) : null)

/** 더 돌려줄 수 있는 돈인가 — 받은 돈이고, 받은 만큼 안쪽이고, 받은 날부터 오늘까지 */
export function refundProblem(fee: (Pick<FeeItem, 'amount'> & Refundable) | undefined, amount: number, on: string, today: string): '' | 'not-received' | 'amount' | 'too-much' | 'day' {
  if (!fee?.receivedAt || !fee.amount) return 'not-received'
  if (!(amount > 0)) return 'amount'
  if (amount > (keptOf(fee) ?? 0)) return 'too-much'
  if (!DAY.test(on) || on > today || on < fee.receivedAt) return 'day'
  return ''
}

const wonText = (n: number) => `${n.toLocaleString('ko-KR')}원`
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 돌려줬다고 적는다 — 적을 수 없으면 null */
export function withRefund(record: ClientOpsRecord, feeId: string, amount: number, on: string, today: string): { record: ClientOpsRecord; refundId: string } | null {
  const fee = record.fees.find((f) => f.id === feeId)
  if (!fee || refundProblem(fee, amount, on, today)) return null
  const refund: FeeRefund = { id: `rf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`, on, amount: Math.round(amount) }
  const next = { ...record, fees: record.fees.map((f) => (f.id === feeId ? { ...f, refunds: [...(f.refunds ?? []), refund] } : f)) }
  return { record: withActivity(next, 'fee_added', `돌려줌 ${md(on)} · ${bareFeeLabel(fee.label) || '대금'} ${wonText(refund.amount)}`), refundId: refund.id }
}

/** 돌려준 기록 하나를 지운다(잘못 적었을 때) */
export function withoutRefund(record: ClientOpsRecord, feeId: string, refundId: string): ClientOpsRecord {
  const fee = record.fees.find((f) => f.id === feeId)
  const gone = fee?.refunds?.find((r) => r.id === refundId)
  if (!fee || !gone) return record
  const left = (fee.refunds ?? []).filter((r) => r.id !== refundId)
  const next = { ...record, fees: record.fees.map((f) => (f.id === feeId ? { ...f, refunds: left.length ? left : undefined } : f)) }
  return withActivity(next, 'fee_added', `돌려준 기록 지움 · ${bareFeeLabel(fee.label) || '대금'} ${wonText(gone.amount)}`)
}

/** 화면 한 줄 — '1/3에 50만원 돌려줌' 의 재료 */
export const refundDay = md
