/**
 * D-1028 이번 계약에 넣은 것(contract.start) 다루기 — 고객에게 보낼 '계약 첫 안내' 가 이것만 말한다.
 * 저장 쪽(수금 항목 넣기 · 수금 계획 · 매달 받는 돈)이 같이 쓰므로 다른 서비스를 끌어오지 않는다.
 */
import { feeRoot } from './feeParts'
import type { ClientOpsRecord, ContractStart } from '../types/clientOps'

/** 계약하고 이만큼 지나면 '첫 안내' 는 더 띄우지 않는다(늦은 첫 안내는 어색하다) */
export const START_KEEP_DAYS = 7

export const dayGap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** 아직 안 보낸 첫 안내(이레 안)인가 */
export function openStart(record: ClientOpsRecord, on: string): ContractStart | null {
  const s = record.contract?.start
  if (!s || record.notices?.[`start:${s.id}`]) return null
  const gap = dayGap(s.on, on)
  return gap >= 0 && gap <= START_KEEP_DAYS ? s : null
}

/** 첫 안내를 보낸 날 — 이 돈을 그 글이 말했으면(아니면 '') */
export function startSentOn(record: ClientOpsRecord, feeId: string): string {
  const s = record.contract?.start
  const fee = record.fees?.find((f) => f.id === feeId)
  return s && s.fees.includes(fee ? feeRoot(fee) : feeId) ? (record.notices?.[`start:${s.id}`] ?? '') : ''
}

/** 계약 창을 닫은 뒤 수금 탭에서 나누거나 더한 돈 — 첫 안내를 아직 안 보냈으면 그 글에도 들어간다(빠진 채로 '합계' 를 말하지 않게) */
export function withStartFees(record: ClientOpsRecord, on: string, more: { fees?: readonly string[]; monthly?: readonly string[] }): ClientOpsRecord {
  const s = openStart(record, on)
  if (!s) return record
  const both = (a: readonly string[], b: readonly string[] = []) => [...new Set([...a, ...b])]
  return { ...record, contract: { ...record.contract, start: { ...s, fees: both(s.fees, more.fees), monthly: both(s.monthly, more.monthly) } } }
}
