/**
 * D-1051 잘못 적은 수금 줄 바로잡기 — 한 칸을 고치면 같이 맞아야 하는 것을 맞추는 한 곳.
 *
 * 예전에는 고친 그 칸만 바뀌었다 —
 *  - 일부 받은 금액을 300 → 350만으로 고쳐도 나머지는 250만 그대로라 고객에게 50만 원을 더 청구했다
 *  - 일부 입금을 되돌리면 두 줄로 남고, 통장에서 잘못 배운 이름도 메모에 남아 다음 내역에서 다시 그 업체로 켜졌다
 *  - 계약 금액 = 받을 돈 합계였던 계약에서 한 줄을 고치면 '아직 안 나눈 계약금액' 이라는 없는 돈이 생겼다.
 * 규칙 계산이다(AI 아님).
 */
import type { ClientOpsRecord, FeeItem } from '../types/clientOps'
import { withFee } from './clientOpsService'
import { bareFeeLabel, feeRoot } from './feeParts'
import { REST_LABEL } from './partialFee'
import { withoutPayer } from './payerNote'

const sumOf = (r: Pick<ClientOpsRecord, 'fees'>) => r.fees.reduce((n, f) => n + (f.amount ?? 0), 0)

/** 일부 받은 줄의 짝 — 아직 안 받은 '나머지' 줄(계산서를 끊었거나 금액을 모르면 건드리지 않는다) */
export function restOfPart(record: Pick<ClientOpsRecord, 'fees'>, part: FeeItem | undefined): FeeItem | null {
  if (!part?.receivedAt || !/\(일부\)$/.test(part.label.trim())) return null
  const base = `${part.id.replace(/_\d{6}$/, (m) => m.replace('_', '-'))}-rest`
  const mine = record.fees.filter((f) => f.id.startsWith(base) && /^\d*$/.test(f.id.slice(base.length)) && !f.receivedAt && !f.invoiceAt && !!f.amount && /\(나머지\)$/.test(f.label.trim()) && feeRoot(f) === feeRoot(part))
  return mine.length === 1 ? mine[0] : null
}
/** 나누기 전 이름 — 나머지를 또 나눈 줄이면 '(나머지)' 로 */
const wholeLabel = (part: FeeItem) => (part.partOf ? REST_LABEL(part.label) : bareFeeLabel(part.label))
const agentSum = (a: FeeItem, b: FeeItem): number | null => (a.agentFee === null && b.agentFee === null ? null : (a.agentFee ?? 0) + (b.agentFee ?? 0))

/** 입금 되돌리기 — 안 받은 돈으로 · 통장에서 배운 이름을 지우고 · 일부만 받은 줄이면 나머지와 한 줄로 합친다 */
export function unreceive(record: ClientOpsRecord, feeId: string): { record: ClientOpsRecord; joined: boolean } {
  const part = record.fees.find((f) => f.id === feeId)
  if (!part) return { record, joined: false }
  const note = withoutPayer(part.note ?? '')
  const rest = restOfPart(record, part)
  const next = withFee(record, feeId, {
    receivedAt: null,
    // D-1057 안 받은 돈이 되면 돌려준 기록도 뜻이 없다(확인 창이 그렇다고 알린다) — 남겨 두면 나머지 줄과 합쳐지지 않았다
    ...(part.refunds ? { refunds: undefined } : {}),
    ...(note !== (part.note ?? '') ? { note } : {}),
    ...(rest ? { label: wholeLabel(part), amount: (part.amount ?? 0) + (rest.amount as number), agentFee: agentSum(part, rest) } : {}),
  })
  return { record: rest ? { ...next, fees: next.fees.filter((f) => f.id !== rest.id) } : next, joined: !!rest }
}

export interface AmountFollow {
  record: ClientOpsRecord
  /** 같이 바꾼 나머지 금액(0 = 나머지 줄이 없어짐) */
  rest?: number
  /** 같이 바꾼 계약금액 */
  cash?: number
}

/**
 * 금액을 고친 뒤 같이 맞출 것 — record 는 이미 새 금액이 적힌 기록, was 는 고치기 전 금액.
 *  - 일부 받은 줄이면 나머지 = 원래 금액 − 받은 금액(다 받은 것이면 나머지 줄을 뺀다)
 *  - 고치기 전에 '계약금액 = 받을 돈 합계' 였으면 계약금액도 같은 만큼.
 * 바꿀 것이 없으면 null.
 */
export function followAmount(record: ClientOpsRecord, feeId: string, was: number | null): AmountFollow | null {
  const fee = record.fees.find((f) => f.id === feeId)
  if (!fee || !fee.amount || !was || fee.amount === was) return null
  const before = sumOf(record) - fee.amount + was
  const out: AmountFollow = { record }
  const rest = restOfPart(record, fee)
  if (rest) {
    const whole = was + (rest.amount as number)
    const left = Math.max(0, whole - fee.amount)
    const agent = agentSum(fee, rest)
    const share = agent === null || fee.agentPaidAt || rest.agentPaidAt ? null : left > 0 ? Math.round((agent * fee.amount) / whole) : agent
    out.record = {
      ...record,
      fees: record.fees
        .filter((f) => left > 0 || f.id !== rest.id)
        .map((f) => (f.id === fee.id ? { ...f, ...(left > 0 ? {} : { label: wholeLabel(fee) }), ...(share !== null ? { agentFee: share } : {}) } : f.id === rest.id ? { ...f, amount: left, ...(share !== null && agent !== null ? { agentFee: agent - share } : {}) } : f)),
    }
    out.rest = left
  }
  const cash = record.contract.cashAmount
  const now = sumOf(out.record)
  if (cash !== null && cash > 0 && cash === before && now !== cash) {
    out.record = { ...out.record, contract: { ...out.record.contract, cashAmount: now } }
    out.cash = now
  }
  return out.rest === undefined && out.cash === undefined ? null : out
}

/** 줄을 더 넣어 받을 돈 합계가 계약금액을 넘으면 계약금액도 합계로(매달 받는 돈을 넣을 때와 같은 규칙) */
export function withCashFloor(record: ClientOpsRecord): ClientOpsRecord {
  const cash = record.contract.cashAmount
  const now = sumOf(record)
  return cash !== null && cash > 0 && now > cash ? { ...record, contract: { ...record.contract, cashAmount: now } } : record
}
