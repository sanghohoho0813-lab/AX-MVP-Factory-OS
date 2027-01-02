/**
 * 영업 파이프라인 (D-114) — 계약 전 고객도 고객 관리 한 장부에서.
 *
 * 기업컨설팅 OS(영업 도구 모음)의 단계 · 이력 규칙을 옮겼다. 순수 함수만 둔다(저장은 clientOpsService).
 * 순환 참조를 피하려고 clientOpsService 를 읽지 않는다 — 타입과 활동 기록 도우미만 쓴다.
 */

import { isPostCode, readPostTag } from '../lib/postTag'
import { cleanPicks, joinPicks, readPickTag } from '../lib/askPicks'
import { INTAKE_DEFAULT_SOURCE, isReferCode, readReferTag } from '../lib/referTag'
import {
  SALES_FLOW_STAGES,
  SALES_STAGE_LABEL,
  SALES_STAGE_ORDER,
  contractStageOf,
  emptySales,
  isSalesPath,
  isSalesStage,
  type ClientOpsRecord,
  type SalesInfo,
  type SalesMeetingNote,
  type SalesOfferLine,
  type SalesProposal,
  type SalesStage,
  type SalesStageEvent,
} from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { everyMark, everyOfLine } from './feeEvery'
import { localDateOf } from '../lib/appClock'
import { normalizeOfferYear } from './offerYearShape'
import { cleanStop, stopText, type StopNote, type StopWhy } from './stopWhy'

/** 단계 이력은 이만큼만 남긴다 */
const HISTORY_LIMIT = 60

/**
 * 기업컨설팅 OS 의 15단계 키 → 8단계 (원본 PIPE6 대응표 그대로).
 * 원본은 보류와 이탈을 한 칸에 모았지만 여기서는 이탈을 따로 둔다.
 */
const LEGACY_STAGE: Record<string, SalesStage> = {
  lead: 'lead',
  contacted: 'lead',
  meeting_proposed: 'lead',
  meeting1_scheduled: 'm1sched',
  meeting1_done: 'm1done',
  docs_requested: 'm1done',
  docs_received: 'm1done',
  proposal_sent: 'm2',
  meeting2_scheduled: 'm2',
  meeting2_done: 'm2',
  closing_scheduled: 'closing',
  decision_pending: 'closing',
  contracted: 'contracted',
  hold: 'hold',
  lost: 'lost',
}

/** 새 단계 키 또는 원본 15단계 키 → 8단계. 모르면 null */
export function salesStageFrom(v: unknown): SalesStage | null {
  if (isSalesStage(v)) return v
  if (typeof v === 'string' && v in LEGACY_STAGE) return LEGACY_STAGE[v]
  return null
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** 미팅 기록은 이만큼만 남긴다 */
const MEETING_LIMIT = 30

/** D-1012 제안서 한 장의 항목 — 이름이 있는 줄만(없던 기록 모양은 그대로) */
function normalizeOfferLines(v: unknown): SalesOfferLine[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && str((x as Record<string, unknown>).name).trim() !== '')
    .map((x) => ({ name: str(x.name).trim(), scope: str(x.scope).trim(), fee: typeof x.fee === 'number' && Number.isFinite(x.fee) && x.fee > 0 ? x.fee : null, ...everyMark(everyOfLine({ monthly: x.monthly === true, every: Number(x.every) })), ...(str(x.span).trim() && x.monthly !== true ? { span: str(x.span).trim().slice(0, 20) } : {}), ...(x.opt === true ? { opt: true as const } : {}) }))
    .slice(0, 12)
}

function normalizeProposal(p: Record<string, unknown>): SalesProposal {
  const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
  const m = p.monthly && typeof p.monthly === 'object' ? (p.monthly as Record<string, unknown>) : null
  const lines = normalizeOfferLines(p.lines)
  const heard = strList(p.heard)
  const voices = strList(p.voices).slice(0, 2)
  const results = [...new Set(strList(p.results))].slice(0, 5)
  const year = normalizeOfferYear(p.year)
  return {
    packages: [...new Set(strList(p.packages))],
    feeManwon: n(p.feeManwon, 0),
    status: str(p.status) || '제안 전',
    at: str(p.at),
    monthly: m && n(m.premium, 0) > 0
      ? { premium: n(m.premium, 0), months: n(m.months, 84) || 84, rate: n(m.rate, 100), netIncome: typeof m.netIncome === 'number' && m.netIncome > 0 ? m.netIncome : null }
      : null,
    ...(lines.length ? { lines } : {}),
    ...(str(p.terms).trim() ? { terms: str(p.terms).trim() } : {}),
    ...(heard.length ? { heard } : {}),
    ...(voices.length ? { voices } : {}),
    ...(results.length ? { results } : {}),
    ...(year.length ? { year } : {}),
    ...(year.length && /^\d{4}-\d{2}-\d{2}$/.test(str(p.yearFrom)) ? { yearFrom: str(p.yearFrom), ...(Array.isArray(p.yearOn) && p.yearOn.length ? { yearOn: strList(p.yearOn) } : {}) } : {}),
  }
}

function normalizeMeetings(list: unknown[]): SalesMeetingNote[] {
  const out: SalesMeetingNote[] = []
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const m = raw as Record<string, unknown>
    if (typeof m.id !== 'string' || typeof m.at !== 'string') continue
    const round = m.round === 2 || m.round === 3 ? m.round : 1
    // D-171: 클로징 미팅의 실제 차수(4 · 5차) — 있을 때만
    const roundNo = round === 3 && typeof m.roundNo === 'number' && m.roundNo >= 4 && m.roundNo <= 5 ? Math.floor(m.roundNo) : undefined
    out.push({ id: m.id, at: m.at, round, ...(roundNo ? { roundNo } : {}), ...(typeof m.name === 'string' && m.name.trim() ? { name: m.name.trim().slice(0, 80) } : {}), text: str(m.text), reaction: str(m.reaction), issues: strList(m.issues), hesitant: strList(m.hesitant), nextDocs: strList(m.nextDocs) })
  }
  return out.slice(0, MEETING_LIMIT)
}

function normalizeHistory(v: unknown): SalesStageEvent[] {
  if (!Array.isArray(v)) return []
  const out: SalesStageEvent[] = []
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue
    const e = raw as Record<string, unknown>
    const to = salesStageFrom(e.to)
    if (!to || typeof e.at !== 'string') continue
    out.push({ at: e.at, from: salesStageFrom(e.from), to })
  }
  return out.slice(-HISTORY_LIMIT)
}

/** 저장된 값 → SalesInfo. 영업 칸이 없던 기록(예전 업체)은 null 그대로 */
export function normalizeSales(v: unknown): SalesInfo | null {
  if (!v || typeof v !== 'object') return null
  const s = v as Record<string, unknown>
  const stage = salesStageFrom(s.stage)
  if (!stage) return null
  const fee = typeof s.expectedFee === 'number' && Number.isFinite(s.expectedFee) && s.expectedFee >= 0 ? s.expectedFee : null
  const history = normalizeHistory(s.history)
  // D-1023 소개로 들어온 신청 — 남긴 말 맨 앞에 실려 온 표시를 떼어 따로 둔다. 서버가 적은 유입 경로('상담 링크') 그대로일 때 한 번만 —
  //   떼고 나면 유입 경로가 '소개' 라 다시 떼지 않는다(신청한 분이 적은 '(소개: …)' · 내가 적은 고민이 잘리지 않게)
  const refer = str(s.source).trim() === INTAKE_DEFAULT_SOURCE ? readReferTag(str(s.concern)) : { text: str(s.concern), referred: false, code: '', name: '' }
  const referCode = refer.code || (isReferCode(s.referCode) ? s.referCode : '')
  // D-1047 어느 글을 보고 왔는지 — 같은 길로 실려 온 표시
  const post = readPostTag(refer.text)
  const postCode = isPostCode(s.postCode) ? s.postCode : post.code
  // D-1116 눌러서 답한 것 — 같은 길로 실려 온 한 줄을 떼어 따로 둔다
  const pick = readPickTag(post.text)
  const asked = joinPicks(cleanPicks(s.asked), pick.picks)
  const stopWhy = cleanStop(s.stopWhy)
  const referrer = str(s.referrer).trim() || refer.name
  const referSaid = refer.name || str(s.referSaid).trim()
  const cameIn = s.referIn && typeof s.referIn === 'object' ? (s.referIn as Record<string, unknown>) : null
  const out: SalesInfo = {
    stage,
    source: refer.referred ? '소개' : str(s.source).trim(),
    referrer,
    ...(referCode ? { referCode } : {}),
    ...(referSaid && referSaid === referrer ? { referSaid } : {}),
    ...(cameIn && typeof cameIn.at === 'string' && isReferCode(cameIn.lead) ? { referIn: { at: cameIn.at, lead: cameIn.lead } } : {}),
    interests: Array.isArray(s.interests) ? [...new Set(s.interests.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()))] : [],
    ...(postCode ? { postCode } : {}),
    ...(asked ? { asked } : {}),
    ...(stopWhy ? { stopWhy } : {}),
    concern: pick.text,
    expectedFee: fee,
    history,
    movedAt: str(s.movedAt) || history[history.length - 1]?.at || '',
  }
  if (s.imported && typeof s.imported === 'object' && !Array.isArray(s.imported)) out.imported = s.imported as Record<string, unknown>
  // 2단계 칸 — 있을 때만 싣는다(없던 기록 모양은 그대로)
  const posNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
  if (s.ceoAge !== undefined) out.ceoAge = posNum(s.ceoAge)
  if (s.revenueM !== undefined) out.revenueM = posNum(s.revenueM)
  if (s.flags && typeof s.flags === 'object' && !Array.isArray(s.flags)) {
    out.flags = Object.fromEntries(Object.entries(s.flags as Record<string, unknown>).filter(([, v]) => v === true).map(([k]) => [k, true]))
  }
  if (typeof s.memo === 'string') out.memo = s.memo
  // D-171: 클로징 차수(3 · 4 · 5) — 있을 때만
  if (typeof s.closingRound === 'number' && s.closingRound >= 3 && s.closingRound <= 5) out.closingRound = Math.floor(s.closingRound)
  if (typeof s.grantQuery === 'string' && s.grantQuery.trim()) out.grantQuery = s.grantQuery.trim().slice(0, 500)
  if (Array.isArray(s.meetings)) out.meetings = normalizeMeetings(s.meetings)
  if (s.proposal && typeof s.proposal === 'object') out.proposal = normalizeProposal(s.proposal as Record<string, unknown>)
  if (Array.isArray(s.pastProposals)) {
    out.pastProposals = s.pastProposals.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').map((x) => normalizeProposal(x)).slice(0, 10)
  }
  if (Array.isArray(s.contractPrep)) out.contractPrep = [...new Set(strList(s.contractPrep))]
  if (isSalesPath(s.path)) out.path = s.path
  // D-167: 크레탑 없이 바로 고른 제안 항목
  if (Array.isArray(s.picks)) {
    const picks = [...new Set(s.picks.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()))].slice(0, 26)
    if (picks.length > 0) out.picks = picks
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 누가 어느 칸에 있는가                                                  */
/* ------------------------------------------------------------------ */

/**
 * 이 업체의 영업 단계.
 * 영업 칸이 없는 예전 업체는 계약 단계로 짐작한다 — 계약 전이면 '잠재 고객', 계약했으면 '계약 완료'.
 */
/** D-171: 클로징 차수 — 3 · 4 · 5차 중 고른 것(없거나 이상하면 3차) */
export const CLOSING_ROUNDS = [3, 4, 5] as const
export function closingRoundOf(record: Pick<ClientOpsRecord, 'sales'>): number {
  const n = record.sales?.closingRound
  return typeof n === 'number' && n >= 3 && n <= 5 ? Math.floor(n) : 3
}
/** 클로징 차수 바꾸기 — 활동 기록 한 줄. 같은 값이면 그대로 */
export function withClosingRound(record: ClientOpsRecord, n: number, at: string = new Date().toISOString()): ClientOpsRecord {
  const v = Math.min(5, Math.max(3, Math.floor(n)))
  if (closingRoundOf(record) === v && record.sales?.closingRound !== undefined) return record
  const base = record.sales ?? emptySales(salesStageOf(record), at)
  return withActivity({ ...record, sales: { ...base, closingRound: v } }, 'sales', `클로징 차수 — ${v}차`, null, at)
}

/** 이번에 멈춘 때 — 마지막으로 보류 · 이탈로 옮긴 때(기록이 없으면 '') */
export const stoppedAt = (record: Pick<ClientOpsRecord, 'sales'>): string => {
  const off = (x: SalesStage | null) => x === 'hold' || x === 'lost'
  return [...(record.sales?.history ?? [])].reverse().find((h) => off(h.to) && !off(h.from))?.at ?? ''
}

/** D-1118 이번에 멈춘 까닭 — 다시 진행했다가 또 멈췄으면 그 전에 적은 것은 이번 까닭이 아니다('지난번에 멈춘 까닭') */
export function freshStop(record: Pick<ClientOpsRecord, 'sales'>): StopNote | undefined {
  const s = record.sales
  if (!s?.stopWhy) return undefined
  const last = stoppedAt(record)
  return !last || !s.stopWhy.at || s.stopWhy.at >= last ? s.stopWhy : undefined
}

/**
 * D-1118 왜 멈췄는지 남기기 — 이탈 · 보류로 둔 곳만. 같은 것이면 그대로.
 * 보류에서 '언제 다시' 를 고르면 그날이 '다음 약속' 이 된다(그날 '보낼 안내' 에 다시 연락할 글이 뜬다). 적어 둔 다음 약속은 덮지 않는다.
 */
export function withStopWhy(record: ClientOpsRecord, input: { picks: readonly StopWhy[]; note: string; again?: string; /** 적어 둔 까닭을 모두 지우고 저장했다 */ clear?: boolean }, at: string = new Date().toISOString()): ClientOpsRecord {
  const stage = salesStageOf(record)
  if (!record.sales || (stage !== 'hold' && stage !== 'lost')) return record
  const stop = cleanStop({ picks: input.picks, note: input.note, at })
  const had = freshStop(record)
  let next = record
  if (!stop && input.clear && had) {
    const { stopWhy: _, ...sales } = record.sales
    next = withActivity({ ...record, sales }, 'sales', `${SALES_STAGE_LABEL[stage]} 까닭 지움`, null, at)
  } else if (stop && stopText(stop) !== stopText(had)) next = withActivity({ ...record, sales: { ...record.sales, stopWhy: stop } }, 'sales', `${SALES_STAGE_LABEL[stage]} 까닭 — ${stopText(stop)}`, null, at)
  const due = /^20\d{2}-\d{2}-\d{2}$/.test(input.again ?? '') && stage === 'hold' && !next.nextAction.trim() && !next.nextActionDueDate ? input.again! : ''
  return due ? withActivity({ ...next, nextAction: '다시 연락드리기', nextActionDueDate: due }, 'profile', `다음 할 일 · 다시 연락드리기 · ${due}`, null, at) : next
}

/** 업체 하나의 영업 단계 이름 — 클로징이면 고른 차수로('4차 클로징') */
export function salesStageLabelOf(record: Pick<ClientOpsRecord, 'sales' | 'status'>): string {
  const st = salesStageOf(record)
  return st === 'closing' ? `${closingRoundOf(record)}차 클로징` : SALES_STAGE_LABEL[st]
}

export function salesStageOf(record: Pick<ClientOpsRecord, 'sales' | 'status'>): SalesStage {
  if (record.sales) return record.sales.stage
  return contractStageOf(record.status) === 'pre' ? 'lead' : 'contracted'
}

/** 미팅을 기록하며 이 단계로 옮겨도 되나 — 뒤로는 안 옮기고 계약 완료 · 보류 · 이탈은 건드리지 않는다(미팅 준비의 기록 칸 · 약속 결과 창이 같이 쓴다) */
export function canMoveStage(from: SalesStage, to: SalesStage): boolean {
  return SALES_STAGE_ORDER.indexOf(to) > SALES_STAGE_ORDER.indexOf(from) && from !== 'contracted' && from !== 'hold' && from !== 'lost'
}

/**
 * 이 업체가 그 단계까지 와 본 적이 있나 (D-124) — 단계마다 보일 것만 보이게 하려고.
 * 지금 단계 · 지나온 단계 이력 · 적어 둔 미팅 기록 중 가장 멀리 간 것으로 본다.
 * 그래서 보류 · 이탈로 옮긴 업체도 예전에 2차 미팅까지 갔으면 2차 미팅 때 정한 것은 그대로 보인다.
 */
export function stageReached(record: Pick<ClientOpsRecord, 'sales' | 'status'>, stage: SalesStage): boolean {
  const want = SALES_FLOW_STAGES.indexOf(stage)
  if (want < 0) return salesStageOf(record) === stage
  const seen: SalesStage[] = [salesStageOf(record), ...(record.sales?.history ?? []).map((h) => h.to)]
  let far = Math.max(...seen.map((s) => SALES_FLOW_STAGES.indexOf(s)))
  const rounds = (record.sales?.meetings ?? []).map((m) => m.round)
  if (rounds.length > 0) far = Math.max(far, SALES_FLOW_STAGES.indexOf(Math.max(...rounds) >= 2 ? 'm2' : 'm1done'))
  return far >= want
}

/**
 * 계약 고객 — 고객 관리 옆 숫자(D-114)가 세는 것.
 * 보관하지 않았고, 계약 단계가 '계약 전' 이 아닌 업체(계약함 · 계약 완료).
 */
/** D-1048 그 달(YYYY-MM)에 계약한 곳 — 계약 칸의 계약일로 센다. 계약일을 안 적었으면 계약 완료로 옮긴 날(늦게 등록한 지난달 계약이 이번 달로 세지 않게) */
export function signedInMonth(record: Pick<ClientOpsRecord, 'status' | 'archivedAt' | 'sales' | 'contract'>, ym: string): boolean {
  if (!isContractClient(record)) return false
  const day = /^\d{4}-\d{2}-\d{2}/.test(record.contract.signedAt ?? '') ? record.contract.signedAt : salesStageOf(record) === 'contracted' ? localDateOf(record.sales?.movedAt) : ''
  return day.slice(0, 7) === ym
}

export function isContractClient(record: Pick<ClientOpsRecord, 'status' | 'archivedAt'>): boolean {
  return record.archivedAt === null && contractStageOf(record.status) !== 'pre'
}

/** 잠재고객 — 보관하지 않았고 아직 계약 전인 업체 (보류 · 이탈 포함) */
export function isProspect(record: Pick<ClientOpsRecord, 'status' | 'archivedAt'>): boolean {
  return record.archivedAt === null && contractStageOf(record.status) === 'pre'
}

export function countContractClients(records: Pick<ClientOpsRecord, 'status' | 'archivedAt'>[]): number {
  return records.filter(isContractClient).length
}

/** 보드 칸별 묶음 — 보관한 업체는 뺀다. 칸 안은 최근에 옮긴 순 */
export function groupBySalesStage(records: ClientOpsRecord[]): Record<SalesStage, ClientOpsRecord[]> {
  const out = Object.fromEntries(SALES_STAGE_ORDER.map((s) => [s, [] as ClientOpsRecord[]])) as Record<SalesStage, ClientOpsRecord[]>
  for (const r of records) {
    if (r.archivedAt !== null) continue
    out[salesStageOf(r)].push(r)
  }
  const movedAt = (r: ClientOpsRecord) => r.sales?.movedAt || r.updatedAt
  for (const s of SALES_STAGE_ORDER) out[s].sort((a, b) => movedAt(b).localeCompare(movedAt(a)))
  return out
}

/**
 * 진행 중인 영업 — 잠재 고객 ~ 3차 클로징. 보드 · 오늘 화면 · KPI 가 모두 이 기준으로 센다(D-118).
 * 영업 칸이 없는 계약 전 업체도 '잠재 고객' 으로 들어간다(보드와 같다).
 */
export function salesInFlow(records: ClientOpsRecord[]): { list: ClientOpsRecord[]; fee: number } {
  const g = groupBySalesStage(records)
  const list = SALES_FLOW_STAGES.filter((s) => s !== 'contracted').flatMap((s) => g[s])
  return { list, fee: list.reduce((sum, r) => sum + (r.sales?.expectedFee ?? 0), 0) }
}

/** 이 단계에 머문 날 수 (옮긴 적이 없으면 null) */
export function daysInStage(record: Pick<ClientOpsRecord, 'sales'>, now: Date = new Date()): number | null {
  const at = record.sales?.movedAt
  if (!at) return null
  const t = Date.parse(at)
  if (!Number.isFinite(t)) return null
  // D-210: 달력 날짜로 센다 — 24시간 단위로 세면 어제 밤 11시에 옮긴 것이 오늘 아침에도 '오늘 옮김' 이었다
  const days = Math.round((Date.parse(localDate(now)) - Date.parse(localDate(new Date(t)))) / 86_400_000)
  return Math.max(0, days)
}

/* ------------------------------------------------------------------ */
/* 바꾸기                                                               */
/* ------------------------------------------------------------------ */

function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/**
 * 영업 단계를 옮긴다 — 이력 한 줄 · 활동 기록 한 줄.
 * '계약 완료' 로 옮기면 계약 단계도 따라간다: 계약 전이던 업체는 '계약함'(진행 중)이 되고 계약일이 비어 있으면 오늘.
 * 거꾸로 계약한 업체를 영업 단계에서 되돌려도 계약 단계는 건드리지 않는다(계약을 영업 화면에서 취소하지 않는다).
 */
export function withSalesStage(record: ClientOpsRecord, stage: SalesStage, at: string = new Date().toISOString()): ClientOpsRecord {
  const prev = record.sales
  // 영업 칸이 없던 업체는 계약 단계로 짐작한 칸에서 출발한다(보드에 보이던 칸)
  const from = prev ? prev.stage : salesStageOf(record)
  if (from === stage) return record
  const base: SalesInfo = prev ?? { ...emptySales(stage, at), history: [] }
  const history = [...base.history, { at, from, to: stage }].slice(-HISTORY_LIMIT)
  let next: ClientOpsRecord = { ...record, sales: { ...base, stage, history, movedAt: at } }
  if (stage === 'contracted' && contractStageOf(record.status) === 'pre') {
    next = {
      ...next,
      status: 'active',
      contract: { ...next.contract, signedAt: next.contract.signedAt || localDate(new Date(at)) },
    }
  }
  // D-150: 영업이 끝나면(이탈 · 계약 완료) 이미 날짜가 지난 '다음 약속' 은 닫는다 — 예전에는 오늘 '업체 약속' 에 'N일 지남' 이 날마다 남았다.
  // 이탈은 날짜가 남은 약속도 닫는다(그 업체와 할 약속이 없다). 닫은 약속은 활동 기록에 남긴다.
  const today = localDate(new Date(at))
  const closeNext = next.nextAction.trim() !== '' && (stage === 'lost' || (stage === 'contracted' && !!next.nextActionDueDate && next.nextActionDueDate < today))
  let text = `영업 단계 ${SALES_STAGE_LABEL[from]} → ${SALES_STAGE_LABEL[stage]}`
  if (closeNext) {
    text += ` · 다음 약속 닫음(${next.nextAction}${next.nextActionDueDate ? ` · ${next.nextActionDueDate}` : ''})`
    next = { ...next, nextAction: '', nextActionDueDate: '' }
  }
  return withActivity(next, 'sales', text, null, at)
}

/**
 * D-990 계약 전 업체의 다음 영업 단계 하나 — 잠재 고객 → 1차 미팅 예정 → 1차 미팅 완료 → 2차 미팅 → 3차 클로징.
 * 클로징 다음(계약)은 계약 완료 창에서 · 보류 · 이탈에서 다시 여는 것은 영업 보드에서 — 그래서 null. 계약한 업체도 null.
 * '관심 있음' 을 남긴 뒤 이어 하기 창이 한 번 눌러 옮기게 내민다(저절로 옮기지 않는다).
 */
export function nextSalesStep(record: Pick<ClientOpsRecord, 'sales' | 'status'>): SalesStage | null {
  if (contractStageOf(record.status) !== 'pre') return null
  const i = SALES_FLOW_STAGES.indexOf(salesStageOf(record))
  const next = i >= 0 ? SALES_FLOW_STAGES[i + 1] : undefined
  return next && next !== 'contracted' ? next : null
}

/**
 * D-990 '관심 있음' 뒤 계약으로 이어 갈 수 있는 업체인가 — 계약 전 · 보관하지 않음 · 보류 · 이탈이 아님
 * (보류 · 이탈에서 다시 여는 것 · 보관한 업체는 영업 보드에서 — 계약 완료 창도 보관한 업체는 열리지 않는다).
 */
export function contractReachable(record: Pick<ClientOpsRecord, 'sales' | 'status' | 'archivedAt'>): boolean {
  if (contractStageOf(record.status) !== 'pre' || record.archivedAt) return false
  const st = salesStageOf(record)
  return st !== 'hold' && st !== 'lost'
}

/** D-990 한 칸 옮긴 뒤의 단계 이름 — 클로징은 차수까지('4차 클로징' · 옮긴 기록으로 센다) */
export function nextSalesStepLabel(record: ClientOpsRecord): string {
  const step = nextSalesStep(record)
  return step ? salesStageLabelOf(withSalesStage(record, step)) : ''
}

/**
 * D-210: 계약한 업체(계약 완료 · 종료)는 영업 화면에서 계약 전 단계로 옮기지 않는다 — 옮기면 머리줄은 '계약 완료',
 * 보드는 '진행 중'(예상 수임료에도 더해짐)인 두 상태가 됐다. 계약을 되돌리는 것은 업체 화면 '계약 상태' 에서 한 곳으로.
 * 막힌 까닭(화면에 보일 말)을 돌려준다. 막히지 않으면 null.
 */
export function salesMoveBlocked(record: Pick<ClientOpsRecord, 'status' | 'companyName'>, stage: SalesStage): string | null {
  if (stage === 'contracted' || contractStageOf(record.status) === 'pre') return null
  return `${record.companyName || '이 업체'} — 계약 완료 업체예요. 계약 전으로 되돌리려면 업체 화면의 '계약 상태' 에서 바꿔 주세요.`
}

export type SalesInfoPatch = Partial<Pick<SalesInfo, 'source' | 'referrer' | 'interests' | 'concern' | 'expectedFee' | 'grantQuery' | 'picks'>>

/** 유입 경로 · 소개자 · 관심사 · 고민 · 예상 수임료 고치기 (영업 칸이 없으면 지금 단계로 만든다) */
export function withSalesInfo(record: ClientOpsRecord, patch: SalesInfoPatch, at: string = new Date().toISOString()): ClientOpsRecord {
  const base = record.sales ?? emptySales(salesStageOf(record), at)
  // D-1023 소개한 사람을 직접 고쳐 적었으면 소개 주소로 온 표시보다 그 글이 맞다
  // (소개한 사람을 다르게 적었거나 · 유입 경로를 소개가 아닌 것으로 바꿨을 때 — 잘못 전달된 주소로 온 분)
  const retold = (patch.referrer !== undefined && patch.referrer.trim() !== '' && patch.referrer.trim() !== base.referrer) || (patch.source !== undefined && patch.source.trim() !== base.source && patch.source.trim() !== '소개')
  const merged = normalizeSales({ ...base, ...patch, ...(retold ? { referCode: '' } : {}) }) ?? base
  const changed: string[] = []
  if (patch.source !== undefined && merged.source !== base.source) changed.push('유입 경로')
  if (patch.referrer !== undefined && merged.referrer !== base.referrer) changed.push('소개자')
  if (patch.interests !== undefined && merged.interests.join('|') !== base.interests.join('|')) changed.push('관심사')
  if (patch.concern !== undefined && merged.concern !== base.concern) changed.push('대표 고민')
  if (patch.expectedFee !== undefined && merged.expectedFee !== base.expectedFee) changed.push('예상 수임료')
  // D-150: 지원사업 찾기 조건만 바뀐 것도 바뀐 것이다(예전에는 그냥 돌려줘 조건이 사라졌다) — 활동 기록에는 남기지 않는다
  const grantChanged = patch.grantQuery !== undefined && merged.grantQuery !== base.grantQuery
  // D-167: 바로 고른 제안 항목
  if (patch.picks !== undefined && (merged.picks ?? []).join('|') !== (base.picks ?? []).join('|')) changed.push('미팅 항목')
  if (changed.length === 0 && !grantChanged && record.sales) return record
  const next = { ...record, sales: merged }
  return changed.length ? withActivity(next, 'sales', `영업 정보 수정 — ${changed.join(' · ')}`, null, at) : next
}

/** 새 잠재고객 · 상담신청에서 만든 업체에 처음 영업 칸을 붙인다 */
export function withNewProspect(record: ClientOpsRecord, source: string, at: string = new Date().toISOString()): ClientOpsRecord {
  if (record.sales) return record
  const sales = { ...emptySales('lead', at), source: source.trim() }
  return withActivity({ ...record, sales }, 'sales', `잠재고객 등록${sales.source ? ` · ${sales.source}` : ''}`, null, at)
}

/* ------------------------------------------------------------------ */
/* 기업컨설팅 OS(영업 도구 모음) 기록 옮기기                               */
/* ------------------------------------------------------------------ */

export interface LegacyAccountRow {
  clientId: string
  data: Record<string, unknown>
}

/**
 * 영업 도구 모음(모듈 기록 sales-kit/accounts)에 쌓인 업체별 영업 기록 → 고객 기록의 영업 칸.
 * 영업 칸이 아직 없는 업체만 한 번 옮긴다(이미 있으면 건드리지 않음 — 여러 번 불러도 같다).
 * 원본 줄은 지우지 않는다. 원래 기록 전체는 sales.imported 에 둔다 — 미팅 대본 · 점수 단계에서 쓴다.
 * 바뀐 업체만 돌려준다.
 */
function toNum(v: unknown): number | null {
  const n = typeof v === 'number' ? v : parseFloat(str(v).replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}

export function importLegacySalesAccounts(
  records: ClientOpsRecord[],
  rows: LegacyAccountRow[],
  at: string = new Date().toISOString(),
): ClientOpsRecord[] {
  const byClient = new Map(rows.filter((r) => r.clientId).map((r) => [r.clientId, r.data]))
  const out: ClientOpsRecord[] = []
  for (const rec of records) {
    if (rec.sales) continue
    const d = byClient.get(rec.id)
    if (!d) continue
    const stage = salesStageFrom(d.stage) ?? 'lead'
    const feeManwon = typeof d.expectedFee === 'number' ? d.expectedFee : parseFloat(str(d.expectedFee).replace(/[^0-9.]/g, ''))
    const sales: SalesInfo = {
      stage,
      source: (str(d.dbSource) || str(d.source)).trim(),
      referrer: str(d.referrer).trim(),
      interests: Array.isArray(d.interests) ? d.interests.filter((x): x is string => typeof x === 'string') : [],
      concern: str(d.concern),
      expectedFee: Number.isFinite(feeManwon) && feeManwon > 0 ? Math.round(feeManwon * 10_000) : null,
      history: [{ at, from: null, to: stage }],
      movedAt: at,
      imported: { ...d },
      // 2단계(미팅 준비)가 쓰는 칸 — 원본에 있던 값 그대로
      ceoAge: toNum(d.ceoAge),
      revenueM: toNum(d.revenue),
      flags: d.flags && typeof d.flags === 'object' ? (d.flags as Record<string, boolean>) : {},
      memo: str(d.memo),
    }
    const normalized = normalizeSales(sales) ?? sales
    out.push(withActivity({ ...rec, sales: normalized }, 'sales', `영업 도구 모음 기록 옮김 · ${SALES_STAGE_LABEL[stage]}`, null, at))
  }
  return out
}
