/**
 * 성장관리 센터의 실사용 흐름(2단계) — 저장하지 않는 순수 계산만.
 *
 *  1. 중앙 공고(grant_notices 줄) → 지원사업 화면과 같은 공고 모양(GrantNotice) — 같은 다듬기(noticesFromFeed)를 그대로 지난다.
 *  2. 공고 하나 → 맞는 업체 — 추천 엔진(growthCandidates)의 '맞춤 지원사업' 후보만(판정을 새로 만들지 않는다 · D-618).
 *  3. 업체 한 곳의 시기 일정 — 같은 엔진의 공고 밖 후보(가결산 · 경정청구 · 인증 만료 · 정책자금 시기 …)를 날짜 순으로 + 받을 자료.
 *  4. 고른 업체 · 고친 고객 글 → 일괄 발행 한 줄(growth_items_publish_batch) — 고객 글은 80 · 200자 · 내부 근거는 internal_note 에만.
 *
 * 규칙 계산이다(AI · LLM 호출 0). 고객에게 갈 글에 금액 · 기관 전략 · 승인 가능성을 넣지 않는다(엔진 원칙 그대로).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { GrantNotice } from '../grants/grantMatch'
import { noticesFromFeed, type FeedRaw } from '../grants/grantFeed'
import { CANDIDATE_KIND_LABEL, candidateRow, growthCandidates, type GrowthCandidate, type InfoAsk } from './engine'

/** 중앙 공고 한 줄(센터가 읽는 칸) */
export interface CentralNoticeRow {
  id: string
  source_id: string
  title: string
  agency?: string | null
  executor?: string | null
  period_text?: string | null
  category?: string | null
  target?: string | null
  summary?: string | null
  url?: string | null
  hashtags?: string | null
  posted_at?: string | null
  apply_end?: string | null
}

/** 중앙 공고 → 기업마당 원래 칸 이름(수집기가 저장할 때 쓴 것과 같은 짝) */
export function centralRaw(r: CentralNoticeRow): FeedRaw {
  return {
    pblancId: r.source_id,
    pblancNm: r.title,
    jrsdInsttNm: r.agency ?? '',
    excInsttNm: r.executor ?? '',
    reqstBeginEndDe: r.period_text ?? '',
    pldirSportRealmLclasCodeNm: r.category ?? '',
    trgetNm: r.target ?? '',
    bsnsSumryCn: r.summary ?? '',
    pblancUrl: r.url ?? '',
    hashtags: r.hashtags ?? '',
    creatPnttm: r.posted_at ?? '',
  }
}

/** 중앙 공고들 → 지원사업 공고 모양 + 공고 번호 → 중앙 id */
export function centralNotices(rows: readonly CentralNoticeRow[], at: string): { notices: GrantNotice[]; centralIdOf: (n: GrantNotice) => string | null } {
  const notices = noticesFromFeed(rows.map(centralRaw), at)
  const byExt = new Map(rows.map((r) => [r.source_id, r.id]))
  return { notices, centralIdOf: (n) => (n.externalId ? (byExt.get(n.externalId) ?? null) : null) }
}

export interface NoticeMatch {
  clientId: string
  company: string
  candidate: GrowthCandidate
  /** 처음에 골라 둘까(적합도 높음 · 보통 · 자격 없음 아님) */
  preselect: boolean
}

const FIT_ORDER = { HIGH: 0, MEDIUM: 1, LOW: 2, UNKNOWN: 3 } as const

/** 공고 하나에 맞는 업체 — 엔진의 '맞춤 지원사업' 후보 중 이 공고 것만 · 적합도 · 이름 순 */
export function matchClientsForNotice(clients: readonly ClientOpsRecord[], row: CentralNoticeRow, today: string): NoticeMatch[] {
  const { notices, centralIdOf } = centralNotices([row], `${today}T00:00:00.000Z`)
  if (notices.length === 0) return []
  const out: NoticeMatch[] = []
  for (const c of clients) {
    if (c.archivedAt) continue
    const { candidates } = growthCandidates(c, { today, notices, centralIdOf })
    const hit = candidates.find((x) => x.kind === 'grant' && x.noticeId === row.id)
    if (!hit || hit.eligibility === 'not_eligible') continue
    out.push({ clientId: c.id, company: c.companyName, candidate: hit, preselect: hit.fit === 'HIGH' || hit.fit === 'MEDIUM' })
  }
  return out.sort((a, b) => FIT_ORDER[a.candidate.fit] - FIT_ORDER[b.candidate.fit] || a.company.localeCompare(b.company, 'ko'))
}

export interface SeasonLine {
  kind: GrowthCandidate['kind']
  label: string
  title: string
  deadline: string | null
  serviceId: string
  hard: boolean
  needs: string[]
}

/** 업체 한 곳의 시기 일정(공고 밖 후보) — 날짜 있는 것 먼저 · 가까운 날부터 · 받을 자료(짐작 0) */
export function seasonPlan(record: ClientOpsRecord, today: string): { lines: SeasonLine[]; asks: InfoAsk[] } {
  const { candidates, asks } = growthCandidates(record, { today, notices: [] })
  const lines = candidates
    .filter((c) => c.kind !== 'grant')
    .map((c) => ({ kind: c.kind, label: CANDIDATE_KIND_LABEL[c.kind], title: c.title, deadline: c.deadline, serviceId: c.serviceId, hard: c.hard, needs: c.needs }))
    .sort((a, b) => (a.deadline ?? '9999-12-31').localeCompare(b.deadline ?? '9999-12-31') || a.label.localeCompare(b.label, 'ko'))
  return { lines, asks }
}

export interface PublishPick {
  clientId: string
  candidate: GrowthCandidate
  title: string
  reason: string
}

/** 고객 글 다듬기 — 앞뒤 빈칸 · 글자(코드 포인트) 단위로 자름 */
const fit = (s: string, n: number) => Array.from(s.trim().replace(/\s+/g, ' ')).slice(0, n).join('')

/** 일괄 발행 줄 — 고친 고객 글을 쓰고(비면 엔진 초안) · 내부 근거는 internal_note 로만 */
export function publishRows(picks: readonly PublishPick[], ws: string, ruleVersion = '0.1.0') {
  return picks.map((p) => {
    const row = candidateRow(p.candidate, ws, p.clientId, ruleVersion)
    return { ...row, title: fit(p.title, 80) || row.title, reason: fit(p.reason, 200) || row.reason }
  })
}

/** 다시 볼 까닭(DB growth_items_rereview) → 사람 말 */
export const REREVIEW_REASON_LABEL: Record<string, string> = {
  notice_changed: '공고가 바뀜(정정)',
  notice_cancelled: '공고 취소 · 철회',
  notice_closed: '접수 끝남',
  rule_suspended: '규칙 멈춤',
  rule_legal_ended: '법령 적용 끝',
  rule_review_overdue: '규칙 다시 볼 날 지남',
  rule_version_changed: '규칙 판이 승인 때와 다름',
  notice_reopened: '끝났던 공고가 다시 열림(마감 연장 · 취소 정정)',
  notice_eligibility_changed: '공고의 자격 조건이 바뀜',
  notice_period_changed: '공고 기간이 바뀜',
  amount_stale: '금액을 다시 확인해야 함(공고가 바뀜)',
  eligibility_rule_changed: '판정한 규칙 판이 지금과 다름',
  eligibility_expired: '자동 판정 유효기간 지남',
  client_info_changed: '회사 정보가 바뀜',
  engine_dropped: '다시 계산했더니 더는 맞지 않음',
}

export const ELIGIBILITY_LABEL: Record<GrowthCandidate['eligibility'], string> = {
  confirmed: '자격 확인됨',
  precheck: '자료로는 맞음',
  unknown: '자격 확인 필요',
  not_yet: '아직 아님',
  not_eligible: '자격 없음',
}

export const FIT_LABEL: Record<GrowthCandidate['fit'], string> = { HIGH: '잘 맞음', MEDIUM: '맞음', LOW: '조금 맞음', UNKNOWN: '판단 전' }
