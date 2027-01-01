/**
 * 올해 중진공 공고에 내 업체를 대어 본 목록 — 어느 업체에 먼저 연락할지.
 * 판정은 진단 화면 · 맞춤 추천 카드와 같은 함수(`judgeKosme`) · 같은 입력(`policyInputOf`). 순수 함수.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { buildProfile } from '../tools/policyFunding/engine/knowledgeEngine'
import { judgeKosme, kosmeOfficesOf, kosmeRoundShort, type KosmeJudgement } from '../tools/policyFunding/kosme/judge'
import { kosmeHistory } from '../tools/policyFunding/kosme/history'
import { clientFacts } from '../tools/shared/clientPrefill'
import { koCompare } from '../lib/koCompare'
import { policyInputOf } from './policyInputOf'
import { policyOngoing } from './policyOngoing'

export interface KosmeClientRow {
  client: ClientOpsRecord
  judgement: KosmeJudgement
  offices: string[]
  /** 첫 신청 날(짧게) — 지났거나 주소를 모르면 '' */
  round: string
  /** 지난해 떨어졌지만 올해 다시 낼 수 있음 */
  again: string
  /** 6개월이 안 됨 · 세 번 이상 받음 */
  wait: string
  /** 이미 심사 중 · 나온 지 1년 안 */
  busy: string
}

export interface KosmeClientList {
  /** 신청할 자금이 보이는 곳(진행 중인 곳은 뺌) — 지난해 떨어진 곳 먼저 */
  open: KosmeClientRow[]
  check: KosmeClientRow[]
  closed: KosmeClientRow[]
  /** 업종 · 설립일을 몰라 못 본 곳 */
  unknown: ClientOpsRecord[]
  /** 이미 정책자금을 진행 중이거나 받은 지 1년 안인 곳 */
  busy: KosmeClientRow[]
}

export function kosmeClients(clients: readonly ClientOpsRecord[], today: string): KosmeClientList {
  const out: KosmeClientList = { open: [], check: [], closed: [], unknown: [], busy: [] }
  const day = new Date(`${today}T00:00:00`)
  for (const client of clients) {
    if (client.archivedAt !== null || client.status === 'completed') continue
    const facts = clientFacts(client, day)
    const got = policyInputOf(client, facts, today)
    if (got.core.length) {
      out.unknown.push(client)
      continue
    }
    const judgement = judgeKosme(buildProfile(got.input))
    const past = kosmeHistory(client, today)
    const now = policyOngoing(client, today)
    const row: KosmeClientRow = { client, judgement, offices: kosmeOfficesOf(facts.address), round: kosmeRoundShort(facts.address, today), again: past.again, wait: past.check, busy: now?.text ?? '' }
    if (judgement.state === 'closed') out.closed.push(row)
    else if (now) out.busy.push(row)
    else if (judgement.state === 'check' || row.wait) out.check.push(row)
    else out.open.push(row)
  }
  const by = (a: KosmeClientRow, b: KosmeClientRow) => Number(!a.again) - Number(!b.again) || koCompare(a.client.companyName, b.client.companyName)
  for (const k of ['open', 'check', 'closed', 'busy'] as const) out[k].sort(by)
  out.unknown.sort((a, b) => koCompare(a.companyName, b.companyName))
  return out
}
