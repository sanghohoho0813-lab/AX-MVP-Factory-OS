/**
 * 중앙 성장관리 센터(G6-6) — 내부 OS 쪽 데이터(0037). 대표(성장관리 권한 can_manage_growth_network)만.
 *
 *  - 읽기: 권한자 + 작업공간 구성원은 표를 직접 읽는다(RLS · 0026 허락 문). 키 해시 · 수집 비밀값 표는 아무도 못 읽는다.
 *  - 쓰기: 모두 서버 함수(승인 · 반려 · 설치 · 연결 토큰 · 멈춤 · 해제 · 상담 단계) — 화면 판단을 믿지 않는다.
 *  - 수집 '지금 새로 받기' 는 서버 함수(/api/growth-collect)가 비밀값으로 — 브라우저는 로그인 토큰만 보낸다.
 *  - 0037 을 아직 넣지 않았거나 되돌렸으면 isGrowthCoreOff — 화면은 '아직 꺼져 있어요' 한 줄.
 *  - 연습 모드(로컬)에서는 쓰지 않는다(공고 수집 · AX 연결은 운영 DB 에서만 뜻이 있다).
 */
import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import type { ConsultTopic } from './growth/catalog'
import { CONSULT_TOPIC_LABEL, serviceById } from './growth/catalog'
import type { CentralNoticeRow } from './growth/centerFlow'

export const isGrowthLocal = () => getDataModeConfig().mode === 'local'

/** 0037 이 없거나 되돌린 상태인가 — 함수 · 표가 없거나, 실행 · 읽기 권한이 거둬졌을 때 */
export function isGrowthCoreOff(cause: unknown): boolean {
  const o = cause as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown } | null
  const msg = [o?.message, o?.code, o?.details, o?.hint].filter((v) => typeof v === 'string').join(' ') || String(cause)
  return (
    /could not find the (?:function|table)|schema cache|PGRST20[25]|42883|42P01|relation .*(?:growth_|grant_notice|grant_collect).* does not exist/i.test(msg) ||
    /permission denied for (?:function|table) (?:growth_|grant_)/i.test(msg)
  )
}

/** 서버가 돌려준 막힌 까닭을 사람 말로(한국어로 적어 던진 것은 그대로) */
export function growthErrorText(cause: unknown, fallback: string): string {
  const o = cause as { message?: unknown; code?: unknown } | null
  const msg = typeof o?.message === 'string' ? o.message : ''
  if (/[가-힣]/.test(msg)) return msg
  if (o?.code === '42501' || /not allowed|permission denied/i.test(msg)) return '성장관리 권한이 없어요.'
  if (o?.code === 'P0002' || /not found/i.test(msg)) return '찾지 못했어요 — 새로 불러온 뒤 다시 해 주세요.'
  return fallback
}

const str = (v: unknown, f = '') => (typeof v === 'string' ? v : f)
const nul = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(fn, args)
  if (error) throw error
  return data as T
}

/** 이 계정이 성장관리 권한자인가(DB 가 판단) — 0037 전이면 'off' */
export async function growthAccess(): Promise<'yes' | 'no' | 'off'> {
  try {
    return (await rpc<boolean>('growth_admin')) === true ? 'yes' : 'no'
  } catch (cause) {
    if (isGrowthCoreOff(cause)) return 'off'
    throw cause
  }
}

/* ---------------- 공고 수집 ---------------- */
export interface CollectRun {
  status: 'running' | 'ok' | 'partial' | 'empty' | 'error'
  trigger: 'cron' | 'manual'
  startedAt: string
  finishedAt: string | null
  fetched: number
  inserted: number
  changed: number
  errorCode: string | null
}
export interface CollectStatus {
  configured: boolean
  enabled: boolean
  lastRun: CollectRun | null
  lastSuccessAt: string | null
  total: number
  open: number
  newToday: number
  missing: number
}

export async function collectStatus(): Promise<CollectStatus> {
  const d = await rpc<Record<string, unknown>>('growth_collect_status')
  const r = d?.last_run as Record<string, unknown> | null
  return {
    configured: d?.configured === true,
    enabled: d?.enabled === true,
    lastRun: r
      ? {
          status: str(r.status, 'error') as CollectRun['status'],
          trigger: str(r.trigger, 'cron') as CollectRun['trigger'],
          startedAt: str(r.started_at),
          finishedAt: nul(r.finished_at),
          fetched: num(r.fetched),
          inserted: num(r.inserted),
          changed: num(r.changed),
          errorCode: nul(r.error_code),
        }
      : null,
    lastSuccessAt: nul(d?.last_success_at),
    total: num(d?.notices_total),
    open: num(d?.notices_open),
    newToday: num(d?.notices_new_today),
    missing: num(d?.notices_missing),
  }
}

async function token(): Promise<string> {
  const { data } = await getSupabaseClient().auth.getSession()
  return data.session?.access_token ?? ''
}

/** 서버 설정(값 0) — 서버 함수가 없으면(개발 서버 · 배포 전) null */
export async function collectServerConfig(): Promise<{ secret: boolean; bizinfoKey: boolean; cron: boolean } | null> {
  try {
    const r = await fetch('/api/growth-collect?status=1', { headers: { Authorization: `Bearer ${await token()}` } })
    if (!r.ok) return null
    const j = (await r.json()) as Record<string, unknown>
    return { secret: j.secret === true, bizinfoKey: j.bizinfoKey === true, cron: j.cron === true }
  } catch {
    return null
  }
}

export type CollectNowResult =
  | { ok: true; status: string; fetched: number; inserted: number; changed: number; reported?: number | null; distinct?: number }
  | { ok: false; reason: 'off' | 'too_soon' | 'locked' | 'not_installed' | 'failed' }

export async function collectNow(requestId: string): Promise<CollectNowResult> {
  try {
    const r = await fetch('/api/growth-collect', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId }),
    })
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
    if (r.ok && j.already === true) return { ok: true, status: str(j.status, 'ok'), fetched: 0, inserted: 0, changed: 0 }
    if (r.ok || (r.status === 502 && typeof j.status === 'string')) {
      if (j.status === 'error') return { ok: false, reason: 'failed' }
      const reported = typeof j.reported_total === 'number' && j.reported_total > 0 ? j.reported_total : null
      return { ok: true, status: str(j.status), fetched: num(j.fetched), inserted: num(j.inserted), changed: num(j.changed), reported, distinct: num(j.distinct_ids) }
    }
    if (r.status === 429) return { ok: false, reason: 'too_soon' }
    if (r.status === 409) return { ok: false, reason: 'locked' }
    if (j.error === 'off') return { ok: false, reason: 'off' }
    if (j.error === 'not_installed') return { ok: false, reason: 'not_installed' }
    return { ok: false, reason: 'failed' }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

export const COLLECT_STATUS_LABEL: Record<CollectRun['status'], string> = {
  running: '받는 중',
  ok: '다 받음',
  partial: '일부만 받음',
  empty: '받은 공고 없음',
  error: '실패',
}

/* ---------------- 승인 대기 ---------------- */
export interface GrowthItemRow {
  id: string
  clientId: string
  serviceId: string
  scopeKey: string
  publication: 'PUBLIC_AUTO' | 'REVIEW_REQUIRED' | 'EXPERT_ONLY'
  reviewStatus: 'candidate' | 'approved' | 'rejected'
  title: string
  reason: string
  deadline: string | null
  linkUrl: string | null
  internalNote: string
  state: string
  createdAt: string
}

const ITEM_COLS = 'id,operations_client_id,service_id,scope_key,publication,review_status,title,public_reason,deadline,link_url,internal_note,state,created_at'
function itemFromRow(r: Record<string, unknown>): GrowthItemRow {
  return {
    id: str(r.id),
    clientId: str(r.operations_client_id),
    serviceId: str(r.service_id),
    scopeKey: str(r.scope_key),
    publication: str(r.publication, 'REVIEW_REQUIRED') as GrowthItemRow['publication'],
    reviewStatus: str(r.review_status, 'candidate') as GrowthItemRow['reviewStatus'],
    title: str(r.title),
    reason: str(r.public_reason),
    deadline: nul(r.deadline),
    linkUrl: nul(r.link_url),
    internalNote: str(r.internal_note),
    state: str(r.state, 'new'),
    createdAt: str(r.created_at),
  }
}

/** 오늘(KST) 'YYYY-MM-DD' */
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

/**
 * 담당자 확인을 기다리는 후보 — 아직 고객에게 안 보이는 것 전부.
 * 독립 검토 P2-6: 자동 공개(PUBLIC_AUTO) 후보도 그 규칙이 아직 켜지지 않았으면 고객에게도 안 보이고 승인 대기에도 없었다 → 여기에 넣는다.
 * 숨김 · 끝난 것 · 서비스 전체 숨김 줄은 뺀다.
 */
export async function listPendingItems(ws: string): Promise<GrowthItemRow[]> {
  // 2단계(0038): 고객에게 안 보이는 후보를 DB 한 곳(growth_item_visible)으로 — 화면이 공개 기준을 따로 두지 않는다(독립 검토 P2)
  try {
    const d = await rpc<unknown>('growth_pending_items', { p_workspace_id: ws })
    if (Array.isArray(d)) return (d as Record<string, unknown>[]).map(itemFromRow)
  } catch (cause) {
    if (!isGrowthPhase2Off(cause)) throw cause
  }
  const sb = getSupabaseClient()
  const [items, live] = await Promise.all([
    sb
      .from('growth_items')
      .select(ITEM_COLS)
      .eq('workspace_id', ws)
      .eq('review_status', 'candidate')
      .neq('scope_key', '*')
      .not('state', 'in', '(hidden,expired,done,not_applicable)')
      .order('created_at', { ascending: false })
      .limit(200),
    sb.from('growth_rule_status').select('service_id').eq('status', 'ACTIVE').eq('publication', 'PUBLIC_AUTO').gte('review_due', kstToday()),
  ])
  if (items.error) throw items.error
  // 규칙 표를 못 읽으면 자동 공개 후보도 대기에 둔다(안전 쪽 — 승인하면 그만)
  const liveSet = new Set((live.error ? [] : (live.data ?? [])).map((r) => str((r as Record<string, unknown>).service_id)))
  return (items.data ?? []).map((r) => itemFromRow(r as Record<string, unknown>)).filter((it) => !(it.publication === 'PUBLIC_AUTO' && liveSet.has(it.serviceId)))
}

export async function reviewItem(id: string, decision: 'approve' | 'reject', title?: string, reason?: string): Promise<{ visible: boolean }> {
  const d = await rpc<Record<string, unknown>>('growth_item_review', { p_item_id: id, p_decision: decision, p_title: title ?? null, p_reason: reason ?? null })
  return { visible: d?.visible === true }
}

export const PUBLICATION_LABEL: Record<GrowthItemRow['publication'], string> = {
  PUBLIC_AUTO: '자동 공개 규칙 꺼짐',
  REVIEW_REQUIRED: '담당자 확인 뒤',
  EXPERT_ONLY: '전문가만',
}

export function serviceLabel(serviceId: string): string {
  return serviceById(serviceId)?.label ?? serviceId
}

/* ---------------- 연결된 AX ---------------- */
export type InstallScope = 'growth_items' | 'grant_notices' | 'consultations' | 'reports'
export interface Installation {
  id: string
  clientId: string
  label: string
  installRef: string
  env: 'DEMO' | 'LIVE'
  status: 'pending' | 'active' | 'paused' | 'revoked'
  scopes: InstallScope[]
  consentScopes: InstallScope[]
  deployUrl: string | null
  linkedAt: string | null
  lastSeenAt: string | null
  createdAt: string
}

export async function listInstallations(ws: string): Promise<Installation[]> {
  const { data, error } = await getSupabaseClient()
    .from('growth_installations')
    .select('id,operations_client_id,label,install_ref,env,status,scopes,consent_scopes,deploy_url,linked_at,last_seen_at,created_at')
    .eq('workspace_id', ws)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return (data ?? []).map((x) => {
    const r = x as Record<string, unknown>
    return {
      id: str(r.id),
      clientId: str(r.operations_client_id),
      label: str(r.label),
      installRef: str(r.install_ref),
      env: str(r.env, 'DEMO') === 'LIVE' ? 'LIVE' : 'DEMO',
      status: str(r.status, 'pending') as Installation['status'],
      scopes: arr(r.scopes) as InstallScope[],
      consentScopes: arr(r.consent_scopes) as InstallScope[],
      deployUrl: nul(r.deploy_url),
      linkedAt: nul(r.linked_at),
      lastSeenAt: nul(r.last_seen_at),
      createdAt: str(r.created_at),
    }
  })
}

export interface NewInstallation {
  clientId: string
  label: string
  env: 'DEMO' | 'LIVE'
  scopes: InstallScope[]
  deployUrl: string
  requestKey: string
}

/** 설치 이름표(installRef) — 같은 업체 안에서 겹치지 않게 짧은 무작위 꼬리 */
export function installRefOf(label: string, rand: string): string {
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `${base || 'ax'}-${rand.slice(0, 8)}`
}

export async function createInstallation(ws: string, n: NewInstallation): Promise<string> {
  const d = await rpc<Record<string, unknown>>('growth_install_create', {
    p_workspace_id: ws,
    p_client_id: n.clientId,
    p_label: n.label,
    p_install_ref: installRefOf(n.label, n.requestKey),
    p_env: n.env,
    p_scopes: n.scopes,
    p_service_name: '',
    p_deploy_url: n.deployUrl.trim() || null,
    p_repo_ref: '',
    p_client_key: n.requestKey,
  })
  return str(d?.id)
}

/** 일회성 연결 토큰 — 평문은 이때 한 번만(DB 에는 해시만) */
export async function issueLink(installationId: string, minutes = 30): Promise<{ token: string; expiresAt: string }> {
  const d = await rpc<Record<string, unknown>>('growth_install_issue_link', { p_installation_id: installationId, p_minutes: minutes })
  return { token: str(d?.link_token), expiresAt: str(d?.expires_at) }
}

export async function setInstallStatus(installationId: string, status: 'paused' | 'active' | 'revoked', reason = ''): Promise<void> {
  await rpc('growth_install_set_status', { p_installation_id: installationId, p_status: status, p_reason: reason })
}

export const INSTALL_STATUS_LABEL: Record<Installation['status'], string> = {
  pending: '연결 전',
  active: '연결됨',
  paused: '멈춤',
  revoked: '해제',
}
export const SCOPE_LABEL: Record<InstallScope, string> = {
  growth_items: '성장 항목',
  grant_notices: '공고',
  consultations: '상담',
  reports: '보고서',
}

/* ---------------- 통합 상담 ---------------- */
export type ConsultStatus = 'received' | 'acknowledged' | 'docs_requested' | 'scheduled' | 'reviewed' | 'follow_up' | 'closed' | 'withdrawn'
export interface Consultation {
  id: string
  clientId: string
  channel: 'ax' | 'homepage' | 'os'
  topics: ConsultTopic[]
  message: string
  requesterLabel: string
  status: ConsultStatus
  publicNote: string
  internalNote: string
  createdAt: string
}

export async function listConsultations(ws: string): Promise<Consultation[]> {
  const { data, error } = await getSupabaseClient()
    .from('growth_consultations')
    .select('id,operations_client_id,channel,topics,message,requester_label,status,public_note,internal_note,created_at')
    .eq('workspace_id', ws)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw error
  return (data ?? []).map((x) => {
    const r = x as Record<string, unknown>
    return {
      id: str(r.id),
      clientId: str(r.operations_client_id),
      channel: str(r.channel, 'ax') as Consultation['channel'],
      topics: arr(r.topics) as ConsultTopic[],
      message: str(r.message),
      requesterLabel: str(r.requester_label),
      status: str(r.status, 'received') as ConsultStatus,
      publicNote: str(r.public_note),
      internalNote: str(r.internal_note),
      createdAt: str(r.created_at),
    }
  })
}

export async function setConsultStatus(id: string, status: ConsultStatus, publicNote: string, internalNote: string): Promise<void> {
  await rpc('growth_consult_set_status', { p_id: id, p_status: status, p_public_note: publicNote, p_internal_note: internalNote })
}

export const CONSULT_STATUS_LABEL: Record<ConsultStatus, string> = {
  received: '접수',
  acknowledged: '확인함',
  docs_requested: '서류 요청',
  scheduled: '일정 잡음',
  reviewed: '검토 끝',
  follow_up: '후속 진행',
  closed: '종료',
  withdrawn: '취소',
}

export function topicsText(topics: readonly string[]): string {
  return topics.map((t) => CONSULT_TOPIC_LABEL[t as ConsultTopic] ?? t).join(' · ')
}

/** 첫 화면 숫자 넷 */
export interface CenterSummary {
  collect: CollectStatus
  pending: number
  installs: { active: number; total: number }
  consultsNew: number
}

/* ================= 2단계(0038) — 공고로 보내기 · 다시 볼 항목 · 업체별 진행 · 규칙 관문 ================= */

/** 0038 이 아직 없는가(새 칸 · 새 함수가 없음) — 화면은 2단계 줄만 숨긴다 */
export function isGrowthPhase2Off(cause: unknown): boolean {
  const o = cause as { message?: unknown; code?: unknown } | null
  const msg = [o?.message, o?.code].filter((v) => typeof v === 'string').join(' ') || String(cause)
  return isGrowthCoreOff(cause) || /42703|column .* does not exist/i.test(msg)
}

const NOTICE_COLS = 'id,source_id,title,agency,executor,period_text,category,target,summary,url,hashtags,posted_at,apply_end,version,notice_status,amount_verified'
export interface CentralNotice extends CentralNoticeRow {
  version: number
  noticeStatus: 'normal' | 'corrected' | 'cancelled'
  amountVerified: boolean
}

/** 열린 중앙 공고(취소 · 철회 · 접수 끝 빼고) — 제목 찾기 · 마감 가까운 순 · 200건까지 */
export async function listCentralNotices(query = ''): Promise<CentralNotice[]> {
  let q = getSupabaseClient()
    .from('grant_notices')
    .select(NOTICE_COLS)
    .eq('withdrawn', false)
    .neq('notice_status', 'cancelled')
    .or(`apply_end.is.null,apply_end.gte.${kstToday()}`)
  const word = query.trim().replace(/[%_,()*\\]/g, ' ').trim()
  if (word) q = q.ilike('title', `%${word}%`)
  const { data, error } = await q.order('apply_end', { ascending: true, nullsFirst: false }).limit(200)
  if (error) throw error
  return (data ?? []).map((x) => {
    const r = x as Record<string, unknown>
    return {
      id: str(r.id),
      source_id: str(r.source_id),
      title: str(r.title),
      agency: str(r.agency),
      executor: str(r.executor),
      period_text: str(r.period_text),
      category: str(r.category),
      target: str(r.target),
      summary: str(r.summary),
      url: nul(r.url),
      hashtags: str(r.hashtags),
      posted_at: str(r.posted_at),
      apply_end: nul(r.apply_end),
      version: num(r.version) || 1,
      noticeStatus: str(r.notice_status, 'normal') as CentralNotice['noticeStatus'],
      amountVerified: r.amount_verified === true,
    }
  })
}

export interface PublishResult {
  batchId: string
  published: number
  /** 지금 고객 화면에 보이는 줄(고객이 숨긴 같은 항목 · 규칙 · 공고 탓에 안 보이는 줄은 빠짐) */
  shown: number
  skipped: number
  rows: { clientId: string; id: string | null; visible: boolean; skipped: string | null }[]
}

/** 고른 업체에 한 번에 올리기(승인까지 · 하나라도 오류면 전부 되돌림 · 서비스 숨김 · 닫힌 공고는 건너뜀) */
export async function publishBatch(rows: readonly Record<string, unknown>[]): Promise<PublishResult> {
  const d = await rpc<Record<string, unknown>>('growth_items_publish_batch', { p_rows: rows })
  const list = Array.isArray(d?.rows) ? (d.rows as Record<string, unknown>[]) : []
  return {
    batchId: str(d?.batch_id),
    published: num(d?.published),
    shown: typeof d?.shown === 'number' ? d.shown : num(d?.published),
    skipped: num(d?.skipped),
    rows: list.map((r) => ({ clientId: str(r.client_id), id: nul(r.id), visible: r.visible === true, skipped: nul(r.skipped) })),
  }
}

export interface RereviewRow {
  id: string
  clientId: string
  serviceId: string
  title: string
  reviewStatus: string
  state: string
  reasons: string[]
}
export async function listRereview(ws: string): Promise<RereviewRow[]> {
  const d = await rpc<unknown>('growth_items_rereview', { p_workspace_id: ws })
  return (Array.isArray(d) ? (d as Record<string, unknown>[]) : []).map((r) => ({
    id: str(r.id),
    clientId: str(r.client_id),
    serviceId: str(r.service_id),
    title: str(r.title),
    reviewStatus: str(r.review_status),
    state: str(r.state),
    reasons: arr(r.reasons),
  }))
}

/** 끝난(expired) 항목 다시 열기 — 공고가 다시 열렸을 때만(마감 연장 · 취소 정정) */
export async function reopenItem(itemId: string): Promise<{ visible: boolean }> {
  const d = await rpc<Record<string, unknown>>('growth_item_reopen', { p_item_id: itemId, p_note: '센터에서 다시 열기' })
  return { visible: d?.visible === true }
}

export interface RemedyTask {
  title: string
  reason: string
  deadline?: string | null
}
/** 보완 과제(1~5개) — 그 항목 아래 승인된 과제로 */
export async function addRemedies(itemId: string, tasks: readonly RemedyTask[]): Promise<number> {
  const d = await rpc<Record<string, unknown>>('growth_item_add_remedies', {
    p_item_id: itemId,
    p_tasks: tasks.map((t) => ({ title: t.title.trim(), reason: t.reason.trim(), deadline: t.deadline || null })),
  })
  return Array.isArray(d?.tasks) ? (d.tasks as Record<string, unknown>[]).filter((x) => typeof x.id === 'string').length : 0
}

export interface ClientItem {
  id: string
  clientId: string
  serviceId: string
  title: string
  state: string
  reviewStatus: string
  itemKind: 'recommendation' | 'obligation' | 'remedy'
  parentId: string | null
  deadline: string | null
  eligibility: string
  updatedAt: string
}
/** 작업공간의 성장 항목(업체별 진행 · 관심 수) — 서비스 전체 숨김 줄 빼고 */
export async function listClientItems(ws: string, clientId?: string): Promise<ClientItem[]> {
  let q = getSupabaseClient()
    .from('growth_items')
    .select('id,operations_client_id,service_id,title,state,review_status,item_kind,parent_item_id,deadline,eligibility,state_changed_at')
    .eq('workspace_id', ws)
    .neq('scope_key', '*')
  if (clientId) q = q.eq('operations_client_id', clientId)
  const { data, error } = await q.order('state_changed_at', { ascending: false }).limit(1000)
  if (error) throw error
  return (data ?? []).map((x) => {
    const r = x as Record<string, unknown>
    return {
      id: str(r.id),
      clientId: str(r.operations_client_id),
      serviceId: str(r.service_id),
      title: str(r.title),
      state: str(r.state, 'new'),
      reviewStatus: str(r.review_status, 'candidate'),
      itemKind: str(r.item_kind, 'recommendation') as ClientItem['itemKind'],
      parentId: nul(r.parent_item_id),
      deadline: nul(r.deadline),
      eligibility: str(r.eligibility, 'unknown'),
      updatedAt: str(r.state_changed_at),
    }
  })
}

/** 항목마다 본 사람 수(AX 사용자 · 홈페이지 계정 · 사람마다 한 번) */
export async function viewCounts(itemIds: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  if (itemIds.length === 0) return out
  const { data, error } = await getSupabaseClient().from('growth_item_views').select('item_id').in('item_id', itemIds.slice(0, 300)).limit(3000)
  if (error) throw error
  for (const x of data ?? []) {
    const id = str((x as Record<string, unknown>).item_id)
    out.set(id, (out.get(id) ?? 0) + 1)
  }
  return out
}

export interface TimelineEntry {
  at: string
  kind: 'item' | 'consult' | 'view' | 'service'
  title: string
  from: string | null
  to: string | null
  actor: string | null
  viewers: number
}
export async function clientTimeline(ws: string, clientId: string): Promise<TimelineEntry[]> {
  const d = await rpc<unknown>('growth_client_timeline', { p_workspace_id: ws, p_client_id: clientId, p_limit: 60 })
  return (Array.isArray(d) ? (d as Record<string, unknown>[]) : []).map((r) => ({
    at: str(r.at),
    kind: str(r.kind, 'item') as TimelineEntry['kind'],
    title: str(r.title),
    from: nul(r.from),
    to: nul(r.to),
    actor: nul(r.actor),
    viewers: num(r.viewers),
  }))
}

/** 고객 화면에 지금 보이는 모양(고객 함수와 같은 목록 · 기록 0) */
export interface PreviewItem {
  id: string
  title: string
  reason: string
  deadline: string | null
  obligation: boolean
  checkNeeded: boolean
  amountLabel: string
  featured: boolean
}
export async function previewClient(ws: string, clientId: string): Promise<PreviewItem[]> {
  const d = await rpc<unknown>('growth_preview_items', { p_workspace_id: ws, p_client_id: clientId })
  return (Array.isArray(d) ? (d as Record<string, unknown>[]) : []).map((r) => ({
    id: str(r.id),
    title: str(r.title),
    reason: str(r.reason),
    deadline: nul(r.deadline),
    obligation: r.obligation === true,
    checkNeeded: r.check_needed === true,
    amountLabel: str((r.amount as Record<string, unknown> | null)?.label),
    featured: r.featured === true,
  }))
}

export interface RuleGate {
  serviceId: string
  live: boolean
  blocks: string[]
}
/** 규칙마다 자동 공개 여부와 막는 까닭(우선 규칙 + 줄이 있는 것) */
export async function ruleGates(): Promise<RuleGate[]> {
  const d = await rpc<unknown>('growth_rule_gates', { p_service_ids: null })
  return (Array.isArray(d) ? (d as Record<string, unknown>[]) : []).map((r) => ({ serviceId: str(r.service_id), live: r.live === true, blocks: arr(r.blocks) }))
}

/* ================= 3단계(0039) — 중앙 엔진 실행(서버가 후보 계산 · 안전 모드) ================= */

export type EngineCategory = 'visible' | 'auto_ready' | 'needs_approval' | 'under_review' | 'data_short' | 'excluded' | 'hidden'
export const ENGINE_CATEGORY_ORDER: EngineCategory[] = ['needs_approval', 'auto_ready', 'under_review', 'data_short', 'visible', 'excluded', 'hidden']
export const ENGINE_CATEGORY_LABEL: Record<EngineCategory, string> = {
  visible: '고객에게 보임',
  auto_ready: '자동 공개 가능',
  needs_approval: '승인 필요',
  under_review: '검토 중',
  data_short: '자료 부족',
  excluded: '제외',
  hidden: '고객이 숨김',
}
export const ENGINE_RUN_STATUS_LABEL: Record<string, string> = { running: '도는 중', done: '다 됨', partial: '일부(이어서 할 수 있음)', stopped: '멈춤', error: '실패' }

export interface EngineRun {
  id: string
  scope: 'all' | 'client'
  clientId: string | null
  trigger: 'manual' | 'cron'
  status: string
  total: number
  done: number
  failed: number
  created: number
  refreshed: number
  stale: number
  errorCode: string
  idempotencyKey: string
  startedAt: string
  finishedAt: string
}
export interface EngineClient {
  clientId: string
  company: string
  lastAt: string
  status: 'ok' | 'error'
  errorCode: string
  counts: Partial<Record<EngineCategory | 'asks', number>>
  asks: { serviceId: string; ask: string }[]
}
export interface EngineStatus {
  config: { paused: boolean; autoPublish: boolean; cronEnabled: boolean; secretSet: boolean; cronTarget: boolean }
  runs: EngineRun[]
  clients: EngineClient[]
}

/** 0039 가 아직 없는가 — 엔진 줄만 숨긴다 */
function isEngineOff(cause: unknown): boolean {
  const o = cause as { message?: unknown; code?: unknown } | null
  const msg = [o?.message, o?.code].filter((v) => typeof v === 'string').join(' ') || String(cause)
  return isGrowthCoreOff(cause) || /PGRST202|42883|growth_engine_status/i.test(msg)
}

export async function engineStatus(ws: string): Promise<EngineStatus | null> {
  let d: Record<string, unknown> | null
  try {
    d = await rpc<Record<string, unknown>>('growth_engine_status', { p_workspace_id: ws })
  } catch (cause) {
    if (isEngineOff(cause)) return null
    throw cause
  }
  const c = (d?.config ?? {}) as Record<string, unknown>
  const runs = (Array.isArray(d?.runs) ? (d.runs as Record<string, unknown>[]) : []).map((r) => ({
    id: str(r.id),
    scope: (r.scope === 'client' ? 'client' : 'all') as EngineRun['scope'],
    clientId: typeof r.client_id === 'string' ? r.client_id : null,
    trigger: (r.trigger === 'cron' ? 'cron' : 'manual') as EngineRun['trigger'],
    status: str(r.status),
    total: num(r.clients_total),
    done: num(r.clients_done),
    failed: num(r.clients_failed),
    created: num(r.items_created),
    refreshed: num(r.items_refreshed),
    stale: num(r.items_stale),
    errorCode: str(r.error_code),
    idempotencyKey: str(r.idempotency_key),
    startedAt: str(r.started_at),
    finishedAt: str(r.finished_at),
  }))
  const clients = (Array.isArray(d?.clients) ? (d.clients as Record<string, unknown>[]) : []).map((r) => {
    const counts: EngineClient['counts'] = {}
    for (const [k, v] of Object.entries((r.counts ?? {}) as Record<string, unknown>)) if (typeof v === 'number') counts[k as EngineCategory] = v
    return {
      clientId: str(r.client_id),
      company: str(r.company),
      lastAt: str(r.last_at),
      status: (r.status === 'error' ? 'error' : 'ok') as EngineClient['status'],
      errorCode: str(r.error_code),
      counts,
      asks: (Array.isArray(r.asks) ? (r.asks as Record<string, unknown>[]) : []).map((a) => ({ serviceId: str(a.serviceId), ask: str(a.ask) })).filter((a) => a.ask),
    }
  })
  return {
    config: { paused: c.paused === true, autoPublish: c.auto_publish === true, cronEnabled: c.cron_enabled === true, secretSet: c.secret_set === true, cronTarget: c.cron_target === true },
    runs,
    clients,
  }
}

/** 멈춤 · 다시 켬 · 예약 대상 넣기/빼기 — 예약 켜기 · 자동 공개 켜기는 여기 없다(SQL · 대표 승인 뒤) */
export async function engineSet(ws: string, action: 'pause' | 'resume' | 'target_on' | 'target_off'): Promise<void> {
  await rpc('growth_engine_set', { p_workspace_id: ws, p_action: action })
}

export type EngineRunResult =
  | { ok: true; status: string; done: number; failed: number; created: number; refreshed: number; stale: number; already: boolean }
  | { ok: false; reason: 'off' | 'paused' | 'locked' | 'running' | 'not_allowed' | 'not_installed' | 'failed' }

/** 대표 수동 실행 — 서버 함수가 후보를 계산해 넣는다(같은 requestId 면 멈춘 자리부터) */
export async function engineRun(ws: string, requestId: string, clientId: string | null = null): Promise<EngineRunResult> {
  try {
    const r = await fetch('/api/growth-engine', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, workspaceId: ws, clientId }),
    })
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
    if (r.ok) return { ok: true, status: str(j.status, 'done'), done: num(j.done), failed: num(j.failed), created: num(j.created), refreshed: num(j.refreshed), stale: num(j.stale), already: j.already === true }
    if (j.error === 'paused') return { ok: false, reason: 'paused' }
    if (j.error === 'locked') return { ok: false, reason: 'locked' }
    if (j.error === 'running') return { ok: false, reason: 'running' }
    if (r.status === 403) return { ok: false, reason: 'not_allowed' }
    if (j.error === 'not_installed') return { ok: false, reason: 'not_installed' }
    if (j.error === 'off' || j.error === 'disabled') return { ok: false, reason: 'off' }
    return { ok: false, reason: 'failed' }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
