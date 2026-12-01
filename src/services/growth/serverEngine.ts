/**
 * 중앙 엔진 서버 실행 입구(3단계) — 서버 함수(api/growth-engine.js)가 묶은 파일(api/_growth/engine.gen.mjs)로 부른다.
 *
 * 화면과 같은 판정 함수를 그대로 쓴다(새 판정 0 · D-618):
 *  - 업체 기록 정리(normalizeClientOps) → 맞춤 추천 카드 판정(buildInsights) → 추천 엔진(growthCandidates)
 *  - 중앙 공고는 센터와 같은 다듬기(centralNotices)
 * 각 후보에는 자격 판정의 판(규칙 판 · 공고 판은 DB 가 · 회사 정보 기준일 · 근거 · 유효기간 · 회사 정보 지문)을 붙인다 —
 * 규칙이나 회사 정보가 바뀌면 DB 가 그 항목을 다시 볼 항목으로 돌리고, 지난 판정은 자동 공개 관문을 지나지 못한다.
 *
 * 규칙 계산이다(AI · LLM 호출 0). 저장 0 — 넣기는 DB 함수(growth_engine_put_client)가 한 업체씩 한 덩어리로.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { buildInsights } from '../clientInsights'
import { customFactEntries } from '../customerFacts'
import { clientFacts } from '../../tools/shared/clientPrefill'
import { heldCertifications } from '../../certification/integration/clientContext'
import { centralNotices, type CentralNoticeRow } from './centerFlow'
import { candidateRow, growthCandidates, settleMonthOf, type GrowthCandidate } from './engine'
import { ruleFor } from './rules'
import { addDays } from './itemState'

/** 엔진 판(이 파일의 판단 묶음이 바뀌면 올린다 — 실행 기록에 남는다) */
export const ENGINE_VERSION = '3.0.0'

/** 자동 판정의 유효기간 — 엔진이 다시 돌지 않으면 이 날 뒤 자동 공개 관문을 지나지 못한다(fail closed) */
export const ELIGIBILITY_TTL_DAYS = 60

/** DB operations_clients 한 줄(서버가 읽는 칸) */
export interface ServerClientRow {
  id: string
  workspace_id: string
  company_name: string
  status?: string | null
  next_action?: string | null
  next_action_due_date?: string | null
  payload: Record<string, unknown> | null
  created_at?: string | null
  updated_at?: string | null
}

/** 화면(clientOpsService fromRow)과 같은 모양으로 */
export function recordFromRow(row: ServerClientRow): ClientOpsRecord {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Partial<ClientOpsRecord>
  return normalizeClientOps({
    ...payload,
    id: String(row.id),
    workspaceId: row.workspace_id ? String(row.workspace_id) : null,
    companyName: String(row.company_name ?? ''),
    status: (row.status as ClientOpsRecord['status']) ?? 'active',
    nextAction: String(row.next_action ?? ''),
    nextActionDueDate: row.next_action_due_date ? String(row.next_action_due_date) : '',
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  })
}

/** 짧은 지문(FNV-1a 64비트 두 줄 → 32자) — 같은 입력이면 늘 같은 값 · 비밀이 아니다(바뀌었는지 보는 데만) */
export function shortHash(text: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c ^ (i & 0xff), 0x5bd1e995) >>> 0
  }
  const a = h1.toString(16).padStart(8, '0')
  const b = h2.toString(16).padStart(8, '0')
  return `${a}${b}${((h1 ^ h2) >>> 0).toString(16).padStart(8, '0')}${((h1 + h2) >>> 0).toString(16).padStart(8, '0')}`
}

const stable = (v: unknown): string => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null)
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`
}

/**
 * 회사 정보 지문 — 판정에 쓰는 회사 정보만(날짜가 지나면 저절로 바뀌는 값 · 이름 · 번호는 빼고).
 * 이 값이 바뀌면 그 업체의 승인된 자동 항목은 '회사 정보가 바뀜' 으로 다시 볼 항목이 된다.
 */
export function profileHash(record: ClientOpsRecord, today: string): string {
  const f = clientFacts(record, new Date(`${today}T00:00:00`))
  const facts = {
    businessType: f.businessType,
    establishedAt: f.establishedAt,
    industry: f.industry,
    industryText: f.industryText,
    employeeCount: f.employeeCount,
    address: f.address,
    revenue: f.revenue,
    operatingProfit: f.operatingProfit,
    netIncome: f.netIncome,
    totalAssets: f.totalAssets,
    totalLiabilities: f.totalLiabilities,
    ventureConfirmedAt: f.ventureConfirmedAt ?? '',
  }
  const certs = heldCertifications(record).map((h) => `${h.key}:${h.validUntil ?? ''}`).sort()
  const custom = customFactEntries(record).sort((a, b) => a[0].localeCompare(b[0]))
  return shortHash(stable({ facts, certs, settle: settleMonthOf(record), custom }))
}

/** 한 후보 → growth_engine_put_client 한 줄(내부 근거 · 판정 판) */
export interface EngineRow extends ReturnType<typeof candidateRow> {
  eligibility_rule_version: string
  eligibility_basis_date: string
  eligibility_valid_until: string
  eligibility_evidence: { kind: string; needs: string[]; hard: boolean }
  profile_hash: string
}

export interface ClientEvaluation {
  clientId: string
  rows: EngineRow[]
  asks: { serviceId: string; ask: string }[]
  profileHash: string
  basisDate: string
}

const ROW_LIMIT = 60

function validUntil(c: GrowthCandidate, today: string): string {
  const cap = addDays(today, ELIGIBILITY_TTL_DAYS)
  return c.deadline && c.deadline >= today && c.deadline < cap ? c.deadline : cap
}

/** 업체 한 곳 평가(순수 · 저장 0) — 같은 입력이면 늘 같은 줄 */
export function evaluateClient(row: ServerClientRow, notices: readonly CentralNoticeRow[], today: string): ClientEvaluation {
  const record = recordFromRow(row)
  const hash = profileHash(record, today)
  const basisDate = (record.updatedAt || '').slice(0, 10) || today
  if (record.archivedAt) return { clientId: record.id, rows: [], asks: [], profileHash: hash, basisDate }
  const { notices: feed, centralIdOf } = centralNotices(notices, `${today}T00:00:00.000Z`)
  let insights: ReturnType<typeof buildInsights> = []
  try {
    insights = buildInsights(record, today, feed)
  } catch {
    // 맞춤 추천 카드 판정이 이 업체 값으로 실패해도 나머지 후보는 낸다(엔진과 같은 원칙)
    insights = []
  }
  const { candidates, asks } = growthCandidates(record, { today, notices: feed, centralIdOf, insights })
  const rows = candidates.slice(0, ROW_LIMIT).map((c) => {
    const version = ruleFor(c.serviceId)?.version ?? '0.1.0'
    return {
      ...candidateRow(c, record.workspaceId ?? row.workspace_id, record.id, version),
      eligibility_rule_version: version,
      eligibility_basis_date: basisDate > today ? today : basisDate,
      eligibility_valid_until: validUntil(c, today),
      eligibility_evidence: { kind: c.kind, needs: c.needs.slice(0, 5).map((x) => x.slice(0, 80)), hard: c.hard },
      profile_hash: hash,
    }
  })
  return { clientId: record.id, rows, asks: asks.slice(0, 20).map((a) => ({ serviceId: a.serviceId, ask: a.ask.slice(0, 120) })), profileHash: hash, basisDate }
}
