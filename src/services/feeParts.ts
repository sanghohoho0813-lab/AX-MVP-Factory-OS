/**
 * D-1039 나눠 받은 돈 — '일부' 받은 줄과 '나머지' 줄이 원래 한 돈이었다는 것을 읽는 한 곳.
 *
 * 나머지 줄에는 원래 줄의 열쇠(partOf)가 적혀 있다. 그 열쇠로 묶어 읽지 않으면
 *  - 계약 첫 안내의 합계에서 나머지가 빠지고, 방금 청구한 돈을 처음 청구하듯 또 보낸다
 *  - 매달 받는 돈을 이어 받을 때 '일부 받은 금액' 이 새 월 금액이 된다
 *  - 다시 계약할 때 같은 돈이 한 번 더 들어가고, 지원금이 들어와도 나머지 성공보수가 '조건 대기' 로 남는다.
 */
import type { FeeItem } from '../types/clientOps'
import { sayName } from './sayName'

/** 이름 뒤에 붙인 우리 표시 — 고객 글 · 견주기에서는 뺀다 */
export const bareFeeLabel = (label: string): string => label.replace(/\s*\((?:일부|나머지)\)$/, '').trim()
export const isPartLabel = (label: string): boolean => /\((?:일부|나머지)\)$/.test(label.trim())

/** 고객에게 쓰는 이름 — '잔금 (나머지)' 는 '남은 잔금' · 같이 적은 우리끼리 메모('성공보수 (김영업 20%)')는 뗀다(D-1059) */
export const feeSayName = (label: string): string => {
  const name = sayName(bareFeeLabel(label))
  return name && /\(나머지\)$/.test(label.trim()) ? `남은 ${name}` : name
}

/** 원래 돈의 열쇠 */
export const feeRoot = (f: Pick<FeeItem, 'id' | 'partOf'>): string => f.partOf || f.id

/** 같은 돈에서 나뉜 줄들(나눈 적 없으면 그 줄 하나) — id 는 원래 줄 · 나머지 줄 어느 쪽이어도 된다 */
export function feeFamily(fees: readonly FeeItem[] | undefined, id: string | undefined): FeeItem[] {
  if (!id) return []
  const hit = (fees ?? []).find((f) => f.id === id)
  const root = hit ? feeRoot(hit) : id
  return (fees ?? []).filter((f) => feeRoot(f) === root)
}

/** 나누기 전 금액 — 하나라도 금액을 모르면 null */
export function familyAmount(family: readonly FeeItem[]): number | null {
  return family.length && family.every((f) => typeof f.amount === 'number') ? family.reduce((n, f) => n + (f.amount as number), 0) : null
}

/** 일부만 받은 뒤 나머지 줄을 지운 돈(깎아 준 것) — 남은 줄의 금액은 원래 금액이 아니다 */
export const lostRest = (family: readonly FeeItem[]): boolean => family.some((f) => /\(일부\)$/.test(f.label.trim())) && !family.some((f) => /\(나머지\)$/.test(f.label.trim()))

/** 화면에 하나만 보일 때 — 아직 안 받은 줄 먼저(없으면 받은 줄) */
export const openFirst = (family: readonly FeeItem[]): FeeItem | undefined => family.find((f) => !f.receivedAt) ?? family[0]

/** 이 돈(나뉜 줄 모두)에 대해 고객에게 마지막으로 보낸 날 — 없으면 '' */
export function feeToldOn(record: { fees?: readonly FeeItem[]; notices?: Record<string, string> }, fee: FeeItem): string {
  return feeFamily(record.fees, fee.id)
    .map((f) => record.notices?.[`fee:${f.id}`] ?? '')
    .concat(record.notices?.[`fee:${feeRoot(fee)}`] ?? '')
    .reduce((a, b) => (b > a ? b : a), '')
}

/** 같은 돈의 일부를 마지막으로 받은 날 · 그 금액 — 없으면 null */
export function lastPartPaid(record: { fees?: readonly FeeItem[] }, fee: FeeItem): { on: string; amount: number } | null {
  const paid = feeFamily(record.fees, fee.id).filter((f) => f.id !== fee.id && !!f.receivedAt && (f.amount ?? 0) > 0)
  if (!paid.length) return null
  const last = paid.reduce((a, b) => ((b.receivedAt as string) > (a.receivedAt as string) ? b : a))
  return { on: last.receivedAt as string, amount: last.amount as number }
}

/**
 * 들어온 돈이 받을 돈과 맞는 까닭 — 그대로 · 부가세 더한 금액 · 사업소득세를 뗀 금액(통장 · 말이 같이 쓴다).
 * 사업소득 원천징수는 2027.1.1 지급분부터 3% → 2%(지방소득세까지 3.3% → 2.2%) — 소득세법 제129조제1항제3호 · 부칙 제16조(법률 제22151호).
 * 보험 모집 · 방문판매 · 의료보건 용역 등은 그대로 3.3% 라서 그 뒤에도 둘 다 본다.
 */
export type AmountFit = 'same' | 'vat' | 'withheld' | 'withheld22'
/** 견주는 차례 — 앞의 것이 맞으면 뒤는 보지 않는다 */
export const AMOUNT_FITS: readonly AmountFit[] = ['same', 'vat', 'withheld', 'withheld22']
export const WITHHOLD_22_FROM = '2027-01-01'
const cutOf = (due: number, rate: number) => due - Math.floor(due * rate)
/** on = 들어온 날(모르면 비움 — 그러면 두 비율을 다 본다) */
export function fitOf(paid: number, due: number, on = ''): AmountFit | null {
  if (!(due > 0)) return null
  if (paid === due) return 'same'
  if (paid === Math.round(due * 1.1)) return 'vat'
  // 소득세 3% + 지방소득세 0.3% — 원 단위 버림이 회사마다 조금 다르다
  if (due >= 10_000 && Math.abs(paid - cutOf(due, 0.033)) <= 10) return 'withheld'
  if (due >= 10_000 && (!on || on >= WITHHOLD_22_FROM) && Math.abs(paid - cutOf(due, 0.022)) <= 10) return 'withheld22'
  return null
}
