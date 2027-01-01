/**
 * D-1094 '올해 달라진 것' 가운데 정책자금 접수일을 누구에게 알리나 — 진단 화면 · 공고 목록과 같은 판정(`kosmeClients`)으로.
 *
 * 예전에는 업종 낱말만 보고 골라, 중진공에서 빠지는 건설업에는 접수일을 알리고 '회계 프로그램 개발' 은 낱말 때문에 빠졌다.
 * 이미 받았거나 심사 중인 곳 · 신청 준비 중인 곳(신청하는 날 안내가 따로 간다)에도 같은 날짜가 또 나갔다.
 *  - 막히는 곳 · 진행 중인 곳은 뺀다. 업종 · 설립일을 몰라 판정을 못 하면 예전처럼 업종 낱말로.
 * 판정 엔진을 들여오므로 글 주제 · 마케팅 화면(`yearNews`)과는 파일을 나눈다. 순수 함수.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { runningFund } from './fundApply'
import { kosmeClients, type NoticeOrg } from './kosmeClients'
import { policyOngoing } from './policyOngoing'
import { newsFor, type FundTell, type TellId } from './yearNews'

const seen = new WeakMap<ClientOpsRecord, { today: string; tell: FundTell }>()

function tells(r: ClientOpsRecord, today: string): FundTell {
  const had = seen.get(r)
  if (had?.today === today) return had.tell
  const busy = policyOngoing(r, today) !== null
  const look = (org: NoticeOrg): boolean | null => {
    if (busy || runningFund(r, org)) return false
    // 계약이 끝난 고객도 새해 접수일은 알려 드릴 수 있다 — 목록은 진행 중인 고객만 세므로 그 표시만 벗겨서 본다
    const list = kosmeClients([{ ...r, status: r.status === 'completed' ? 'active' : r.status }], today, org)
    if (list.unknown.length) return null
    return list.open.length > 0 || list.check.some((c) => !c.wait)
  }
  const tell = { kosme: look('kosme'), semas: look('semas') }
  seen.set(r, { today, tell })
  return tell
}

/** 이 업체에 알릴 것 — 정책자금은 판정대로 */
export const newsForClient = (r: ClientOpsRecord, today: string): TellId[] => newsFor(r, today, tells(r, today))
