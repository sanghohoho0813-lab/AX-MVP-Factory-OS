/**
 * 제안을 업체 기록에 저장하는 한 길 — 상품 · 제안 화면(salesOffer)과 제안서 한 장(offerSheet · D-1012)이 같이 쓴다.
 * 상품표 없이 저장만 하는 화면이 상품표까지 받지 않게 따로 둔다. 순수 함수(저장은 clientOpsService).
 */
import type { ClientOpsRecord, SalesProposal } from '../types/clientOps'
import { emptySales } from '../types/clientOps'
import { localDateOf } from '../lib/appClock'
import { withActivity } from './clientOpsActivity'
import { freshStop, salesStageOf, stoppedAt } from './salesPipeline'

/** 제안한 것(상품 · 할 일)이 바뀐 저장의 꼬리 — 금액만 고친 것과 가른다(언제부터 답을 기다리는지 recontact 가 읽는다) */
export const OFFER_CHANGED = '제안 내용 바꿈'
const SAVED = '제안 저장 — '

/**
 * 멈춘 뒤에 제안의 내용(일의 수 · 금액)을 바꿔 저장했나 — 제안 상태만 '보류' 로 고친 저장은 새로 내민 것이 아니다.
 * 멈춘 때는 그 칸으로 옮긴 때로 본다(까닭 메모를 나중에 고쳐도 그대로).
 */
const lightened = (record: ClientOpsRecord, p: SalesProposal, whyAt: string): boolean => {
  const from = stoppedAt(record) || whyAt
  if (!from) return false
  const saves = record.activity.filter((a) => a.text.startsWith(SAVED)).sort((a, b) => a.at.localeCompare(b.at))
  const body = (text: string): string => text.slice(SAVED.length).split(' · ').slice(1).filter((x) => x !== OFFER_CHANGED).join(' · ')
  const after = saves.filter((a) => a.at > from)
  const before = saves.filter((a) => a.at <= from).at(-1)
  const last = after.at(-1)
  if (last && before) return body(last.text) !== body(before.text)
  // 견줄 지난 저장이 없으면(예전 활동 기록이 밀려났으면) 저장한 날로 — 상태를 보류로만 둔 것은 아니다
  if (last) return p.status !== '보류'
  return p.at > localDateOf(from) && p.status !== '보류'
}

/** D-1119 비용이 부담돼 멈춘 곳에 작게 다시 내밀 수 있나 — 꼭 해 드릴 일을 둘 넘게 적은 제안서가 있을 때(계약까지 끝난 것은 아니다) */
export const canLighten = (record: ClientOpsRecord): boolean => {
  const p = record.sales?.proposal
  const why = freshStop(record)
  // 멈춘 뒤에 새로 만든 제안서가 있으면 이미 작게 다시 내민 것이다
  return !!why?.picks.includes('cost') && !!p && p.status !== '계약 완료' && !lightened(record, p, why.at) && (p.lines ?? []).filter((l) => !l.opt).length > 1
}

/**
 * 제안 저장 — 고른 상품 · 합계 · 상태 · 월납. 예상 수임료(원)도 합계로 맞춘다.
 * 바뀐 것이 없으면 그대로 돌려준다.
 */
export function withProposal(
  record: ClientOpsRecord,
  next: Omit<SalesProposal, 'at'>,
  at: string = new Date().toISOString(),
): ClientOpsRecord {
  const base = record.sales ?? emptySales(salesStageOf(record), at)
  const prev = base.proposal
  const proposal: SalesProposal = { ...next, packages: [...new Set(next.packages)], at: localDateOf(at) }
  const same = prev && JSON.stringify({ ...prev, at: '' }) === JSON.stringify({ ...proposal, at: '' })
  if (same) return record
  const expectedFee = proposal.feeManwon > 0 ? proposal.feeManwon * 10_000 : base.expectedFee
  // D-122: 계약한 제안을 새 상품 제안(추가 계약)이 덮으면 지난 제안으로 옮긴다 — 예전에는 처음 계약 내용이 사라졌다
  // D-1012 제안서 한 장은 이름이 같아도 새 제안이다 — 계약한 금액이 말없이 덮이지 않게
  const archive = prev && prev.status === '계약 완료' && (prev.packages.join('|') !== proposal.packages.join('|') || (!!proposal.lines?.length && proposal.status !== '계약 완료'))
  const pastProposals = archive ? [prev, ...(base.pastProposals ?? [])].slice(0, 10) : base.pastProposals
  const out = { ...record, sales: { ...base, proposal, expectedFee, ...(pastProposals ? { pastProposals } : {}) } }
  const changed = !!prev?.packages.length && [...prev.packages].sort().join('|') !== [...proposal.packages].sort().join('|')
  const bits = [proposal.status, proposal.packages.length ? `${proposal.packages.length}개 · ${proposal.feeManwon.toLocaleString('ko-KR')}만원` : '', proposal.monthly ? `월납 ${proposal.monthly.premium.toLocaleString('ko-KR')}만원` : '', changed ? OFFER_CHANGED : '']
  return withActivity(out, 'sales', `${SAVED}${bits.filter(Boolean).join(' · ')}`, null, at)
}
