/**
 * 이 업체의 정책자금 진단 입력 — 맞춤 추천 카드 · 중진공 공고에 맞는 내 업체 목록이 같이 쓴다(진단 화면과 같은 채우기 규칙).
 * 진단 화면에서 답한 것이 있으면(이 브라우저 · 업체 기록에 붙인 것 가운데 새것) 그 답 + 업체 기록(손대지 않은 칸만), 없으면 업체 기록만.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { policyInputFromFacts } from '../tools/policyFunding/clientInput'
import { prefillPolicyInput, savedPolicyFor, type PickedPolicy } from '../tools/policyFunding/lib/clientSaved'
import { factsOnApply } from '../tools/policyFunding/lib/applyDay'
import type { DiagnosisInput } from '../tools/policyFunding/types'
import type { ClientFacts } from '../tools/shared/clientPrefill'
import { policyEvidence, type PolicyEvidence } from './policyEvidence'

export interface ClientPolicyInput {
  input: DiagnosisInput
  /** 진단 화면에서 답해 둔 것(없으면 null) */
  saved: PickedPolicy | null
  /** 업체 기록에 없는 것 — 답해 둔 것이 없을 때 판정을 못 하게 하는 것만(매출은 빼고) */
  core: string[]
  missing: string[]
  assumed: string[]
  ev: PolicyEvidence
}

export function policyInputOf(record: ClientOpsRecord, facts0: ClientFacts, today: string): ClientPolicyInput {
  const facts = factsOnApply(facts0, today)
  const { input, missing, assumed } = policyInputFromFacts(facts)
  const ev = policyEvidence(record, facts, today)
  const saved = savedPolicyFor(record)
  const mod = saved ? prefillPolicyInput(saved.input, facts, { touched: saved.touched, record, today }).next : null
  return { input: mod ?? { ...input, ...ev.input }, saved, core: mod ? [] : missing.filter((m) => m !== '매출'), missing, assumed, ev }
}
