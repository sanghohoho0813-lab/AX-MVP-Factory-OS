/**
 * 고객 플랫폼 브릿지 저장소 — 고객 이벤트·연결·공개 업데이트·요청·공유 서류.
 *
 * supabase 모드: 브릿지 테이블(workspace_id RLS)과 portal_preview_project RPC.
 * local 모드: localStorage 어댑터. 고객 플랫폼이 없으므로 이벤트는 "샘플 만들기"로만 생긴다(DEMO 표시).
 *
 * 이 파일의 어떤 함수도 고객 인증을 우회하지 않는다. 고객이 보는 화면의 미리보기는
 * 고객용 투영과 같은 SQL(portal_project_projection)을 워크스페이스 멤버 권한으로 호출한 결과다.
 */

import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import { nowIso, todayLocalDate } from '../lib/appClock'
import { generateId, notifyStoreChanged, readJson, STORAGE_KEYS, writeJson } from '../storage/localStore'
import { insertOnce, sameSig } from './insertOnce'
import { isCustomerStage, suggestServiceForProduct, type CustomerStage } from '../config/serviceCatalog'
import type {
  CustomerEvent,
  CustomerEventPriority,
  CustomerEventStatus,
  CustomerEventType,
  PortalClientLink,
  PortalDocument,
  PortalDocumentStatus,
  PortalProjection,
  PortalRequest,
  PortalRequestStatus,
  PortalUpdate,
  PortalUpdateCategory,
} from '../types/bridge'

/* ------------------------------------------------------------------ */
/* 표시용 사전                                                            */
/* ------------------------------------------------------------------ */

export const EVENT_TYPE_LABEL: Record<CustomerEventType, string> = {
  diagnosis_completed: '사업 진단 완료',
  consultation_requested: '상담 신청',
  service_order_created: '서비스 주문',
  document_uploaded: '서류 업로드',
  customer_request_created: '고객 요청',
  customer_action_completed: '요청 조치 완료',
  customer_reply: '고객 답변',
  profile_updated: '고객 정보 변경',
  customer_signed_up: '회원가입',
}

export const EVENT_STATUS_LABEL: Record<CustomerEventStatus, string> = {
  new: '새 신청',
  linked: '연결됨',
  in_progress: '처리 중',
  resolved: '처리 완료',
  ignored: '보류',
}

export const EVENT_PRIORITY_LABEL: Record<CustomerEventPriority, string> = {
  high: '지금',
  medium: '오늘 중',
  low: '참고',
}

export const UPDATE_CATEGORY_LABEL: Record<PortalUpdateCategory, string> = {
  progress: '진행 상황',
  document_request: '서류 요청',
  result: '결과 안내',
  notice: '안내',
  question: '확인 요청',
}

export const REQUEST_TYPE_LABEL: Record<PortalRequest['requestType'], string> = {
  document: '서류 문의',
  schedule: '일정 문의',
  status: '진행상태 문의',
  consultation: '추가 상담',
  info_change: '정보 수정',
  other: '기타',
}

export const REQUEST_STATUS_LABEL: Record<PortalRequestStatus, string> = {
  open: '답변 대기',
  answered: '답변함',
  resolved: '해결',
  closed: '종료',
}

export const DOCUMENT_STATUS_LABEL: Record<PortalDocumentStatus, string> = {
  requested: '요청함',
  uploaded: '고객 업로드됨',
  verified: '확인 완료',
  rejected: '다시 요청',
}

/** 이벤트 한 줄 요약 — 고객이 제출한 값만으로 만든다 */
export function eventSummary(e: CustomerEvent): { who: string; what: string } {
  const p = e.payload
  const str = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '')
  const who = str('company_name') || str('company') || str('buyer_name') || str('representative_name') || str('name') || '고객'
  switch (e.eventType) {
    case 'diagnosis_completed':
      return { who, what: `사업 진단을 마쳤습니다${str('lead_grade') ? ` · 등급 ${str('lead_grade')}` : ''}` }
    case 'consultation_requested':
      return { who, what: `상담을 신청했습니다${str('program') ? ` · ${str('program')}` : ''}` }
    case 'service_order_created': {
      // 상품 코드(venture-certification)를 그대로 보여 주면 읽을 수 없다.
      // 아는 코드면 한글 이름으로 바꾼다.
      const slug = str('product_slug')
      const name = (slug && suggestServiceForProduct(slug)?.label) || slug || '상품'
      return { who, what: `서비스를 주문했습니다 · ${name}${str('order_number') ? ` (${str('order_number')})` : ''}` }
    }
    case 'document_uploaded':
      return { who, what: `서류를 올렸습니다 · ${str('title') || str('file_name') || '파일'}` }
    case 'customer_request_created':
      return { who, what: `요청을 보냈습니다 · ${str('title') || REQUEST_TYPE_LABEL[(str('request_type') as PortalRequest['requestType']) || 'other']}` }
    case 'customer_action_completed':
      return { who, what: `요청하신 조치를 마쳤습니다 · ${str('title')}` }
    case 'customer_reply':
      return { who, what: '답변을 남겼습니다' }
    case 'profile_updated':
      return { who, what: '계정 정보를 바꿨습니다' }
    case 'customer_signed_up': {
      // D-106: 이름 · 회사 · 이메일 중 있는 것만 — 가입 양식에 회사를 안 적는 사람도 많다
      const email = str('email')
      const person = str('name')
      const extra = [person && person !== who ? person : '', email].filter(Boolean).join(' · ')
      return { who, what: `고객 플랫폼에 회원가입했습니다${extra ? ` · ${extra}` : ''}` }
    }
  }
}

/* ------------------------------------------------------------------ */
/* 우선순위 정렬 — 설명 가능한 규칙                                       */
/* ------------------------------------------------------------------ */

const PRIORITY_RANK: Record<CustomerEventPriority, number> = { high: 0, medium: 1, low: 2 }
const STATUS_RANK: Record<CustomerEventStatus, number> = { new: 0, linked: 1, in_progress: 2, ignored: 3, resolved: 4 }

export function sortEvents(events: CustomerEvent[]): CustomerEvent[] {
  return [...events].sort((a, b) => {
    if (STATUS_RANK[a.status] !== STATUS_RANK[b.status]) return STATUS_RANK[a.status] - STATUS_RANK[b.status]
    if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    return b.occurredAt.localeCompare(a.occurredAt)
  })
}

export function isOpenEvent(e: CustomerEvent): boolean {
  return e.status === 'new' || e.status === 'linked' || e.status === 'in_progress'
}

/** 이 날수 이상 열려 있으면 "N일째 대기"를 띄운다. 넘으면 빨간색. */
export const WAITING_WARN_DAYS = 2
export const WAITING_DANGER_DAYS = 5

/**
 * 열린 상담신청이 들어온 날부터 오늘까지 며칠째인지 (사람 기준 날짜, 같은 날이면 0).
 * 닫힌 건·날짜를 못 읽는 건은 null — 기다리는 중이 아니다.
 */
export function waitingDays(e: CustomerEvent, today: string): number | null {
  if (!isOpenEvent(e)) return null
  const at = new Date(e.occurredAt)
  if (Number.isNaN(at.getTime())) return null
  const from = todayLocalDate(at)
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))
  const b = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))
  if (Number.isNaN(b)) return null
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

/** 배지로 보여 줄 만큼 오래 기다렸는지 — 'warn' | 'danger' | null */
export function waitingLevel(days: number | null): 'warn' | 'danger' | null {
  if (days === null || days < WAITING_WARN_DAYS) return null
  return days >= WAITING_DANGER_DAYS ? 'danger' : 'warn'
}

/* ------------------------------------------------------------------ */
/* 정규화 · 행 변환                                                        */
/* ------------------------------------------------------------------ */

function isLocal(): boolean {
  return getDataModeConfig().mode === 'local'
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}
function nul(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null
}

function normalizeEvent(v: Partial<CustomerEvent>): CustomerEvent {
  const now = nowIso()
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    portalClientLinkId: v.portalClientLinkId ?? null,
    operationsClientId: v.operationsClientId ?? null,
    profileId: v.profileId ?? null,
    eventType: (v.eventType as CustomerEventType) ?? 'customer_request_created',
    sourceType: v.sourceType ?? 'manual',
    sourceId: v.sourceId ?? generateId(),
    dedupeKey: v.dedupeKey ?? `${v.sourceType ?? 'manual'}:${v.sourceId ?? generateId()}:${v.eventType ?? 'x'}`,
    payloadVersion: v.payloadVersion ?? 1,
    payload: v.payload && typeof v.payload === 'object' ? v.payload : {},
    priority: (v.priority as CustomerEventPriority) ?? 'medium',
    status: (v.status as CustomerEventStatus) ?? 'new',
    occurredAt: v.occurredAt ?? now,
    receivedAt: v.receivedAt ?? now,
    handledAt: v.handledAt ?? null,
    handlingNote: v.handlingNote ?? '',
    createdAt: v.createdAt ?? now,
    updatedAt: v.updatedAt ?? now,
  }
}

function eventFromRow(r: Record<string, unknown>): CustomerEvent {
  return normalizeEvent({
    id: String(r.id),
    workspaceId: nul(r.workspace_id),
    portalClientLinkId: nul(r.portal_client_link_id),
    operationsClientId: nul(r.operations_client_id),
    profileId: nul(r.profile_id),
    eventType: r.event_type as CustomerEventType,
    sourceType: str(r.source_type),
    sourceId: str(r.source_id),
    dedupeKey: str(r.dedupe_key),
    payloadVersion: typeof r.payload_version === 'number' ? r.payload_version : 1,
    payload: (r.customer_safe_payload as Record<string, unknown>) ?? {},
    priority: r.priority as CustomerEventPriority,
    status: r.status as CustomerEventStatus,
    occurredAt: str(r.occurred_at),
    receivedAt: str(r.received_at),
    handledAt: nul(r.handled_at),
    handlingNote: str(r.handling_note),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  })
}

function normalizeLink(v: Partial<PortalClientLink>): PortalClientLink {
  const now = nowIso()
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    operationsClientId: v.operationsClientId ?? '',
    profileId: v.profileId ?? '',
    organizationId: v.organizationId ?? null,
    primaryProjectId: v.primaryProjectId ?? null,
    status: v.status ?? 'active',
    customerStage: isCustomerStage(v.customerStage) ? v.customerStage : 'preparing',
    displayName: v.displayName ?? '',
    consultantName: v.consultantName ?? '',
    linkedAt: v.linkedAt ?? now,
    createdAt: v.createdAt ?? now,
    updatedAt: v.updatedAt ?? now,
    profileEmail: v.profileEmail ?? '',
    profileName: v.profileName ?? '',
  }
}

function linkFromRow(r: Record<string, unknown>): PortalClientLink {
  const profile = (r.profiles as Record<string, unknown> | null) ?? null
  return normalizeLink({
    id: String(r.id),
    workspaceId: nul(r.workspace_id),
    operationsClientId: str(r.operations_client_id),
    profileId: str(r.profile_id),
    organizationId: nul(r.organization_id),
    primaryProjectId: nul(r.primary_project_id),
    status: r.status as PortalClientLink['status'],
    customerStage: r.customer_stage as CustomerStage,
    displayName: str(r.display_name),
    consultantName: str(r.consultant_name),
    linkedAt: str(r.linked_at),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    profileEmail: profile ? str(profile.email) : '',
    profileName: profile ? str(profile.name) : '',
  })
}

function normalizeUpdate(v: Partial<PortalUpdate>): PortalUpdate {
  const now = nowIso()
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    portalClientLinkId: v.portalClientLinkId ?? '',
    projectId: v.projectId ?? null,
    category: v.category ?? 'progress',
    title: v.title ?? '',
    body: v.body ?? '',
    status: v.status ?? 'draft',
    customerActionRequired: v.customerActionRequired === true,
    customerActionLabel: v.customerActionLabel ?? '',
    dueDate: v.dueDate ?? '',
    customerCompletedAt: v.customerCompletedAt ?? null,
    publishedAt: v.publishedAt ?? null,
    createdAt: v.createdAt ?? now,
    updatedAt: v.updatedAt ?? now,
  }
}

function updateFromRow(r: Record<string, unknown>): PortalUpdate {
  return normalizeUpdate({
    id: String(r.id),
    workspaceId: nul(r.workspace_id),
    portalClientLinkId: str(r.portal_client_link_id),
    projectId: nul(r.project_id),
    category: r.category as PortalUpdateCategory,
    title: str(r.title),
    body: str(r.body),
    status: r.status as PortalUpdate['status'],
    customerActionRequired: r.customer_action_required === true,
    customerActionLabel: str(r.customer_action_label),
    dueDate: str(r.due_date),
    customerCompletedAt: nul(r.customer_completed_at),
    publishedAt: nul(r.published_at),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  })
}

function normalizeRequest(v: Partial<PortalRequest>): PortalRequest {
  const now = nowIso()
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    portalClientLinkId: v.portalClientLinkId ?? '',
    projectId: v.projectId ?? null,
    requestType: v.requestType ?? 'other',
    title: v.title ?? '',
    body: v.body ?? '',
    status: v.status ?? 'open',
    answer: v.answer ?? '',
    createdAt: v.createdAt ?? now,
    answeredAt: v.answeredAt ?? null,
    resolvedAt: v.resolvedAt ?? null,
    updatedAt: v.updatedAt ?? now,
  }
}

function requestFromRow(r: Record<string, unknown>): PortalRequest {
  return normalizeRequest({
    id: String(r.id),
    workspaceId: nul(r.workspace_id),
    portalClientLinkId: str(r.portal_client_link_id),
    projectId: nul(r.project_id),
    requestType: r.request_type as PortalRequest['requestType'],
    title: str(r.title),
    body: str(r.body),
    status: r.status as PortalRequestStatus,
    answer: str(r.answer),
    createdAt: str(r.created_at),
    answeredAt: nul(r.answered_at),
    resolvedAt: nul(r.resolved_at),
    updatedAt: str(r.updated_at),
  })
}

function normalizeDocument(v: Partial<PortalDocument>): PortalDocument {
  const now = nowIso()
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    portalClientLinkId: v.portalClientLinkId ?? '',
    projectId: v.projectId ?? null,
    operationsClientId: v.operationsClientId ?? '',
    documentType: v.documentType ?? 'other',
    title: v.title ?? '',
    storagePath: v.storagePath ?? '',
    fileName: v.fileName ?? '',
    fileSize: v.fileSize ?? null,
    mimeType: v.mimeType ?? '',
    source: v.source ?? 'internal',
    visibility: v.visibility ?? 'internal_only',
    status: v.status ?? 'requested',
    customerNote: v.customerNote ?? '',
    internalNote: v.internalNote ?? '',
    requestedAt: v.requestedAt ?? null,
    uploadedAt: v.uploadedAt ?? null,
    verifiedAt: v.verifiedAt ?? null,
    createdAt: v.createdAt ?? now,
    updatedAt: v.updatedAt ?? now,
  }
}

function documentFromRow(r: Record<string, unknown>): PortalDocument {
  return normalizeDocument({
    id: String(r.id),
    workspaceId: nul(r.workspace_id),
    portalClientLinkId: str(r.portal_client_link_id),
    projectId: nul(r.project_id),
    operationsClientId: str(r.operations_client_id),
    documentType: str(r.document_type),
    title: str(r.title),
    storagePath: str(r.storage_path),
    fileName: str(r.file_name),
    fileSize: typeof r.file_size === 'number' ? r.file_size : null,
    mimeType: str(r.mime_type),
    source: r.source as PortalDocument['source'],
    visibility: r.visibility as PortalDocument['visibility'],
    status: r.status as PortalDocumentStatus,
    customerNote: str(r.customer_note),
    internalNote: str(r.internal_note),
    requestedAt: nul(r.requested_at),
    uploadedAt: nul(r.uploaded_at),
    verifiedAt: nul(r.verified_at),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  })
}

/* ------------------------------------------------------------------ */
/* 로컬 어댑터                                                            */
/* ------------------------------------------------------------------ */

const local = {
  events: () => readJson<Partial<CustomerEvent>[]>(STORAGE_KEYS.customerEvents, []).map(normalizeEvent),
  links: () => readJson<Partial<PortalClientLink>[]>(STORAGE_KEYS.portalLinks, []).map(normalizeLink),
  updates: () => readJson<Partial<PortalUpdate>[]>(STORAGE_KEYS.portalUpdates, []).map(normalizeUpdate),
  requests: () => readJson<Partial<PortalRequest>[]>(STORAGE_KEYS.portalRequests, []).map(normalizeRequest),
  documents: () => readJson<Partial<PortalDocument>[]>(STORAGE_KEYS.portalDocuments, []).map(normalizeDocument),
  write(key: string, value: unknown) {
    writeJson(key, value)
    notifyStoreChanged()
  },
}

/* ------------------------------------------------------------------ */
/* 고객 이벤트                                                            */
/* ------------------------------------------------------------------ */

export async function listEvents(workspaceId: string | null): Promise<CustomerEvent[]> {
  if (isLocal()) return sortEvents(local.events())
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('customer_events')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('occurred_at', { ascending: false })
    .limit(500)
  if (error) throw error
  return sortEvents((data ?? []).map((r) => eventFromRow(r as Record<string, unknown>)))
}

export async function updateEvent(
  event: CustomerEvent,
  patch: Partial<Pick<CustomerEvent, 'status' | 'handlingNote' | 'portalClientLinkId' | 'operationsClientId'>>,
): Promise<CustomerEvent> {
  const next = normalizeEvent({ ...event, ...patch, updatedAt: nowIso() })
  if (patch.status === 'resolved' || patch.status === 'ignored') next.handledAt = event.handledAt ?? nowIso()
  if (patch.status === 'new' || patch.status === 'linked' || patch.status === 'in_progress') next.handledAt = null
  if (isLocal()) {
    local.write(STORAGE_KEYS.customerEvents, local.events().map((e) => (e.id === next.id ? next : e)))
    return next
  }
  const { data, error } = await getSupabaseClient()
    .from('customer_events')
    .update({
      status: next.status,
      handling_note: next.handlingNote,
      portal_client_link_id: next.portalClientLinkId,
      operations_client_id: next.operationsClientId,
      handled_at: next.handledAt,
    })
    .eq('id', event.id)
    .select()
    .single()
  if (error) throw error
  // D-222 클라우드에서도 바꿨다고 알린다 — 예전에는 처리 완료 · 보류로 바꿔도 종 · 메뉴 숫자가 새로고침 전까지 그대로였다
  notifyStoreChanged()
  return eventFromRow(data as Record<string, unknown>)
}

/**
 * 로컬 모드 — 이 앱 안의 공개 화면(지원사업 찾기 · D-141)에서 들어온 신청을 이 브라우저 이벤트함에 넣는다.
 * 클라우드 모드에서는 고객 안전 함수(portal_*)가 넣으므로 여기로 오지 않는다.
 */
export function recordLocalEvent(input: Pick<CustomerEvent, 'eventType' | 'sourceType' | 'sourceId' | 'priority' | 'payload'>): CustomerEvent {
  if (!isLocal()) throw new Error('로컬 모드에서만 씁니다.')
  const event = normalizeEvent({ ...input, dedupeKey: `${input.sourceType}:${input.sourceId}:${input.eventType}`, occurredAt: nowIso() })
  local.write(STORAGE_KEYS.customerEvents, [event, ...local.events().filter((e) => e.dedupeKey !== event.dedupeKey)])
  return event
}

/**
 * 로컬 데모 전용 — 고객 플랫폼이 없는 로컬 모드에서 흐름을 보여주기 위한 샘플 이벤트.
 * payload 에 demo:true 를 넣어 화면에서 DEMO 로 표시한다. supabase 모드에서는 동작하지 않는다.
 */
export function seedDemoEvents(): CustomerEvent[] {
  if (!isLocal()) throw new Error('샘플 이벤트는 로컬 데모 모드에서만 만들 수 있습니다.')
  const now = nowIso()
  const samples: Partial<CustomerEvent>[] = [
    {
      eventType: 'diagnosis_completed',
      sourceType: 'demo_lead',
      sourceId: 'demo-lead-1',
      priority: 'high',
      payload: { demo: true, company_name: '한빛정밀(샘플)', representative_name: '김대표', phone: '010-0000-0001', email: 'demo1@example.com', industry: '제조업', business_type: 'corp', lead_grade: 'A' },
      occurredAt: now,
    },
    {
      eventType: 'service_order_created',
      sourceType: 'demo_order',
      sourceId: 'demo-order-1',
      priority: 'high',
      payload: { demo: true, order_number: 'SO-DEMO-0001', product_slug: 'venture-certification', company_name: '푸른물류(샘플)', buyer_name: '이대표', buyer_email: 'demo2@example.com', status: 'payment_confirmed' },
      occurredAt: now,
    },
    {
      eventType: 'customer_request_created',
      sourceType: 'demo_request',
      sourceId: 'demo-request-1',
      priority: 'medium',
      payload: { demo: true, company_name: '한빛정밀(샘플)', request_type: 'status', title: '벤처인증 진행 상황이 궁금합니다' },
      occurredAt: now,
    },
    {
      eventType: 'customer_signed_up',
      sourceType: 'demo_signup',
      sourceId: 'demo-signup-1',
      priority: 'medium',
      payload: { demo: true, name: '정새봄', email: 'demo3@example.com', phone: '010-0000-0003', company_name: '새봄식품(샘플)', signup_source: 'miraeailab.com' },
      occurredAt: now,
    },
  ]
  const existing = local.events()
  const created = samples
    .map((s) => normalizeEvent({ ...s, dedupeKey: `${s.sourceType}:${s.sourceId}:${s.eventType}` }))
    .filter((e) => !existing.some((x) => x.dedupeKey === e.dedupeKey))
  local.write(STORAGE_KEYS.customerEvents, [...created, ...existing])
  return created
}

/* ------------------------------------------------------------------ */
/* 연결                                                                    */
/* ------------------------------------------------------------------ */

const LINK_SELECT = '*, profiles:profile_id(email)'

export async function listLinks(workspaceId: string | null): Promise<PortalClientLink[]> {
  if (isLocal()) return local.links()
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('portal_client_links')
    .select(LINK_SELECT)
    .eq('workspace_id', workspaceId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => linkFromRow(r as Record<string, unknown>))
}

export async function listLinksForClient(workspaceId: string | null, clientId: string): Promise<PortalClientLink[]> {
  const all = await listLinks(workspaceId)
  return all.filter((l) => l.operationsClientId === clientId)
}

/** 고객 계정 찾기 — 이메일로. 후보를 보여줄 뿐 자동으로 연결하지 않는다. */
export async function findProfileByEmail(email: string): Promise<{ id: string; email: string } | null> {
  const q = email.trim().toLowerCase()
  if (!q) return null
  if (isLocal()) {
    // 로컬 데모: 이메일을 그대로 가짜 계정으로 취급한다(DEMO)
    return { id: `demo-profile:${q}`, email: q }
  }
  // D-153: 정확히 같은 이메일만(예전 ilike 는 '_' 를 아무 글자로 봐 kim_a@ 가 kim.a@ 와 이어질 수 있었다).
  //        직원은 고객 계정 표를 못 읽으므로(RLS) 직원 전용 조회 함수(0018)를 먼저 쓰고, 없으면 같은 이메일로 직접 찾는다.
  const sb = getSupabaseClient()
  const viaRpc = await sb.rpc('staff_find_customer_profile', { p_email: q })
  if (!viaRpc.error) {
    const row = (Array.isArray(viaRpc.data) ? viaRpc.data[0] : viaRpc.data) as { id: string; email: string } | null | undefined
    return row?.id ? { id: row.id, email: row.email } : null
  }
  const { data, error } = await sb.from('profiles').select('id, email').eq('email', q).limit(1)
  if (error) throw new Error('고객 계정을 조회하지 못했습니다. 관리자 권한이 필요할 수 있습니다.')
  const row = (data ?? [])[0] as { id: string; email: string } | undefined
  return row ? { id: row.id, email: row.email } : null
}

export async function createLink(
  workspaceId: string | null,
  input: { operationsClientId: string; profileId: string; profileEmail: string; displayName?: string; consultantName?: string; customerStage?: CustomerStage },
): Promise<PortalClientLink> {
  const link = normalizeLink({
    workspaceId,
    operationsClientId: input.operationsClientId,
    profileId: input.profileId,
    profileEmail: input.profileEmail,
    displayName: input.displayName ?? '',
    consultantName: input.consultantName ?? '',
    customerStage: input.customerStage ?? 'preparing',
  })
  if (isLocal()) {
    const existing = local.links()
    if (existing.some((l) => l.operationsClientId === link.operationsClientId && l.profileId === link.profileId)) {
      throw new Error('이미 연결된 계정입니다.')
    }
    local.write(STORAGE_KEYS.portalLinks, [link, ...existing])
    return link
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('portal_client_links')
    .insert({
      workspace_id: workspaceId,
      operations_client_id: link.operationsClientId,
      profile_id: link.profileId,
      display_name: link.displayName || null,
      consultant_name: link.consultantName || null,
      customer_stage: link.customerStage,
    })
    .select(LINK_SELECT)
    .single()
  if (error) throw error
  return linkFromRow(data as Record<string, unknown>)
}

export async function updateLink(
  link: PortalClientLink,
  patch: Partial<Pick<PortalClientLink, 'status' | 'customerStage' | 'displayName' | 'consultantName'>>,
): Promise<PortalClientLink> {
  const next = normalizeLink({ ...link, ...patch, updatedAt: nowIso() })
  if (isLocal()) {
    local.write(STORAGE_KEYS.portalLinks, local.links().map((l) => (l.id === next.id ? next : l)))
    return next
  }
  const { data, error } = await getSupabaseClient()
    .from('portal_client_links')
    .update({
      status: next.status,
      customer_stage: next.customerStage,
      display_name: next.displayName || null,
      consultant_name: next.consultantName || null,
    })
    .eq('id', link.id)
    .select(LINK_SELECT)
    .single()
  if (error) throw error
  return linkFromRow(data as Record<string, unknown>)
}

/* ------------------------------------------------------------------ */
/* 공개 업데이트 — 명시 발행 모델                                          */
/* ------------------------------------------------------------------ */

export async function listUpdates(workspaceId: string | null, linkId: string): Promise<PortalUpdate[]> {
  if (isLocal()) return local.updates().filter((u) => u.portalClientLinkId === linkId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('portal_updates')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('portal_client_link_id', linkId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => updateFromRow(r as Record<string, unknown>))
}

/**
 * D-977 이 업체에 연결된 모든 계정에 낸 업데이트 — 부탁한 일의 기한을 오늘 화면과 같은 범위로 보려고 탭이 읽는다.
 */
export async function listUpdatesForLinks(workspaceId: string | null, linkIds: readonly string[]): Promise<PortalUpdate[]> {
  if (!linkIds.length) return []
  if (isLocal()) return local.updates().filter((u) => linkIds.includes(u.portalClientLinkId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('portal_updates')
    .select('*')
    .eq('workspace_id', workspaceId)
    .in('portal_client_link_id', [...linkIds])
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => updateFromRow(r as Record<string, unknown>))
}

export interface PublishUpdateInput {
  linkId: string
  category: PortalUpdateCategory
  title: string
  body: string
  customerActionRequired: boolean
  customerActionLabel?: string
  dueDate?: string
  /** 함께 바꿀 고객 공개 단계 (선택) */
  customerStage?: CustomerStage
}

/**
 * D-1025 고객 화면에 보이는 줄을 넣는다 — 답만 못 받았을 때 다시 눌러도 고객에게 같은 소식 · 요청이 두 번 보이지 않게(번호를 정해 두고 한 벌).
 */
async function insertPortalRow<T extends { id: string }>(table: 'portal_updates' | 'portal_documents', row: Record<string, unknown> & { id: string; workspace_id: string }, read: (r: Record<string, unknown>) => T): Promise<T> {
  const { id, ...content } = row
  const insert = async (key?: string): Promise<T> => {
    const { data, error } = await getSupabaseClient().from(table).insert({ ...content, ...(key ? { id: key } : {}) }).select().single()
    if (error) throw error
    return read(data as Record<string, unknown>)
  }
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) return insert() // 아주 오래된 브라우저 — 번호는 서버가 짓는다
  return insertOnce({
    sig: sameSig(table, row.workspace_id, content),
    id,
    insert,
    find: async (key) => {
      const { data, error } = await getSupabaseClient().from(table).select('*').eq('id', key).maybeSingle()
      if (error) throw error
      return data ? read(data as Record<string, unknown>) : null
    },
  })
}

/** "고객에게 공개" — 초안 저장이 아니라 바로 published 로 만든다. 취소는 archive 로. */
export async function publishUpdate(workspaceId: string | null, input: PublishUpdateInput): Promise<PortalUpdate> {
  const title = input.title.trim()
  if (!title) throw new Error('제목을 입력해 주세요.')
  const now = nowIso()
  const update = normalizeUpdate({
    workspaceId,
    portalClientLinkId: input.linkId,
    category: input.category,
    title,
    body: input.body.trim(),
    status: 'published',
    customerActionRequired: input.customerActionRequired,
    customerActionLabel: input.customerActionLabel?.trim() ?? '',
    dueDate: input.dueDate ?? '',
    publishedAt: now,
  })
  if (isLocal()) {
    local.write(STORAGE_KEYS.portalUpdates, [update, ...local.updates()])
    if (input.customerStage) {
      local.write(
        STORAGE_KEYS.portalLinks,
        local.links().map((l) => (l.id === input.linkId ? { ...l, customerStage: input.customerStage as CustomerStage, updatedAt: now } : l)),
      )
    }
    return update
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const client = getSupabaseClient()
  // D-153: 단계 먼저 바꾸고 소식을 넣는다 — 예전 순서(소식 → 단계)는 단계가 실패하면 오류가 나 창이 남고, 다시 누르면 소식이 두 번 올라갔다
  if (input.customerStage) {
    const { error: stageError } = await client
      .from('portal_client_links')
      .update({ customer_stage: input.customerStage })
      .eq('id', input.linkId)
    if (stageError) throw stageError
  }
  return insertPortalRow('portal_updates', {
    id: update.id,
    workspace_id: workspaceId,
    portal_client_link_id: update.portalClientLinkId,
    category: update.category,
    title: update.title,
    body: update.body,
    status: 'published',
    customer_action_required: update.customerActionRequired,
    customer_action_label: update.customerActionLabel || null,
    due_date: update.dueDate || null,
    published_at: now,
  }, updateFromRow)
}

export async function archiveUpdate(update: PortalUpdate): Promise<PortalUpdate> {
  const next = normalizeUpdate({ ...update, status: 'archived', updatedAt: nowIso() })
  if (isLocal()) {
    local.write(STORAGE_KEYS.portalUpdates, local.updates().map((u) => (u.id === next.id ? next : u)))
    return next
  }
  const { data, error } = await getSupabaseClient().from('portal_updates').update({ status: 'archived' }).eq('id', update.id).select().single()
  if (error) throw error
  return updateFromRow(data as Record<string, unknown>)
}

/* ------------------------------------------------------------------ */
/* 고객 요청                                                               */
/* ------------------------------------------------------------------ */

export async function listRequests(workspaceId: string | null, linkId: string): Promise<PortalRequest[]> {
  return listRequestsForLinks(workspaceId, [linkId])
}

/**
 * D-976 한 업체에 연결된 계정이 여럿이면 모든 계정의 문의를 읽는다 — 예전에는 첫 계정 것만 읽어
 * 둘째 계정이 보낸 문의는 상담신청함 카드에만 있고 답할 곳이 없었다.
 */
export async function listRequestsForLinks(workspaceId: string | null, linkIds: readonly string[]): Promise<PortalRequest[]> {
  if (!linkIds.length) return []
  if (isLocal()) return local.requests().filter((r) => linkIds.includes(r.portalClientLinkId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('portal_requests')
    .select('*')
    .eq('workspace_id', workspaceId)
    .in('portal_client_link_id', [...linkIds])
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => requestFromRow(r as Record<string, unknown>))
}

/** D-976 아직 답을 안 한 문의(status = open) — 오늘 '고객 화면 챙길 것' · 상담신청함 카드가 같이 읽는다(읽기만) */
export async function listOpenRequests(workspaceId: string | null): Promise<PortalRequest[]> {
  if (isLocal()) return local.requests().filter((r) => r.status === 'open').sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (!workspaceId) return []
  const { data, error } = await getSupabaseClient()
    .from('portal_requests')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('status', 'open')
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw error
  return (data ?? []).map((r) => requestFromRow(r as Record<string, unknown>))
}

/**
 * D-976 이 문의들 가운데 아직 답이 없는 것(status = open)의 id — 상담신청함 카드가 '답이 있는지' 를 물을 때 쓴다.
 * 카드의 문의 id 로 바로 묻는다(작업공간 전체를 훑어 앞쪽 몇 건만 보고 '답 있음' 이라고 단정하지 않게).
 */
export async function openRequestIdsAmong(workspaceId: string | null, requestIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(requestIds.filter(Boolean))]
  if (!ids.length) return new Set()
  if (isLocal()) return new Set(local.requests().filter((r) => r.status === 'open' && ids.includes(r.id)).map((r) => r.id))
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const out = new Set<string>()
  // 주소가 너무 길어지지 않게 80개씩
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await getSupabaseClient()
      .from('portal_requests')
      .select('id')
      .eq('workspace_id', workspaceId)
      .eq('status', 'open')
      .in('id', ids.slice(i, i + 80))
    if (error) throw error
    for (const r of data ?? []) out.add(String((r as { id: unknown }).id))
  }
  return out
}

/** D-976 이 이벤트가 고객 문의(고객 화면 '내 요청')에서 온 것이면 그 문의 id — 아니면 '' */
export function requestIdOfEvent(e: Pick<CustomerEvent, 'eventType' | 'sourceType' | 'sourceId'>): string {
  return e.eventType === 'customer_request_created' && e.sourceType === 'portal_request' ? e.sourceId : ''
}

/** D-976 업체 화면 › 고객 플랫폼 탭의 그 문의 답변 칸으로 가는 주소 */
export function requestAnswerPath(clientId: string, requestId: string): string {
  return `/ops/clients/${encodeURIComponent(clientId)}?tab=portal&req=${encodeURIComponent(requestId)}`
}

/**
 * D-976 문의에 답했거나 해결로 닫았으면 상담신청함의 그 카드도 같이 닫는다 — 같은 일이 두 곳에 따로 남지 않게.
 * 닫은 카드 수를 돌려준다(이미 닫혔으면 0). 못 닫아도 답변은 그대로다 — 부른 쪽이 알린다.
 */
export async function closeRequestEvents(workspaceId: string | null, requestId: string): Promise<number> {
  if (!requestId) return 0
  if (isLocal()) {
    const open = local.events().filter((e) => requestIdOfEvent(e) === requestId && isOpenEvent(e))
    for (const e of open) await updateEvent(e, { status: 'resolved' })
    return open.length
  }
  if (!workspaceId) return 0
  const { data, error } = await getSupabaseClient()
    .from('customer_events')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('event_type', 'customer_request_created')
    .eq('source_type', 'portal_request')
    .eq('source_id', requestId)
  if (error) throw error
  const open = (data ?? []).map((r) => eventFromRow(r as Record<string, unknown>)).filter(isOpenEvent)
  for (const e of open) await updateEvent(e, { status: 'resolved' })
  return open.length
}

/**
 * D-976 상담신청함에서 [답변 없이 완료] — 아직 '답변 대기' 인 문의만 해결로 닫는다(고객 화면에는 '해결' 로 보인다).
 * 이미 답했거나 닫힌 문의는 건드리지 않고 그대로 돌려준다 — 그 사이 다른 기기에서 단 답변을 덮지 않는다(상태 · 해결한 때만 고친다).
 * 문의가 없으면 null.
 */
export async function resolveRequestById(workspaceId: string | null, requestId: string): Promise<PortalRequest | null> {
  if (!requestId) return null
  if (isLocal()) {
    const found = local.requests().find((r) => r.id === requestId) ?? null
    if (!found || found.status !== 'open') return found
    return answerRequest(found, found.answer, 'resolved')
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const sb = getSupabaseClient()
  const read = async (): Promise<PortalRequest | null> => {
    const { data, error } = await sb.from('portal_requests').select('*').eq('workspace_id', workspaceId).eq('id', requestId).limit(1)
    if (error) throw error
    const row = (data ?? [])[0] as Record<string, unknown> | undefined
    return row ? requestFromRow(row) : null
  }
  const found = await read()
  if (!found || found.status !== 'open') return found
  const { data, error } = await sb
    .from('portal_requests')
    .update({ status: 'resolved', resolved_at: nowIso() })
    .eq('workspace_id', workspaceId)
    .eq('id', requestId)
    .eq('status', 'open')
    .select()
  if (error) throw error
  const row = (data ?? [])[0] as Record<string, unknown> | undefined
  // 0줄이면 그 사이 누가 답했거나 닫았다 — 지금 상태를 다시 읽어 돌려준다
  return row ? requestFromRow(row) : read()
}

/** D-691 작업공간 전체 고객 문의 수(설정 › 시스템 '첫 주 지켜보기') — 읽기만 · 답을 기다리는(open) 수도 */
export async function countWorkspaceRequests(workspaceId: string | null): Promise<{ total: number; open: number }> {
  if (isLocal()) {
    const all = local.requests()
    return { total: all.length, open: all.filter((r) => r.status === 'open').length }
  }
  if (!workspaceId) return { total: 0, open: 0 }
  const sb = getSupabaseClient()
  const [t, o] = await Promise.all([
    sb.from('portal_requests').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
    sb.from('portal_requests').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).eq('status', 'open'),
  ])
  if (t.error) throw t.error
  if (o.error) throw o.error
  return { total: t.count ?? 0, open: o.count ?? 0 }
}

export async function answerRequest(request: PortalRequest, answer: string, status: PortalRequestStatus): Promise<PortalRequest> {
  const now = nowIso()
  const next = normalizeRequest({
    ...request,
    answer: answer.trim(),
    status,
    answeredAt: answer.trim() ? (request.answeredAt ?? now) : request.answeredAt,
    resolvedAt: status === 'resolved' || status === 'closed' ? (request.resolvedAt ?? now) : null,
    updatedAt: now,
  })
  if (isLocal()) {
    local.write(STORAGE_KEYS.portalRequests, local.requests().map((r) => (r.id === next.id ? next : r)))
    return next
  }
  const { data, error } = await getSupabaseClient()
    .from('portal_requests')
    .update({ answer: next.answer || null, status: next.status, answered_at: next.answeredAt, resolved_at: next.resolvedAt })
    .eq('id', request.id)
    .select()
    .single()
  if (error) throw error
  return requestFromRow(data as Record<string, unknown>)
}

/** 로컬 데모 전용 — 고객이 보낸 요청을 흉내 낸다 */
export function seedDemoRequest(linkId: string, workspaceId: string | null): PortalRequest {
  if (!isLocal()) throw new Error('로컬 데모 모드에서만 만들 수 있습니다.')
  const request = normalizeRequest({
    workspaceId,
    portalClientLinkId: linkId,
    requestType: 'status',
    title: '진행 상황이 궁금합니다 (샘플)',
    body: '지난주 서류를 보냈는데 다음 단계가 무엇인지 알고 싶습니다.',
  })
  local.write(STORAGE_KEYS.portalRequests, [request, ...local.requests()])
  const event = normalizeEvent({
    workspaceId,
    portalClientLinkId: linkId,
    // D-153: 연결된 고객의 신청은 업체도 안다 — 없으면 상담신청함이 '새 업체로 만들기' 를 띄워 같은 업체가 또 생겼다
    operationsClientId: local.links().find((l) => l.id === linkId)?.operationsClientId || null,
    eventType: 'customer_request_created',
    sourceType: 'portal_request',
    sourceId: request.id,
    dedupeKey: `portal_request:${request.id}:customer_request_created`,
    priority: 'medium',
    status: 'linked',
    payload: { demo: true, request_type: request.requestType, title: request.title, body: request.body },
  })
  local.write(STORAGE_KEYS.customerEvents, [event, ...local.events()])
  return request
}

/* ------------------------------------------------------------------ */
/* 공유 서류                                                               */
/* ------------------------------------------------------------------ */

export async function listDocuments(workspaceId: string | null, linkId: string): Promise<PortalDocument[]> {
  if (isLocal()) return local.documents().filter((d) => d.portalClientLinkId === linkId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('portal_documents')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('portal_client_link_id', linkId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => documentFromRow(r as Record<string, unknown>))
}

/**
 * D-977 한 업체에 연결된 계정이 여럿이면 모든 계정의 서류를 읽는다 — 첫 계정 것만 읽으면
 * 둘째 계정이 올린 서류는 상담신청함 카드에만 있고 확인할 곳이 없다(문의의 `listRequestsForLinks` 와 같은 까닭).
 */
export async function listDocumentsForLinks(workspaceId: string | null, linkIds: readonly string[]): Promise<PortalDocument[]> {
  if (!linkIds.length) return []
  if (isLocal()) return local.documents().filter((d) => linkIds.includes(d.portalClientLinkId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const { data, error } = await getSupabaseClient()
    .from('portal_documents')
    .select('*')
    .eq('workspace_id', workspaceId)
    .in('portal_client_link_id', [...linkIds])
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => documentFromRow(r as Record<string, unknown>))
}

/**
 * D-977 고객 화면으로 주고받는 서류 가운데 아직 끝나지 않은 것 — 요청함(고객이 안 올림) · 다시 요청함 · 올림(내부 확인 전).
 * 오늘 '고객 화면 챙길 것' 이 읽는다(읽기만).
 */
export async function listPendingDocuments(workspaceId: string | null): Promise<PortalDocument[]> {
  const pending = (d: PortalDocument) => d.status === 'requested' || d.status === 'rejected' || d.status === 'uploaded'
  if (isLocal()) return local.documents().filter(pending)
  if (!workspaceId) return []
  const { data, error } = await getSupabaseClient()
    .from('portal_documents')
    .select('*')
    .eq('workspace_id', workspaceId)
    .in('status', ['requested', 'rejected', 'uploaded'])
    .order('updated_at', { ascending: true })
    .limit(300)
  if (error) throw error
  return (data ?? []).map((r) => documentFromRow(r as Record<string, unknown>))
}

/** D-977 고객에게 부탁한 조치 가운데 아직 안 끝난 것(공개한 업데이트 · 조치 필요 · 고객이 완료 안 함) — 오늘 '고객 화면 챙길 것' 이 읽는다(읽기만) */
export async function listPendingActions(workspaceId: string | null): Promise<PortalUpdate[]> {
  if (isLocal()) return local.updates().filter((u) => u.status === 'published' && u.customerActionRequired && !u.customerCompletedAt)
  if (!workspaceId) return []
  const { data, error } = await getSupabaseClient()
    .from('portal_updates')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('status', 'published')
    .eq('customer_action_required', true)
    .is('customer_completed_at', null)
    .order('due_date', { ascending: true })
    .limit(200)
  if (error) throw error
  return (data ?? []).map((r) => updateFromRow(r as Record<string, unknown>))
}

/** D-977 이 이벤트가 고객이 고객 화면에 올린 서류에서 온 것이면 그 서류 id — 아니면 ''(서버가 넣는 source_id = '서류 id:올린 때') */
export function documentIdOfEvent(e: Pick<CustomerEvent, 'eventType' | 'sourceType' | 'sourceId'>): string {
  if (e.eventType !== 'document_uploaded' || e.sourceType !== 'portal_document') return ''
  const i = e.sourceId.indexOf(':')
  return i > 0 ? e.sourceId.slice(0, i) : e.sourceId
}

/** D-977 업체 화면 › 고객 플랫폼 탭의 그 서류 줄([확인 완료] · [다시 요청])로 가는 주소 */
export function documentReviewPath(clientId: string, documentId: string): string {
  return `/ops/clients/${encodeURIComponent(clientId)}?tab=portal&pdoc=${encodeURIComponent(documentId)}`
}

/** D-977 이 서류들 가운데 아직 확인 전(status = uploaded)인 것의 id — 상담신청함 카드가 서류 id 로 바로 묻는다 */
export async function unreviewedDocumentIdsAmong(workspaceId: string | null, documentIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(documentIds.filter(Boolean))]
  if (!ids.length) return new Set()
  if (isLocal()) return new Set(local.documents().filter((d) => d.status === 'uploaded' && ids.includes(d.id)).map((d) => d.id))
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  const out = new Set<string>()
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await getSupabaseClient()
      .from('portal_documents')
      .select('id')
      .eq('workspace_id', workspaceId)
      .eq('status', 'uploaded')
      .in('id', ids.slice(i, i + 80))
    if (error) throw error
    for (const r of data ?? []) out.add(String((r as { id: unknown }).id))
  }
  return out
}

/**
 * D-977 올린 서류를 확인했거나(확인 완료) 다시 요청했으면 상담신청함의 그 서류 카드도 같이 닫는다 — 문의의 `closeRequestEvents` 와 같은 길.
 * 같은 서류를 다시 올리면 새 카드가 온다(올린 때가 달라 source_id 가 다르다). 닫은 카드 수를 돌려준다.
 */
export async function closeDocumentEvents(workspaceId: string | null, documentId: string): Promise<number> {
  if (!documentId) return 0
  if (isLocal()) {
    const open = local.events().filter((e) => documentIdOfEvent(e) === documentId && isOpenEvent(e))
    for (const e of open) await updateEvent(e, { status: 'resolved' })
    return open.length
  }
  if (!workspaceId) return 0
  const { data, error } = await getSupabaseClient()
    .from('customer_events')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('event_type', 'document_uploaded')
    .eq('source_type', 'portal_document')
    .like('source_id', `${documentId}:%`)
  if (error) throw error
  const open = (data ?? []).map((r) => eventFromRow(r as Record<string, unknown>)).filter((e) => documentIdOfEvent(e) === documentId && isOpenEvent(e))
  for (const e of open) await updateEvent(e, { status: 'resolved' })
  return open.length
}

/** 고객에게 서류를 요청한다 — 고객 화면 "요청받은 서류"에 나타난다 */
export async function requestDocument(
  workspaceId: string | null,
  input: { linkId: string; operationsClientId: string; documentType: string; title: string; customerNote?: string },
): Promise<PortalDocument> {
  const title = input.title.trim()
  if (!title) throw new Error('서류 이름을 입력해 주세요.')
  const now = nowIso()
  const doc = normalizeDocument({
    workspaceId,
    portalClientLinkId: input.linkId,
    operationsClientId: input.operationsClientId,
    documentType: input.documentType,
    title,
    source: 'internal',
    visibility: 'internal_only',
    status: 'requested',
    customerNote: input.customerNote?.trim() ?? '',
    requestedAt: now,
  })
  if (isLocal()) {
    local.write(STORAGE_KEYS.portalDocuments, [doc, ...local.documents()])
    return doc
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  return insertPortalRow('portal_documents', {
    id: doc.id,
    workspace_id: workspaceId,
    portal_client_link_id: doc.portalClientLinkId,
    operations_client_id: doc.operationsClientId,
    document_type: doc.documentType,
    title: doc.title,
    source: 'internal',
    visibility: 'internal_only',
    status: 'requested',
    customer_note: doc.customerNote || null,
    requested_at: now,
  }, documentFromRow)
}

/** 고객이 올린 서류를 확인 완료 / 다시 요청으로 처리한다 (업로드됨 ≠ 검토완료) */
export async function reviewDocument(doc: PortalDocument, status: 'verified' | 'rejected', internalNote = ''): Promise<PortalDocument> {
  const now = nowIso()
  const next = normalizeDocument({
    ...doc,
    status,
    internalNote: internalNote.trim() || doc.internalNote,
    verifiedAt: status === 'verified' ? now : null,
    updatedAt: now,
  })
  if (isLocal()) {
    const cur = local.documents().find((d) => d.id === doc.id)
    if (!cur || cur.status !== 'uploaded' || (doc.uploadedAt && cur.uploadedAt !== doc.uploadedAt)) throw new Error(DOC_CHANGED)
    local.write(STORAGE_KEYS.portalDocuments, local.documents().map((d) => (d.id === next.id ? next : d)))
    return next
  }
  // D-977 본 그대로일 때만 고친다 — 오래 열어 둔 화면에서 누르면, 그 사이 고객이 새로 올린(아직 안 본) 파일이 '확인 완료' 가 될 수 있었다
  let q = getSupabaseClient()
    .from('portal_documents')
    .update({ status: next.status, internal_note: next.internalNote || null, verified_at: next.verifiedAt })
    .eq('id', doc.id)
    .eq('status', 'uploaded')
  if (doc.uploadedAt) q = q.eq('uploaded_at', doc.uploadedAt)
  const { data, error } = await q.select().maybeSingle()
  if (error) throw error
  if (!data) throw new Error(DOC_CHANGED)
  return documentFromRow(data as Record<string, unknown>)
}
/** 확인 · 다시 요청을 누른 사이에 그 서류가 바뀌어 있을 때(다시 올렸거나 다른 기기에서 이미 처리) */
export const DOC_CHANGED = '그 사이 이 서류가 바뀌었어요(고객이 다시 올렸거나 이미 처리됐어요) — 지금 것을 확인하고 다시 눌러 주세요.'

/** 내부 파일을 고객에게 공유한다 (storage 정책이 visibility 를 참조하므로 이 한 줄이 곧 권한이다) */
export async function shareDocument(
  workspaceId: string | null,
  input: { linkId: string; operationsClientId: string; documentType: string; title: string; storagePath: string; fileName: string },
): Promise<PortalDocument> {
  const now = nowIso()
  const doc = normalizeDocument({
    workspaceId,
    portalClientLinkId: input.linkId,
    operationsClientId: input.operationsClientId,
    documentType: input.documentType,
    title: input.title.trim() || input.fileName,
    storagePath: input.storagePath,
    fileName: input.fileName,
    source: 'internal',
    visibility: 'shared_with_customer',
    status: 'verified',
    verifiedAt: now,
    uploadedAt: now,
  })
  if (isLocal()) {
    local.write(STORAGE_KEYS.portalDocuments, [doc, ...local.documents()])
    return doc
  }
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  return insertPortalRow('portal_documents', {
    id: doc.id,
    workspace_id: workspaceId,
    portal_client_link_id: doc.portalClientLinkId,
    operations_client_id: doc.operationsClientId,
    document_type: doc.documentType,
    title: doc.title,
    storage_path: doc.storagePath,
    file_name: doc.fileName,
    source: 'internal',
    visibility: 'shared_with_customer',
    status: 'verified',
    verified_at: now,
    uploaded_at: now,
  }, documentFromRow)
}

/** 로컬 데모 전용 — 고객이 요청받은 서류를 올린 것으로 흉내 낸다 */
export function seedDemoUpload(doc: PortalDocument): PortalDocument {
  if (!isLocal()) throw new Error('로컬 데모 모드에서만 만들 수 있습니다.')
  const now = nowIso()
  const next = normalizeDocument({
    ...doc,
    source: 'customer',
    visibility: 'customer_uploaded',
    status: 'uploaded',
    fileName: `${doc.title}.pdf`,
    storagePath: `demo/portal/${doc.portalClientLinkId}/${doc.id}.pdf`,
    uploadedAt: now,
    updatedAt: now,
  })
  local.write(STORAGE_KEYS.portalDocuments, local.documents().map((d) => (d.id === next.id ? next : d)))
  const event = normalizeEvent({
    workspaceId: doc.workspaceId,
    portalClientLinkId: doc.portalClientLinkId,
    operationsClientId: doc.operationsClientId || null,
    eventType: 'document_uploaded',
    sourceType: 'portal_document',
    sourceId: `${doc.id}:${now}`,
    dedupeKey: `portal_document:${doc.id}:${now}:document_uploaded`,
    priority: 'high',
    status: 'linked',
    payload: { demo: true, document_type: doc.documentType, title: doc.title, file_name: next.fileName },
  })
  local.write(STORAGE_KEYS.customerEvents, [event, ...local.events()])
  return next
}

/* ------------------------------------------------------------------ */
/* 고객 화면 미리보기 — 고객이 보는 것과 같은 투영                          */
/* ------------------------------------------------------------------ */

/**
 * 로컬 모드에서도 같은 규칙으로 투영을 만든다. supabase 의 portal_project_projection 과
 * 필드·필터가 같아야 하며, 브릿지 계약 테스트가 둘의 동치를 확인한다.
 */
export function buildProjection(
  link: PortalClientLink,
  companyName: string,
  updates: PortalUpdate[],
  documents: PortalDocument[],
  requests: PortalRequest[],
): PortalProjection {
  const published = updates
    .filter((u) => u.status === 'published')
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
  const latestPublished = published[0]?.publishedAt ?? null
  return {
    project: {
      link_id: link.id,
      name: link.displayName.trim() || companyName,
      company_name: companyName,
      stage: link.customerStage,
      status: link.status,
      consultant_name: link.consultantName || null,
      updated_at: latestPublished && latestPublished > link.updatedAt ? latestPublished : link.updatedAt,
    },
    updates: published.map((u) => ({
      id: u.id,
      category: u.category,
      title: u.title,
      body: u.body,
      action_required: u.customerActionRequired,
      action_label: u.customerActionLabel || null,
      due_date: u.dueDate || null,
      completed_at: u.customerCompletedAt,
      published_at: u.publishedAt ?? u.createdAt,
    })),
    documents: documents
      .filter((d) => d.status === 'requested' || d.visibility === 'customer_uploaded' || d.visibility === 'shared_with_customer')
      .sort((a, b) => {
        if ((a.status === 'requested') !== (b.status === 'requested')) return a.status === 'requested' ? -1 : 1
        return (b.uploadedAt ?? b.requestedAt ?? b.createdAt).localeCompare(a.uploadedAt ?? a.requestedAt ?? a.createdAt)
      })
      .map((d) => ({
        id: d.id,
        document_type: d.documentType,
        title: d.title,
        status: d.status,
        visibility: d.visibility,
        file_name: d.fileName || null,
        storage_path: d.visibility === 'customer_uploaded' || d.visibility === 'shared_with_customer' ? d.storagePath || null : null,
        customer_note: d.customerNote || null,
        requested_at: d.requestedAt,
        uploaded_at: d.uploadedAt,
        verified_at: d.verifiedAt,
      })),
    requests: [...requests]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({
        id: r.id,
        request_type: r.requestType,
        title: r.title,
        body: r.body,
        status: r.status,
        answer: r.answer || null,
        created_at: r.createdAt,
        answered_at: r.answeredAt,
      })),
  }
}

export async function previewProjection(workspaceId: string | null, link: PortalClientLink, companyName: string): Promise<PortalProjection> {
  if (isLocal()) {
    return buildProjection(
      link,
      companyName,
      local.updates().filter((u) => u.portalClientLinkId === link.id),
      local.documents().filter((d) => d.portalClientLinkId === link.id),
      local.requests().filter((r) => r.portalClientLinkId === link.id),
    )
  }
  void workspaceId
  const { data, error } = await getSupabaseClient().rpc('portal_preview_project', { p_link_id: link.id })
  if (error) throw error
  return data as PortalProjection
}
