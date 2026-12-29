/**
 * 영업 신호 (D-114 4단계) — 기업컨설팅 OS 의 '영업 위험 신호' · '재접촉 명분' 규칙을 고객 관리 기록 위에서.
 *
 * 위험 신호(원본 riskSignals 5규칙, 한 업체에 하나 · 먼저 맞는 것):
 *   다음 할 일 날짜 지남 → 제안 완료 뒤 7일 후속 없음 → 견적 전달 뒤 7일 변화 없음 → 점수 70+ 인데 다음 할 일 없음 → 예상 수임료 300만+ 인데 미팅 기록 없음
 * 다시 연락할 곳은 recontact.ts 한 곳이 고른다(D-1026 — 예전 '재접촉 명분' 은 확인하지 않은 말을 고객 문구에 넣었다).
 * 순수 함수 · 규칙 계산.
 */

import { isCustomerAudience } from '../config/customerAudience'
import type { ClientOpsRecord } from '../types/clientOps'
import { apptPath } from './apptDue'
import { salesStageOf } from './salesPipeline'
import { toEngineItem } from './salesMeeting'
import { scoreLead } from './salesEngine'
import type { ProposalTopic } from './salesLibrary'

const DAY = 86_400_000

function daysSince(iso: string | undefined | null, now: Date): number | null {
  if (!iso) return null
  const t = Date.parse(iso.length === 10 ? `${iso}T00:00:00` : iso)
  return Number.isFinite(t) ? Math.floor((now.getTime() - t) / DAY) : null
}

/** 마지막으로 무슨 일이 있었던 날 — 활동 기록 맨 앞 · 미팅 기록 · 단계 옮긴 날 · 마지막 수정 중 가장 최근 */
export function lastSalesTouch(record: ClientOpsRecord): string | null {
  // 활동 기록이 없는 예전 업체는 마지막으로 고친 때(updatedAt)로 — '기록 없음' 으로 모두 오래된 곳이 되지 않게
  const cands = [record.activity[0]?.at, record.sales?.meetings?.[0]?.at, record.sales?.movedAt, record.updatedAt].filter((x): x is string => typeof x === 'string' && x !== '')
  if (cands.length === 0) return null
  const sorted = [...cands].sort()
  return sorted[sorted.length - 1]
}

export interface SalesRisk {
  record: ClientOpsRecord
  reason: string
  action: string
}

/**
 * 할 일에 맞는 화면 (D-122) — 예전에는 무엇이든 미팅 준비로 갔다.
 * 견적 · 제안 → 상품·제안, 다음 할 일 정하기 → 업체 상세(다음 약속), 연락 · 미팅 → 미팅 준비.
 */
export function salesActionPath(action: string, clientId: string): string {
  // D-617 외부 구독 고객에게는 상품·제안 화면이 없다 — 견적 · 제안 일도 그 업체 화면으로(D-1012 제안서 한 장이 바로 열린다)
  if (/견적|업무범위|제안서|검토 상황/.test(action)) return isCustomerAudience() ? `/ops/clients/${clientId}?offer=1` : `/sales/proposal?client=${clientId}`
  if (/다음 (할 일|약속) 정하기/.test(action)) return `/ops/clients/${clientId}`
  if (action === '결과 남기기') return apptPath(clientId)
  return `/sales/meeting?client=${clientId}`
}

/** 영업 위험 신호 — 계약 완료 · 이탈 · 보관은 빼고, 최대 10곳 */
export function salesRisks(records: ClientOpsRecord[], today: string, now: Date = new Date()): SalesRisk[] {
  const out: SalesRisk[] = []
  for (const r of records) {
    if (r.archivedAt !== null) continue
    const stage = salesStageOf(r)
    if (stage === 'contracted' || stage === 'lost') continue
    const p = r.sales?.proposal
    const touch = daysSince(lastSalesTouch(r), now)
    let reason = ''
    let action = ''
    if (r.nextActionDueDate && r.nextActionDueDate < today) {
      const d = daysSince(r.nextActionDueDate, new Date(`${today}T00:00:00`)) ?? 0
      reason = `다음 약속 ${d}일 지남`
      // D-1007 지난 약속은 결과부터 — 했는지 · 날짜가 바뀌었는지 · 취소됐는지를 그 업체의 약속 결과 창에서
      action = '결과 남기기'
    } else if (p?.status === '제안 완료' && (touch === null || touch >= 7)) {
      reason = '제안 완료 후 7일 이상 후속 없음'
      action = '견적 · 업무범위서 보내기'
    } else if (p?.status === '견적 전달' && (daysSince(p.at, now) ?? 99) >= 7) {
      reason = '견적 전달 후 7일 이상 변화 없음'
      action = '검토 상황 확인'
    } else if (scoreLead(toEngineItem(r, now)) >= 70 && r.nextAction.trim() === '') {
      reason = '계약 가능성 높은데 다음 할 일 없음'
      action = '다음 약속 정하기'
    } else if ((r.sales?.expectedFee ?? 0) >= 3_000_000 && (r.sales?.meetings?.length ?? 0) === 0) {
      reason = '예상 수임료 높은데 미팅 기록 없음'
      action = '1차 미팅 제안'
    }
    if (reason) out.push({ record: r, reason, action })
  }
  return out.slice(0, 10)
}

/** 제안 주제 → 연락할 고객 (원본 relatedCustomersForTopic 규칙: 관심사 · 메모/고민 낱말 · 업종) */
export function customersForTopic(records: ClientOpsRecord[], topic: ProposalTopic): ClientOpsRecord[] {
  return records.filter((r) => {
    if (r.archivedAt !== null) return false
    const st = salesStageOf(r)
    if (st === 'lost') return false
    const its = r.sales?.interests ?? []
    if (topic.cats.some((c) => its.includes(c))) return true
    const text = `${r.sales?.concern ?? ''} ${r.sales?.memo ?? ''} ${r.industry} ${r.businessCategory}`
    if (topic.kw.some((k) => text.includes(k))) return true
    return (topic.industries ?? []).some((ind) => text.includes(ind.replace('업', '')))
  })
}
