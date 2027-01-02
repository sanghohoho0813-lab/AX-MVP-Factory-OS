/** D-1123 회사 정보 가운데 여쭤보면 되는 빈 칸이 몇 개인지 — 여쭙기 단추를 보일지만 정한다(무엇을 어떻게 여쭐지는 askFacts) */
import type { ClientOpsRecord } from '../types/clientOps'
import { readFact } from './customerFacts'

export function blankFactCount(r: ClientOpsRecord): number {
  const facts = ['establishedAt', 'businessAddress', 'employeeCount', 'revenue'].filter((k) => !readFact(r, k)?.value?.trim()).length
  return facts + (r.businessNumber?.trim() ? 0 : 1) + (`${r.businessItem ?? ''}${r.businessCategory ?? ''}${r.industry ?? ''}`.trim() ? 0 : 1)
}
