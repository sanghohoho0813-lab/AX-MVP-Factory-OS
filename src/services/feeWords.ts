/**
 * 돈 이름(계약금 · 잔금 · 성공보수 · 자문료 …) — 말로 적을 때와 수금 탭이 같은 이름표를 쓴다.
 * D-1055 말 읽는 규칙(feeCommand)과 갈라 둔다.
 */
import type { FeeItem } from '../types/clientOps'
import { keptOf } from './feeRefund'

export const FEE_WORDS: readonly [string, RegExp, FeeItem['kind'][]][] = [
  ['계약금', /계약금|착수금|선금|선수금/, ['deposit']],
  ['중도금', /중도금/, ['interim']],
  ['잔금', /잔금|잔액/, ['interim', 'success']],
  ['성공보수', /성공\s*보수|성과\s*보수|성공\s*수수료/, ['success']],
  // D-1019 매달 받는 돈 — 이름에 그 말이 있는 것만(종류로 짐작하지 않는다)
  ['자문료', /자문료|고문료|자문비/, []],
  ['기장료', /기장료|기장\s*수수료|기장비/, []],
]

/** 돌려준 돈이 어느 줄인가 — 하나로 정해질 때만(아니면 null) */
export function refundTarget(fees: readonly FeeItem[], word: string, amount: number | null): FeeItem | null {
  const got = fees.filter((f) => (keptOf(f) ?? 0) > 0 && !!f.receivedAt && (amount === null || (keptOf(f) ?? 0) >= amount))
  const byWord = word ? got.filter((f) => hasWord(f, word)) : got
  return byWord.length === 1 ? byWord[0] : null
}

export const hasWord = (fee: FeeItem, word: string): boolean => {
  const w = FEE_WORDS.find(([k]) => k === word)
  if (!w) return false
  return w[1].test(fee.label) || (!fee.monthly && !FEE_WORDS.some(([, re]) => re.test(fee.label)) && w[2].includes(fee.kind))
}
