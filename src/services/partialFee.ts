/**
 * D-1039 받을 돈을 일부만 받았을 때 — 받은 만큼만 입금으로, 나머지는 받을 돈으로 남긴다.
 *
 * 예전에는 길이 없어서 100만 원 가운데 30만 원만 들어와도 '입금 완료 100만 원' 이 되거나(말 한마디 · 입금 확인),
 * 금액을 30만으로 고친 뒤 나머지를 다시 적어야 했다.
 *  - 합계는 그대로다(받은 줄 + 나머지 줄 = 원래 금액). 영업자 몫도 같은 비율로 나누고 합은 그대로 둔다.
 *  - 받은 줄은 원래 줄의 열쇠를 지킨다(되돌리기 · 매달 받는 돈의 그 달 표시). 나머지는 새 줄 — 매달 묶음에서는 뺀다(금액 바꾸기가 나머지를 덮지 않게).
 *  - 받을 날 · 조건은 나머지 줄에 그대로 이어진다(새 날을 말했으면 그 날).
 */
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { withFee } from './clientOpsService'

const bare = (label: string) => label.replace(/\s*\((?:일부|나머지)\)$/, '').trim()
export const PART_LABEL = (label: string) => `${bare(label)} (일부)`
export const REST_LABEL = (label: string) => `${bare(label)} (나머지)`

/** 나머지 줄의 열쇠 — 같은 돈을 두 번 눌러도 두 줄이 되지 않게 원래 줄에서 만든다 */
export function restIdOf(record: Pick<ClientOpsRecord, 'fees'>, feeId: string): string {
  const base = feeId.replace(/_\d{6}$/, (m) => m.replace('_', '-'))
  for (let n = 1; ; n += 1) {
    const id = `${base}-rest${n === 1 ? '' : n}`
    if (!record.fees.some((f) => f.id === id)) return id
  }
}

/** 이 돈을 일부만 받은 것으로 적을 수 있나 — 금액을 알고 · 아직 안 받았고 · 0보다 크고 전부보다 적을 때만 */
export function canSplit(fee: Pick<FeeItem, 'amount' | 'receivedAt'> | undefined, got: number): boolean {
  return Boolean(fee && !fee.receivedAt && fee.amount && Number.isFinite(got) && got > 0 && got < fee.amount)
}

/** 일부 받음 — 못 나누는 돈이면 null(부르는 쪽이 저장하지 않는다) */
export function withPartialFee(record: ClientOpsRecord, feeId: string, got: number, day: string, restDue?: string): { record: ClientOpsRecord; restId: string; rest: number } | null {
  const fee = record.fees.find((f) => f.id === feeId)
  if (!fee || !canSplit(fee, got)) return null
  const whole = fee.amount as number
  const rest = whole - got
  const agentGot = fee.agentFee === null ? null : Math.round((fee.agentFee * got) / whole)
  const restId = restIdOf(record, feeId)
  const left: FeeItem = {
    ...fee,
    id: restId,
    label: REST_LABEL(fee.label),
    amount: rest,
    agentFee: fee.agentFee === null ? null : fee.agentFee - (agentGot as number),
    dueDate: restDue || fee.dueDate,
    receivedAt: null,
  }
  delete left.monthly
  const paid = withFee(record, feeId, { label: PART_LABEL(fee.label), amount: got, agentFee: agentGot, receivedAt: day })
  const at = paid.fees.findIndex((f) => f.id === feeId)
  return { record: { ...paid, fees: [...paid.fees.slice(0, at + 1), left, ...paid.fees.slice(at + 1)] }, restId, rest }
}

/** 되돌리기 — 나머지 줄이 그대로일 때만 한 줄로 합친다(그 사이 나머지를 받았거나 고쳤으면 null) */
export function undoPartialFee(record: ClientOpsRecord, before: FeeItem, restId: string): ClientOpsRecord | null {
  const part = record.fees.find((f) => f.id === before.id)
  const rest = record.fees.find((f) => f.id === restId)
  if (!part || !rest || rest.receivedAt || before.amount === null || (part.amount ?? 0) + (rest.amount ?? 0) !== before.amount) return null
  return { ...record, fees: record.fees.filter((f) => f.id !== restId).map((f) => (f.id === before.id ? { ...f, label: before.label, amount: before.amount, agentFee: before.agentFee, receivedAt: before.receivedAt } : f)) }
}

/**
 * 들어온 금액과 적어 둔 금액 견주기 —
 *  same 같음 · vat 부가세 10%를 더한 금액 · part 적어 둔 것보다 적음 · over 더 많음 · unknown 적어 둔 금액이 없음
 */
export type AmountSay = 'same' | 'vat' | 'part' | 'over' | 'unknown'
export function amountSay(fee: Pick<FeeItem, 'amount'>, got: number | null): AmountSay {
  if (got === null) return 'same'
  if (!fee.amount) return 'unknown'
  if (got === fee.amount) return 'same'
  if (Math.abs(got - fee.amount * 1.1) < 1) return 'vat'
  return got < fee.amount ? 'part' : 'over'
}
