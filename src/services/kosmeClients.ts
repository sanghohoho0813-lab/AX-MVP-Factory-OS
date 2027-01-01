/**
 * 올해 중진공 · 소상공인 공고에 내 업체를 대어 본 목록 — 어느 업체에 먼저 연락할지.
 * 판정은 진단 화면 · 맞춤 추천 카드와 같은 함수(`judgeKosme` · `judgeSemas`) · 같은 입력(`policyInputOf`). 순수 함수.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { buildProfile } from '../tools/policyFunding/engine/knowledgeEngine'
import { judgeKosme, kosmeOfficesOf, kosmeRoundShort } from '../tools/policyFunding/kosme/judge'
import { judgeSemas, semasFirstOpen, semasOfficesOf, semasWait } from '../tools/policyFunding/semas/judge'
import { kosmeHistory } from '../tools/policyFunding/kosme/history'
import { clientFacts } from '../tools/shared/clientPrefill'
import { koCompare } from '../lib/koCompare'
import { policyInputOf } from './policyInputOf'
import { policyOngoing } from './policyOngoing'

/** 어느 기관 공고로 보나 — 중진공 · 소상공인(소진공) */
export type NoticeOrg = 'kosme' | 'semas'

/** 두 공고의 판정이 같이 갖는 꼴(목록 · 말에서 쓰는 것만) */
export interface NoticeJudgement {
  state: 'open' | 'check' | 'closed' | 'none'
  line: string
  stops: { rule: string; text: string }[]
  checks: string[]
  fits: { fund: { key: string; name: string }; state: 'fit' | 'maybe'; why: string }[]
}

export interface KosmeClientRow {
  client: ClientOpsRecord
  judgement: NoticeJudgement
  offices: string[]
  /** 먼저 말할 자금 이름(첫 신청 날 `round` 이 가리키는 그 자금) — 맞는 자금이 없으면 '' */
  fund: string
  /** 그 자금의 열쇠(신청 준비를 걸 때) — 없으면 '' */
  fundKey: string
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
  /** 소상공인 자금에서만 — 직원이 많아 소상공인이 아닌 곳의 수 */
  other: number
}

export function kosmeClients(clients: readonly ClientOpsRecord[], today: string, org: NoticeOrg = 'kosme'): KosmeClientList {
  const out: KosmeClientList = { open: [], check: [], closed: [], unknown: [], busy: [], other: 0 }
  const day = new Date(`${today}T00:00:00`)
  for (const client of clients) {
    if (client.archivedAt !== null || client.status === 'completed') continue
    const facts = clientFacts(client, day)
    const got = policyInputOf(client, facts, today)
    if (got.core.length) {
      out.unknown.push(client)
      continue
    }
    const now = policyOngoing(client, today)
    let row: KosmeClientRow
    if (org === 'semas') {
      const judgement = judgeSemas(buildProfile(got.input))
      if (judgement.state === 'none') {
        out.other += 1
        continue
      }
      const first = semasFirstOpen(judgement, today)
      row = { client, judgement, offices: semasOfficesOf(facts.address), fund: first?.fund.name ?? '', fundKey: first?.fund.key ?? '', round: first?.when ?? '', again: '', wait: semasWait(client, today), busy: now?.text ?? '' }
    } else {
      const past = kosmeHistory(client, today)
      const kosme = judgeKosme(buildProfile(got.input))
      const fit = kosme.fits.find((f) => f.state === 'fit')?.fund
      row = { client, judgement: kosme, offices: kosmeOfficesOf(facts.address), fund: fit?.name.replace(/\(.*\)$/, '') ?? '', fundKey: fit?.key ?? '', round: kosmeRoundShort(facts.address, today), again: past.again, wait: past.check, busy: now?.text ?? '' }
    }
    const judgement = row.judgement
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
